import type { Readable } from 'node:stream';
// eslint-disable-next-line import-x/no-extraneous-dependencies
import type { AsyncAPIDocumentInterface } from '@asyncapi/parser';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
// eslint-disable-next-line import-x/no-extraneous-dependencies
import { Parser } from '@asyncapi/parser';
import { QraftCliError } from '@qraft/plugin';
import { load } from 'js-yaml';

export interface AsyncAPISchemaResult {
  document: AsyncAPIDocumentInterface;
  rawSchema: Record<string, unknown>;
}

/**
 * Reads and parses an AsyncAPI document from a file path, URL, or readable stream.
 *
 * @returns The parsed AsyncAPI document and raw schema object.
 * @throws {QraftCliError} When the source is empty, unreadable, unreachable, or invalid AsyncAPI.
 */
export async function readSchema(
  source: string | URL | Readable
): Promise<AsyncAPISchemaResult> {
  if (!source) {
    throw new QraftCliError(
      'Empty schema. Please specify a URL, file path, or AsyncAPI document',
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  const parser = new Parser();
  let parseResult: {
    document: AsyncAPIDocumentInterface | undefined;
    diagnostics: unknown[];
  };
  let rawSchemaSource: string | undefined;

  if (source instanceof URL) {
    if (source.protocol === 'file:') {
      rawSchemaSource = readSchemaFile(fileURLToPath(source));
      parseResult = await parseAsyncApiSource(parser, rawSchemaSource);
    } else {
      rawSchemaSource = await fetchContent(source.toString());
      parseResult = await parseAsyncApiSource(parser, rawSchemaSource);
    }
  } else if (
    typeof source === 'string' &&
    (source.startsWith('http://') || source.startsWith('https://'))
  ) {
    rawSchemaSource = await fetchContent(source);
    parseResult = await parseAsyncApiSource(parser, rawSchemaSource);
  } else if (typeof source === 'string') {
    rawSchemaSource = readSchemaFile(source);
    parseResult = await parseAsyncApiSource(parser, rawSchemaSource);
  } else {
    rawSchemaSource = await streamToString(source);
    parseResult = await parseAsyncApiSource(parser, rawSchemaSource);
  }

  const { document, diagnostics } = parseResult;

  if (!document) {
    const errors = (diagnostics as Array<{ message?: string }>)
      .filter((d) => d.message)
      .map((d) => d.message)
      .join('\n');
    throw new QraftCliError(
      `Failed to parse AsyncAPI document:\n${errors || 'Unknown error'}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }

  const rawSchema = rawSchemaSource
    ? parseRawSchema(rawSchemaSource)
    : (document.json() as Record<string, unknown>);

  return { document, rawSchema };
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

async function parseAsyncApiSource(
  parser: Parser,
  content: string
): Promise<{
  document: AsyncAPIDocumentInterface | undefined;
  diagnostics: unknown[];
}> {
  try {
    return await parser.parse(content);
  } catch (error) {
    throw new QraftCliError(
      `Failed to parse AsyncAPI document: ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

function parseRawSchema(content: string): Record<string, unknown> {
  const trimmed = content.trim();
  try {
    if (trimmed[0] === '{' || trimmed[0] === '[') {
      return JSON.parse(trimmed);
    }
    return load(trimmed) as Record<string, unknown>;
  } catch (error) {
    throw new QraftCliError(
      `Failed to parse AsyncAPI document: ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }
}

async function fetchContent(url: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new QraftCliError(
      `Failed to fetch ${url}: ${error instanceof Error ? error.message : String(error)}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA', cause: error }
    );
  }

  if (!response.ok) {
    throw new QraftCliError(
      `Failed to fetch ${url}: ${response.status} ${response.statusText}`,
      { code: 'ERR_INVALID_ASYNCAPI_SCHEMA' }
    );
  }
  return response.text();
}

async function streamToString(stream: Readable): Promise<string> {
  let result = '';
  stream.setEncoding('utf-8');
  for await (const chunk of stream) {
    result += chunk;
  }
  return result;
}
