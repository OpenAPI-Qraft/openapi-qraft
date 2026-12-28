import type { DefaultError } from '@tanstack/react-query';
import type {
  ExactParametersFilterFields,
  ExactQueryKeyFilterFields,
  InfiniteQueryFilterFlag,
  NeverInfiniteQueryFilterFlag,
  QueryFiltersWithRefetchTypeBase,
  WeakParametersFilterFields,
  WeakQueryKeyFilterFields,
} from '../internal/QueryFilterBases.js';

interface InvalidateQueryFiltersByExactParameters<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >,
    ExactParametersFilterFields<TParams>,
    InfiniteQueryFilterFlag<TInfinite> {}

export interface InvalidateQueryFiltersByWeakParameters<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >,
    WeakParametersFilterFields<TParams>,
    InfiniteQueryFilterFlag<TInfinite> {}

interface InvalidateQueryFiltersByExactQueryKey<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >,
    ExactQueryKeyFilterFields<TSchema, TInfinite, TParams>,
    NeverInfiniteQueryFilterFlag {}

interface InvalidateQueryFiltersByWeakQueryKey<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >,
    WeakQueryKeyFilterFields<TSchema, TInfinite, TParams>,
    NeverInfiniteQueryFilterFlag {}

export type InvalidateQueryFilters<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | InvalidateQueryFiltersByExactParameters<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >
  | InvalidateQueryFiltersByWeakParameters<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >
  | InvalidateQueryFiltersByExactQueryKey<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >
  | InvalidateQueryFiltersByWeakQueryKey<
      TSchema,
      TQueryFnData,
      TInfinite,
      TParams,
      TError
    >;
