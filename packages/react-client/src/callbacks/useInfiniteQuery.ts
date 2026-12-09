'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefaultError,
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query';
import type { UseQueryOptionsArgs } from '../lib/useComposeUseQueryOptions.js';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useInfiniteQuery as useInfiniteQueryBase } from '@tanstack/react-query';
import { useComposeUseQueryOptions } from '../lib/useComposeUseQueryOptions.js';

export const useInfiniteQuery: <
  TQueryFnData,
  TError = DefaultError,
  TData = InfiniteData<TQueryFnData>,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: UseQueryOptionsArgs
) => UseInfiniteQueryResult<TData, TError> = (qraftOptions, schema, args) => {
  const [queryOptions, queryClient] = useComposeUseQueryOptions(
    qraftOptions,
    schema,
    args,
    true
  );

  return useInfiniteQueryBase(queryOptions as never, queryClient) as never;
};
