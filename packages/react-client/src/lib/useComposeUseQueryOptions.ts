'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryClient } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsInput,
  QueryParametersInput,
} from './composeQueryOptions.js';
import { useMemo } from 'react';
import {
  resolveInitialPageParamDefault,
  resolveQueryFn,
  resolveQueryKey,
} from './composeQueryOptions.js';
import { qraftQueryFn } from './qraftQueryFn.js';

/**
 * Composes the options for useQuery, useInfiniteQuery, useSuspenseQuery, and useSuspenseInfiniteQuery.
 * @returns Tuple of resolved TanStack Query options and the optional `QueryClient`.
 * @internal
 */
export function useComposeUseQueryOptions(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: UseQueryOptionsArgs,
  infinite: boolean,
  queryFnImpl: typeof qraftQueryFn = qraftQueryFn
): [ComposedQueryOptions, QueryClient | undefined] {
  const [parameters, options] = args;
  const { requestFn, baseUrl } = qraftOptions;
  const { queryFn: queryFnOption, ...restOptions } = options ?? {};

  const defaultQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }, undefined, queryFnImpl),
    [requestFn, baseUrl, queryFnImpl]
  );

  const queryFn = queryFnOption ?? defaultQueryFn;

  const queryKey = useMemo(
    () => resolveQueryKey(schema, parameters as QueryParametersInput, infinite),
    [schema, parameters, infinite]
  );

  const composedOptions: ComposedQueryOptions = {
    ...resolveInitialPageParamDefault(options, infinite),
    ...restOptions,
    queryKey,
  };
  if (queryFn !== undefined) composedOptions.queryFn = queryFn;

  return [composedOptions, qraftOptions.queryClient];
}

type UseQueryOptionsArgs = [
  parameters?: unknown,
  options?: ComposeQueryOptionsInput | void,
  queryClient?: QueryClient,
];
