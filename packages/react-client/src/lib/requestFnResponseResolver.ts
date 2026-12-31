import type { RequestFnResponse } from '@openapi-qraft/tanstack-query-react-types';

export function requestFnResponseResolver<TData, TError>(
  requestFnResponse: RequestFnResponse<TData, TError>
): TData | undefined {
  if ('error' in requestFnResponse) throw requestFnResponse.error;
  return requestFnResponse.data;
}
