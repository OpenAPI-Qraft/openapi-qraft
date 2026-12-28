import type {
  DefaultError,
  InvalidateQueryFilters as TanStackInvalidateQueryFilters,
} from '@tanstack/react-query';
import type {
  ExactParametersFilterFields,
  ExactQueryKeyFilterFields,
  InfiniteQueryFilterFlag,
  NeverInfiniteQueryFilterFlag,
  QueryFiltersBase,
  QueryFiltersCoreBase,
  QueryFiltersWithRefetchTypeBase,
  WeakParametersFilterFields,
  WeakQueryKeyFilterFields,
} from '../internal/QueryFilterBases.js';
import type { PartialParameters } from './PartialParameters.js';
import type { ServiceOperationBaseQueryKey } from './ServiceOperationKey.js';

export type QueryTypeFilter = 'all' | 'active' | 'inactive';

interface QueryFiltersByExactQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError>,
    ExactQueryKeyFilterFields<TSchema, TInfinite, TParams>,
    NeverInfiniteQueryFilterFlag {}

interface QueryFiltersWeakExactQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError>,
    WeakQueryKeyFilterFields<TSchema, TInfinite, TParams>,
    NeverInfiniteQueryFilterFlag {}

export type QueryFiltersByQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | QueryFiltersByExactQueryKey<TSchema, TData, TInfinite, TParams, TError>
  | QueryFiltersWeakExactQueryKey<TSchema, TData, TInfinite, TParams, TError>;

interface QueryFiltersByExactParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError>,
    ExactParametersFilterFields<TParams>,
    InfiniteQueryFilterFlag<TInfinite> {}

export interface QueryFiltersByWeakParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersBase<TSchema, TData, TInfinite, TParams, TError>,
    WeakParametersFilterFields<TParams>,
    InfiniteQueryFilterFlag<TInfinite> {}

export type QueryFiltersByParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | QueryFiltersByExactParameters<TSchema, TData, TInfinite, TParams, TError>
  | QueryFiltersByWeakParameters<TSchema, TData, TInfinite, TParams, TError>;

interface IsFetchingQueryFiltersByExactParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersCoreBase<TSchema, TData, TInfinite, TParams, TError>,
    ExactParametersFilterFields<TParams>,
    InfiniteQueryFilterFlag<TInfinite> {}

interface IsFetchingQueryFiltersByWeakParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersCoreBase<TSchema, TData, TInfinite, TParams, TError>,
    WeakParametersFilterFields<TParams>,
    InfiniteQueryFilterFlag<TInfinite> {}

interface IsFetchingQueryFiltersByExactQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersCoreBase<TSchema, TData, TInfinite, TParams, TError>,
    ExactQueryKeyFilterFields<TSchema, TInfinite, TParams>,
    NeverInfiniteQueryFilterFlag {}

interface IsFetchingQueryFiltersByWeakQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersCoreBase<TSchema, TData, TInfinite, TParams, TError>,
    WeakQueryKeyFilterFields<TSchema, TInfinite, TParams>,
    NeverInfiniteQueryFilterFlag {}

export type IsFetchingQueryFilters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | IsFetchingQueryFiltersByExactParameters<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >
  | IsFetchingQueryFiltersByWeakParameters<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >
  | IsFetchingQueryFiltersByExactQueryKey<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >
  | IsFetchingQueryFiltersByWeakQueryKey<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >;

interface ServiceOperationQueryFilterByExactParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<TSchema, TData, TInfinite, TParams, TError>,
    ExactParametersFilterFields<TParams> {}

interface ServiceOperationQueryFilterByWeakParameters<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<TSchema, TData, TInfinite, TParams, TError>,
    WeakParametersFilterFields<TParams> {}

interface ServiceOperationQueryFilterByExactQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<TSchema, TData, TInfinite, TParams, TError>,
    ExactQueryKeyFilterFields<TSchema, TInfinite, TParams> {}

interface ServiceOperationQueryFilterByWeakQueryKey<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
>
  extends
    QueryFiltersWithRefetchTypeBase<TSchema, TData, TInfinite, TParams, TError>,
    WeakQueryKeyFilterFields<TSchema, TInfinite, TParams> {}

type ServiceOperationQueryFilterInput<
  TSchema extends { url: string; method: string },
  TData,
  TInfinite extends boolean,
  TParams = {},
  TError = DefaultError,
> =
  | ServiceOperationQueryFilterByExactParameters<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >
  | ServiceOperationQueryFilterByWeakParameters<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >
  | ServiceOperationQueryFilterByExactQueryKey<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >
  | ServiceOperationQueryFilterByWeakQueryKey<
      TSchema,
      TData,
      TInfinite,
      TParams,
      TError
    >;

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

export interface ServiceOperationQueryFilterResult<
  TSchema extends { url: string; method: string },
  TInfinite extends boolean,
  TParams = {},
> extends Omit<TanStackInvalidateQueryFilters, 'queryKey'> {
  queryKey: ServiceOperationBaseQueryKey<
    TSchema,
    TInfinite,
    PartialParameters<TParams>
  >;
}
