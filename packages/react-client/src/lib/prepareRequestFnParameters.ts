import type { RequestFnInfo } from './requestFn.js';
import { shelfMerge } from './shelfMerge.js';

type RequestFnParameters = NonNullable<RequestFnInfo['parameters']>;

type QueryParamsWithOptionalBody = RequestFnParameters & {
  readonly body?: RequestFnInfo['body'];
};

function isQueryParamsWithOptionalBody(
  value: unknown
): value is QueryParamsWithOptionalBody {
  return typeof value === 'object' && value !== null;
}

/**
 * Prepares parameters and body for requestFn calls, handling infinite query logic.
 * @param queryParams - The query parameters that may contain body.
 * @param pageParam - The page parameter for infinite queries.
 * @param infinite - Whether this is for an infinite query.
 * @returns Object with prepared parameters and body.
 */
export function prepareRequestFnParameters(
  queryParams: unknown,
  pageParam: unknown,
  infinite: boolean
): {
  parameters: RequestFnInfo['parameters'];
  body: RequestFnInfo['body'];
} {
  const queryRequestParameters: QueryParamsWithOptionalBody =
    isQueryParamsWithOptionalBody(queryParams) ? queryParams : {};
  const { body, ...parameters } = queryRequestParameters;

  if (!infinite) {
    return {
      parameters,
      body,
    };
  }

  return {
    parameters: shelfMerge<RequestFnInfo['parameters']>(
      2,
      parameters,
      omitBodyFromPageParam(pageParam)
    ),
    body: mergeBodyWithPageParam(body, pageParam),
  };
}

/**
 * Removes body from pageParam if it exists.
 * @returns Page parameters without body, or undefined if pageParam is not an object.
 */
function omitBodyFromPageParam(
  pageParam: unknown
): RequestFnInfo['parameters'] {
  if (!isQueryParamsWithOptionalBody(pageParam)) {
    return undefined;
  }

  if ('body' in pageParam) {
    const { body: _body, ...pageParameters } = pageParam;
    return pageParameters;
  }

  return pageParam;
}

/**
 * Merges body with pageParam.body if pageParam contains body.
 * @returns Merged request body or the original body when pageParam has no body.
 */
function mergeBodyWithPageParam(
  body: RequestFnInfo['body'],
  pageParam: unknown
): RequestFnInfo['body'] {
  if (isQueryParamsWithOptionalBody(pageParam) && 'body' in pageParam) {
    return shelfMerge<RequestFnInfo['body']>(1, body, pageParam.body);
  }

  return body;
}
