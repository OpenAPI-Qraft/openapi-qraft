import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { ResolvedQueryKey } from './composeQueryOptions.js';
import { createQueryRequestFnInfo } from './createRequestFnInfo.js';
import {
  prepareInfiniteQueryParameters,
  prepareQueryParameters,
} from './prepareRequestFnParameters.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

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

function executeQraftQuery(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  context: QueryFunctionContext<ResolvedQueryKey>,
  {
    parameters,
    body,
  }: {
    parameters: RequestFnInfo['parameters'];
    body: RequestFnInfo['body'];
  }
): Promise<unknown> {
  const requestInfo: {
    -readonly [K in keyof Omit<RequestFnInfo, 'signal'>]: Omit<
      RequestFnInfo,
      'signal'
    >[K];
  } = {};
  if (parameters !== undefined) requestInfo.parameters = parameters;
  if (baseUrl !== undefined) requestInfo.baseUrl = baseUrl;
  if (body !== undefined) requestInfo.body = body;
  if (context.meta !== undefined) requestInfo.meta = context.meta;

  return requestFn(
    context.queryKey[0],
    createQueryRequestFnInfo(context, requestInfo)
  ).then(requestFnResponseResolver, requestFnResponseRejecter);
}
