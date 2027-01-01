import type {
  AsyncAPIContext,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import { tsPropertyIndex, UNKNOWN } from 'openapi-typescript';
import ts from 'typescript';
import {
  lookupRawLocalPointer,
  parseLocalJsonPointer,
} from './local-pointer.js';
import { isPlainObject, isReferenceObject } from './merge-traits.js';
import {
  isMultiFormatSchemaObject,
  isSupportedSchemaFormat,
} from './multi-format-schema.js';
import {
  areAllPropertiesOptional,
  isSchemaNodeNullable,
  isSchemaPropertyRequired,
} from './schema-optionality.js';
import { isDeprecatedEntry } from './ts.js';

export {
  lookupRawLocalPointer,
  parseLocalJsonPointer,
} from './local-pointer.js';

const ASYNCAPI_ROOT_SEGMENTS = new Set([
  'servers',
  'channels',
  'operations',
  'components',
]);

const RFC6901_ARRAY_INDEX_RE = /^(?:0|[1-9]\d*)$/;

/**
 * Builds a TypeScript indexed access type node from a local RFC 6901 JSON Pointer (`#/...`).
 *
 * @returns A TypeScript `TypeNode` referencing the target, or `unknown` for external or unsupported roots.
 * @remarks Distinguishes AsyncAPI map segments from JSON Schema subtrees so literal map keys named
 * `"properties"` are preserved while schema `"properties"` wrappers, `"$defs"`/`"definitions"` maps,
 * `"prefixItems"` tuple indices, array `"items"` keywords, and supported Multi-Format Schema
 * `"schema"` wrappers are translated accurately. When `ctx` is supplied, intermediate optional or
 * nullable nodes are wrapped in `NonNullable<...>` only when further indexed so generated references
 * always compile under strict null checks.
 */
export function buildLocalRefType(
  ref: string,
  ctx?: AsyncAPIContext
): ts.TypeNode {
  const segments = parseLocalJsonPointer(ref);
  if (!segments || segments.length === 0) {
    return UNKNOWN;
  }

  const rootSegment = segments[0];
  if (!ASYNCAPI_ROOT_SEGMENTS.has(rootSegment)) {
    return UNKNOWN;
  }

  const schemaStartIndex = getSchemaContextStartIndex(segments);
  const messageTupleIndexPos = getMessageTupleIndexPosition(segments);
  let type: ts.TypeNode = ts.factory.createTypeReferenceNode(
    ts.factory.createIdentifier(rootSegment)
  );
  let needsNonNullableForIndexing = false;

  const appendIndex = (apply: (node: ts.TypeNode) => ts.TypeNode): void => {
    if (needsNonNullableForIndexing) {
      type = wrapWithNonNullable(type);
      needsNonNullableForIndexing = false;
    }
    type = apply(type);
  };

  for (let i = 1; i < segments.length; i++) {
    const segment = segments[i];

    if (schemaStartIndex === undefined || i < schemaStartIndex) {
      if (ctx?.excludeDeprecated && i === messageTupleIndexPos) {
        const emittedIndex = resolveEmittedMessageTupleIndex(segments, i, ctx);
        if (emittedIndex === undefined) {
          return UNKNOWN;
        }
        type = addStringIndexedAccess(type, emittedIndex);
        continue;
      }
      type = addStringIndexedAccess(type, segment);
      continue;
    }

    if (ctx && i === schemaStartIndex) {
      const rootSchemaNode = lookupRawLocalPointer(
        ctx.schema,
        segments.slice(0, i)
      );
      const containerKey = segments[i - 1];
      const isOptionalMessageSchema =
        (containerKey === 'payload' || containerKey === 'headers') &&
        isPlainObject(rootSchemaNode) &&
        areAllPropertiesOptional(
          rootSchemaNode as SchemaObject | ReferenceObject,
          ctx
        );
      if (
        isOptionalMessageSchema ||
        isSchemaNodeNullable(rootSchemaNode, ctx)
      ) {
        needsNonNullableForIndexing = true;
      }
    }

    if (ctx) {
      const currentNode = lookupRawLocalPointer(
        ctx.schema,
        segments.slice(0, i)
      );
      if (
        currentNode &&
        !isReferenceObject(currentNode) &&
        isMultiFormatSchemaObject(currentNode)
      ) {
        if (
          segment === 'schema' &&
          isSupportedSchemaFormat(currentNode.schemaFormat)
        ) {
          continue;
        }
        return UNKNOWN;
      }
    }

    if (segment === 'properties') {
      if (i + 1 >= segments.length) {
        return UNKNOWN;
      }
      const propName = segments[i + 1];
      appendIndex((node) => addStringIndexedAccess(node, propName));
      if (ctx) {
        const parentNode = lookupRawLocalPointer(
          ctx.schema,
          segments.slice(0, i)
        );
        const propNode = lookupRawLocalPointer(
          ctx.schema,
          segments.slice(0, i + 2)
        );
        const isOptionalProp =
          isPlainObject(parentNode) &&
          !isSchemaPropertyRequired(parentNode, propName, propNode, ctx);
        if (isOptionalProp || isSchemaNodeNullable(propNode, ctx)) {
          needsNonNullableForIndexing = true;
        }
      }
      i += 1;
      continue;
    }

    if (
      (segment === '$defs' || segment === 'definitions') &&
      i + 1 < segments.length
    ) {
      const defName = segments[i + 1];
      appendIndex((node) => addStringIndexedAccess(node, segment));
      type = addStringIndexedAccess(type, defName);
      if (ctx) {
        const defNode = lookupRawLocalPointer(
          ctx.schema,
          segments.slice(0, i + 2)
        );
        if (isSchemaNodeNullable(defNode, ctx)) {
          needsNonNullableForIndexing = true;
        }
      }
      i += 1;
      continue;
    }

    if (segment === 'prefixItems') {
      if (
        i + 1 >= segments.length ||
        !RFC6901_ARRAY_INDEX_RE.test(segments[i + 1])
      ) {
        return UNKNOWN;
      }
      const tupleIndex = Number(segments[i + 1]);
      appendIndex((node) => addNumericIndexedAccess(node, tupleIndex));
      if (ctx) {
        const itemNode = lookupRawLocalPointer(
          ctx.schema,
          segments.slice(0, i + 2)
        );
        if (isSchemaNodeNullable(itemNode, ctx)) {
          needsNonNullableForIndexing = true;
        }
      }
      i += 1;
      continue;
    }

    if (segment === 'items') {
      if (
        i + 1 < segments.length &&
        RFC6901_ARRAY_INDEX_RE.test(segments[i + 1])
      ) {
        const tupleIndex = Number(segments[i + 1]);
        appendIndex((node) => addNumericIndexedAccess(node, tupleIndex));
        if (ctx) {
          const itemNode = lookupRawLocalPointer(
            ctx.schema,
            segments.slice(0, i + 2)
          );
          if (isSchemaNodeNullable(itemNode, ctx)) {
            needsNonNullableForIndexing = true;
          }
        }
        i += 1;
      } else {
        appendIndex((node) =>
          ts.factory.createIndexedAccessTypeNode(
            node,
            ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword)
          )
        );
        if (ctx) {
          const itemNode = lookupRawLocalPointer(
            ctx.schema,
            segments.slice(0, i + 1)
          );
          if (isSchemaNodeNullable(itemNode, ctx)) {
            needsNonNullableForIndexing = true;
          }
        }
      }
      continue;
    }

    appendIndex((node) => addStringIndexedAccess(node, segment));
  }

  return type;
}

