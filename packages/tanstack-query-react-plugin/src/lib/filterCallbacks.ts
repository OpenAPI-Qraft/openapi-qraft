import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { createServicePathMatch } from '@openapi-qraft/plugin/lib/createServicePathMatch';
import { isReadOnlyOperation } from '@openapi-qraft/plugin/lib/isReadOnlyOperation';
import { CommanderError } from 'commander';
import {
  getAllAvailableCallbackNames,
  getAvailableMutationCallbackNames,
  getAvailableQueryCallbackNames,
} from '../ts-factory/getCallbackNames.js';

export type CallbackFilterResolver = (
  operation: ServiceOperation
) => ReadonlySet<string> | undefined;

export type ResolveFilteredCallbacksOptions = {
  filterCallbacks: string | string[] | undefined;
  imperativeQuery: boolean;
  queryableWriteOperations?: boolean;
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>;
  operations?: ServiceOperation[];
};

type OperationCallbackRule = {
  methods: string[] | undefined;
  isPathMatch: (path: string) => boolean;
  includedCallbacks: ReadonlySet<string> | undefined;
};

const GLOB_CHAR_REGEX = /[*?[\]{}]/;
const SUPPORTED_HTTP_METHODS = new Set([
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'options',
  'head',
  'trace',
]);
const ALL_KNOWN_CALLBACK_NAMES = new Set([
  'operationInvokeFn',
  ...getAllAvailableCallbackNames({ imperativeQuery: true }),
]);

/**
 * Parses `--filter-callbacks` CLI arguments, merging consecutive `<operationPattern>`
 * and `<callbacks>` tokens produced by `parseConfigToArgs` from YAML mappings.
 *
 * @returns Accumulated list of normalized `--filter-callbacks` rule entries.
 */
