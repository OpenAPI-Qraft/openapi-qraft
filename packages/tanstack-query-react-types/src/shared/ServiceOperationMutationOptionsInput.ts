import type { DefaultError, MutationFunction } from '@tanstack/react-query';
import type { ServiceOperationUseMutationOptions } from './MutationFilters.js';
import type { RequestFn } from './RequestFn.js';

type MutationOptionsRequestOverride<TMutationData, TVariables, TError> =
  | {
      mutationFn: MutationFunction<TMutationData, TVariables>;
      requestFn?: never;
      baseUrl?: never;
    }
  | {
      /**
       * Custom request function to use for the mutation
       */
      requestFn?: RequestFn<TMutationData, TError>;
      /**
       * Base URL to use for the request (used in the `mutationFn`)
       * @example 'https://api.example.com'
       */
      baseUrl?: string | undefined;
      mutationFn?: never; // Workaround to fix union type error
    };

export type ServiceOperationMutationOptionsInput<
  TSchema extends { url: string; method: string },
  TMutationData,
  TParams,
  TVariables,
  TError = DefaultError,
  TContext = unknown,
> = Omit<
  ServiceOperationUseMutationOptions<
    TSchema,
    TMutationData,
    TParams,
    TVariables,
    TError,
    TContext
  >,
  'mutationFn'
> &
  MutationOptionsRequestOverride<TMutationData, TVariables, TError>;
