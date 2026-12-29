import type { RequestFnResponse } from '@openapi-qraft/tanstack-query-react-types';

export function requestFnResponseRejecter<TData, TError>(
  requestFnResponseOrError: RequestFnResponse<TData, TError> | Error
): TData | undefined {
  if (requestFnResponseOrError instanceof Error) throw requestFnResponseOrError;
  if ('error' in requestFnResponseOrError) throw requestFnResponseOrError.error;
  throw new Error('Unhandled `requestFn` response', {
    cause: requestFnResponseOrError,
  });
}
