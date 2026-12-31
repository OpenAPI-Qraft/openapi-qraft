import type ts from 'typescript';
import type { OperationCallbackKind } from '../lib/operationCallbacks.js';
import { createServiceOperationCancelQueriesNodes } from './service-operation.generated/ServiceOperationCancelQueries.js';
import { createServiceOperationFetchInfiniteQueryNodes } from './service-operation.generated/ServiceOperationFetchInfiniteQuery.js';
import { createServiceOperationFetchQueryNodes } from './service-operation.generated/ServiceOperationFetchQuery.js';
import { createServiceOperationGetInfiniteQueryDataNodes } from './service-operation.generated/ServiceOperationGetInfiniteQueryData.js';
import { createServiceOperationGetMutationCacheNodes } from './service-operation.generated/ServiceOperationGetMutationCache.js';
import { createServiceOperationGetQueriesDataNodes } from './service-operation.generated/ServiceOperationGetQueriesData.js';
import { createServiceOperationGetQueryDataNodes } from './service-operation.generated/ServiceOperationGetQueryData.js';
import { createServiceOperationGetQueryStateNodes } from './service-operation.generated/ServiceOperationGetQueryState.js';
import { createServiceOperationImperativeInfiniteQueryNodes } from './service-operation.generated/ServiceOperationImperativeInfiniteQuery.js';
import { createServiceOperationImperativeQueryNodes } from './service-operation.generated/ServiceOperationImperativeQuery.js';
import { createServiceOperationInfiniteQueryFilterNodes } from './service-operation.generated/ServiceOperationInfiniteQueryFilter.js';
import { createServiceOperationInfiniteQueryOptionsNodes } from './service-operation.generated/ServiceOperationInfiniteQueryOptions.js';
import { createServiceOperationInvalidateQueriesNodes } from './service-operation.generated/ServiceOperationInvalidateQueries.js';
import { createServiceOperationIsFetchingQueriesNodes } from './service-operation.generated/ServiceOperationIsFetchingQueries.js';
import { createServiceOperationIsMutatingQueriesNodes } from './service-operation.generated/ServiceOperationIsMutatingQueries.js';
import { createServiceOperationMutationFilterNodes } from './service-operation.generated/ServiceOperationMutationFilter.js';
import { createServiceOperationMutationFnNodes } from './service-operation.generated/ServiceOperationMutationFn.js';
import { createServiceOperationMutationOptionsNodes } from './service-operation.generated/ServiceOperationMutationOptions.js';
import { createServiceOperationQueryableMutationFnNodes } from './service-operation.generated/ServiceOperationQueryableMutationFn.js';
import { createServiceOperationQueryFilterNodes } from './service-operation.generated/ServiceOperationQueryFilter.js';
import { createServiceOperationQueryFnNodes } from './service-operation.generated/ServiceOperationQueryFn.js';
import { createServiceOperationQueryOptionsNodes } from './service-operation.generated/ServiceOperationQueryOptions.js';
import { createServiceOperationRefetchQueriesNodes } from './service-operation.generated/ServiceOperationRefetchQueries.js';
import { createServiceOperationRemoveQueriesNodes } from './service-operation.generated/ServiceOperationRemoveQueries.js';
import { createServiceOperationResetQueriesNodes } from './service-operation.generated/ServiceOperationResetQueries.js';
import { createServiceOperationSetInfiniteQueryDataNodes } from './service-operation.generated/ServiceOperationSetInfiniteQueryData.js';
import { createServiceOperationSetQueriesDataNodes } from './service-operation.generated/ServiceOperationSetQueriesData.js';
import { createServiceOperationSetQueryDataNodes } from './service-operation.generated/ServiceOperationSetQueryData.js';
import { createServiceOperationUseInfiniteQueryNodes } from './service-operation.generated/ServiceOperationUseInfiniteQuery.js';
import { createServiceOperationUseIsFetchingQueriesNodes } from './service-operation.generated/ServiceOperationUseIsFetchingQueries.js';
import { createServiceOperationUseIsMutatingNodes } from './service-operation.generated/ServiceOperationUseIsMutating.js';
import { createServiceOperationUseMutationNodes } from './service-operation.generated/ServiceOperationUseMutation.js';
import { createServiceOperationUseMutationStateNodes } from './service-operation.generated/ServiceOperationUseMutationState.js';
import { createServiceOperationUseQueriesNodes } from './service-operation.generated/ServiceOperationUseQueries.js';
import { createServiceOperationUseQueryNodes } from './service-operation.generated/ServiceOperationUseQuery.js';
import { createServiceOperationUseSuspenseInfiniteQueryNodes } from './service-operation.generated/ServiceOperationUseSuspenseInfiniteQuery.js';
import { createServiceOperationUseSuspenseQueriesNodes } from './service-operation.generated/ServiceOperationUseSuspenseQueries.js';
import { createServiceOperationUseSuspenseQueryNodes } from './service-operation.generated/ServiceOperationUseSuspenseQuery.js';

