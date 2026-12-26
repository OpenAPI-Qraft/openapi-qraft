import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { isReadOnlyOperation } from '@openapi-qraft/plugin/lib/isReadOnlyOperation';
import {
  getAvailableMutationCallbackNameSet,
  getAvailableQueryCallbackNameSet,
  getOperationCallbackNames,
  OPERATION_INVOKE_CALLBACK_NAME,
} from '../ts-factory/getCallbackNames.js';

export type CallbackFilterResolver = (
  operation: ServiceOperation
) => ReadonlySet<string> | undefined;

export type OperationCallbackKind =
  | 'read-only'
  | 'queryable-write'
  | 'mutation';

export type OperationCallbackSets = {
  readonly query: ReadonlySet<string>;
  readonly mutation: ReadonlySet<string>;
};

const OPERATION_INVOKE_CALLBACK_SET: ReadonlySet<string> = new Set([
  OPERATION_INVOKE_CALLBACK_NAME,
]);

/**
 * Classifies an OpenAPI operation into its callback generation mode.
 *
 * @returns `'read-only'` for read-only operations, `'queryable-write'` for write operations when `queryableWriteOperations` is enabled, or `'mutation'` otherwise.
 */
export function getOperationCallbackKind(
  operation: ServiceOperation,
  queryableWriteOperations: boolean
): OperationCallbackKind {
  if (isReadOnlyOperation(operation)) {
    return 'read-only';
  }

  return queryableWriteOperations ? 'queryable-write' : 'mutation';
}

/**
 * Creates the query and mutation callback name sets available for the given `imperativeQuery` capability.
 *
 * @returns Object containing readonly sets of available query and mutation callback names.
 */
export function createOperationCallbackSets(
  imperativeQuery: boolean
): OperationCallbackSets {
  return {
    query: getAvailableQueryCallbackNameSet({ imperativeQuery }),
    mutation: getAvailableMutationCallbackNameSet(),
  };
}

/**
 * Returns the callback name sets supported by a single OpenAPI operation.
 *
 * @returns Readonly array of callback name sets supported by the operation.
 */
export function getOperationSupportedCallbackSets(
  operation: ServiceOperation,
  callbackSets: OperationCallbackSets,
  queryableWriteOperations: boolean
): readonly ReadonlySet<string>[] {
  switch (getOperationCallbackKind(operation, queryableWriteOperations)) {
    case 'read-only':
      return [OPERATION_INVOKE_CALLBACK_SET, callbackSets.query];
    case 'queryable-write':
      return [
        OPERATION_INVOKE_CALLBACK_SET,
        callbackSets.query,
        callbackSets.mutation,
      ];
    case 'mutation':
      return [OPERATION_INVOKE_CALLBACK_SET, callbackSets.mutation];
  }
}

/**
 * Checks whether a specific callback name is supported by the given OpenAPI operation.
 *
 * @returns `true` if the operation supports `callbackName`, `false` otherwise.
 */
export function isCallbackSupportedByOperation(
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
