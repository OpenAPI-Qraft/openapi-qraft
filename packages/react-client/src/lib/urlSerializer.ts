import type {
  OperationSchema,
  RequestFnInfo,
} from '@openapi-qraft/tanstack-query-react-types';

/**
 * Serializes the given schema and request payload into a URL string.
 *
 * This function is implemented according to the URI Template standard
 * defined in RFC 6570. It supports the expansion of path and query parameters,
 * correctly handling empty arrays, `null`, and `undefined` values by ignoring
 * them during the expansion process, as specified by the standard.
 *
 * For more information, refer to the official documentation:
 * https://datatracker.ietf.org/doc/html/rfc6570
 *
 * @param schema - The operation schema containing the URL template and method.
 * @param info - The request payload including baseUrl, path parameters, and query parameters.
 * @returns The fully constructed URL string.
 */
export function urlSerializer(
  schema: OperationSchema,
  info: Pick<RequestFnInfo, 'baseUrl' | 'parameters'>
): string {
  const path = schema.url.replace(
    /{(.*?)}/g,
    (substring: string, group: string) => {
      if (
        info.parameters?.path &&
        Object.prototype.hasOwnProperty.call(info.parameters.path, group)
      ) {
        return encodeURIComponent(String(info.parameters?.path[group]));
      }
      return substring;
    }
  );

  const baseUrl = info.baseUrl ?? '';

  if (info.parameters?.query) {
    return `${baseUrl}${path}${getQueryString(info.parameters.query)}`;
  }

  return `${baseUrl}${path}`;
}

function getQueryString(params: Record<string, any>): string {
  const search = new URLSearchParams();

  const walk = (prefix: string, value: any) => {
    if (value == null) return;
    if (value instanceof Date)
      return search.append(prefix, value.toISOString());
    if (Array.isArray(value)) return value.forEach((v) => walk(prefix, v));
    if (typeof value === 'object') {
      return Object.entries(value).forEach(([k, v]) =>
        walk(`${prefix}[${k}]`, v)
      );
    }
    search.append(prefix, String(value));
  };

  Object.entries(params).forEach(([k, v]) => walk(k, v));

  const searchString = search.toString();

  return searchString ? `?${searchString}` : '';
}
