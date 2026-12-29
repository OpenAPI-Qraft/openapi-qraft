import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { ResolvedQueryKey } from './composeQueryOptions.js';
import { createQueryRequestFnInfo } from './createRequestFnInfo.js';
import { prepareRequestFnParameters } from './prepareRequestFnParameters.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

/**
 * Shared TanStack Query `queryFn` adapter backed by Qraft's `requestFn`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns Promise resolving to the parsed response data.
 * @internal
 */
export function qraftQueryFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  context: QueryFunctionContext<ResolvedQueryKey>
): Promise<unknown> {
  const {
    queryKey: [queryKeySchema, queryParams],
    meta,
    pageParam,
  } = context;
  const { parameters, body } = prepareRequestFnParameters(
    queryParams,
    pageParam,
    Boolean('infinite' in queryKeySchema && queryKeySchema.infinite)
  );

  const requestInfo: {
    -readonly [K in keyof Omit<RequestFnInfo, 'signal'>]: Omit<
      RequestFnInfo,
      'signal'
    >[K];
  } = {};
  if (parameters !== undefined) requestInfo.parameters = parameters;
  if (baseUrl !== undefined) requestInfo.baseUrl = baseUrl;
  if (body !== undefined) requestInfo.body = body;
  if (meta !== undefined) requestInfo.meta = meta;

  return requestFn(
    queryKeySchema,
    createQueryRequestFnInfo(context, requestInfo)
  ).then(requestFnResponseResolver, requestFnResponseRejecter);
}