/**
 * Builds a `FlattenedDeepRequired<root>[...]` indexed access type node for `--enum-values`.
 *
 * @returns A TypeScript `TypeNode` indexing all segments after the root strictly as literal property keys,
 * or `unknown` if `segments` does not start with a valid AsyncAPI root.
 * @remarks Unlike `buildLocalRefType`, segments are emitted TypeScript property keys rather than raw
 * JSON Schema pointers, so keys named `"properties"`, `"items"`, or `"prefixItems"` are never rewritten.
 */
export function buildEnumValuesRefType(
  segments: readonly string[],
  extractProperties?: readonly string[]
): ts.TypeNode {
  if (segments.length === 0) {
    return UNKNOWN;
  }

  const rootSegment = segments[0];
  if (!ASYNCAPI_ROOT_SEGMENTS.has(rootSegment)) {
    return UNKNOWN;
  }

  const extractSet = new Set(extractProperties ?? []);
  let type: ts.TypeNode = ts.factory.createTypeReferenceNode(
    ts.factory.createIdentifier('FlattenedDeepRequired'),
    [
      ts.factory.createTypeReferenceNode(
        ts.factory.createIdentifier(rootSegment)
      ),
    ]
  );

  for (let i = 1; i < segments.length; i++) {
    type = appendPropertyAccess(type, segments[i], extractSet);
  }

  return type;
}

/**
 * Creates a nested string-literal indexed access type node `root["seg1"]["seg2"]...`.
 *
 * @returns A TypeScript `TypeNode` indexing `root` by each segment in order.
 */
