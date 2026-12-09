'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError, UseQueryResult } from '@tanstack/react-query';
import type { UseQueryOptionsArgs } from '../lib/useComposeUseQueryOptions.js';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useSuspenseQuery as useSuspenseQueryTanstack } from '@tanstack/react-query';
import { useComposeUseQueryOptions } from '../lib/useComposeUseQueryOptions.js';

export const useSuspenseQuery: <
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: UseQueryOptionsArgs
) => UseQueryResult<TData, TError> = (qraftOptions, schema, args) => {
  const [queryOptions, queryClient] = useComposeUseQueryOptions(
    qraftOptions,
    schema,
    args,
    false
  );
  return useSuspenseQueryTanstack(queryOptions as never, queryClient) as never;
};
