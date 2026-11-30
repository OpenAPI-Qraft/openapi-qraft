import type {
  AreAllOptional,
  DeepReadonly,
  OperationError,
  OperationInfiniteData,
  PartialParameters,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationInfiniteQueryOptionsDefinedInput,
  ServiceOperationInfiniteQueryOptionsUndefinedInput,
  ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput,
  ServiceOperationTaggedInfiniteQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefinedInitialDataInfiniteOptions,
  QueryFunction,
  SkipToken,
  UndefinedInitialDataInfiniteOptions,
  UnusedSkipTokenInfiniteOptions,
} from '@tanstack/react-query';

export interface ServiceOperationInfiniteQueryOptions<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  infiniteQueryOptions<
    TPageParam extends TQueryParams = TQueryParams,
    TData = OperationInfiniteData<TOperationQueryFnData, TQueryParams>,
  >(
    parameters:
      | ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>
      | (AreAllOptional<TQueryParams> extends true
          ? DeepReadonly<TQueryParams> | void
          : DeepReadonly<TQueryParams>),
    options: ServiceOperationInfiniteQueryOptionsDefinedInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      NoInfer<TPageParam>,
      OperationError<TError>,
      TData
    >
  ): DefinedInitialDataInfiniteOptions<
    TOperationQueryFnData,
    OperationError<TError>,
    TData,
    ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>,
    PartialParameters<DeepReadonly<NoInfer<TPageParam>>>
  > & {
    queryKey: ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TQueryParams,
      TOperationQueryFnData,
      OperationError<TError>
    >;
    queryFn?: QueryFunction<
      TOperationQueryFnData,
      ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>,
      PartialParameters<DeepReadonly<NoInfer<TPageParam>>>
    >;
  };

  infiniteQueryOptions<
    TPageParam extends TQueryParams = TQueryParams,
    TData = OperationInfiniteData<TOperationQueryFnData, TQueryParams>,
  >(
    parameters:
      | ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>
      | (AreAllOptional<TQueryParams> extends true
          ? DeepReadonly<TQueryParams> | void
          : DeepReadonly<TQueryParams>),
    options: ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      NoInfer<TPageParam>,
      OperationError<TError>,
      TData
    >
  ): UnusedSkipTokenInfiniteOptions<
    TOperationQueryFnData,
    OperationError<TError>,
    TData,
    ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>,
    PartialParameters<DeepReadonly<NoInfer<TPageParam>>>
  > & {
    queryKey: ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TQueryParams,
      TOperationQueryFnData,
      OperationError<TError>
    >;
  };

  infiniteQueryOptions<
    TPageParam extends TQueryParams = TQueryParams,
    TData = OperationInfiniteData<TOperationQueryFnData, TQueryParams>,
  >(
    parameters:
      | SkipToken
      | ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>
      | (AreAllOptional<TQueryParams> extends true
          ? DeepReadonly<TQueryParams> | void
          : DeepReadonly<TQueryParams>),
    options: ServiceOperationInfiniteQueryOptionsUndefinedInput<
      TSchema,
      TOperationQueryFnData,
      TQueryParams,
      NoInfer<TPageParam>,
      OperationError<TError>,
      TData
    >
  ): UndefinedInitialDataInfiniteOptions<
    TOperationQueryFnData,
    OperationError<TError>,
    TData,
    ServiceOperationInfiniteQueryKey<TSchema, TQueryParams>,
    PartialParameters<DeepReadonly<NoInfer<TPageParam>>>
  > & {
    queryKey: ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TQueryParams,
      TOperationQueryFnData,
      OperationError<TError>
    >;
  };
}
