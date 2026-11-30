import type {
  DefaultError,
  Query,
  InvalidateQueryFilters as TanStackInvalidateQueryFilters,
  QueryFilters as TanStackQueryFilters,
} from '@tanstack/react-query';
import type { DeepReadonly } from './DeepReadonly.js';
import type { OperationInfiniteData } from './OperationInfiniteData.js';
import type { PartialParameters } from './PartialParameters.js';
import type {
  ServiceOperationBaseQueryKey,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from './ServiceOperationKey.js';

export type QueryTypeFilter = 'all' | 'active' | 'inactive';

interface QueryFiltersBase<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends Omit<TanStackQueryFilters, 'queryKey' | 'exact' | 'predicate'> {
  /**
   * Include queries matching this predicate function
   */
  predicate?: TInfinite extends true
    ? QueryFilterInfinitePredicate<TSchema, TData, TParams, TError>
    : TInfinite extends false
      ? QueryFilterRegularPredicate<TSchema, TData, TParams, TError>
      : (query: string) => boolean;
}

interface QueryFiltersByQueryKeyBase<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError> {
  infinite?: never;
  parameters?: never;
}

interface QueryFiltersByExactQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends QueryFiltersByQueryKeyBase<
  TSchema,
  TData,
  TInfinite,
  TParams,
  TError
> {
  /**
   * Include queries matching this query key
   */
  queryKey: ServiceOperationBaseQueryKey<TSchema, TInfinite, TParams>;

  /**
   * Match query key exactly
   */
  exact: true;
}

interface QueryFiltersWeakExactQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends QueryFiltersByQueryKeyBase<
  TSchema,
  TData,
  TInfinite,
  TParams,
  TError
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
}

export type QueryFiltersByQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | QueryFiltersByExactQueryKey<TSchema, TData, TInfinite, TParams, TError>
  | QueryFiltersWeakExactQueryKey<TSchema, TData, TInfinite, TParams, TError>;

interface QueryFiltersByParametersBase<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError> {
  /**
   * Is the query infinite
   */
  infinite?: TInfinite;

  queryKey?: never;
}

interface QueryFiltersByExactParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends QueryFiltersByParametersBase<
  TSchema,
  TData,
  TInfinite,
  TParams,
  TError
> {
  /**
   * Match query key exactly
   */
  exact: true;

  /**
   * Include queries matching parameters
   */
  parameters: DeepReadonly<TParams>;
}

interface QueryFiltersByWeakParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> extends QueryFiltersByParametersBase<
  TSchema,
  TData,
  TInfinite,
  TParams,
  TError
> {
  /**
   * Match query key exactly
   */
  exact?: false;

  /**
   * Include queries matching parameters
   */
  parameters?: PartialParameters<DeepReadonly<TParams>>;
}

export type QueryFiltersByParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | QueryFiltersByExactParameters<TSchema, TData, TInfinite, TParams, TError>
  | QueryFiltersByWeakParameters<TSchema, TData, TInfinite, TParams, TError>;

export type IsFetchingQueryFilters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | Omit<
      QueryFiltersByExactParameters<TSchema, TData, TInfinite, TParams, TError>,
      'fetchStatus'
    >
  | Omit<
      QueryFiltersByWeakParameters<TSchema, TData, TInfinite, TParams, TError>,
      'fetchStatus'
    >
  | Omit<
      QueryFiltersByExactQueryKey<TSchema, TData, TInfinite, TParams, TError>,
      'fetchStatus'
    >
  | Omit<
      QueryFiltersWeakExactQueryKey<TSchema, TData, TInfinite, TParams, TError>,
      'fetchStatus'
    >;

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

type ServiceOperationQueryFilterInput<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> = (
  | Omit<
      QueryFiltersByExactParameters<TSchema, TData, TInfinite, TParams, TError>,
      'infinite'
    >
  | Omit<
      QueryFiltersByWeakParameters<TSchema, TData, TInfinite, TParams, TError>,
      'infinite'
    >
  | Omit<
      QueryFiltersByExactQueryKey<TSchema, TData, TInfinite, TParams, TError>,
      'infinite'
    >
  | Omit<
      QueryFiltersWeakExactQueryKey<TSchema, TData, TInfinite, TParams, TError>,
      'infinite'
    >
) &
  Pick<TanStackInvalidateQueryFilters, 'refetchType'>;

export type ServiceOperationRegularQueryFilterInput<
  TSchema extends { url: string; method: string },
  TData,
  TParams = {},
  TError = DefaultError,
> = ServiceOperationQueryFilterInput<TSchema, TData, false, TParams, TError>;

export type ServiceOperationInfiniteQueryFilterInput<
  TSchema extends { url: string; method: string },
  TData,
  TParams = {},
  TError = DefaultError,
> = ServiceOperationQueryFilterInput<TSchema, TData, true, TParams, TError>;

export type ServiceOperationQueryFilterResult<
  TSchema extends { url: string; method: string },
  TInfinite extends boolean,
  TParams = {},
> = Omit<TanStackInvalidateQueryFilters, 'queryKey'> & {
  queryKey: ServiceOperationBaseQueryKey<
    TSchema,
    TInfinite,
    PartialParameters<TParams>
  >;
};
