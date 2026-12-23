import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { OperationGlobMethods } from '@openapi-qraft/plugin/lib/parseOperationGlobs';
import { createServicePathMatch } from '@openapi-qraft/plugin/lib/createServicePathMatch';
import { isReadOnlyOperation } from '@openapi-qraft/plugin/lib/isReadOnlyOperation';
import {
  parseOperationGlobs,
  supportedOperationMethods,
} from '@openapi-qraft/plugin/lib/parseOperationGlobs';
import { splitCommaSeparatedGlobs } from '@openapi-qraft/plugin/lib/splitCommaSeparatedGlobs';
import {
  hasArrowSeparator,
  splitOperationOptionEntry,
  warnAmbiguousLegacyColonSeparator,
} from '@openapi-qraft/plugin/lib/splitOperationOptionEntry';
import { CommanderError } from 'commander';
import {
  getAvailableMutationCallbackNameSet,
  getAvailableQueryCallbackNameSet,
  getOperationCallbackNames,
  getOperationCallbackNameSet,
  OPERATION_INVOKE_CALLBACK_NAME,
} from '../ts-factory/getCallbackNames.js';
import { MIN_IMPERATIVE_QUERY_TANSTACK_VERSION } from './resolveTanStackQueryVersion.js';

export type CallbackFilterResolver = (
  operation: ServiceOperation
) => ReadonlySet<string> | undefined;

type ClientFnCallbacksEntry = readonly [
  functionName: string,
  value: { readonly callbacks: readonly string[] },
];

export type ResolveFilteredCallbacksOptions = {
  filterCallbacks: string | readonly string[] | undefined;
  imperativeQuery: boolean;
  queryableWriteOperations: boolean;
  clientFns: readonly ClientFnCallbacksEntry[];
  operations: readonly ServiceOperation[];
};

type OperationCallbackRule = {
  methods: OperationGlobMethods[] | undefined;
  isPathMatch: (path: string) => boolean;
  includedCallbacks: ReadonlySet<string> | undefined;
};

type OperationCallbackSets = {
  readonly query: ReadonlySet<string>;
  readonly mutation: ReadonlySet<string>;
};

