import type { Readable } from 'node:stream';
import type { RedoclyHttpHeader } from '@qraft/plugin/lib/loadRedoclyConfig';
import type { AsyncAPISchemaObject } from './bundleAsyncAPIDocument.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { isExpectedCliError, QraftCliError } from '@qraft/plugin';
import { readFileFromUrl } from '@qraft/plugin/lib/readFileFromUrl';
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
  let fetched: { body: string; finalUrl: string };
  try {
    fetched = await readFileFromUrl(url, httpHeaders);
  } catch (error) {
    if (isExpectedCliError(error)) {
      throw error;
    }

    const detail = error instanceof Error ? error.message : String(error);
    const message = detail.startsWith('Failed to load ')
      ? detail
      : `Failed to fetch ${url}: ${detail}`;

    throw new QraftCliError(message, {
      code: 'ERR_INVALID_ASYNCAPI_SCHEMA',
      cause: error,
    });
  }

  const finalUrl = parseSourceUrl(fetched.finalUrl);
  if (finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') {
    throw new QraftCliError(
      `Refused to resolve HTTP response from "${url}" with unsupported protocol "${finalUrl.protocol}".`,
      { code: 'ERR_FORBIDDEN_REF_SCHEME' }
    );
  }

  return {
    content: fetched.body,
    finalUrl: stripFragment(finalUrl),
  };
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
