import type { HeadersOptions } from '@openapi-qraft/tanstack-query-react-types';

/**
 * Merges multiple header sources into a new `Headers` instance.
 * `null` values delete the corresponding header; `undefined` values are skipped.
 * @param allHeaders - Header objects or `Headers` instances to merge from left to right.
 * @returns A new `Headers` instance containing the merged headers.
 */
export function mergeHeaders(
  ...allHeaders: (HeadersOptions | undefined)[]
): Headers {
  const headers = new Headers();

  for (const headerSet of allHeaders) {
    if (!headerSet || typeof headerSet !== 'object') {
      continue;
    }

    let headersIterator: Iterable<readonly [string, any]>;
    if (headerSet instanceof Headers) {
      headersIterator = headerSet.entries();
    } else if (Array.isArray(headerSet)) {
      headersIterator = headerSet;
    } else {
      headersIterator = Object.entries(headerSet);
    }

    for (const [headerKey, headerValue] of headersIterator) {
      if (headerValue === null) {
        headers.delete(headerKey);
      } else if (headerValue !== undefined) {
        headers.set(headerKey, headerValue);
      }
    }
  }

  return headers;
}
