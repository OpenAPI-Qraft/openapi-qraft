import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { createServicePathMatch } from '@openapi-qraft/plugin/lib/createServicePathMatch';
import { parseOperationGlobs } from '@openapi-qraft/plugin/lib/parseOperationGlobs';
import { splitCommaSeparatedGlobs } from '@openapi-qraft/plugin/lib/splitCommaSeparatedGlobs';
import { CommanderError } from 'commander';
import { getAllAvailableCallbackNames } from '../ts-factory/getCallbackNames.js';

export type CallbackFilterResolver = (
  operation: ServiceOperation
) => ReadonlySet<string> | undefined;

export type ResolveFilteredCallbacksOptions = {
  filterCallbacks: string | string[] | undefined;
  imperativeQuery: boolean;
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>;
  operations?: ServiceOperation[];
};

type OperationCallbackRule = {
  methods: string[] | undefined;
  isPathMatch: (path: string) => boolean;
  includedCallbacks: ReadonlySet<string> | undefined;
};

const GLOB_CHAR_REGEX = /[*?[\]{}]/;

/**
 * Parses `--filter-callbacks` CLI arguments, merging consecutive `<operationPattern>`
 * and `<callbacks>` tokens produced by `parseConfigToArgs` from YAML mappings.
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
    isOperationPatternToken(previousValue) &&
    !previousValue.includes(':') &&
    !value.includes(':')
  ) {
    return previous.slice(0, -1).concat(`${previousValue}:${value}`);
  }

  return previous.concat(value);
}

/**
 * Creates a per-operation callback filter resolver from `--filter-callbacks` patterns.
 * Returns `undefined` when all callbacks should be generated for every operation.
 *
 * Supports both global callback patterns (e.g. `all`, `none`, `used`, `queryOptions,useQuery`, `*,!use*`)
 * and per-operation rules (e.g. `"/files/**:queryOptions,infiniteQueryOptions"`, `"post /**:mutationOptions"`).
 *
 * @throws {CommanderError} When `--filter-callbacks` contains invalid combinations,
 * unknown callback names, unsupported callbacks for the target TanStack Query version,
 * or excludes a callback explicitly requested in `--create-api-client-fn` across all operations.
 */
export function resolveFilteredCallbacks({
  filterCallbacks,
  imperativeQuery,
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
      const colonIndex = entry.indexOf(':');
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
          `Invalid operation callback filter '${entry}'. Expected '<operationPattern>:<callbacks>'.`
        );
      }

      const { pathGlobs, methods } = parseOperationGlobs(operationPattern);
      const pathGlobsArray = splitCommaSeparatedGlobs(pathGlobs);
      if (pathGlobsArray.length === 0) {
        throw new CommanderError(
          1,
          'ERR_INVALID_FILTER_CALLBACKS',
          `Invalid operation path pattern in '${entry}'.`
        );
      }

      return {
        methods,
        isPathMatch: createServicePathMatch(pathGlobsArray),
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

  if (operations && operations.length > 0) {
    validatePerOperationClientCallbacksConflict(
      operations,
      resolver,
      clientFns
    );
  }

  return resolver;
}

function isOperationPatternToken(token: string): boolean {
  return token.includes('/');
}

function isOperationCallbackRuleEntry(entry: string): boolean {
  const colonIndex = entry.indexOf(':');
  if (colonIndex !== -1) {
    return isOperationPatternToken(entry.slice(0, colonIndex));
  }
  return isOperationPatternToken(entry);
}

function normalizeRawEntries(
  filterCallbacks: string | string[] | undefined
): string[] {
  if (!filterCallbacks) return [];
  const entries = Array.isArray(filterCallbacks)
    ? filterCallbacks
    : [filterCallbacks];

  return entries.map((entry) => entry.trim()).filter(Boolean);
}

function resolveCallbackPatterns(
  rawPatterns: string[],
  imperativeQuery: boolean,
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>
): ReadonlySet<string> | undefined {
  const patterns = splitCommaSeparatedGlobs(rawPatterns);

  if (
    patterns.length === 0 ||
    (patterns.length === 1 && patterns[0] === 'all')
  ) {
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
        if (callbackName !== 'none') {
          usedCallbacks.add(callbackName);
        }
      }
    }

    return usedCallbacks;
  }

  const availableCallbacks = [
    'operationInvokeFn',
    ...getAllAvailableCallbackNames({ imperativeQuery }),
  ];
  const availableCallbackSet = new Set(availableCallbacks);
  const allKnownCallbackSet = new Set([
    'operationInvokeFn',
    ...getAllAvailableCallbackNames({ imperativeQuery: true }),
  ]);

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
          `Callback '${pattern}' in --filter-callbacks requires @tanstack/react-query >= 5.108.1.`
        );
      }
    } else if (!isNegated) {
      const isPatternMatch = createServicePathMatch([pattern]);
      const hasMatch = availableCallbacks.some((name) => isPatternMatch(name));
      if (!hasMatch) {
        throw new CommanderError(
          1,
          'ERR_UNKNOWN_CALLBACK',
          `Pattern '${rawPattern}' in --filter-callbacks did not match any available callbacks.\n` +
            `Available callbacks: ${availableCallbacks.join(', ')}`
        );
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

function validateGlobalClientCallbacksConflict(
  includedCallbacks: ReadonlySet<string> | undefined,
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>
): void {
  if (!includedCallbacks) return;

  for (const [functionName, clientOptions] of clientFns) {
    if (
      clientOptions.callbacks.includes('all') ||
      clientOptions.callbacks.includes('none')
    ) {
      continue;
    }

    const excludedCallback = clientOptions.callbacks.find(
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

function validatePerOperationClientCallbacksConflict(
  operations: ServiceOperation[],
  resolver: CallbackFilterResolver,
  clientFns: Array<[functionName: string, value: { callbacks: string[] }]>
): void {
  const resolvedSets = operations.map((operation) => resolver(operation));

  for (const [functionName, clientOptions] of clientFns) {
    if (
      clientOptions.callbacks.includes('all') ||
      clientOptions.callbacks.includes('none')
    ) {
      continue;
    }

    for (const callbackName of clientOptions.callbacks) {
      const isAvailableOnAnyOperation = resolvedSets.some(
        (set) => set === undefined || set.has(callbackName)
      );

      if (!isAvailableOnAnyOperation) {
        throw new CommanderError(
          1,
          'ERR_FILTERED_OUT_CALLBACK',
          `Callback '${callbackName}' in --create-api-client-fn '${functionName}' is excluded by --filter-callbacks for all operations. Include '${callbackName}' in --filter-callbacks or remove it from --create-api-client-fn '${functionName}'.`
        );
      }
    }
  }
}
