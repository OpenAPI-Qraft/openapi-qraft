'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryClient } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsInput,
} from './composeQueryOptions.js';
import type { QueryMode } from './qraftQueryFn.js';
import type { QueryParametersInput } from './resolveQueryOptions.js';
import { useMemo } from 'react';
import {
  resolveInitialPageParamDefault,
  resolveQueryFn,
  resolveQueryKey,
} from './resolveQueryOptions.js';

/**
 * Composes the options for useQuery, useInfiniteQuery, useSuspenseQuery, and useSuspenseInfiniteQuery.
 * @returns Tuple of resolved TanStack Query options and the optional `QueryClient`.
 * @internal
 */
export function useComposeUseQueryOptions(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: UseQueryOptionsArgs,
  mode: QueryMode
): [ComposedQueryOptions, QueryClient | undefined] {
  const [parameters, options] = args;
  const { requestFn, baseUrl } = qraftOptions;
  const { queryFn: queryFnOption, ...restOptions } = options ?? {};

  const defaultQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }, undefined, mode.queryFn),
    [requestFn, baseUrl, mode.queryFn]
  );

  const queryFn = queryFnOption ?? defaultQueryFn;

  const queryKey = useMemo(
    () =>
      resolveQueryKey(
        schema,
        parameters as QueryParametersInput,
        mode.infinite
      ),
    [schema, parameters, mode.infinite]
  );

  const composedOptions: ComposedQueryOptions = {
    ...resolveInitialPageParamDefault(options, mode.infinite),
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
