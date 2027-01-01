import type { Readable } from 'node:stream';
import type { RedoclyHttpHeader } from '@qraft/plugin/lib/loadRedoclyConfig';
import type { AsyncAPISchemaObject } from './bundleAsyncAPIDocument.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { QraftCliError } from '@qraft/plugin';
import { load } from 'js-yaml';
import {
  bundleAsyncAPIDocument,
  isPlainObject,
} from './bundleAsyncAPIDocument.js';

export type { AsyncAPISchemaObject };

export interface ReadSchemaOptions {
  /** Optional Redocly `resolve.http.headers` rules applied only to matching HTTP(S) URLs. */
  httpHeaders?: readonly RedoclyHttpHeader[];
}

const ASYNCAPI_V3_VERSION_PATTERN = /^3\.\d+\.\d+(?:[-+].*)?$/;
const MAX_HTTP_REDIRECTS = 10;
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

/**
 * Reads, validates the AsyncAPI 3.x version of, and bundles external `$ref`s in
 * an AsyncAPI document from a file path, URL, or readable stream.
 *
 * @returns The bundled AsyncAPI 3.x schema object.
 * @throws {QraftCliError} When the source is empty, unreadable, unreachable,
 * invalid YAML/JSON, not an AsyncAPI 3.x document, or contains an unresolvable `$ref`.
 */
