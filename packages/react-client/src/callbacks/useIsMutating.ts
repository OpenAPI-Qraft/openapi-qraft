'use client';

import type {
  IsMutatingMutationFilters,
  OperationSchema,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError, UseMutationResult } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useIsMutating as useIsMutatingStateTanstack } from '@tanstack/react-query';
import { composeMutationFilters } from '../lib/composeMutationFilters.js';

export const useIsMutating: <
  TData = unknown,
  TError = DefaultError,
  TVariables = unknown,
  TContext = unknown,
>(
  qraftOptions: CreateAPIQueryClientOptions | undefined,
  schema: OperationSchema,
  args: [
    filters?: IsMutatingMutationFilters<
      OperationSchema,
      object | undefined,
      TData,
      TVariables,
      DefaultError,
      TContext
    >,
  ]
) => UseMutationResult<TData, TError, TVariables, TContext> = (
  qraftOptions,
  schema,
  args
) => {
  const [filters] = args;

  return useIsMutatingStateTanstack(
    composeMutationFilters(schema, filters) as never,
    qraftOptions?.queryClient
  ) as never;
};
