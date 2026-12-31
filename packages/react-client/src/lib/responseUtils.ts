import type { RequestFnResponse } from '@openapi-qraft/tanstack-query-react-types';

/**
 * Processes the response from the server.
 * @beta
 */
export async function processResponse<TData, TError>(
  response: Response
): Promise<RequestFnResponse<TData, TError>> {
  if (response.status === 204 || response.headers.get('Content-Length') === '0')
    return (response.ok
      ? { data: null, response }
      : { error: null, response }) as unknown as RequestFnResponse<
      TData,
      TError
    >;

  const contentType = response.headers.get('Content-Type')?.toLowerCase();
  // clone response before parsing every time to allow multiple reads
  const parsedResponse = (
    contentType &&
    (contentType.includes('/json') || contentType.includes('+json'))
      ? response.clone().json()
      : response.clone().text()
  ) as Promise<TData>;

  return resolveResponse(
    response,
    response.ok
      ? parsedResponse
      : parsedResponse.then((error) => Promise.reject(error))
  );
}

/**
 * Resolves the response from the server.
 * @beta
 */
export function resolveResponse<TData, TError>(
  error: Error
): Promise<RequestFnResponse<TData, TError>>;
export function resolveResponse<TData, TError>(
  responseToReturn: Response,
  responsePromise: Promise<TData>
): Promise<RequestFnResponse<TData, TError>>;
export function resolveResponse<TData, TError>(
  responseToReturn: Response | Error,
  responsePromise?: Promise<TData>
): Promise<RequestFnResponse<TData, TError>> {
  if (!responsePromise) {
    const isResponse = responseToReturn instanceof Response;
    return Promise.resolve({
      error: isResponse
        ? new Error('Unhandled response without promise to resolve')
        : responseToReturn,
      response: isResponse ? responseToReturn : undefined,
      data: undefined,
    } as RequestFnResponse<TData, TError>);
  }

  return responsePromise.then(
    (data) =>
      ({ data, response: responseToReturn }) as RequestFnResponse<
        TData,
        TError
      >,
    (error) =>
      ({ error, response: responseToReturn }) as RequestFnResponse<
        TData,
        TError
      >
  );
}