export function parseFilterCallbacksOption(
  value: string,
  previous: unknown
): string[] {
  if (!Array.isArray(previous)) {
    return [value];
  }

  const previousValue = previous.at(-1);
  if (
    typeof previousValue === 'string' &&
    isIncompleteOperationPatternToken(previousValue) &&
    !isOperationPatternToken(value) &&
    !value.includes(':')
  ) {
    return previous
      .slice(0, -1)
      .concat(`${previousValue.trim()}:${value.trim()}`);
  }

  return previous.concat(value);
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
  queryableWriteOperations = false,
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

  if (operationEntries.length === 0) {
    validateGlobalClientCallbacksConflict(defaultIncludedCallbacks, clientFns);
    if (defaultIncludedCallbacks === undefined) {
      return undefined;
    }
    return () => defaultIncludedCallbacks;
  }

  const operationRules: OperationCallbackRule[] = operationEntries.map(
    (entry) => {
      const colonIndex = entry.lastIndexOf(':');
      if (colonIndex === -1) {
        throw new CommanderError(
          1,
          'ERR_INVALID_FILTER_CALLBACKS',
          `Invalid operation callback filter '${entry}'. Expected '<operationPattern>:<callbacks>', e.g. '/files/**:queryOptions,infiniteQueryOptions'.`
        );
      }

      const operationPattern = entry.slice(0, colonIndex).trim();
      const callbackPatternText = entry.slice(colonIndex + 1).trim();

      if (!operationPattern || !callbackPatternText) {
        throw new CommanderError(
          1,
          'ERR_INVALID_FILTER_CALLBACKS',
          `Invalid operation callback filter '${entry}'. Expected '<operationPattern>:<callbacks>' (use 'none' to exclude all callbacks).`
        );
      }

      const { methods, isPathMatch } = parseOperationPattern(
        operationPattern,
        entry
      );

      return {
        methods,
        isPathMatch,
        includedCallbacks: resolveCallbackPatterns(
          [callbackPatternText],
          imperativeQuery,
          clientFns
        ),
      };
    }
  );

  const resolver: CallbackFilterResolver = (operation) => {
    let matched: ReadonlySet<string> | undefined = defaultIncludedCallbacks;

    for (const rule of operationRules) {
      if (rule.methods && !rule.methods.includes(operation.method)) continue;
      if (!rule.isPathMatch(operation.path)) continue;
      matched = rule.includedCallbacks;
    }

    return matched;
  };

  validatePerOperationClientCallbacksConflict({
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

function isIncompleteOperationPatternToken(token: string): boolean {
  const trimmed = token.trim();
  if (!isOperationPatternToken(trimmed)) {
    return false;
  }

  const colonIndex = trimmed.lastIndexOf(':');
  if (colonIndex === -1) {
    return true;
  }

  const suffix = trimmed.slice(colonIndex + 1).trim();
  if (!suffix) {
    return false;
  }

  return !looksLikeCallbackPatternList(suffix);
}

function looksLikeCallbackPatternList(value: string): boolean {
  return (
    value.includes(',') ||
    value.includes('!') ||
    value === 'all' ||
    value === 'none' ||
    value === 'used' ||
    GLOB_CHAR_REGEX.test(value) ||
    ALL_KNOWN_CALLBACK_NAMES.has(value)
  );
}

function isOperationPatternToken(token: string): boolean {
  return token.includes('/');
}

function isOperationCallbackRuleEntry(entry: string): boolean {
  return entry.includes(':') || isOperationPatternToken(entry);
}

function normalizeRawEntries(
  filterCallbacks: string | string[] | undefined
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
  methods: string[] | undefined;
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

  let methods: string[] | undefined;
  if (pathStartIndex > 0) {
    const rawMethodPrefix = operationPattern.slice(0, pathStartIndex);
    if (!/\s$/.test(rawMethodPrefix)) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Invalid operation pattern '${operationPattern}' in '${fullEntry}'. Separate HTTP methods from the path pattern with whitespace (e.g. 'get /files/**').`
      );
    }

    const methodTokens = rawMethodPrefix
      .trim()
      .split(',')
      .map((method) => method.trim().toLowerCase());

    if (
      methodTokens.some(
        (method) => !method || !SUPPORTED_HTTP_METHODS.has(method)
      )
    ) {
      throw new CommanderError(
        1,
        'ERR_INVALID_FILTER_CALLBACKS',
        `Invalid HTTP method in '${fullEntry}'. Supported methods: ${[...SUPPORTED_HTTP_METHODS].join(', ')}.`
      );
    }

    methods = [...new Set(methodTokens)];
  }

  const rawPathGlobs = operationPattern.slice(pathStartIndex);
  const pathGlobsArray = splitCommaSeparatedPatterns([rawPathGlobs]);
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
    methods,
    isPathMatch: createServicePathMatch(effectivePathGlobs),
  };
}

function splitCommaSeparatedPatterns(rawPatterns: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const rawPattern of rawPatterns) {
    let braceDepth = 0;
    let tokenStart = 0;

    for (let i = 0; i <= rawPattern.length; i++) {
      const char = rawPattern[i];
      if (char === '{') {
        braceDepth++;
      } else if (char === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
      } else if (
        i === rawPattern.length ||
        (char === ',' && braceDepth === 0)
      ) {
        const token = rawPattern.slice(tokenStart, i).trim();
        if (token && !seen.has(token)) {
          seen.add(token);
          result.push(token);
        }
        tokenStart = i + 1;
      }
    }
  }

  return result;
}

function resolveCallbackPatterns(
  rawPatterns: string[],
  imperativeQuery: boolean,
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>
): ReadonlySet<string> | undefined {
  const patterns = splitCommaSeparatedPatterns(rawPatterns);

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

    const availableCallbackSet = new Set([
      'operationInvokeFn',
      ...getAllAvailableCallbackNames({ imperativeQuery }),
    ]);
    const usedCallbacks = new Set<string>();
    for (const [, options] of clientFns) {
      for (const callbackName of options.callbacks) {
        if (callbackName === 'none') {
          continue;
        }
        if (
          ALL_KNOWN_CALLBACK_NAMES.has(callbackName) &&
          !availableCallbackSet.has(callbackName)
        ) {
          throw new CommanderError(
            1,
            'ERR_UNSUPPORTED_CALLBACK',
            `Callback '${callbackName}' in --create-api-client-fn requires @tanstack/react-query >= 5.108.1.`
          );
        }
        usedCallbacks.add(callbackName);
      }
    }

    return usedCallbacks;
  }

  const availableCallbacks = [
    'operationInvokeFn',
    ...getAllAvailableCallbackNames({ imperativeQuery }),
  ];
  const availableCallbackSet = new Set(availableCallbacks);
  const allKnownCallbacks = [...ALL_KNOWN_CALLBACK_NAMES];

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
      if (!ALL_KNOWN_CALLBACK_NAMES.has(pattern)) {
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
          `Callback '${pattern}' in --filter-callbacks requires @tanstack/react-query >= 5.108.1.`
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
              `Pattern '${rawPattern}' in --filter-callbacks only matches callbacks requiring @tanstack/react-query >= 5.108.1.`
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

function getExplicitClientCallbacks(callbacks: string[]): string[] | undefined {
  if (callbacks.includes('all')) {
    return undefined;
  }

  return callbacks.filter((callbackName) => callbackName !== 'none');
}

function validateGlobalClientCallbacksConflict(
  includedCallbacks: ReadonlySet<string> | undefined,
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>
): void {
  if (!includedCallbacks) return;

  for (const [functionName, clientOptions] of clientFns) {
    const explicitCallbacks = getExplicitClientCallbacks(
      clientOptions.callbacks
    );
    if (!explicitCallbacks) {
      continue;
    }

    const excludedCallback = explicitCallbacks.find(
      (callbackName) => !includedCallbacks.has(callbackName)
    );

    if (excludedCallback) {
      throw new CommanderError(
        1,
        'ERR_FILTERED_OUT_CALLBACK',
        `Callback '${excludedCallback}' in --create-api-client-fn '${functionName}' is excluded by --filter-callbacks. Include '${excludedCallback}' in --filter-callbacks or remove it from --create-api-client-fn '${functionName}'.`
      );
    }
  }
}

function validatePerOperationClientCallbacksConflict({
  operations,
  resolver,
  possibleSets,
  clientFns,
  imperativeQuery,
  queryableWriteOperations,
}: {
  operations: ServiceOperation[] | undefined;
  resolver: CallbackFilterResolver;
  possibleSets: Array<ReadonlySet<string> | undefined>;
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>;
  imperativeQuery: boolean;
  queryableWriteOperations: boolean;
}): void {
  const queryCallbackSet = new Set(
    getAvailableQueryCallbackNames({ imperativeQuery })
  );
  const mutationCallbackSet = new Set(getAvailableMutationCallbackNames());

  for (const [functionName, clientOptions] of clientFns) {
    const explicitCallbacks = getExplicitClientCallbacks(
      clientOptions.callbacks
    );
    if (!explicitCallbacks) {
      continue;
    }

    for (const callbackName of explicitCallbacks) {
      if (operations && operations.length > 0) {
        const compatibleOperations = operations.filter((operation) =>
          isCallbackSupportedByOperation(
            operation,
            callbackName,
            queryCallbackSet,
            mutationCallbackSet,
            queryableWriteOperations
          )
        );

        if (compatibleOperations.length > 0) {
          const isAvailableOnAnyCompatibleOperation = compatibleOperations.some(
            (operation) => {
              const set = resolver(operation);
              return set === undefined || set.has(callbackName);
            }
          );

          if (!isAvailableOnAnyCompatibleOperation) {
            throw new CommanderError(
              1,
              'ERR_FILTERED_OUT_CALLBACK',
              `Callback '${callbackName}' in --create-api-client-fn '${functionName}' is excluded by --filter-callbacks for all operations. Include '${callbackName}' in --filter-callbacks or remove it from --create-api-client-fn '${functionName}'.`
            );
          }

          continue;
        }
      }

      const isAllowedByAnyRule = possibleSets.some(
        (set) => set === undefined || set.has(callbackName)
      );

      if (!isAllowedByAnyRule) {
        throw new CommanderError(
          1,
          'ERR_FILTERED_OUT_CALLBACK',
          `Callback '${callbackName}' in --create-api-client-fn '${functionName}' is excluded by --filter-callbacks for all operations. Include '${callbackName}' in --filter-callbacks or remove it from --create-api-client-fn '${functionName}'.`
        );
      }
    }
  }
}

function isCallbackSupportedByOperation(
  operation: ServiceOperation,
  callbackName: string,
  queryCallbackSet: ReadonlySet<string>,
  mutationCallbackSet: ReadonlySet<string>,
  queryableWriteOperations: boolean
): boolean {
  if (callbackName === 'operationInvokeFn') {
    return true;
  }

  if (isReadOnlyOperation(operation)) {
    return queryCallbackSet.has(callbackName);
  }

  if (queryableWriteOperations) {
    return (
      queryCallbackSet.has(callbackName) ||
      mutationCallbackSet.has(callbackName)
    );
  }

  return mutationCallbackSet.has(callbackName);
}
