'use client';

import type { QueryClient, UseQueryOptions } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type { OperationSchema } from './requestFn.js';
import { skipToken } from '@tanstack/react-query';
import { useMemo } from 'react';
import { resolveQueryFn, resolveQueryKey } from './composeQueryOptions.js';

/**
 * Composes the options for useQuery, useInfiniteQuery, useSuspenseQuery, and useSuspenseInfiniteQuery.
 * @returns Tuple of resolved TanStack Query options and the optional `QueryClient`.
 * @internal
 */
export function useComposeUseQueryOptions(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: UseQueryOptionsArgs,
  infinite: boolean
): never {
  const [parameters, options] = args;
  const { requestFn, baseUrl } = qraftOptions;
  const queryFnOption = options?.queryFn;

  const resolvedQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }, { queryFn: queryFnOption }),
    [requestFn, baseUrl, queryFnOption]
  );

  const queryFn = parameters === skipToken ? skipToken : resolvedQueryFn;

  const queryKey = useMemo(
    () => resolveQueryKey(schema, parameters, infinite),
    [schema, parameters, infinite]
  );

  return [
    {
      ...(infinite && !(options && 'initialPageParam' in options)
        ? { initialPageParam: {} }
        : {}),
      ...options,
      queryFn,
      queryKey,
    },
    qraftOptions.queryClient,
  ] as never;
}

type UseQueryOptionsArgs = [
  parameters: unknown,
  options?: UseQueryOptions,
  queryClient?: QueryClient,
];
