import type {
  OperationError,
  ServiceOperationInfiniteQueryFilterInput,
  ServiceOperationQueryFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationInfiniteQueryFilter<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  infiniteQueryFilter(
    filters?: ServiceOperationInfiniteQueryFilterInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      OperationError<TError>
    >
  ): ServiceOperationQueryFilterResult<TSchema, true, TQueryParams>;
}
