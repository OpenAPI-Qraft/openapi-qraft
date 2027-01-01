import type {
  AsyncAPIContext,
  AsyncAPIMessageTraitObject,
  ReferenceObject,
} from '../types.js';
import { addJSDocComment } from 'openapi-typescript';
import ts from 'typescript';
import {
  lookupRawLocalPointer,
  parseLocalJsonPointer,
} from './local-pointer.js';
import {
  applyTraits,
  isPlainObject,
  isReferenceObject,
  resolveTraits,
} from './merge-traits.js';
import { resolveEffectiveMessageHeaders } from './message-headers.js';
import {
  isMultiFormatSchemaObject,
  unwrapMultiFormatSchema,
} from './multi-format-schema.js';

export { isReferenceObject } from './merge-traits.js';

export interface SchemaDocCommentSource {
  title?: string;
  summary?: string;
  description?: string;
  default?: unknown;
  deprecated?: boolean;
  examples?: unknown[];
}

/**
 * Checks whether an entry (inline or `$ref`) should be omitted under `--exclude-deprecated`.
 *
 * @returns `true` when `ctx.excludeDeprecated` is enabled and either the inline entry is
 * effectively `deprecated` (including via applied `traits`) or its `$ref` chain targets
 * or traverses an excludable entry that is omitted (while preserving references to nested
 * `$defs` entries whose owning container remains emitted).
 */
export function isDeprecatedEntry(
  entry: unknown,
  ctx: AsyncAPIContext
): boolean {
  return isDeprecatedEntryInternal(entry, ctx, new Set());
}

