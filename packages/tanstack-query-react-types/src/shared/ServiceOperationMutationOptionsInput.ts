import type {
  DefaultError,
  MutationFunction,
  UseMutationOptions,
} from '@tanstack/react-query';
import type { RequestFn } from './RequestFn.js';
import type { ServiceOperationMutationKey } from './ServiceOperationKey.js';

interface MutationOptionsBaseInput<
  TSchema extends { url: string; method: string },
  TMutationData,
  TParams,
  TVariables,
  TError = DefaultError,
  TContext = unknown,
> extends Omit<
  UseMutationOptions<TMutationData, TError, TVariables, TContext>,
  'mutationKey' | 'mutationFn'
> {
  mutationKey?: ServiceOperationMutationKey<TSchema, TParams>;
}

interface MutationOptionsWithMutationFnInput<
  TSchema extends { url: string; method: string },
  TMutationData,
  TParams,
  TVariables,
  TError = DefaultError,
  TContext = unknown,
> extends MutationOptionsBaseInput<
  TSchema,
  TMutationData,
  TParams,
  TVariables,
  TError,
  TContext
> {
  mutationFn: MutationFunction<TMutationData, TVariables>;
  requestFn?: never;
  baseUrl?: never;
}

interface MutationOptionsWithRequestFnInput<
  TSchema extends { url: string; method: string },
  TMutationData,
  TParams,
  TVariables,
  TError = DefaultError,
  TContext = unknown,
> extends MutationOptionsBaseInput<
  TSchema,
  TMutationData,
  TParams,
  TVariables,
  TError,
  TContext
> {
  /**
   * Custom request function to use for the mutation
   */
  requestFn?: RequestFn<TMutationData, TError> | undefined;
  /**
   * Base URL to use for the request (used in the `mutationFn`)
   * @example 'https://api.example.com'
   */
  baseUrl?: string | undefined;
  mutationFn?: undefined; // Workaround to fix union type error
}

export type ServiceOperationMutationOptionsInput<
  TSchema extends { url: string; method: string },
  TMutationData,
  TParams,
  TVariables,
  TError = DefaultError,
  TContext = unknown,
> =
  | MutationOptionsWithMutationFnInput<
      TSchema,
      TMutationData,
      TParams,
      TVariables,
      TError,
      TContext
    >
  | MutationOptionsWithRequestFnInput<
      TSchema,
      TMutationData,
      TParams,
      TVariables,
      TError,
      TContext
    >;
