'use client';

import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type {
  CreateAPIBasicClientOptions,
  CreateAPIQueryClientOptions,
} from '../qraftAPIClient.js';
import type {
  ComposedQueryOptions,
  ComposeQueryOptionsInput,
  QueryParametersInput,
} from './composeQueryOptions.js';
import type { OperationSchema } from './requestFn.js';
import { useMemo } from 'react';
import { composeQueryOptions, resolveQueryFn } from './composeQueryOptions.js';

/**
 * Composes the options for `useQueries` and `useSuspenseQueries`.
 * @returns Tuple of resolved TanStack Query options and the optional `QueryClient`.
 * @throws {Error} When a query entry provides both `queryKey` and `parameters`, or both `queryFn` and `requestFn`.
 * @internal
 */
export function useComposeUseQueriesOptions<
  TOptions extends UseQueriesOptionsInput,
>(
  qraftOptions: Partial<CreateAPIQueryClientOptions> | undefined,
  schema: OperationSchema,
  args: [options: TOptions]
): [ComposedUseQueriesOptions<TOptions>, QueryClient | undefined] {
  const [options] = args;
  const { queries: queriesOption, ...restOptions } = options;
  const requestFn = qraftOptions?.requestFn;
  const baseUrl = qraftOptions?.baseUrl;

  const defaultQueryFn = useMemo(
    () => resolveQueryFn({ requestFn, baseUrl }),
    [requestFn, baseUrl]
  );

  const queries = useMemo(
    () =>
      queriesOption.map((queryOptions) =>
        composeUseQueriesItemOptions(
          { requestFn, baseUrl },
          schema,
          queryOptions,
          defaultQueryFn
        )
      ),
    [queriesOption, requestFn, baseUrl, schema, defaultQueryFn]
  );

  return [
    {
      ...restOptions,
      queries,
    },
    qraftOptions?.queryClient,
  ];
}

function composeUseQueriesItemOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions>,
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

  const hasPerQueryRequestOptions =
    restOptions.requestFn !== undefined || restOptions.baseUrl !== undefined;

  return composeQueryOptions(
    qraftOptions,
    schema,
    [
      (queryKey ?? parameters) as QueryParametersInput,
      hasPerQueryRequestOptions
        ? restOptions
        : {
            ...restOptions,
            queryFn: restOptions.queryFn ?? defaultQueryFn,
          },
    ],
    false
  );
}

export type UseQueriesItemOptionsInput = ComposeQueryOptionsInput & {
  queryKey?: QueryKey;
  parameters?: unknown;
};

export interface UseQueriesOptionsInput {
  queries: ReadonlyArray<UseQueriesItemOptionsInput>;
}

export type ComposedUseQueriesOptions<TOptions extends UseQueriesOptionsInput> =
  Omit<TOptions, 'queries'> & {
    queries: Array<ComposedQueryOptions<false>>;
  };
