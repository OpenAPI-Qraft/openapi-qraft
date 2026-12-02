import type { MutationFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { OperationParameters } from './composeQueryOptions.js';
import type { OperationSchema, RequestFnInfo } from './requestFn.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

export type QraftMutationVariables =
  | (OperationParameters & {
      readonly body?: RequestFnInfo['body'];
    })
  | string
  | null;

/**
 * Shared TanStack Query `mutationFn` adapter backed by Qraft's `requestFn`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns Promise resolving to the parsed response data.
 * @internal
 */
export function qraftMutationFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  schema: OperationSchema,
  parameters: RequestFnInfo['parameters'] | void,
  mutationVariables?: QraftMutationVariables,
  context?: MutationFunctionContext
): Promise<unknown> {
  if (parameters) {
    return requestFn(schema, {
      parameters,
      baseUrl,
      body: mutationVariables,
      meta: context?.meta,
    }).then(requestFnResponseResolver, requestFnResponseRejecter);
  }

  let body: RequestFnInfo['body'];
  let mutationParameters: RequestFnInfo['parameters'];

  if (typeof mutationVariables === 'object' && mutationVariables !== null) {
    const { body: extractedBody, ...restParameters } = mutationVariables;
    body = extractedBody;
    mutationParameters = restParameters;
  }

  return requestFn(schema, {
    parameters: mutationParameters,
    baseUrl,
    body,
    meta: context?.meta,
  }).then(requestFnResponseResolver, requestFnResponseRejecter);
}