const GLOB_CHAR_REGEX = /[*?[\]{}]|[@+*?!]\(/;
const OPERATION_INVOKE_CALLBACK_SET: ReadonlySet<string> = new Set([
  OPERATION_INVOKE_CALLBACK_NAME,
]);

/**
 * Parses `--filter-callbacks` CLI arguments into an array of rule entries,
 * resetting the default `'all'` string when explicit arguments are provided.
 *
 * @returns Accumulated list of `--filter-callbacks` rule entries.
 */
export function parseFilterCallbacksOption(
  value: string,
  previous: unknown
): string[] {
  return Array.isArray(previous) ? previous.concat(value) : [value];
}

/**
 * Creates a per-operation callback filter resolver from `--filter-callbacks` patterns.
 *
 * @returns A callback filter resolver function, or `undefined` when all callbacks should be generated for every operation.
 * @throws {CommanderError} When `--filter-callbacks` contains invalid combinations,
 * unknown callback names, unsupported callbacks for the target TanStack Query version,
 * malformed operation patterns, or excludes a callback explicitly requested in `--create-api-client-fn` across all compatible operations.
 */
export function resolveFilteredCallbacks({
  filterCallbacks,
  imperativeQuery,
  queryableWriteOperations,
  clientFns,
  operations,
}: ResolveFilteredCallbacksOptions): CallbackFilterResolver | undefined {
  const rawEntries = normalizeRawEntries(filterCallbacks);

  if (
    rawEntries.length === 0 ||
    (rawEntries.length === 1 && rawEntries[0] === 'all')
  ) {
    return undefined;
  }

  const operationEntries: string[] = [];
  const globalEntries: string[] = [];

  for (const entry of rawEntries) {
    if (isOperationCallbackRuleEntry(entry)) {
      operationEntries.push(entry);
    } else {
      globalEntries.push(entry);
    }
  }

  const defaultIncludedCallbacks =
    globalEntries.length > 0
      ? resolveCallbackPatterns(globalEntries, imperativeQuery, clientFns)
      : undefined;

  if (operationEntries.length === 0 && defaultIncludedCallbacks === undefined) {
    return undefined;
  }

  const operationRules: OperationCallbackRule[] = operationEntries.map(
    (entry) => {
      const splitResult = splitOperationOptionEntry(entry);
      if (splitResult.separator === 'none') {
        throw new CommanderError(
          1,
          'ERR_INVALID_FILTER_CALLBACKS',
          `Invalid operation callback filter '${entry}'. Expected '<operationPattern> => <callbacks>', e.g. '/files/** => queryOptions,infiniteQueryOptions'.`
        );
      }

      const operationPattern = splitResult.left.trim();
      const callbackPatternText = splitResult.right.trim();

      if (
        !operationPattern ||
        !callbackPatternText ||
        hasArrowSeparator(callbackPatternText)
      ) {
        throw new CommanderError(
          1,
          'ERR_INVALID_FILTER_CALLBACKS',
          `Invalid operation callback filter '${entry}'. Expected '<operationPattern> => <callbacks>' (use 'none' to exclude all callbacks).`
        );
      }

      const { methods, isPathMatch } = parseOperationPattern(
        operationPattern,
        entry
      );
      const includedCallbacks = resolveCallbackPatterns(
        [callbackPatternText],
        imperativeQuery,
        clientFns
      );

      if (splitResult.ambiguousLegacyColon) {
        warnAmbiguousLegacyColonSeparator({
          optionName: '--filter-callbacks',
          rawEntry: entry,
          suggestedEntry: `${operationPattern} => ${callbackPatternText}`,
        });
      }

      return {
        methods,
        isPathMatch,
        includedCallbacks,
      };
    }
  );

  const resolver: CallbackFilterResolver =
    operationRules.length === 0
      ? () => defaultIncludedCallbacks
      : (operation) => {
          let matched: ReadonlySet<string> | undefined =
            defaultIncludedCallbacks;

          for (const rule of operationRules) {
            if (rule.methods && !rule.methods.includes(operation.method))
              continue;
            if (!rule.isPathMatch(operation.path)) continue;
            matched = rule.includedCallbacks;
          }

          return matched;
        };

  validateClientCallbacksConflict({
    operations,
    resolver,
    possibleSets: [
      defaultIncludedCallbacks,
      ...operationRules.map((rule) => rule.includedCallbacks),
    ],
    clientFns,
    imperativeQuery,
    queryableWriteOperations,
  });

  return resolver;
}

/**
 * Collects the union of callback names actually emitted across all generated operations,
 * respecting `imperativeQuery`, `queryableWriteOperations`, and `--filter-callbacks`.
 *
 * @returns Ordered readonly array of callback names present in generated service types.
 */
export function collectGeneratedCallbackNames({
  operations,
  imperativeQuery,
  queryableWriteOperations,
  resolveIncludedCallbacks,
}: {
  operations: readonly ServiceOperation[];
  imperativeQuery: boolean;
  queryableWriteOperations: boolean;
  resolveIncludedCallbacks: CallbackFilterResolver | undefined;
}): readonly string[] {
  if (operations.length === 0) {
    return [];
  }

  const allKnownCallbacks = getOperationCallbackNames({ imperativeQuery });

  const callbackSets = createOperationCallbackSets(imperativeQuery);
  const collected = new Set<string>();

  for (const operation of operations) {
    const included = resolveIncludedCallbacks?.(operation);

    for (const supportedSet of getOperationSupportedCallbackSets(
      operation,
      callbackSets,
      queryableWriteOperations
    )) {
      for (const callbackName of supportedSet) {
        if (included === undefined || included.has(callbackName)) {
          collected.add(callbackName);
        }
      }
    }
  }

  return allKnownCallbacks.filter((callbackName) =>
    collected.has(callbackName)
  );
}

function isOperationPatternToken(token: string): boolean {
  return token.includes('/');
}

function isOperationCallbackRuleEntry(entry: string): boolean {
  return (
    hasArrowSeparator(entry) ||
    /^=>(?:\s+|$)/.test(entry) ||
    entry.includes(':') ||
    isOperationPatternToken(entry)
  );
}

function normalizeRawEntries(
  filterCallbacks: string | readonly string[] | undefined
): string[] {
  if (filterCallbacks === undefined) return [];
  if (Array.isArray(filterCallbacks) && filterCallbacks.length === 0) return [];

  const entries = Array.isArray(filterCallbacks)
    ? filterCallbacks
    : [filterCallbacks];

  return entries.map((entry) => {
    const trimmed = entry.trim();
    if (!trimmed) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Empty pattern in --filter-callbacks. Use 'all' or 'none' instead.`
      );
    }
    return trimmed;
  });
}

function parseOperationPattern(
  operationPattern: string,
  fullEntry: string
): {
  methods: OperationGlobMethods[] | undefined;
  isPathMatch: (path: string) => boolean;
} {
  const pathStartIndex = operationPattern.search(/!?\//);
  if (pathStartIndex === -1) {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILTER_CALLBACKS',
      `Invalid operation pattern '${operationPattern}' in '${fullEntry}'. Expected path starting with '/' (e.g. '/files/**' or 'post /files/**').`
    );
  }

  if (pathStartIndex > 0) {
    const rawMethodPrefix = operationPattern.slice(0, pathStartIndex);
    if (!/\s$/.test(rawMethodPrefix)) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Invalid operation pattern '${operationPattern}' in '${fullEntry}'. Separate HTTP methods from the path pattern with whitespace (e.g. 'get /files/**').`
      );
    }

    const trimmedMethodPrefix = rawMethodPrefix.trim();
    if (
      trimmedMethodPrefix &&
      trimmedMethodPrefix.split(',').some((method) => !method.trim())
    ) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Invalid HTTP method in '${fullEntry}'. Supported methods: ${supportedOperationMethods.join(', ')}.`
      );
    }
  }

  let parsedOperationGlobs: ReturnType<typeof parseOperationGlobs>;
  try {
    parsedOperationGlobs = parseOperationGlobs(operationPattern);
  } catch {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILTER_CALLBACKS',
      `Invalid HTTP method in '${fullEntry}'. Supported methods: ${supportedOperationMethods.join(', ')}.`
    );
  }

  const pathGlobsArray = splitCommaSeparatedGlobs(
    parsedOperationGlobs.pathGlobs
  );
  if (pathGlobsArray.length === 0) {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILTER_CALLBACKS',
      `Invalid operation path pattern in '${fullEntry}'.`
    );
  }

  const invalidPathGlob = pathGlobsArray.find(
    (glob) => !glob.startsWith('/') && !glob.startsWith('!/')
  );
  if (invalidPathGlob !== undefined) {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILTER_CALLBACKS',
      `Invalid path glob '${invalidPathGlob}' in '${fullEntry}'. Path globs must start with '/' or '!/'.`
    );
  }

  const effectivePathGlobs = pathGlobsArray.every((glob) =>
    glob.startsWith('!')
  )
    ? ['/**', ...pathGlobsArray]
    : pathGlobsArray;

  return {
    methods: parsedOperationGlobs.methods,
    isPathMatch: createServicePathMatch(effectivePathGlobs),
  };
}

function resolveCallbackPatterns(
  rawPatterns: string[],
  imperativeQuery: boolean,
  clientFns: readonly ClientFnCallbacksEntry[]
): ReadonlySet<string> | undefined {
  const patterns = splitCommaSeparatedGlobs(rawPatterns);

  if (patterns.length === 0) {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILTER_CALLBACKS',
      `Empty callback pattern in --filter-callbacks. Use 'all' or 'none' instead.`
    );
  }

  if (patterns.length === 1 && patterns[0] === 'all') {
    return undefined;
  }

  if (patterns.includes('none')) {
    if (patterns.length > 1) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `'none' cannot be combined with other patterns in --filter-callbacks.`
      );
    }

    return new Set<string>();
  }

  if (patterns.includes('used')) {
    if (patterns.length > 1) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `'used' cannot be combined with other patterns in --filter-callbacks.`
      );
    }

    const usesAllCallbacks = clientFns.some(([, options]) =>
      options.callbacks.includes('all')
    );

    if (usesAllCallbacks) {
      return undefined;
    }

    const usedCallbacks = new Set<string>();
    for (const [, options] of clientFns) {
      for (const callbackName of options.callbacks) {
        if (callbackName === 'none') {
          continue;
        }
        usedCallbacks.add(callbackName);
      }
    }

    return usedCallbacks;
  }

  const availableCallbacks = getOperationCallbackNames({ imperativeQuery });
  const availableCallbackSet = getOperationCallbackNameSet({ imperativeQuery });
  const allKnownCallbackSet = getOperationCallbackNameSet({
    imperativeQuery: true,
  });
  const allKnownCallbacks = getOperationCallbackNames({
    imperativeQuery: true,
  });

  const matchPatterns: string[] = [];
  const ignorePatterns: string[] = [];

  for (const rawPattern of patterns) {
    const isNegated = rawPattern.startsWith('!');
    const pattern = isNegated ? rawPattern.slice(1) : rawPattern;

    if (!pattern) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Invalid empty negation pattern '${rawPattern}' in --filter-callbacks.`
      );
    }

    if (pattern.startsWith('!')) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Invalid double negation pattern '${rawPattern}' in --filter-callbacks.`
      );
    }

    if (pattern === 'all') {
      if (isNegated) {
        throw new CommanderError(
          1,
          'ERR_INVALID_FILTER_CALLBACKS',
          `'!all' is not supported in --filter-callbacks. Use 'none' instead.`
        );
      }
      matchPatterns.push('*');
      continue;
    }

    if (pattern === 'none') {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `'!none' is not supported in --filter-callbacks. Use 'all' instead.`
      );
    }

    if (pattern === 'used') {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `'!used' is not supported in --filter-callbacks.`
      );
    }

    if (!GLOB_CHAR_REGEX.test(pattern)) {
      if (!allKnownCallbackSet.has(pattern)) {
        throw new CommanderError(
          1,
          'ERR_UNKNOWN_CALLBACK',
          `Unknown callback '${pattern}' in --filter-callbacks.\n` +
            `Available callbacks: ${availableCallbacks.join(', ')}`
        );
      }

      if (!isNegated && !availableCallbackSet.has(pattern)) {
        throw new CommanderError(
          1,
          'ERR_UNSUPPORTED_CALLBACK',
          `Callback '${pattern}' in --filter-callbacks requires @tanstack/react-query >= ${MIN_IMPERATIVE_QUERY_TANSTACK_VERSION}.`
        );
      }
    } else {
      const isPatternMatch = createServicePathMatch([pattern]);

      if (isNegated) {
        const hasKnownMatch = allKnownCallbacks.some((name) =>
          isPatternMatch(name)
        );
        if (!hasKnownMatch) {
          throw new CommanderError(
            1,
            'ERR_UNKNOWN_CALLBACK',
            `Pattern '${rawPattern}' in --filter-callbacks did not match any available callbacks.\n` +
              `Available callbacks: ${availableCallbacks.join(', ')}`
          );
        }
      } else {
        const hasAvailableMatch = availableCallbacks.some((name) =>
          isPatternMatch(name)
        );
        if (!hasAvailableMatch) {
          const hasKnownMatch = allKnownCallbacks.some((name) =>
            isPatternMatch(name)
          );
          if (hasKnownMatch) {
            throw new CommanderError(
              1,
              'ERR_UNSUPPORTED_CALLBACK',
              `Pattern '${rawPattern}' in --filter-callbacks only matches callbacks requiring @tanstack/react-query >= ${MIN_IMPERATIVE_QUERY_TANSTACK_VERSION}.`
            );
          }

          throw new CommanderError(
            1,
            'ERR_UNKNOWN_CALLBACK',
            `Pattern '${rawPattern}' in --filter-callbacks did not match any available callbacks.\n` +
              `Available callbacks: ${availableCallbacks.join(', ')}`
          );
        }
      }
    }

    if (isNegated) {
      ignorePatterns.push(pattern);
    } else {
      matchPatterns.push(pattern);
    }
  }

  const effectivePatterns = [
    ...(matchPatterns.length === 0 && ignorePatterns.length > 0
      ? ['*']
      : matchPatterns),
    ...ignorePatterns.map((pattern) => `!${pattern}`),
  ];
  const isCallbackMatch = createServicePathMatch(effectivePatterns);

  return new Set(availableCallbacks.filter((name) => isCallbackMatch(name)));
}

function validateClientCallbacksConflict({
  operations,
  resolver,
  possibleSets,
  clientFns,
  imperativeQuery,
  queryableWriteOperations,
}: {
  operations: readonly ServiceOperation[];
  resolver: CallbackFilterResolver;
  possibleSets: Array<ReadonlySet<string> | undefined>;
  clientFns: readonly ClientFnCallbacksEntry[];
  imperativeQuery: boolean;
  queryableWriteOperations: boolean;
}): void {
  const clientsWithExplicitCallbacks =
    getClientsWithExplicitCallbacks(clientFns);
  if (clientsWithExplicitCallbacks.length === 0) {
    return;
  }

  const hasOperationRules = possibleSets.length > 1;
  const callbackSets =
    hasOperationRules && operations.length > 0
      ? createOperationCallbackSets(imperativeQuery)
      : undefined;

  for (const [
    functionName,
    explicitCallbacks,
  ] of clientsWithExplicitCallbacks) {
    for (const callbackName of explicitCallbacks) {
      const isAllowed = isClientCallbackAllowed({
        callbackName,
        operations,
        resolver,
        possibleSets,
        callbackSets,
        queryableWriteOperations,
      });

      if (!isAllowed) {
        const scopeSuffix = hasOperationRules ? ' for all operations' : '';
        throw new CommanderError(
          1,
          'ERR_FILTERED_OUT_CALLBACK',
          `Callback '${callbackName}' in --create-api-client-fn '${functionName}' is excluded by --filter-callbacks${scopeSuffix}. Include '${callbackName}' in --filter-callbacks or remove it from --create-api-client-fn '${functionName}'.`
        );
      }
    }
  }
}

function getClientsWithExplicitCallbacks(
  clientFns: readonly ClientFnCallbacksEntry[]
): Array<[functionName: string, callbacks: string[]]> {
  const result: Array<[functionName: string, callbacks: string[]]> = [];

  for (const [functionName, clientOptions] of clientFns) {
    if (clientOptions.callbacks.includes('all')) {
      continue;
    }

    const explicitCallbacks = clientOptions.callbacks.filter(
      (callbackName) => callbackName !== 'none'
    );
    if (explicitCallbacks.length > 0) {
      result.push([functionName, explicitCallbacks]);
    }
  }

  return result;
}

function isClientCallbackAllowed({
  callbackName,
  operations,
  resolver,
  possibleSets,
  callbackSets,
  queryableWriteOperations,
}: {
  callbackName: string;
  operations: readonly ServiceOperation[];
  resolver: CallbackFilterResolver;
  possibleSets: Array<ReadonlySet<string> | undefined>;
  callbackSets: OperationCallbackSets | undefined;
  queryableWriteOperations: boolean;
}): boolean {
  if (callbackSets) {
    const compatibleOperations = operations.filter((operation) =>
      isCallbackSupportedByOperation(
        operation,
        callbackName,
        callbackSets,
        queryableWriteOperations
      )
    );

    if (compatibleOperations.length > 0) {
      return compatibleOperations.some((operation) => {
        const set = resolver(operation);
        return set === undefined || set.has(callbackName);
      });
    }
  }

  return possibleSets.some((set) => set === undefined || set.has(callbackName));
}

function createOperationCallbackSets(
  imperativeQuery: boolean
): OperationCallbackSets {
  return {
    query: getAvailableQueryCallbackNameSet({ imperativeQuery }),
    mutation: getAvailableMutationCallbackNameSet(),
  };
}

function getOperationSupportedCallbackSets(
  operation: ServiceOperation,
  callbackSets: OperationCallbackSets,
  queryableWriteOperations: boolean
): readonly ReadonlySet<string>[] {
  if (isReadOnlyOperation(operation)) {
    return [OPERATION_INVOKE_CALLBACK_SET, callbackSets.query];
  }

  return queryableWriteOperations
    ? [OPERATION_INVOKE_CALLBACK_SET, callbackSets.query, callbackSets.mutation]
    : [OPERATION_INVOKE_CALLBACK_SET, callbackSets.mutation];
}

function isCallbackSupportedByOperation(
  operation: ServiceOperation,
  callbackName: string,
  callbackSets: OperationCallbackSets,
  queryableWriteOperations: boolean
): boolean {
  return getOperationSupportedCallbackSets(
    operation,
    callbackSets,
    queryableWriteOperations
  ).some((supportedSet) => supportedSet.has(callbackName));
}
