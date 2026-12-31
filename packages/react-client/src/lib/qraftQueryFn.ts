import type { QueryFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { ResolvedQueryKey } from './resolveQueryOptions.js';
import { executeQraftQuery } from './executeQraftQuery.js';
import { prepareQueryParameters } from './prepareQueryParameters.js';

export type QueryMode<TInfinite extends boolean = boolean> = {
  readonly infinite: TInfinite;
  readonly queryFn: typeof qraftQueryFn;
};

/**
 * Shared TanStack Query `queryFn` adapter for non-infinite queries backed by Qraft's `requestFn`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns Promise resolving to the parsed response data.
 * @internal
 */
export function qraftQueryFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  context: QueryFunctionContext<ResolvedQueryKey>
): Promise<unknown> {
  return executeQraftQuery(
    requestFn,
    baseUrl,
    context,
    prepareQueryParameters(context.queryKey[1])
  );
}

export const standardQueryMode: QueryMode<false> = {
  infinite: false,
  queryFn: qraftQueryFn,
};
