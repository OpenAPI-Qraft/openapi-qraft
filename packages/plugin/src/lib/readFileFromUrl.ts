import type { RedoclyHttpHeader } from './loadRedoclyConfig.js';
import { readFileFromUrl as redoclyReadFileFromUrl } from '@redocly/openapi-core';

export interface ReadFileFromUrlResult {
  body: string;
  finalUrl: string;
  mimeType: string | null;
}

/**
 * Fetches a remote document using `@redocly/openapi-core`'s `readFileFromUrl`,
 * applying Redocly `resolve.http.headers` matching and preserving the final URL
 * after HTTP redirects.
 *
 * @returns The fetched response text (`body`), resolved `finalUrl` without URL fragments,
 * and `mimeType`.
 * @throws When the underlying fetch or Redocly HTTP loader fails.
 * @remarks
 * HTTP redirects intentionally follow standard Fetch and Redocly `readFileFromUrl`
 * behavior for parity with OpenAPI schema resolution: `fetch` strips `Authorization`
 * on cross-origin redirects, while custom headers (such as `X-API-KEY`) matched on
 * the initial URL are forwarded across redirects by `fetch`. Follow-up relative
 * `$ref` requests are matched by Redocly against the redirected `finalUrl`.
 * Prefer `Authorization` or avoid cross-origin redirects when scoping secrets to
 * specific hosts.
 */
export async function readFileFromUrl(
  url: string,
  httpHeaders?: readonly RedoclyHttpHeader[]
): Promise<ReadFileFromUrlResult> {
  let finalUrl = stripUrlFragment(url);

  const customFetch = async (
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> => {
    const response = await fetch(input, init);
    if (typeof response.url === 'string' && response.url.length > 0) {
      finalUrl = stripUrlFragment(response.url);
    }
    return response;
  };

  const { body, mimeType } = await redoclyReadFileFromUrl(url, {
    headers: httpHeaders ? [...httpHeaders] : [],
    customFetch,
  });

  return {
    body: String(body),
    finalUrl,
    mimeType: typeof mimeType === 'string' ? mimeType : null,
  };
}

function stripUrlFragment(value: string): string {
  try {
    const parsed = new URL(value);
    parsed.hash = '';
    return parsed.href;
  } catch {
    return value;
  }
}
