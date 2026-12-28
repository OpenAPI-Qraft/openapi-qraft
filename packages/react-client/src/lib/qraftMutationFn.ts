import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { OperationSchema, RequestFnInfo } from './requestFn.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

type QraftMutationParametersVariables = RequestFnInfo['parameters'] & {
  readonly body?: RequestFnInfo['body'];
};

type QraftMutationVariables =
  | QraftMutationParametersVariables
  | RequestFnInfo['body'];

function isMutationParametersVariables(
  variables: QraftMutationVariables
): variables is QraftMutationParametersVariables {
  return typeof variables === 'object' && variables !== null;
}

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
  // Structurally typed instead of importing MutationFunctionContext (added in
  // @tanstack/react-query 5.89.0) so emitted .d.ts stays compatible with
  // peerDependencies: "^5.80.0".
  context?: { readonly meta?: RequestFnInfo['meta'] }
): Promise<unknown> {
  if (parameters) {
    return requestFn(schema, {
      parameters,
      ...(baseUrl !== undefined ? { baseUrl } : {}),
      ...(mutationVariables !== undefined ? { body: mutationVariables } : {}),
      ...(context?.meta !== undefined ? { meta: context.meta } : {}),
    }).then(requestFnResponseResolver, requestFnResponseRejecter);
  }

  let body: RequestFnInfo['body'];
  let mutationParameters: RequestFnInfo['parameters'];

  if (isMutationParametersVariables(mutationVariables)) {
    const { body: extractedBody, ...restParameters } = mutationVariables;
    body = extractedBody;
    mutationParameters = restParameters;
  }

  return requestFn(schema, {
    ...(mutationParameters !== undefined
      ? { parameters: mutationParameters }
      : {}),
    ...(baseUrl !== undefined ? { baseUrl } : {}),
    ...(body !== undefined ? { body } : {}),
    ...(context?.meta !== undefined ? { meta: context.meta } : {}),
  }).then(requestFnResponseResolver, requestFnResponseRejecter);
}
