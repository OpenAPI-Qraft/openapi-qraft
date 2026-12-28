'use client';

import type { QueryClient } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsInput,
  QueryParametersInput,
} from './composeQueryOptions.js';
import type { OperationSchema } from './requestFn.js';
import { useMemo } from 'react';
import {
  resolveInitialPageParamDefault,
  resolveQueryFn,
  resolveQueryKey,
} from './composeQueryOptions.js';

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
): [ComposedQueryOptions, QueryClient | undefined] {
  const [parameters, options] = args;
  const { requestFn, baseUrl } = qraftOptions;
  const { queryFn: queryFnOption, ...restOptions } = options ?? {};

  const defaultQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }),
    [requestFn, baseUrl]
  );

  const queryFn = queryFnOption ?? defaultQueryFn;

  const queryKey = useMemo(
    () => resolveQueryKey(schema, parameters as QueryParametersInput, infinite),
    [schema, parameters, infinite]
  );

  return [
    {
      ...resolveInitialPageParamDefault(options, infinite),
      ...restOptions,
      ...(queryFn !== undefined ? { queryFn } : {}),
      queryKey,
    },
    qraftOptions.queryClient,
  ];
}

type UseQueryOptionsArgs = [
  parameters?: unknown,
  options?: ComposeQueryOptionsInput | void,
  queryClient?: QueryClient,
];