export function createIndexedAccessType(
  root: string,
  segments: readonly string[]
): ts.TypeNode {
  let type: ts.TypeNode = ts.factory.createTypeReferenceNode(root);
  for (const segment of segments) {
    type = addStringIndexedAccess(type, segment);
  }
  return type;
}

/**
 * Extracts a root channel key from a local `#/channels/<channelId>` JSON Pointer.
 *
 * @returns The decoded channel key, or `undefined` if `ref` does not match `#/channels/<channelId>`.
 */
export function extractChannelKeyFromRef(ref: string): string | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 2 ||
    segments[0] !== 'channels' ||
    !segments[1]
  ) {
    return undefined;
  }

  return segments[1];
}

/**
 * Extracts a channel key and message key from a local `#/channels/<channelId>/messages/<messageId>` JSON Pointer.
 *
 * @returns The decoded `{ channelId, messageKey }` pair, or `undefined` if `ref` does not match `#/channels/<channelId>/messages/<messageId>`.
 */
export function extractChannelMessageRef(
  ref: string
): { channelId: string; messageKey: string } | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 4 ||
    segments[0] !== 'channels' ||
    !segments[1] ||
    segments[2] !== 'messages' ||
    !segments[3]
  ) {
    return undefined;
  }

  return {
    channelId: segments[1],
    messageKey: segments[3],
  };
}

/**
 * Extracts a channel key and message key from a local
 * `#/components/channels/<channelId>/messages/<messageId>` JSON Pointer.
 *
 * @returns The decoded `{ channelId, messageKey }` pair, or `undefined` if `ref` does not match.
 */
export function extractComponentChannelMessageRef(
  ref: string
): { channelId: string; messageKey: string } | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 5 ||
    segments[0] !== 'components' ||
    segments[1] !== 'channels' ||
    !segments[2] ||
    segments[3] !== 'messages' ||
    !segments[4]
  ) {
    return undefined;
  }

  return {
    channelId: segments[2],
    messageKey: segments[4],
  };
}

/**
 * Extracts a channel message key from a local `#/channels/<channelId>/messages/<messageId>` JSON Pointer.
 *
 * @returns The decoded message key, or `undefined` if `ref` does not match `#/channels/<channelId>/messages/<messageId>`.
 */
export function extractChannelMessageKeyFromRef(
  ref: string
): string | undefined {
  return extractChannelMessageRef(ref)?.messageKey;
}

/**
 * Extracts a root server key from a local `#/servers/<serverId>` JSON Pointer.
 *
 * @returns The decoded server key, or `undefined` if `ref` does not match `#/servers/<serverId>`.
 */
export function extractServerKeyFromRef(ref: string): string | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 2 ||
    segments[0] !== 'servers' ||
    !segments[1]
  ) {
    return undefined;
  }

  return segments[1];
}

/**
 * Extracts a component key from a local `#/components/<section>/<key>` JSON Pointer.
 *
 * @returns The decoded component key, or `undefined` if `ref` does not match `#/components/<section>/<key>`.
 */
export function extractComponentKeyFromRef(
  ref: string,
  section: string
): string | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 3 ||
    segments[0] !== 'components' ||
    segments[1] !== section ||
    !segments[2]
  ) {
    return undefined;
  }

  return segments[2];
}

/**
 * Extracts a message trait key from a local `#/components/messageTraits/<traitId>` JSON Pointer.
 *
 * @returns The decoded message trait key, or `undefined` if `ref` does not match `#/components/messageTraits/<traitId>`.
 */
export function extractMessageTraitKeyFromRef(ref: string): string | undefined {
  return extractComponentKeyFromRef(ref, 'messageTraits');
}