export async function readSchema(
  source: string | URL | Readable,
  options: ReadSchemaOptions = {}
): Promise<AsyncAPISchemaObject> {
  if (!source) {
    throw new QraftCliError(
      'Empty schema. Please specify a URL, file path, or AsyncAPI document',
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  const { content, baseUri, sourceLabel } = await readSourceContent(
    source,
    options.httpHeaders
  );

  const parsed = parseYamlOrJson(content, sourceLabel);
  const rootDocument = assertAsyncAPI3Document(parsed, sourceLabel);

  return bundleAsyncAPIDocument(rootDocument, {
    baseUri,
    loadDocument: async (canonicalUri) => {
      const loaded = await loadCanonicalUriContent(
        canonicalUri,
        options.httpHeaders
      );
      return {
        document: parseYamlOrJson(loaded.content, loaded.finalUri),
        finalUri: loaded.finalUri,
      };
    },
  });
}

/**
 * Resolves Redocly `resolve.http.headers` entries matching `url`.
 *
 * @returns A header map containing only entries whose `matches` pattern matches `url`.
 * @remarks Replicates Redocly's URL pattern matching semantics and deduplicates header
 * names case-insensitively so later rules override earlier rules and credentials are
 * never sent to non-matching hosts.
 */
export function resolveHttpHeadersForUrl(
  url: string,
  httpHeaders?: readonly RedoclyHttpHeader[],
  env: NodeJS.ProcessEnv = process.env
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!httpHeaders?.length) {
    return headers;
  }

  const headerNameByLowerCase = new Map<string, string>();

  for (const header of httpHeaders) {
    if (!matchHttpHeaderUrl(url, header.matches)) {
      continue;
    }

    let resolvedValue: string | undefined;
    if (header.envVariable !== undefined) {
      resolvedValue = env[header.envVariable] ?? '';
    } else if (header.value !== undefined) {
      resolvedValue = header.value;
    }

    if (resolvedValue === undefined) {
      continue;
    }

    const lowerCaseName = header.name.toLowerCase();
    const previousName = headerNameByLowerCase.get(lowerCaseName);
    if (previousName && previousName !== header.name) {
      delete headers[previousName];
    }
    headerNameByLowerCase.set(lowerCaseName, header.name);
    headers[header.name] = resolvedValue;
  }

  return headers;
}

/**
 * Matches an HTTP(S) URL against a Redocly `resolve.http.headers[].matches` glob pattern.
 *
 * @returns `true` if `url` matches `pattern`.
 */
export function matchHttpHeaderUrl(url: string, pattern: string): boolean {
  const hasProtocol = /^https?:\/\//i.test(pattern);
  const normalizedPattern = hasProtocol
    ? pattern.replace(/^https?:\/\//i, (prefix) => prefix.toLowerCase())
    : pattern;
  const candidate = hasProtocol
    ? url.replace(/^https?:\/\//i, (prefix) => prefix.toLowerCase())
    : url.replace(/^https?:\/\//i, '');

  return compileGlobPattern(normalizedPattern).test(candidate);
}

async function readSourceContent(
  source: string | URL | Readable,
  httpHeaders?: readonly RedoclyHttpHeader[]
): Promise<{
  content: string;
  baseUri: string | undefined;
  sourceLabel: string;
}> {
  if (source instanceof URL) {
    if (source.protocol === 'file:') {
      const resolvedPath = resolveFileUrlPath(source);
      return {
        content: readSchemaFile(resolvedPath),
        baseUri: pathToFileURL(resolvedPath).href,
        sourceLabel: resolvedPath,
      };
    }

    if (source.protocol === 'http:' || source.protocol === 'https:') {
      const normalizedUrl = stripFragment(source);
      const { content, finalUrl } = await fetchContent(
        normalizedUrl,
        httpHeaders
      );
      return {
        content,
        baseUri: finalUrl,
        sourceLabel: finalUrl,
      };
    }

    throw new QraftCliError(
      `Unsupported URL protocol "${source.protocol}" for AsyncAPI document "${source.href}".`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  if (typeof source === 'string') {
    if (/^https?:\/\//i.test(source)) {
      const normalizedUrl = stripFragment(parseSourceUrl(source));
      const { content, finalUrl } = await fetchContent(
        normalizedUrl,
        httpHeaders
      );
      return {
        content,
        baseUri: finalUrl,
        sourceLabel: finalUrl,
      };
    }

    if (/^file:\/\//i.test(source)) {
      const resolvedPath = resolveFileUrlPath(parseSourceUrl(source));
      return {
        content: readSchemaFile(resolvedPath),
        baseUri: pathToFileURL(resolvedPath).href,
        sourceLabel: resolvedPath,
      };
    }

    const resolvedPath = path.resolve(source);
    return {
      content: readSchemaFile(resolvedPath),
      baseUri: pathToFileURL(resolvedPath).href,
      sourceLabel: resolvedPath,
    };
  }

  return {
    content: await streamToString(source),
    baseUri: undefined,
    sourceLabel: '<stdin>',
  };
}

async function loadCanonicalUriContent(
  canonicalUri: string,
  httpHeaders?: readonly RedoclyHttpHeader[]
): Promise<{ content: string; finalUri: string }> {
  const parsedUrl = parseSourceUrl(canonicalUri);
  if (parsedUrl.protocol === 'file:') {
    return {
      content: readSchemaFile(resolveFileUrlPath(parsedUrl)),
      finalUri: canonicalUri,
    };
  }

  const { content, finalUrl } = await fetchContent(canonicalUri, httpHeaders);
  return { content, finalUri: finalUrl };
}

function parseSourceUrl(value: string): URL {
  try {
    return new URL(value);
  } catch (error) {
    throw new QraftCliError(
      `Invalid AsyncAPI document URL "${value}": ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

function resolveFileUrlPath(url: URL): string {
  try {
    return path.resolve(fileURLToPath(url));
  } catch (error) {
    throw new QraftCliError(
      `Invalid file URL "${url.href}": ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

function readSchemaFile(filePath: string): string {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (error) {
    throw new QraftCliError(
      `Failed to read AsyncAPI document "${filePath}": ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

function parseYamlOrJson(content: string, sourceLabel: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new QraftCliError(
      `Failed to parse AsyncAPI document "${sourceLabel}": document is empty.`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  if (trimmed[0] === '{' || trimmed[0] === '[') {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Fall back to YAML parser to support flow-style YAML (e.g. `{ asyncapi: '3.0.0' }`).
    }
  }

  try {
    return load(content);
  } catch (error) {
    throw new QraftCliError(
      `Failed to parse AsyncAPI document "${sourceLabel}": ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

function assertAsyncAPI3Document(
  parsed: unknown,
  sourceLabel: string
): AsyncAPISchemaObject {
  if (!isPlainObject(parsed)) {
    throw new QraftCliError(
      `Invalid AsyncAPI document "${sourceLabel}": expected a JSON or YAML object.`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  const version = parsed.asyncapi;
  if (typeof version !== 'string' || version.trim() === '') {
    throw new QraftCliError(
      `Invalid AsyncAPI document "${sourceLabel}": missing or non-string "asyncapi" version field.`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  if (!ASYNCAPI_V3_VERSION_PATTERN.test(version)) {
    throw new QraftCliError(
      `Only AsyncAPI 3.x documents are supported; received "${version}" in "${sourceLabel}".`,
      { code: 'ERR_UNSUPPORTED_ASYNCAPI_VERSION' }
    );
  }

  return parsed;
}

async function fetchContent(
  url: string,
  httpHeaders?: readonly RedoclyHttpHeader[]
): Promise<{ content: string; finalUrl: string }> {
  let currentUrl = url;

  for (let redirectCount = 0; ; redirectCount++) {
    const headers = resolveHttpHeadersForUrl(currentUrl, httpHeaders);
    const requestInit: RequestInit = {
      redirect: 'manual',
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
    };

    let response: Response;
    try {
      response = await fetch(currentUrl, requestInit);
    } catch (error) {
      throw new QraftCliError(
        `Failed to fetch ${currentUrl}: ${error instanceof Error ? error.message : String(error)}`,
        { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
      );
    }

    if (REDIRECT_STATUS_CODES.has(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        throw new QraftCliError(
          `Failed to fetch ${currentUrl}: redirect ${response.status} missing Location header`,
          { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
        );
      }

      if (redirectCount >= MAX_HTTP_REDIRECTS) {
        throw new QraftCliError(
          `Failed to fetch ${url}: exceeded maximum of ${MAX_HTTP_REDIRECTS} HTTP redirects`,
          { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
        );
      }

      const nextUrl = resolveRedirectUrl(location, currentUrl);
      if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
        throw new QraftCliError(
          `Refused to follow HTTP redirect from "${currentUrl}" to unsupported protocol "${nextUrl.protocol}".`,
          { code: 'ERR_FORBIDDEN_REF_SCHEME' }
        );
      }

      currentUrl = stripFragment(nextUrl);
      continue;
    }

    if (!response.ok) {
      throw new QraftCliError(
        `Failed to fetch ${currentUrl}: ${response.status} ${response.statusText}`,
        { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
      );
    }

    return {
      content: await response.text(),
      finalUrl: currentUrl,
    };
  }
}

function resolveRedirectUrl(location: string, currentUrl: string): URL {
  try {
    return new URL(location, currentUrl);
  } catch (error) {
    throw new QraftCliError(
      `Invalid redirect Location "${location}" returned by "${currentUrl}".`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

async function streamToString(stream: Readable): Promise<string> {
  let result = '';
  stream.setEncoding('utf-8');
  for await (const chunk of stream) {
    result += chunk;
  }
  return result;
}

function stripFragment(url: URL): string {
  const copy = new URL(url.href);
  copy.hash = '';
  return copy.href;
}

function compileGlobPattern(pattern: string): RegExp {
  return new RegExp(`^${compileGlobBody(pattern)}$`);
}

function compileGlobBody(pattern: string): string {
  let regexSource = '';

  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];

    if (char === '*') {
      if (pattern[index + 1] === '*') {
        const atSegmentStart = index === 0 || pattern[index - 1] === '/';
        if (atSegmentStart && pattern[index + 2] === '/') {
          regexSource += '(?:.*/)?';
          index += 2;
        } else {
          regexSource += '.*';
          index += 1;
        }
      } else {
        regexSource += '[^/]*';
      }
      continue;
    }

    if (char === '?') {
      regexSource += '[^/]';
      continue;
    }

    if (char === '{') {
      const closeIndex = findMatchingBrace(pattern, index);
      if (closeIndex !== -1) {
        const branches = splitTopLevelBraceAlternatives(
          pattern.slice(index + 1, closeIndex)
        ).map(compileGlobBody);
        regexSource += `(?:${branches.join('|')})`;
        index = closeIndex;
        continue;
      }
    }

    regexSource += escapeRegexLiteral(char);
  }

  return regexSource;
}

function findMatchingBrace(pattern: string, openIndex: number): number {
  let depth = 0;
  for (let index = openIndex; index < pattern.length; index++) {
    if (pattern[index] === '{') {
      depth += 1;
    } else if (pattern[index] === '}') {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

function splitTopLevelBraceAlternatives(content: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let index = 0; index < content.length; index++) {
    const char = content[index];
    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
    } else if (char === ',' && depth === 0) {
      parts.push(content.slice(start, index));
      start = index + 1;
    }
  }

  parts.push(content.slice(start));
  return parts;
}

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
