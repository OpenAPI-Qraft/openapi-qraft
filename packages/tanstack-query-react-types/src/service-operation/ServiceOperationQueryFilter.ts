import type {
  InvalidateQueryFilters,
  OperationError,
  QueryFiltersByParameters,
  QueryFiltersByQueryKey,
  ServiceOperationQueryFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationQueryFilter<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  queryFilter<TInfinite extends boolean = false>(
    filters?:
      | InvalidateQueryFilters<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          OperationError<TError>
        >
      | QueryFiltersByParameters<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          OperationError<TError>
        >
      | QueryFiltersByQueryKey<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          OperationError<TError>
        >
  ): ServiceOperationQueryFilterResult<TSchema, TInfinite, TQueryParams>;
}
