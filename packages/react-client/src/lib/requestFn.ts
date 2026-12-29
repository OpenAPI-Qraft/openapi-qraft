import type {
  OperationSchema,
  RequestFnInfo,
  RequestFnOptions,
  RequestFnResponse,
} from '@openapi-qraft/tanstack-query-react-types';
import { baseRequestFn } from './baseRequestFn.js';
import { bodySerializer } from './bodySerializer.js';
import { urlSerializer } from './urlSerializer.js';

/**
 * This function is used to make a request to a specified endpoint.
 *
 * @template TData The expected return type of the request.
 * @template TError The expected error type of the request.
 *
 * @param schema The schema of the operation to be performed. It includes the OpenAPI path, HTTP method and media type.
 * @param requestInfo The information required to make the request. It includes parameters, headers, body, etc.
 * @param [options] Optional. Additional options for the request. It includes custom urlSerializer, bodySerializer, and fetch function.
 *
 * @returns {Promise<RequestFnResponse<TData, TError>>} Returns a promise that resolves with the response of the request.
 *
 * @throws {error: object|string, response: Response} Throws an error if the request fails. The error includes the error message and the response from the server.
 */
export async function requestFn<TData, TError>(
  schema: OperationSchema,
  requestInfo: RequestFnInfo,
  options?: RequestFnOptions
): Promise<RequestFnResponse<TData, TError>> {
  return baseRequestFn<TData, TError>(schema, requestInfo, {
    urlSerializer,
    bodySerializer,
    ...options,
  });
}

export type {
  RequestFn,
  RequestFnResponse,
  HeadersOptions,
  RequestFnOptions,
  RequestFnInfo,
  OperationSchema,
} from '@openapi-qraft/tanstack-query-react-types';

/**
 * @deprecated use `RequestFnInfo` instead
 */
export type RequestFnPayload = RequestFnInfo;
