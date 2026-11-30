import type {
  OperationError,
  OperationInfiniteData,
  QueryFiltersByParameters,
  QueryFiltersByQueryKey,
  ServiceOperationTaggedInfiniteQueryKey,
  ServiceOperationTaggedQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationGetQueriesData<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  getQueriesData<TInfinite extends boolean = false>(
    filters?:
      | QueryFiltersByParameters<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          TError
        >
      | QueryFiltersByQueryKey<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          TError
        >
  ): TInfinite extends true
    ? Array<
        [
          queryKey: ServiceOperationTaggedInfiniteQueryKey<
            TSchema,
            TQueryParams,
            TOperationQueryFnData,
            OperationError<TError>
          >,
          data:
            | NoInfer<
                OperationInfiniteData<TOperationQueryFnData, TQueryParams>
              >
            | undefined,
        ]
      >
    : Array<
        [
          queryKey: ServiceOperationTaggedQueryKey<
            TSchema,
            TQueryParams,
            TOperationQueryFnData,
            OperationError<TError>
          >,
          data: TOperationQueryFnData | undefined,
        ]
      >;
}
