'use client';

import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type {
  ComposedQueryOptions,
  QueryParametersInput,
} from './composeQueryOptions.js';
import type { OperationSchema } from './requestFn.js';
import { useMemo } from 'react';
import { resolveQueryFn, resolveQueryKey } from './composeQueryOptions.js';

/**
 * Composes the options for `useQueries` and `useSuspenseQueries`.
 * @returns Tuple of resolved TanStack Query options and the optional `QueryClient`.
 * @throws {Error} When a query entry provides both `queryKey` and `parameters`.
 * @internal
 */
export function useComposeUseQueriesOptions<
  TOptions extends UseQueriesOptionsInput,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [options: TOptions]
): [ComposedUseQueriesOptions<TOptions>, QueryClient | undefined] {
  const [options] = args;
  const { queries: queriesOption, ...restOptions } = options;
  const { requestFn, baseUrl } = qraftOptions;

  const defaultQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }),
    [requestFn, baseUrl]
  );

  const queries = useMemo(
    () =>
      queriesOption.map((queryOptions) =>
        composeUseQueriesItemOptions(schema, queryOptions, defaultQueryFn)
      ),
    [queriesOption, schema, defaultQueryFn]
  );

  return [
    {
      ...restOptions,
      queries,
    },
    qraftOptions.queryClient,
  ];
}

function composeUseQueriesItemOptions(
  schema: OperationSchema,
  queryOptions: UseQueriesItemOptionsInput,
  defaultQueryFn: ComposedQueryOptions<false>['queryFn']
): ComposedQueryOptions<false> {
  const { parameters, queryKey, ...restOptions } = queryOptions;

  if (queryKey !== undefined && parameters !== undefined) {
    throw new Error(
      'useComposeUseQueriesOptions: options.queryKey and options.parameters are mutually exclusive'
    );
  }

  return {
    ...restOptions,
    queryKey: resolveQueryKey(
      schema,
      (queryKey ?? parameters) as QueryParametersInput,
      false
    ),
    queryFn: restOptions.queryFn ?? defaultQueryFn,
  };
}

export interface UseQueriesItemOptionsInput {
  queryKey?: QueryKey;
  parameters?: unknown;
  queryFn?: ComposedQueryOptions<false>['queryFn'];
  [key: string]: unknown;
}

export interface UseQueriesOptionsInput {
  queries: ReadonlyArray<UseQueriesItemOptionsInput>;
}

export type ComposedUseQueriesOptions<TOptions extends UseQueriesOptionsInput> =
  Omit<TOptions, 'queries'> & {
    queries: Array<ComposedQueryOptions<false>>;
  };
