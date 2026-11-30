import type {
  DefaultError,
  Mutation,
  MutationFilters as TanStackMutationFilters,
  UseMutationOptions,
} from '@tanstack/react-query';
import type { AreAllOptional } from './AreAllOptional.js';
import type { DeepReadonly } from './DeepReadonly.js';
import type { PartialParameters } from './PartialParameters.js';
import type { ServiceOperationMutationKey } from './ServiceOperationKey.js';

interface MutationFiltersCoreBase<
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
> extends Omit<
  TanStackMutationFilters,
  'mutationKey' | 'predicate' | 'status'
> {
  /**
   * Include mutations matching this predicate function
   */
  predicate?: (
    mutation: Mutation<
      TData,
      TError,
      MutationVariables<TBody, TParams>,
      TContext
    >
  ) => boolean;
}

interface UseMutationStateFiltersBase<
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
>
  extends
    MutationFiltersCoreBase<TBody, TData, TParams, TError, TContext>,
    Pick<TanStackMutationFilters, 'status'> {}

interface MutationFiltersByParametersFields<TParams> {
  /**
   * Include mutations matching these parameters
   */
  parameters?: PartialParameters<DeepReadonly<TParams>>;
  mutationKey?: never;
}

interface MutationFiltersByMutationKeyFields<
  TSchema extends { url: string; method: string },
  TParams,
> {
  /**
   * Include mutations matching this mutation key
   */
  mutationKey?: ServiceOperationMutationKey<
    TSchema,
    PartialParameters<TParams>
  >;
  parameters?: never;
}

export interface MutationFiltersByParameters<
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
>
  extends
    UseMutationStateFiltersBase<TBody, TData, TParams, TError, TContext>,
    MutationFiltersByParametersFields<TParams> {}

export interface MutationFiltersByMutationKey<
  TSchema extends { url: string; method: string },
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
>
  extends
    UseMutationStateFiltersBase<TBody, TData, TParams, TError, TContext>,
    MutationFiltersByMutationKeyFields<TSchema, TParams> {}

interface IsMutatingMutationFiltersByParameters<
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
>
  extends
    MutationFiltersCoreBase<TBody, TData, TParams, TError, TContext>,
    MutationFiltersByParametersFields<TParams> {}

interface IsMutatingMutationFiltersByMutationKey<
  TSchema extends { url: string; method: string },
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
>
  extends
    MutationFiltersCoreBase<TBody, TData, TParams, TError, TContext>,
    MutationFiltersByMutationKeyFields<TSchema, TParams> {}

export type IsMutatingMutationFilters<
  TSchema extends { url: string; method: string },
  TBody,
  TData,
  TParams,
  TError = DefaultError,
  TContext = unknown,
> =
  | IsMutatingMutationFiltersByParameters<
      TBody,
      TData,
      TParams,
      TError,
      TContext
    >
  | IsMutatingMutationFiltersByMutationKey<
      TSchema,
      TBody,
      TData,
      TParams,
      TError,
      TContext
    >;

export type MutationVariables<TBody, TParams> = TBody extends FormData
  ? { body: TBody } & NonNullableObject<TParams>
  : AreAllOptional<TBody> extends true
    ? AreAllOptional<TParams> extends true
      ? ({ body?: TBody } & NonNullableObject<TParams>) | void
      : { body?: TBody } & NonNullableObject<TParams>
    : { body: TBody } & NonNullableObject<TParams>;

type NonNullableObject<T> = NonNullable<T> extends never ? {} : T;

export interface ServiceOperationUseMutationOptions<
  TSchema extends { url: string; method: string },
  TData,
  TParams,
  TVariables,
  TError,
  TContext = unknown,
> extends Omit<
  UseMutationOptions<TData, TError, TVariables, TContext>,
  'mutationKey'
> {
  mutationKey?: ServiceOperationMutationKey<TSchema, TParams>;
}

export interface ServiceOperationMutationFilterResult<
  TSchema extends { url: string; method: string },
  TParams,
> extends Omit<TanStackMutationFilters, 'mutationKey'> {
  mutationKey: ServiceOperationMutationKey<TSchema, PartialParameters<TParams>>;
}
