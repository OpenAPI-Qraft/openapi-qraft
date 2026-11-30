import type {
  DefaultError,
  DefinedInitialDataOptions,
  QueryFunction,
  UndefinedInitialDataOptions,
  UnusedSkipTokenOptions,
} from '@tanstack/react-query';
import type { RequestFn } from './RequestFn.js';
import type { ServiceOperationQueryKey } from './ServiceOperationKey.js';

type QueryOptionsRequestOverride<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
> =
  | {
      queryFn: QueryFunction<
        TQueryFnData,
        ServiceOperationQueryKey<TSchema, TParams>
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

export type ServiceOperationQueryOptionsDefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> = Omit<
  DefinedInitialDataOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationQueryKey<TSchema, TParams>
  >,
  'queryKey' | 'queryFn'
> &
  QueryOptionsRequestOverride<TSchema, TQueryFnData, TParams, TError>;

export type ServiceOperationQueryOptionsUnusedSkipTokenInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> = Omit<
  UnusedSkipTokenOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationQueryKey<TSchema, TParams>
  >,
  'queryKey' | 'queryFn'
> &
  QueryOptionsRequestOverride<TSchema, TQueryFnData, TParams, TError>;

export type ServiceOperationQueryOptionsUndefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> = Omit<
  UndefinedInitialDataOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationQueryKey<TSchema, TParams>
  >,
  'queryKey' | 'queryFn'
> &
  QueryOptionsRequestOverride<TSchema, TQueryFnData, TParams, TError>;
