'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import type { ComposedQueryOptions } from './composeQueryOptions.js';
import type { QueryParametersInput } from './resolveQueryOptions.js';
import { useMemo } from 'react';
import { qraftQueryFn } from './qraftQueryFn.js';
import { resolveQueryFn, resolveQueryKey } from './resolveQueryOptions.js';

/**
 * Composes the options for `useQueries` and `useSuspenseQueries`.
 * @returns Tuple of resolved TanStack Query options and the optional `QueryClient`.
 * @throws {Error} When a query entry provides both `queryKey` and `parameters`.
 * @internal
 */
export function useComposeUseQueriesOptions<
  TQueriesOptions extends UseQueriesOptionsInput,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [options: TQueriesOptions]
): [ComposedUseQueriesOptions<TQueriesOptions>, QueryClient | undefined] {
  const [options] = args;
  const { queries: queriesOption, ...restOptions } = options;
  const { requestFn, baseUrl } = qraftOptions;

  const defaultQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }, undefined, qraftQueryFn),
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
  const {
    parameters,
    queryKey,
    queryFn: queryFnOption,
    ...restOptions
  } = queryOptions;

  if (queryKey !== undefined && parameters !== undefined) {
    throw new Error(
      'useComposeUseQueriesOptions: options.queryKey and options.parameters are mutually exclusive'
    );
  }

  const queryFn = queryFnOption ?? defaultQueryFn;

  const composedOptions: ComposedQueryOptions<false> = {
    ...restOptions,
    queryKey: resolveQueryKey(
      schema,
      (queryKey ?? parameters) as QueryParametersInput,
      false
    ),
  };
  if (queryFn !== undefined) composedOptions.queryFn = queryFn;

  return composedOptions;
}

export interface UseQueriesItemOptionsInput {
  queryKey?: QueryKey;
  parameters?: unknown;
  queryFn?: ComposedQueryOptions<false>['queryFn'];
  [key: string]: unknown;
}

interface UseQueriesOptionsInput {
  queries: ReadonlyArray<UseQueriesItemOptionsInput>;
}

type ComposedUseQueriesOptions<TQueriesOptions extends UseQueriesOptionsInput> =
  Omit<TQueriesOptions, 'queries'> & {
    queries: Array<ComposedQueryOptions<false>>;
  };
