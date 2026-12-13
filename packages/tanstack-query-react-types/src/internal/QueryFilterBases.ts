import type {
  DefaultError,
  Query,
  InvalidateQueryFilters as TanStackInvalidateQueryFilters,
  QueryFilters as TanStackQueryFilters,
} from '@tanstack/react-query';
import type { DeepReadonly } from '../shared/DeepReadonly.js';
import type { OperationInfiniteData } from '../shared/OperationInfiniteData.js';
import type { PartialParameters } from '../shared/PartialParameters.js';
import type {
  ServiceOperationBaseQueryKey,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '../shared/ServiceOperationKey.js';

interface QueryFilterInfinitePredicate<
  TSchema extends { url: string; method: string },
  TData,
  TParams = {},
  TError = DefaultError,
> {
  /**
   * Include queries matching this predicate function
   */
  (
    query: Query<
      OperationInfiniteData<TData, TParams>,
      TError,
      OperationInfiniteData<TData, TParams>,
      ServiceOperationInfiniteQueryKey<TSchema, TParams>
    >
  ): boolean;
}

interface QueryFilterRegularPredicate<
  TSchema extends { url: string; method: string },
  TData,
  TParams = {},
  TError = DefaultError,
> {
  /**
   * Include queries matching this predicate function
   */
  (
    query: Query<
      TData,
      TError,
      TData,
      ServiceOperationQueryKey<TSchema, TParams>
    >
  ): boolean;
}

export interface QueryFiltersCoreBase<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends Omit<
  TanStackQueryFilters,
  'queryKey' | 'exact' | 'predicate' | 'fetchStatus'
> {
  /**
   * Include queries matching this predicate function
   */
  predicate?: TInfinite extends true
    ? QueryFilterInfinitePredicate<TSchema, TData, TParams, TError>
    : QueryFilterRegularPredicate<TSchema, TData, TParams, TError>;
}

export interface QueryFiltersBase<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersCoreBase<TSchema, TData, TInfinite, TParams, TError>,
    Pick<TanStackQueryFilters, 'fetchStatus'> {}

export interface QueryFiltersWithRefetchTypeBase<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError>,
    Pick<TanStackInvalidateQueryFilters, 'refetchType'> {}

export interface ExactQueryKeyFilterFields<
  TSchema extends { url: string; method: string },
  TInfinite extends boolean,
  TParams = {},
> {
  /**
   * Include queries matching this query key
   */
  queryKey: ServiceOperationBaseQueryKey<TSchema, TInfinite, TParams>;

  /**
   * Match query key exactly
   */
  exact: true;

  parameters?: never;
}

export interface WeakQueryKeyFilterFields<
  TSchema extends { url: string; method: string },
  TInfinite extends boolean,
  TParams = {},
> {
  /**
   * Include queries matching this query key
   */
  queryKey?: ServiceOperationBaseQueryKey<
    TSchema,
    TInfinite,
    PartialParameters<TParams>
  >;

  /**
   * Match query key exactly
   */
  exact?: false;

  parameters?: never;
}

export interface ExactParametersFilterFields<TParams = {}> {
  /**
   * Match query key exactly
   */
  exact: true;

  /**
   * Include queries matching parameters
   */
  parameters: DeepReadonly<TParams>;

  queryKey?: never;
}

export interface WeakParametersFilterFields<TParams = {}> {
  /**
   * Match query key exactly
   */
  exact?: false;

  /**
   * Include queries matching parameters
   */
  parameters?: PartialParameters<DeepReadonly<TParams>>;

  queryKey?: never;
}

export interface InfiniteQueryFilterFlag<TInfinite extends boolean> {
  /**
   * Is the query infinite
   */
  infinite?: TInfinite;
}

export interface NeverInfiniteQueryFilterFlag {
  infinite?: never;
}
