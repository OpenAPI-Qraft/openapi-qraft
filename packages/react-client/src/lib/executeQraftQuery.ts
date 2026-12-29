import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { ResolvedQueryKey } from './composeQueryOptions.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

/**
 * Executes a Qraft `requestFn` call for a TanStack Query context using prepared parameters and body,
 * attaching a lazy enumerable `signal` getter so TanStack Query cancellation tracking only triggers when accessed.
 * @returns Promise resolving to the parsed response data.
 * @internal
 */
export function executeQraftQuery(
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

  Object.defineProperty(requestInfo, 'signal', {
    enumerable: true,
    get: () => context.signal,
  });

  return requestFn(context.queryKey[0], requestInfo).then(
    requestFnResponseResolver,
    requestFnResponseRejecter
  );
}
