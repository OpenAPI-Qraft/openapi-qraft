import type {
  OperationSchema,
  RequestFnInfo,
} from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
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
  const requestInfo: {
    -readonly [K in keyof RequestFnInfo]: RequestFnInfo[K];
  } = {};
  if (baseUrl !== undefined) requestInfo.baseUrl = baseUrl;
  if (context?.meta !== undefined) requestInfo.meta = context.meta;

  if (parameters) {
    requestInfo.parameters = parameters;
    if (mutationVariables !== undefined) requestInfo.body = mutationVariables;
  } else if (isMutationParametersVariables(mutationVariables)) {
    const { body, ...restParameters } = mutationVariables;
    requestInfo.parameters = restParameters;
    if (body !== undefined) requestInfo.body = body;
  }

  return requestFn(schema, requestInfo).then(
    requestFnResponseResolver,
    requestFnResponseRejecter
  );
}
