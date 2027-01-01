import type { AsyncAPIDocumentInterface } from '@qraft/asyncapi-plugin';
import type ts from 'typescript';
import type { AsyncAPIContext, AsyncAPITSOptions } from './types.js';
import { performance } from 'node:perf_hooks';
import {
  debug,
  enumCache,
  astToString as openapiAstToString,
} from 'openapi-typescript';
import transformAsyncAPISchema from './transform/index.js';
import { parseLocalJsonPointer } from './utils/json-pointer.js';

export * from './types.js';

export interface AstToStringOptions {
  fileName?: string;
  sourceText?: string;
  formatOptions?: ts.PrinterOptions;
}

/**
 * Converts TypeScript AST nodes into formatted source code.
 * @returns The printed TypeScript source string.
 */
export function astToString(
  ast: ts.Node | ts.Node[] | ts.TypeElement | ts.TypeElement[],
  options?: AstToStringOptions
): string {
  return openapiAstToString(ast, options);
}

export interface AsyncAPITSInput {
  document: AsyncAPIDocumentInterface;
  rawSchema: Record<string, unknown>;
}

/**
 * Resolves a local RFC 6901 JSON Pointer against `schema`, following chained local `$ref`s.
 *
 * @returns The resolved target value, or `undefined` if the pointer is non-local, missing, or cyclic.
 */
export function resolveRef<T>(
  schema: Record<string, unknown>,
  $ref: string
): T | undefined {
  const visited = new Set<string>();
  let currentRef = $ref;

  while (true) {
    const parts = parseLocalJsonPointer(currentRef);
    if (!parts) {
      return undefined;
    }

    const pointerKey = JSON.stringify(parts);
    if (visited.has(pointerKey)) {
      return undefined;
    }
    visited.add(pointerKey);

    let current: unknown = schema;

    for (const part of parts) {
      if (Array.isArray(current)) {
        if (!/^(?:0|[1-9]\d*)$/.test(part)) {
          return undefined;
        }
        const index = Number(part);
        if (index >= current.length) {
          return undefined;
        }
        current = current[index];
      } else if (
        current &&
        typeof current === 'object' &&
        Object.prototype.hasOwnProperty.call(current, part)
      ) {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }

    if (
      current &&
      typeof current === 'object' &&
      '$ref' in current &&
      typeof current.$ref === 'string'
    ) {
      currentRef = current.$ref;
      continue;
    }

    return current as T;
  }
}

export default function asyncapiTS(
  input: AsyncAPITSInput,
  options: AsyncAPITSOptions = {}
): ts.Node[] {
  // Clear openapi-typescript's module-level enum cache so deduplicated enums
  // cannot leak across consecutive runs (e.g., multiple APIs in `qraft redocly`).
  enumCache.clear();

  const { document, rawSchema } = input;

  const ctx: AsyncAPIContext = {
    alphabetize: options.alphabetize ?? false,
    additionalProperties: options.additionalProperties ?? false,
    defaultNonNullable: options.defaultNonNullable ?? true,
    emptyObjectsUnknown: options.emptyObjectsUnknown ?? false,
    enum: options.enum ?? false,
    enumValues: options.enumValues ?? false,
    dedupeEnums: options.dedupeEnums ?? false,
    excludeDeprecated: options.excludeDeprecated ?? false,
    exportType: options.exportType ?? false,
    immutable: options.immutable ?? false,
    propertiesRequiredByDefault: options.propertiesRequiredByDefault ?? false,
    refMetadata: options.refMetadata ?? true,
    silent: options.silent ?? false,
    transform:
      typeof options.transform === 'function' ? options.transform : undefined,
    postTransform:
      typeof options.postTransform === 'function'
        ? options.postTransform
        : undefined,
    injectFooter: [],
    document,
    rawSchema,
    resolve<T>($ref: string): T | undefined {
      return resolveRef<T>(rawSchema, $ref);
    },
  };

  const transformT = performance.now();
  try {
    const result = transformAsyncAPISchema(ctx);
    debug(
      'Completed AST transformation for AsyncAPI document',
      'asyncapi',
      performance.now() - transformT
    );

    return result;
  } finally {
    enumCache.clear();
  }
}
