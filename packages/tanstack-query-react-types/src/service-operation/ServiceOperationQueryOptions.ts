import type {
  AreAllOptional,
  DeepReadonly,
  OperationError,
  ServiceOperationQueryKey,
  ServiceOperationQueryOptionsDefinedInput,
  ServiceOperationQueryOptionsUndefinedInput,
  ServiceOperationQueryOptionsUnusedSkipTokenInput,
  ServiceOperationTaggedQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefinedInitialDataOptions,
  SkipToken,
  UndefinedInitialDataOptions,
  UnusedSkipTokenOptions,
} from '@tanstack/react-query';

export interface ServiceOperationQueryOptions<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  queryOptions<TData = TOperationQueryFnData>(
    parameters:
      | ServiceOperationQueryKey<TSchema, TQueryParams>
      | (AreAllOptional<TQueryParams> extends true
          ? DeepReadonly<TQueryParams> | void
          : DeepReadonly<TQueryParams>),
    options: ServiceOperationQueryOptionsDefinedInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      OperationError<TError>,
      TData
    >
  ): DefinedInitialDataOptions<
    TOperationQueryFnData,
    OperationError<TError>,
    TData,
    ServiceOperationQueryKey<TSchema, TQueryParams>
  > & {
    queryKey: ServiceOperationTaggedQueryKey<
      TSchema,
      TQueryParams,
      TOperationQueryFnData,
      OperationError<TError>
    >;
  };

  queryOptions<TData = TOperationQueryFnData>(
    parameters:
      | ServiceOperationQueryKey<TSchema, TQueryParams>
      | (AreAllOptional<TQueryParams> extends true
          ? DeepReadonly<TQueryParams> | void
          : DeepReadonly<TQueryParams>),
    options?: ServiceOperationQueryOptionsUnusedSkipTokenInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      OperationError<TError>,
      TData
    >
  ): UnusedSkipTokenOptions<
    TOperationQueryFnData,
    OperationError<TError>,
    TData,
    ServiceOperationQueryKey<TSchema, TQueryParams>
  > & {
    queryKey: ServiceOperationTaggedQueryKey<
      TSchema,
      TQueryParams,
      TOperationQueryFnData,
      OperationError<TError>
    >;
  };

  queryOptions<TData = TOperationQueryFnData>(
    parameters:
      | SkipToken
      | ServiceOperationQueryKey<TSchema, TQueryParams>
      | (AreAllOptional<TQueryParams> extends true
          ? DeepReadonly<TQueryParams> | void
          : DeepReadonly<TQueryParams>),
    options?: ServiceOperationQueryOptionsUndefinedInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      OperationError<TError>,
      TData
    >
  ): UndefinedInitialDataOptions<
    TOperationQueryFnData,
    OperationError<TError>,
    TData,
    ServiceOperationQueryKey<TSchema, TQueryParams>
  > & {
    queryKey: ServiceOperationTaggedQueryKey<
      TSchema,
      TQueryParams,
      TOperationQueryFnData,
      OperationError<TError>
    >;
  };
}
