'use client';

import type {
  MutationFiltersByMutationKey,
  MutationFiltersByParameters,
  MutationVariables,
  OperationSchema,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefaultError,
  Mutation,
  UseMutationResult,
} from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useMutationState as useMutationStateTanstack } from '@tanstack/react-query';
import { composeMutationFilters } from '../lib/composeMutationFilters.js';

export const useMutationState: <
  TData = unknown,
  TError = DefaultError,
  TVariables = unknown,
  TContext = unknown,
>(
  qraftOptions: CreateAPIQueryClientOptions | undefined,
  schema: OperationSchema,
  args: [
    options?: {
      filters?:
        | MutationFiltersByParameters<
            object | undefined,
            TData,
            TVariables,
            DefaultError,
            TContext
          >
        | MutationFiltersByMutationKey<
            OperationSchema,
            object | undefined,
            TData,
            TVariables,
            DefaultError,
            TContext
          >;
      select?: (
        mutation: Mutation<
          TData,
          DefaultError,
          MutationVariables<object | undefined, TVariables>,
          TContext
        >
      ) => unknown;
    },
  ]
) => UseMutationResult<TData, TError, TVariables, TContext> = (
  qraftOptions,
  schema,
  args
) => {
  const [options] = args;

  return useMutationStateTanstack(
    {
      ...options,
      filters: composeMutationFilters(schema, options?.filters),
    } as never,
    qraftOptions?.queryClient
  ) as never;
};
