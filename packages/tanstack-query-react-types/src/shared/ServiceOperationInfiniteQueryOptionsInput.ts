import type {
  DefaultError,
  DefinedInitialDataInfiniteOptions,
  InfiniteQueryPageParamsOptions,
  QueryFunction,
  UndefinedInitialDataInfiniteOptions,
  UnusedSkipTokenInfiniteOptions,
} from '@tanstack/react-query';
import type { DeepReadonly } from './DeepReadonly.js';
import type { OperationInfiniteData } from './OperationInfiniteData.js';
import type { PartialParameters } from './PartialParameters.js';
import type { RequestFn } from './RequestFn.js';
import type { ServiceOperationInfiniteQueryKey } from './ServiceOperationKey.js';

type InfiniteQueryOptionsRequestOverride<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError,
> =
  | {
      queryFn: QueryFunction<
        TQueryFnData,
        ServiceOperationInfiniteQueryKey<TSchema, TParams>,
        PartialParameters<DeepReadonly<TPageParam>>
      >;
      requestFn?: never;
      baseUrl?: never;
    }
  | {
      /**
       * Custom request function to use for the query
       */
      requestFn?: RequestFn<TQueryFnData, TError>;
      /**
       * Base URL to use for the request (used in the `queryFn`)
       * @example 'https://api.example.com'
       */
      baseUrl?: string | undefined;
      queryFn?: never; // Workaround to fix union type error
    };

export type ServiceOperationInfiniteQueryOptionsDefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = Omit<
  DefinedInitialDataInfiniteOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationInfiniteQueryKey<TSchema, TParams>,
    PartialParameters<DeepReadonly<TPageParam>>
  >,
  | 'queryKey'
  | 'queryFn'
  | 'getPreviousPageParam'
  | 'getNextPageParam'
  | 'initialPageParam'
> &
  InfiniteQueryPageParamsOptions<
    TQueryFnData,
    PartialParameters<DeepReadonly<TPageParam>>
  > &
  InfiniteQueryOptionsRequestOverride<
    TSchema,
    TQueryFnData,
    TParams,
    TPageParam,
    TError
  >;

export type ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = Omit<
  UnusedSkipTokenInfiniteOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationInfiniteQueryKey<TSchema, TParams>,
    PartialParameters<DeepReadonly<TPageParam>>
  >,
  | 'queryKey'
  | 'queryFn'
  | 'getPreviousPageParam'
  | 'getNextPageParam'
  | 'initialPageParam'
> &
  InfiniteQueryPageParamsOptions<
    TQueryFnData,
    PartialParameters<DeepReadonly<TPageParam>>
  > &
  InfiniteQueryOptionsRequestOverride<
    TSchema,
    TQueryFnData,
    TParams,
    TPageParam,
    TError
  >;

export type ServiceOperationInfiniteQueryOptionsUndefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = Omit<
  UndefinedInitialDataInfiniteOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationInfiniteQueryKey<TSchema, TParams>,
    PartialParameters<DeepReadonly<TPageParam>>
  >,
  | 'queryKey'
  | 'queryFn'
  | 'getPreviousPageParam'
  | 'getNextPageParam'
  | 'initialPageParam'
> &
  InfiniteQueryPageParamsOptions<
    TQueryFnData,
    PartialParameters<DeepReadonly<TPageParam>>
  > &
  InfiniteQueryOptionsRequestOverride<
    TSchema,
    TQueryFnData,
    TParams,
    TPageParam,
    TError
  >;
