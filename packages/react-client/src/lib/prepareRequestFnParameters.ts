import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';
import { isPlainObject } from './isPlainObject.js';

type QueryParamsWithOptionalBody = NonNullable<RequestFnInfo['parameters']> & {
  readonly body?: RequestFnInfo['body'];
};

/**
 * Prepares parameters and body for requestFn calls, handling infinite query logic.
 * @param queryParams - The query parameters that may contain body.
 * @param pageParam - The page parameter for infinite queries.
 * @param infinite - Whether this is for an infinite query.
 * @returns Object with prepared parameters and body.
 * @remarks Returned `parameters` and untouched nested groups (e.g. `path`, `header`)
 * may reference objects from `queryParams` or `pageParam` and should be treated as readonly.
 */
export function prepareRequestFnParameters(
  queryParams: unknown,
  pageParam: unknown,
  infinite: boolean
): {
  parameters: RequestFnInfo['parameters'];
  body: RequestFnInfo['body'];
} {
  return infinite
    ? prepareInfiniteQueryParameters(queryParams, pageParam)
    : prepareQueryParameters(queryParams);
}

/**
 * Prepares parameters and body for non-infinite query requestFn calls.
 * @param queryParams - The query parameters that may contain body.
 * @returns Object with prepared parameters and body.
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
 * Prepares parameters and body for infinite query requestFn calls, merging `pageParam`.
 * @param queryParams - The query parameters that may contain body.
 * @param pageParam - The page parameter for infinite queries.
 * @returns Object with prepared parameters and body.
 */
export function prepareInfiniteQueryParameters(
  queryParams: unknown,
  pageParam: unknown
): {
  parameters: RequestFnInfo['parameters'];
  body: RequestFnInfo['body'];
} {
  const base: QueryParamsWithOptionalBody | undefined = isPlainObject(
    queryParams
  )
    ? queryParams
    : undefined;
  const page: QueryParamsWithOptionalBody | undefined = isPlainObject(pageParam)
    ? pageParam
    : undefined;

  if (!base) {
    return page
      ? { parameters: omitBody(page), body: page.body }
      : { parameters: {}, body: undefined };
  }

  if (!page) {
    return { parameters: omitBody(base), body: base.body };
  }

  let body = base.body;
  if (page.body !== undefined) {
    body =
      isPlainObject(base.body) && isPlainObject(page.body)
        ? { ...base.body, ...page.body }
        : page.body;
  }

  return {
    parameters: mergeParameters(base, page),
    body,
  };
}

function omitBody(
  params: QueryParamsWithOptionalBody
): RequestFnInfo['parameters'] {
  if (!Object.prototype.hasOwnProperty.call(params, 'body')) return params;
  const { body: _body, ...parameters } = params;
  return parameters;
}

function hasNonBodyOwnKey(value: Record<string, unknown>): boolean {
  return Object.keys(value).some((key) => key !== 'body');
}

function mergeParameters(
  base: QueryParamsWithOptionalBody,
  page: QueryParamsWithOptionalBody
): RequestFnInfo['parameters'] {
  if (!hasNonBodyOwnKey(page)) return omitBody(base);
  if (!hasNonBodyOwnKey(base)) return omitBody(page);

  const merged: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(base)) {
    if (key === 'body' || key === '__proto__') continue;
    merged[key] = value;
  }

  for (const [key, value] of Object.entries(page)) {
    if (key === 'body' || key === '__proto__' || value === undefined) continue;

    const baseValue = merged[key];
    merged[key] =
      isPlainObject(baseValue) && isPlainObject(value)
        ? { ...baseValue, ...value }
        : value;
  }

  return merged;
}
