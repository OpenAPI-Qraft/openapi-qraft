import type {
  AreAllOptional,
  OperationError,
  ServiceOperationEnsureQueryDataOptions,
  ServiceOperationFetchQueryOptions,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationFetchQuery<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  fetchQuery(
    options: AreAllOptional<TQueryParams> extends true
      ? ServiceOperationFetchQueryOptions<
          TSchema,
          TOperationQueryFnData,
          TQueryParams,
          OperationError<TError>
        > | void
      : ServiceOperationFetchQueryOptions<
          TSchema,
          TOperationQueryFnData,
          TQueryParams,
          OperationError<TError>
        >
  ): Promise<TOperationQueryFnData>;

  prefetchQuery(
    options: AreAllOptional<TQueryParams> extends true
      ? ServiceOperationFetchQueryOptions<
          TSchema,
          TOperationQueryFnData,
          TQueryParams,
          OperationError<TError>
        > | void
      : ServiceOperationFetchQueryOptions<
          TSchema,
          TOperationQueryFnData,
          TQueryParams,
          OperationError<TError>
        >
  ): Promise<void>;

  ensureQueryData(
    options: AreAllOptional<TQueryParams> extends true
      ? ServiceOperationEnsureQueryDataOptions<
          TSchema,
          TOperationQueryFnData,
          TQueryParams,
          OperationError<TError>
        > | void
      : ServiceOperationEnsureQueryDataOptions<
          TSchema,
          TOperationQueryFnData,
          TQueryParams,
          OperationError<TError>
        >
  ): Promise<TOperationQueryFnData>;
}