/**
 * Creates AST nodes for all query operation methods
 */
export const createServicesQueryOperationNodes = ({
  omitOperationQueryFnNodes,
  imperativeQuery = false,
}: {
  omitOperationQueryFnNodes: boolean;
  imperativeQuery?: boolean;
}) => [
  // Core methods
  ...(omitOperationQueryFnNodes ? [] : createServiceOperationQueryFnNodes()),

  // Options & filter factories
  ...createServiceOperationQueryOptionsNodes(),
  ...createServiceOperationInfiniteQueryOptionsNodes(),
  ...createServiceOperationQueryFilterNodes(),
  ...createServiceOperationInfiniteQueryFilterNodes(),

  // React hooks
  ...createServiceOperationUseQueryNodes(),
  ...createServiceOperationUseInfiniteQueryNodes(),
  ...createServiceOperationUseIsFetchingQueriesNodes(),
  ...createServiceOperationUseQueriesNodes(),
  ...createServiceOperationUseSuspenseQueryNodes(),
  ...createServiceOperationUseSuspenseInfiniteQueryNodes(),
  ...createServiceOperationUseSuspenseQueriesNodes(),

  // Query client methods
  ...(imperativeQuery
    ? [
        ...createServiceOperationImperativeQueryNodes(),
        ...createServiceOperationImperativeInfiniteQueryNodes(),
      ]
    : []),
  ...createServiceOperationFetchQueryNodes(),
  ...createServiceOperationFetchInfiniteQueryNodes(),

  // Data access methods
  ...createServiceOperationGetQueryDataNodes(),
  ...createServiceOperationGetInfiniteQueryDataNodes(),
  ...createServiceOperationGetQueriesDataNodes(),
  ...createServiceOperationGetQueryStateNodes(),

  // Data manipulation methods
  ...createServiceOperationSetQueryDataNodes(),
  ...createServiceOperationSetInfiniteQueryDataNodes(),
  ...createServiceOperationSetQueriesDataNodes(),

  // Cache management methods
  ...createServiceOperationInvalidateQueriesNodes(),
  ...createServiceOperationRefetchQueriesNodes(),
  ...createServiceOperationCancelQueriesNodes(),
  ...createServiceOperationRemoveQueriesNodes(),
  ...createServiceOperationResetQueriesNodes(),
  ...createServiceOperationIsFetchingQueriesNodes(),
];

/**
 * Creates AST nodes for all mutation operation methods
 */
export const createServicesMutationOperationNodes = ({
  queryableWriteOperations = false,
}: {
  queryableWriteOperations?: boolean;
} = {}) => [
  // Core methods
  ...(queryableWriteOperations
    ? createServiceOperationQueryableMutationFnNodes()
    : createServiceOperationMutationFnNodes()),

  // Options & filter factories
  ...createServiceOperationMutationOptionsNodes(),
  ...createServiceOperationMutationFilterNodes(),

  // React hooks
  ...createServiceOperationUseMutationNodes(),
  ...createServiceOperationUseIsMutatingNodes(),
  ...createServiceOperationUseMutationStateNodes(),

  // Cache methods
  ...createServiceOperationIsMutatingQueriesNodes(),
  ...createServiceOperationGetMutationCacheNodes(),
];

/**
 * Creates AST nodes for all operation methods matching the given callback kind.
 *
 * @returns Combined AST nodes for the specified operation callback kind.
 */
export function createServicesOperationNodesByKind(
  kind: OperationCallbackKind,
  {
    imperativeQuery = false,
  }: {
    imperativeQuery?: boolean;
  } = {}
): ts.Node[] {
  switch (kind) {
    case 'read-only':
      return createServicesQueryOperationNodes({
        omitOperationQueryFnNodes: false,
        imperativeQuery,
      });
    case 'queryable-write':
      return [
        ...createServicesQueryOperationNodes({
          omitOperationQueryFnNodes: true,
          imperativeQuery,
        }),
        ...createServicesMutationOperationNodes({
          queryableWriteOperations: true,
        }),
      ];
    case 'mutation':
      return createServicesMutationOperationNodes();
  }
}
