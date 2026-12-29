'use client';

import type {
  OperationSchema,
  ServiceOperationUseSuspenseInfiniteQuery,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefaultError,
  InfiniteData,
  UseSuspenseInfiniteQueryResult,
} from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useSuspenseInfiniteQuery as useSuspenseInfiniteQueryTanstack } from '@tanstack/react-query';
import { qraftInfiniteQueryFn } from '../lib/qraftQueryFn.js';
import { useComposeUseQueryOptions } from '../lib/useComposeUseQueryOptions.js';

export const useSuspenseInfiniteQuery: <
  TQueryFnData,
  TError = DefaultError,
  TData = InfiniteData<TQueryFnData>,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationUseSuspenseInfiniteQuery<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['useSuspenseInfiniteQuery']
  >
) => UseSuspenseInfiniteQueryResult<TData, TError> = (
  qraftOptions,
  schema,
  args
) => {
  const [queryOptions, queryClient] = useComposeUseQueryOptions(
    qraftOptions,
    schema,
    args,
    true,
    qraftInfiniteQueryFn
  );
  return useSuspenseInfiniteQueryTanstack(
    queryOptions as never,
    queryClient
  ) as never;
};
