import type { MutationFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { OperationSchema } from './requestFn.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

/**
 * Shared TanStack Query `mutationFn` adapter backed by Qraft's `requestFn`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @internal
 */
export function qraftMutationFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  schema: OperationSchema,
  parameters: unknown,
  mutationVariables:
    | {
        body: unknown;
      }
    | undefined,
  context?: MutationFunctionContext
) {
  if (parameters) {
    return requestFn(schema, {
      parameters,
      baseUrl,
      body: mutationVariables as never,
      meta: context?.meta,
    }).then(requestFnResponseResolver, requestFnResponseRejecter);
  }

  let body: unknown;
  let mutationParameters: Record<string, unknown> | undefined;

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
  } as never).then(requestFnResponseResolver, requestFnResponseRejecter);
}
