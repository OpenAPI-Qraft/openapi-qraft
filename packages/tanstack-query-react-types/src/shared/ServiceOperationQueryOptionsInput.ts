import type {
  DefaultError,
  InitialDataFunction,
  NonUndefinedGuard,
  QueryFunction,
  SkipToken,
  UseQueryOptions,
} from '@tanstack/react-query';
import type { RequestFn } from './RequestFn.js';
import type { ServiceOperationTaggedQueryKey } from './ServiceOperationKey.js';

interface QueryOptionsBaseInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
> extends Omit<
  UseQueryOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationTaggedQueryKey<TSchema, TParams, TQueryFnData, TError>
  >,
  'queryKey' | 'queryFn' | 'initialData'
> {}

interface QueryOptionsWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
> {
  queryFn: QueryFunction<
    TQueryFnData,
    ServiceOperationTaggedQueryKey<TSchema, TParams, TQueryFnData, TError>
  >;
  requestFn?: never;
  baseUrl?: never;
}

interface QueryOptionsWithQueryFnOrSkipToken<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
> {
  queryFn?:
    | QueryFunction<
        TQueryFnData,
        ServiceOperationTaggedQueryKey<TSchema, TParams, TQueryFnData, TError>
      >
    | SkipToken
    | undefined;
  requestFn?: never;
  baseUrl?: never;
}

interface QueryOptionsWithRequestFn<TQueryFnData, TError> {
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

interface QueryOptionsDefinedBase<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
> extends QueryOptionsBaseInput<TSchema, TQueryFnData, TParams, TError, TData> {
  initialData:
    | NonUndefinedGuard<TQueryFnData>
    | (() => NonUndefinedGuard<TQueryFnData>);
}

interface QueryOptionsDefinedWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
>
  extends
    QueryOptionsDefinedBase<TSchema, TQueryFnData, TParams, TError, TData>,
    QueryOptionsWithQueryFn<TSchema, TQueryFnData, TParams, TError> {}

interface QueryOptionsDefinedWithRequestFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
>
  extends
    QueryOptionsDefinedBase<TSchema, TQueryFnData, TParams, TError, TData>,
    QueryOptionsWithRequestFn<TQueryFnData, TError> {}

export type ServiceOperationQueryOptionsDefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> =
  | QueryOptionsDefinedWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >
  | QueryOptionsDefinedWithRequestFn<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >;

interface QueryOptionsUnusedSkipTokenBase<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
> extends QueryOptionsBaseInput<TSchema, TQueryFnData, TParams, TError, TData> {
  initialData?: TQueryFnData | InitialDataFunction<TQueryFnData> | undefined;
}

interface QueryOptionsUnusedSkipTokenWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
>
  extends
    QueryOptionsUnusedSkipTokenBase<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >,
    QueryOptionsWithQueryFn<TSchema, TQueryFnData, TParams, TError> {}

interface QueryOptionsUnusedSkipTokenWithRequestFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
>
  extends
    QueryOptionsUnusedSkipTokenBase<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >,
    QueryOptionsWithRequestFn<TQueryFnData, TError> {}

export type ServiceOperationQueryOptionsUnusedSkipTokenInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> =
  | QueryOptionsUnusedSkipTokenWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >
  | QueryOptionsUnusedSkipTokenWithRequestFn<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >;

interface QueryOptionsUndefinedBase<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
> extends QueryOptionsBaseInput<TSchema, TQueryFnData, TParams, TError, TData> {
  initialData?:
    | undefined
    | InitialDataFunction<NonUndefinedGuard<TQueryFnData>>
    | NonUndefinedGuard<TQueryFnData>;
}

interface QueryOptionsUndefinedWithQueryFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
>
  extends
    QueryOptionsUndefinedBase<TSchema, TQueryFnData, TParams, TError, TData>,
    QueryOptionsWithQueryFnOrSkipToken<
      TSchema,
      TQueryFnData,
      TParams,
      TError
    > {}

interface QueryOptionsUndefinedWithRequestFn<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError,
  TData,
>
  extends
    QueryOptionsUndefinedBase<TSchema, TQueryFnData, TParams, TError, TData>,
    QueryOptionsWithRequestFn<TQueryFnData, TError> {}

export type ServiceOperationQueryOptionsUndefinedInput<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> =
  | QueryOptionsUndefinedWithQueryFn<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >
  | QueryOptionsUndefinedWithRequestFn<
      TSchema,
      TQueryFnData,
      TParams,
      TError,
      TData
    >;
