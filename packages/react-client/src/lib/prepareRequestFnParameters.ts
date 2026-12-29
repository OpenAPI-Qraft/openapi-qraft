import type { RequestFnInfo } from './requestFn.js';
import { isPlainObject, shelfMerge } from './shelfMerge.js';

type QueryParamsWithOptionalBody = NonNullable<RequestFnInfo['parameters']> & {
  readonly body?: RequestFnInfo['body'];
};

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
  const base: QueryParamsWithOptionalBody | undefined = isPlainObject(
    queryParams
  )
    ? queryParams
    : undefined;
  const page: QueryParamsWithOptionalBody | undefined =
    infinite && isPlainObject(pageParam) ? pageParam : undefined;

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
        ? shelfMerge(1, base.body, page.body)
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

function mergeParameters(
  base: QueryParamsWithOptionalBody,
  page: QueryParamsWithOptionalBody
): RequestFnInfo['parameters'] {
  let merged: Record<string, unknown> | undefined;

  for (const [key, value] of Object.entries(page)) {
    if (key === 'body') continue;

    if (!merged) {
      let copied: Record<string, unknown> | undefined;
      for (const [baseKey, baseValue] of Object.entries(base)) {
        if (baseKey === 'body') continue;
        copied ??= {};
        copied[baseKey] = baseValue;
      }
      if (!copied) return omitBody(page);
      merged = copied;
    }

    const baseValue = merged[key];
    merged[key] =
      isPlainObject(baseValue) && isPlainObject(value)
        ? shelfMerge(1, baseValue, value)
        : value;
  }

  return merged ?? omitBody(base);
}