function isDeprecatedEntryInternal(
  entry: unknown,
  ctx: AsyncAPIContext,
  visited: ReadonlySet<string>
): boolean {
  if (!ctx.excludeDeprecated || !entry || typeof entry !== 'object') {
    return false;
  }

  if (!isReferenceObject(entry)) {
    return isEffectiveDeprecatedObject(entry, ctx, visited);
  }

  const nextVisited = new Set(visited);
  let currentRef = entry.$ref;

  while (true) {
    const parts = parseLocalJsonPointer(currentRef);
    if (!parts) {
      return false;
    }

    const visitKey = JSON.stringify(parts);
    if (nextVisited.has(visitKey)) {
      return false;
    }
    nextVisited.add(visitKey);

    for (let prefixLen = 2; prefixLen < parts.length; prefixLen++) {
      const prefix = parts.slice(0, prefixLen);
      if (!isExcludablePointer(prefix)) {
        continue;
      }

      const mergedHeadersDeprecated = getMergedMessageHeadersDeprecation(
        prefix,
        ctx,
        nextVisited
      );
      if (mergedHeadersDeprecated !== undefined) {
        if (mergedHeadersDeprecated) {
          return true;
        }
        continue;
      }

      const prefixTarget = lookupRawLocalPointer(ctx.schema, prefix);
      if (
        prefixTarget &&
        typeof prefixTarget === 'object' &&
        isDeprecatedEntryInternal(prefixTarget, ctx, nextVisited)
      ) {
        return true;
      }
    }

    if (!isExcludablePointer(parts)) {
      return false;
    }

    const mergedHeadersDeprecated = getMergedMessageHeadersDeprecation(
      parts,
      ctx,
      nextVisited
    );
    if (mergedHeadersDeprecated !== undefined) {
      return mergedHeadersDeprecated;
    }

    const target = lookupRawLocalPointer(ctx.schema, parts);
    if (!target || typeof target !== 'object') {
      return false;
    }

    if (isReferenceObject(target)) {
      currentRef = target.$ref;
      continue;
    }

    return isEffectiveDeprecatedObject(target, ctx, nextVisited);
  }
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

function isEffectiveDeprecatedObject(
  target: object,
  ctx: AsyncAPIContext,
  visited: ReadonlySet<string>
): boolean {
  if (
    'traits' in target &&
    Array.isArray((target as { traits?: unknown }).traits)
  ) {
    const merged = applyTraits(
      target as { traits?: readonly (object | ReferenceObject)[] },
      ctx
    );
    return (merged as { deprecated?: unknown }).deprecated === true;
  }

  if ((target as { deprecated?: unknown }).deprecated === true) {
    return true;
  }

  if (isMultiFormatSchemaObject(target)) {
    const unwrapped = unwrapMultiFormatSchema(target);
    if (unwrapped.supported) {
      return isDeprecatedEntryInternal(unwrapped.schema, ctx, visited);
    }
  }

  return false;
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

  if (
    parts.length === 4 &&
    parts[0] === 'components' &&
    parts[1] === 'messages' &&
    isMessageSchemaKey(parts[3])
  ) {
    return true;
  }

  if (
    parts.length === 4 &&
    parts[0] === 'components' &&
    parts[1] === 'messageTraits' &&
    parts[3] === 'headers'
  ) {
    return true;
  }

  if (
    (parts[0] === 'channels' || parts[0] === 'operations') &&
    isMessageEntryOrSchema(parts, 2)
  ) {
    return true;
  }

  if (
    parts[0] === 'operations' &&
    parts[2] === 'reply' &&
    isMessageEntryOrSchema(parts, 3)
  ) {
    return true;
  }

  if (
    parts[0] === 'components' &&
    (parts[1] === 'channels' ||
      parts[1] === 'operations' ||
      parts[1] === 'replies') &&
    isMessageEntryOrSchema(parts, 3)
  ) {
    return true;
  }

  if (
    parts[0] === 'components' &&
    (parts[1] === 'operations' || parts[1] === 'operationTraits') &&
    parts[3] === 'reply' &&
    isMessageEntryOrSchema(parts, 4)
  ) {
    return true;
  }

  if (
    (parts.length === 3 && parts[0] === 'operations' && parts[2] === 'reply') ||
    (parts.length === 4 &&
      parts[0] === 'components' &&
      (parts[1] === 'operations' || parts[1] === 'operationTraits') &&
      parts[3] === 'reply')
  ) {
    return true;
  }

  return parts.length >= 5 && parts[parts.length - 2] === 'properties';
}

function isMessageSchemaKey(segment: string | undefined): boolean {
  return segment === 'payload' || segment === 'headers';
}

function isMessageHeadersPointer(parts: readonly string[]): boolean {
  return (
    parts[parts.length - 1] === 'headers' &&
    ((parts.length === 4 &&
      parts[0] === 'components' &&
      parts[1] === 'messages') ||
      (parts.length === 5 &&
        (parts[0] === 'channels' || parts[0] === 'operations') &&
        parts[2] === 'messages') ||
      (parts.length === 6 &&
        parts[0] === 'operations' &&
        parts[2] === 'reply' &&
        parts[3] === 'messages') ||
      (parts.length === 6 &&
        parts[0] === 'components' &&
        (parts[1] === 'channels' ||
          parts[1] === 'operations' ||
          parts[1] === 'replies') &&
        parts[3] === 'messages') ||
      (parts.length === 7 &&
        parts[0] === 'components' &&
        (parts[1] === 'operations' || parts[1] === 'operationTraits') &&
        parts[3] === 'reply' &&
        parts[4] === 'messages'))
  );
}

function getMergedMessageHeadersDeprecation(
  parts: readonly string[],
  ctx: AsyncAPIContext,
  visited: ReadonlySet<string>
): boolean | undefined {
  if (!isMessageHeadersPointer(parts)) {
    return undefined;
  }

  const owner = lookupRawLocalPointer(ctx.schema, parts.slice(0, -1));
  if (
    !isPlainObject(owner) ||
    !Array.isArray(owner.traits) ||
    owner.traits.length === 0
  ) {
    return undefined;
  }

  const { traits, ...messageWithoutTraits } = owner;
  const resolvedTraits = resolveTraits<AsyncAPIMessageTraitObject>(traits, ctx);
  const effectiveHeaders = resolveEffectiveMessageHeaders(
    resolvedTraits,
    messageWithoutTraits,
    ctx
  );
  switch (effectiveHeaders.status) {
    case 'empty':
    case 'unresolved-ref':
      return false;
    case 'unsupported-format':
      return isDeprecatedEntryInternal(effectiveHeaders.schema, ctx, visited);
    case 'single':
    case 'merged':
      return isDeprecatedEntryInternal(effectiveHeaders.value, ctx, visited);
  }
}

function isMessageEntryOrSchema(
  parts: readonly string[],
  messagesIndex: number
): boolean {
  if (parts[messagesIndex] !== 'messages') {
    return false;
  }

  return (
    parts.length === messagesIndex + 2 ||
    (parts.length === messagesIndex + 3 &&
      isMessageSchemaKey(parts[messagesIndex + 2]))
  );
}
