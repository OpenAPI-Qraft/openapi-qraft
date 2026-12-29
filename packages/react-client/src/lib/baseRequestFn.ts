import type {
  OperationSchema,
  RequestFnInfo,
  RequestFnOptions,
  RequestFnResponse,
} from '@openapi-qraft/tanstack-query-react-types';
import { mergeHeaders } from './mergeHeaders.js';
import { processResponse, resolveResponse } from './responseUtils.js';

type WithRequired<T, K extends keyof T> = T & {
  [_ in K]: {};
};

/**
 * This function is used to make a request to a specified endpoint.
 * It's necessary to create a custom `requestFn` with a custom `urlSerializer`
 * and `bodySerializer`, with the tree-shaking of the default `requestFn`
 * and its serializers.
 *
 * @template TData The expected return type of the request.
 * @template TError The expected error type of the request.
 *
 * @param requestSchema The schema of the operation to be performed. It includes the OpenAPI path, HTTP method and media type.
 * @param requestInfo The information required to make the request. It includes parameters, headers, body, etc.
 * @param options The options for the request. It includes urlSerializer, bodySerializer, and fetch function. The 'urlSerializer' and 'bodySerializer' are required.
 *
 * @returns {Promise<RequestFnResponse<TData, TError>>} Returns a promise that resolves with the response of the request.
 *
 * @throws {error: object|string, response: Response} Throws an error if the request fails. The error includes the error message and the response from the server.
 */
export async function baseRequestFn<TData, TError>(
  requestSchema: OperationSchema,
  requestInfo: RequestFnInfo,
  options: WithRequired<RequestFnOptions, 'urlSerializer' | 'bodySerializer'>
): Promise<RequestFnResponse<TData, TError>> {
  const { parameters, headers, body, ...requestInfoRest } = requestInfo;

  const requestPayload = options.bodySerializer(requestSchema, body);

  const baseFetch = options.fetch ?? fetch;

  const fetchInit: RequestInit = {
    method: requestSchema.method.toUpperCase(),
    headers: mergeHeaders(
      { Accept: 'application/json' },
      requestPayload?.headers,
      headers,
      parameters?.header
    ),
    ...requestInfoRest,
  };
  if (requestPayload?.body !== undefined) fetchInit.body = requestPayload.body;

  return baseFetch(options.urlSerializer(requestSchema, requestInfo), fetchInit)
    .then(processResponse as typeof processResponse<TData, TError>)
    .catch(resolveResponse as typeof resolveResponse<TData, TError>);
}
