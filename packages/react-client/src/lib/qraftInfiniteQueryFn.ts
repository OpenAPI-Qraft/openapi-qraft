import type { QueryFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { ResolvedQueryKey } from './composeQueryOptions.js';
import type { QueryMode } from './qraftQueryFn.js';
import { executeQraftQuery } from './executeQraftQuery.js';
import { prepareInfiniteQueryParameters } from './prepareInfiniteQueryParameters.js';

/**
 * Shared TanStack Query `queryFn` adapter for infinite queries backed by Qraft's `requestFn`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns Promise resolving to the parsed response data.
 * @internal
 */
export function qraftInfiniteQueryFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  context: QueryFunctionContext<ResolvedQueryKey>
): Promise<unknown> {
  return executeQraftQuery(
    requestFn,
    baseUrl,
    context,
    prepareInfiniteQueryParameters(context.queryKey[1], context.pageParam)
  );
}

export const infiniteQueryMode: QueryMode<true> = {
  infinite: true,
  queryFn: qraftInfiniteQueryFn,
};