function getSchemaContextStartIndex(
  segments: readonly string[]
): number | undefined {
  if (segments[0] === 'components') {
    if (segments[1] === 'schemas' && segments.length > 3) {
      return 3;
    }
    if (
      segments[1] === 'messages' &&
      isMessageSchemaKey(segments[3]) &&
      segments.length > 4
    ) {
      return 4;
    }
    if (
      segments[1] === 'messageTraits' &&
      segments[3] === 'headers' &&
      segments.length > 4
    ) {
      return 4;
    }
    if (
      segments[1] === 'parameters' &&
      segments[3] === 'schema' &&
      segments.length > 4
    ) {
      return 4;
    }
    if (
      (segments[1] === 'channels' ||
        segments[1] === 'operations' ||
        segments[1] === 'replies') &&
      segments[3] === 'messages' &&
      isMessageSchemaKey(segments[5]) &&
      segments.length > 6
    ) {
      return 6;
    }
    if (
      (segments[1] === 'operations' || segments[1] === 'operationTraits') &&
      segments[3] === 'reply' &&
      segments[4] === 'messages' &&
      isMessageSchemaKey(segments[6]) &&
      segments.length > 7
    ) {
      return 7;
    }
  }

  if (
    (segments[0] === 'channels' || segments[0] === 'operations') &&
    segments[2] === 'messages' &&
    isMessageSchemaKey(segments[4]) &&
    segments.length > 5
  ) {
    return 5;
  }

  if (
    segments[0] === 'operations' &&
    segments[2] === 'reply' &&
    segments[3] === 'messages' &&
    isMessageSchemaKey(segments[5]) &&
    segments.length > 6
  ) {
    return 6;
  }

  return undefined;
}

function getMessageTupleIndexPosition(
  segments: readonly string[]
): number | undefined {
  if (segments[0] === 'operations') {
    if (segments[2] === 'messages') {
      return 3;
    }
    if (segments[2] === 'reply' && segments[3] === 'messages') {
      return 4;
    }
    return undefined;
  }

  if (segments[0] === 'components') {
    if (
      (segments[1] === 'operations' || segments[1] === 'replies') &&
      segments[3] === 'messages'
    ) {
      return 4;
    }
    if (
      (segments[1] === 'operations' || segments[1] === 'operationTraits') &&
      segments[3] === 'reply' &&
      segments[4] === 'messages'
    ) {
      return 5;
    }
  }

  return undefined;
}

function resolveEmittedMessageTupleIndex(
  segments: readonly string[],
  messageIndexPos: number,
  ctx: AsyncAPIContext
): string | undefined {
  const segment = segments[messageIndexPos];
  if (!/^(?:0|[1-9]\d*)$/.test(segment)) {
    return undefined;
  }

  const messagesArray = lookupRawLocalPointer(
    ctx.schema,
    segments.slice(0, messageIndexPos)
  );
  if (!Array.isArray(messagesArray)) {
    return undefined;
  }

  const sourceIndex = Number(segment);
  if (sourceIndex >= messagesArray.length) {
    return undefined;
  }

  if (!isRetainedOperationMessage(messagesArray[sourceIndex], ctx)) {
    return undefined;
  }

  let emittedIndex = 0;
  for (let index = 0; index < sourceIndex; index++) {
    if (isRetainedOperationMessage(messagesArray[index], ctx)) {
      emittedIndex += 1;
    }
  }

  return String(emittedIndex);
}

function isRetainedOperationMessage(
  entry: unknown,
  ctx: AsyncAPIContext
): boolean {
  return (
    Boolean(entry) &&
    typeof entry === 'object' &&
    !isDeprecatedEntry(entry, ctx)
  );
}

function isMessageSchemaKey(segment: string | undefined): boolean {
  return segment === 'payload' || segment === 'headers';
}

function addStringIndexedAccess(
  node: ts.TypeNode,
  segment: string
): ts.TypeNode {
  return ts.factory.createIndexedAccessTypeNode(
    node,
    ts.factory.createLiteralTypeNode(ts.factory.createStringLiteral(segment))
  );
}

function addNumericIndexedAccess(
  node: ts.TypeNode,
  index: number
): ts.TypeNode {
  return ts.factory.createIndexedAccessTypeNode(
    node,
    ts.factory.createLiteralTypeNode(ts.factory.createNumericLiteral(index))
  );
}

function wrapWithNonNullable(type: ts.TypeNode): ts.TypeNode {
  return ts.factory.createTypeReferenceNode(
    ts.factory.createIdentifier('NonNullable'),
    [type]
  );
}

function wrapWithExtract(type: ts.TypeNode, propertyName: string): ts.TypeNode {
  return ts.factory.createTypeReferenceNode(
    ts.factory.createIdentifier('Extract'),
    [
      type,
      ts.factory.createTypeLiteralNode([
        ts.factory.createPropertySignature(
          undefined,
          tsPropertyIndex(propertyName),
          undefined,
          UNKNOWN
        ),
      ]),
    ]
  );
}

function appendPropertyAccess(
  acc: ts.TypeNode,
  propertyKey: string,
  extractSet: ReadonlySet<string>
): ts.TypeNode {
  const baseType = extractSet.has(propertyKey)
    ? wrapWithExtract(acc, propertyKey)
    : acc;
  return addStringIndexedAccess(baseType, propertyKey);
}
