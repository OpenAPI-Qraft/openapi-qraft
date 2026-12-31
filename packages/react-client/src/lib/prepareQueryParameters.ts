import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';
import { isPlainObject } from './isPlainObject.js';

export type QueryParamsWithOptionalBody = NonNullable<
  RequestFnInfo['parameters']
> & {
  readonly body?: RequestFnInfo['body'];
};

/**
 * Prepares parameters and body for non-infinite query requestFn calls.
 * @param queryParams - The query parameters that may contain body.
 * @returns Object with prepared parameters and body.
 * @remarks Returned `parameters` may reference `queryParams` directly when no `body` key is present and should be treated as readonly.
 */
export function prepareQueryParameters(queryParams: unknown): {
  parameters: RequestFnInfo['parameters'];
  body: RequestFnInfo['body'];
} {
  if (!isPlainObject(queryParams)) {
    return { parameters: {}, body: undefined };
  }

  const base: QueryParamsWithOptionalBody = queryParams;

  return {
    parameters: omitBody(base),
    body: base.body,
  };
}

/**
 * Returns query parameters with the `body` property omitted, preserving the original reference when no `body` key is present.
 * @returns Parameters object without `body`.
 * @internal
 */
export function omitBody(
  params: QueryParamsWithOptionalBody
): RequestFnInfo['parameters'] {
  if (!Object.prototype.hasOwnProperty.call(params, 'body')) return params;
  const { body: _body, ...parameters } = params;
  return parameters;
}
