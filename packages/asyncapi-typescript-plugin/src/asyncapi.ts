import type { AsyncAPISchemaObject } from '@qraft/asyncapi-plugin';
import type ts from 'typescript';
import type { AsyncAPIContext, AsyncAPITSOptions } from './types.js';
import { performance } from 'node:perf_hooks';
import {
  debug,
  enumCache,
  astToString as openapiAstToString,
} from 'openapi-typescript';
import transformAsyncAPISchema from './transform/index.js';
import {
  lookupRawLocalPointer,
  parseLocalJsonPointer,
} from './utils/json-pointer.js';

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

/**
 * Resolves a local RFC 6901 JSON Pointer against `schema`, following chained local `$ref`s.
 *
 * @returns The resolved target value, or `undefined` if the pointer is non-local, missing, or cyclic.
 */
export function resolveRef<T>(
  schema: AsyncAPISchemaObject,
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

    const current = lookupRawLocalPointer(schema, parts);
    if (current === undefined) {
      return undefined;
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
  schema: AsyncAPISchemaObject,
  options: AsyncAPITSOptions = {}
): ts.Node[] {
  // Clear openapi-typescript's module-level enum cache so deduplicated enums
  // cannot leak across consecutive runs (e.g., multiple APIs in `qraft redocly`).
  enumCache.clear();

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
    schema,
    resolve<T>($ref: string): T | undefined {
      return resolveRef<T>(schema, $ref);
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
