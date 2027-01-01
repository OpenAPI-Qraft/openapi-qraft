import type { AsyncAPIContext, ReferenceObject } from '../types.js';
import { addJSDocComment } from 'openapi-typescript';
import ts from 'typescript';
import { parseLocalJsonPointer } from './json-pointer.js';

export interface SchemaDocCommentSource {
  title?: string;
  summary?: string;
  description?: string;
  default?: unknown;
  deprecated?: boolean;
  examples?: unknown[];
}

/**
 * Checks whether an unknown value is a local or external AsyncAPI Reference Object (`{ $ref: string }`).
 *
 * @returns `true` when `value` is a non-null plain object with a string `$ref` property.
 */
export function isReferenceObject(value: unknown): value is ReferenceObject {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    '$ref' in value &&
    typeof value.$ref === 'string'
  );
}

/**
 * Checks whether an entry (inline or `$ref`) should be omitted under `--exclude-deprecated`.
 *
 * @returns `true` when `ctx.excludeDeprecated` is enabled and either the inline entry is
 * marked `deprecated` or its `$ref` chain terminates at a top-level component/root entry
 * that `getEntries` excludes (while preserving references to nested `$defs` entries that
 * remain emitted).
 */
export function isDeprecatedEntry(
  entry: unknown,
  ctx: AsyncAPIContext
): boolean {
  if (!ctx.excludeDeprecated || !entry || typeof entry !== 'object') {
    return false;
  }

  if (!isReferenceObject(entry)) {
    return Boolean((entry as { deprecated?: boolean }).deprecated);
  }

  const visited = new Set<string>();
  let currentRef = entry.$ref;

  while (true) {
    const parts = parseLocalJsonPointer(currentRef);
    if (!parts || !isExcludablePointer(parts)) {
      return false;
    }

    const visitKey = JSON.stringify(parts);
    if (visited.has(visitKey)) {
      return false;
    }
    visited.add(visitKey);

    const target = lookupRawLocalPointer(ctx.schema, parts);
    if (!target || typeof target !== 'object') {
      return false;
    }

    if ((target as { deprecated?: boolean }).deprecated === true) {
      return true;
    }

    if (isReferenceObject(target)) {
      currentRef = target.$ref;
      continue;
    }

    return false;
  }
}

function isExcludablePointer(parts: readonly string[]): boolean {
  if (parts.length === 3 && parts[0] === 'components') {
    return true;
  }

  if (
    parts.length === 2 &&
    (parts[0] === 'servers' ||
      parts[0] === 'channels' ||
      parts[0] === 'operations')
  ) {
    return true;
  }

  if (
    parts.length === 4 &&
    parts[0] === 'channels' &&
    parts[2] === 'parameters'
  ) {
    return true;
  }

  if (
    parts.length === 5 &&
    parts[0] === 'components' &&
    parts[1] === 'channels' &&
    parts[3] === 'parameters'
  ) {
    return true;
  }

  return parts.length >= 5 && parts[parts.length - 2] === 'properties';
}

function lookupRawLocalPointer(
  schema: Record<string, unknown>,
  parts: readonly string[]
): unknown {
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

  return current;
}

/**
 * Attaches clean TSDoc (`title`, `summary`, `description`, `default`, `deprecated`, `examples`)
 * to a property signature without passing `enum` (preventing `@enum {unknown}`).
 *
 * @returns Nothing; mutates the AST node's leading comments in place.
 */
export function addSchemaDocComment(
  source: SchemaDocCommentSource,
  node: ts.PropertySignature
): void {
  addJSDocComment(
    {
      title: source.title,
      summary: source.summary,
      description: source.description,
      default: source.default,
      deprecated: source.deprecated,
      examples: source.examples,
    },
    node
  );
}

/**
 * Creates a tuple type node, wrapping it in `readonly` when `immutable` is enabled.
 *
 * @returns A TypeScript tuple `TypeNode`, or a `readonly` tuple type operator when `immutable` is `true`.
 */
export function createTupleType(
  elements: readonly ts.TypeNode[],
  immutable: boolean
): ts.TypeNode {
  const tuple = ts.factory.createTupleTypeNode(elements);
  return immutable
    ? ts.factory.createTypeOperatorNode(ts.SyntaxKind.ReadonlyKeyword, tuple)
    : tuple;
}
