import type {
  DefaultError,
  InfiniteData,
  InitialDataFunction,
  NonUndefinedGuard,
  QueryFunction,
  SkipToken,
  UseInfiniteQueryOptions,
} from '@tanstack/react-query';
import type { DeepReadonly } from './DeepReadonly.js';
import type { OperationInfiniteData } from './OperationInfiniteData.js';
import type { PartialParameters } from './PartialParameters.js';
import type { RequestFn } from './RequestFn.js';
import type { ServiceOperationInitialPageParamOptions } from './ServiceOperationInitialPageParamOptions.js';
import type { ServiceOperationTaggedInfiniteQueryKey } from './ServiceOperationKey.js';

interface InfiniteQueryOptionsBaseInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
> extends Omit<
  UseInfiniteQueryOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TParams,
      TQueryFnData,
      TError
    >,
    PartialParameters<DeepReadonly<TPageParam>>
  >,
  'queryKey' | 'queryFn' | 'initialData' | 'initialPageParam'
> {}

interface InfiniteQueryOptionsWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
> {
  queryFn: QueryFunction<
    TQueryFnData,
    ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TParams,
      TQueryFnData,
      TError
    >,
    PartialParameters<DeepReadonly<TPageParam>>
  >;
  requestFn?: never;
  baseUrl?: never;
}

interface InfiniteQueryOptionsWithQueryFnOrSkipToken<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
> {
  queryFn?:
    | QueryFunction<
        TQueryFnData,
        ServiceOperationTaggedInfiniteQueryKey<
          TSchema,
          TParams,
          TQueryFnData,
          TError
        >,
        PartialParameters<DeepReadonly<TPageParam>>
      >
    | SkipToken
    | undefined;
  requestFn?: never;
  baseUrl?: never;
}

interface InfiniteQueryOptionsWithRequestFn<TQueryFnData, TError> {
  /**
   * Custom request function to use for the query
   */
  requestFn?: RequestFn<TQueryFnData, TError> | undefined;
  /**
   * Base URL to use for the request (used in the `queryFn`)
   * @example 'https://api.example.com'
   */
  baseUrl?: string | undefined;
  queryFn?: undefined; // Workaround to fix union type error
}

interface InfiniteQueryOptionsDefinedBase<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
> extends InfiniteQueryOptionsBaseInput<
  TSchema,
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData
> {
  initialData:
    | NonUndefinedGuard<
        InfiniteData<TQueryFnData, PartialParameters<DeepReadonly<TPageParam>>>
      >
    | (() => NonUndefinedGuard<
        InfiniteData<TQueryFnData, PartialParameters<DeepReadonly<TPageParam>>>
      >);
}

interface InfiniteQueryOptionsDefinedWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
>
  extends
    InfiniteQueryOptionsDefinedBase<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >,
    InfiniteQueryOptionsWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError
    > {}

interface InfiniteQueryOptionsDefinedWithRequestFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
>
  extends
    InfiniteQueryOptionsDefinedBase<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >,
    InfiniteQueryOptionsWithRequestFn<TQueryFnData, TError> {}

export type ServiceOperationInfiniteQueryOptionsDefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = (
  | InfiniteQueryOptionsDefinedWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >
  | InfiniteQueryOptionsDefinedWithRequestFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >
) &
  ServiceOperationInitialPageParamOptions<TParams, TPageParam>;

interface InfiniteQueryOptionsUnusedSkipTokenBase<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
> extends InfiniteQueryOptionsBaseInput<
  TSchema,
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData
> {
  initialData?:
    | InfiniteData<TQueryFnData, PartialParameters<DeepReadonly<TPageParam>>>
    | InitialDataFunction<
        InfiniteData<TQueryFnData, PartialParameters<DeepReadonly<TPageParam>>>
      >
    | undefined;
}

interface InfiniteQueryOptionsUnusedSkipTokenWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
>
  extends
    InfiniteQueryOptionsUnusedSkipTokenBase<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >,
    InfiniteQueryOptionsWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError
    > {}

interface InfiniteQueryOptionsUnusedSkipTokenWithRequestFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
>
  extends
    InfiniteQueryOptionsUnusedSkipTokenBase<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >,
    InfiniteQueryOptionsWithRequestFn<TQueryFnData, TError> {}

export type ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = (
  | InfiniteQueryOptionsUnusedSkipTokenWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >
  | InfiniteQueryOptionsUnusedSkipTokenWithRequestFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >
) &
  ServiceOperationInitialPageParamOptions<TParams, TPageParam>;

interface InfiniteQueryOptionsUndefinedBase<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
> extends InfiniteQueryOptionsBaseInput<
  TSchema,
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData
> {
  initialData?:
    | undefined
    | NonUndefinedGuard<
        InfiniteData<TQueryFnData, PartialParameters<DeepReadonly<TPageParam>>>
      >
    | InitialDataFunction<
        NonUndefinedGuard<
          InfiniteData<
            TQueryFnData,
            PartialParameters<DeepReadonly<TPageParam>>
          >
        >
      >;
}

interface InfiniteQueryOptionsUndefinedWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
>
  extends
    InfiniteQueryOptionsUndefinedBase<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >,
    InfiniteQueryOptionsWithQueryFnOrSkipToken<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError
    > {}

interface InfiniteQueryOptionsUndefinedWithRequestFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
  TData,
>
  extends
    InfiniteQueryOptionsUndefinedBase<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >,
    InfiniteQueryOptionsWithRequestFn<TQueryFnData, TError> {}

export type ServiceOperationInfiniteQueryOptionsUndefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = (
  | InfiniteQueryOptionsUndefinedWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >
  | InfiniteQueryOptionsUndefinedWithRequestFn<
      TSchema,
      TQueryFnData,
      TParams,
      TPageParam,
      TError,
      TData
    >
) &
  ServiceOperationInitialPageParamOptions<TParams, TPageParam>;
