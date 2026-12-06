import type {
  AreAllOptional,
  DeepReadonly,
  MutationVariables,
  OperationError,
  ServiceOperationMutationKey,
  ServiceOperationMutationOptionsInput,
} from '@openapi-qraft/tanstack-query-react-types';
import type { UseMutationOptions } from '@tanstack/react-query';

export interface ServiceOperationMutationOptions<
  TSchema extends { url: string; method: string },
  TBody,
  TMutationData,
  TMutationParams,
  TError,
> {
  mutationOptions<TVariables extends TBody, TContext = unknown>(
    parameters: DeepReadonly<TMutationParams>,
    options?: ServiceOperationMutationOptionsInput<
      TSchema,
      TMutationData,
      TMutationParams,
      AreAllOptional<TVariables> extends true ? TVariables | void : TVariables,
      OperationError<TError>,
      TContext
    >
  ): UseMutationOptions<
    TMutationData,
    OperationError<TError>,
    AreAllOptional<TVariables> extends true ? TVariables | void : TVariables,
    TContext
  > & {
    mutationKey: ServiceOperationMutationKey<TSchema, TMutationParams>;
  };

  mutationOptions<
    TVariables extends MutationVariables<TBody, TMutationParams>,
    TContext = unknown,
  >(
    parameters?: void,
    options?: ServiceOperationMutationOptionsInput<
      TSchema,
      TMutationData,
      TMutationParams,
      TVariables,
      OperationError<TError>,
      TContext
    >
  ): UseMutationOptions<
    TMutationData,
    OperationError<TError>,
    TVariables,
    TContext
  > & {
    mutationKey: ServiceOperationMutationKey<TSchema, TMutationParams>;
  };
}
