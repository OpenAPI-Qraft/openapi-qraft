import { tsPropertyIndex, UNKNOWN } from 'openapi-typescript';
import ts from 'typescript';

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
 * `"prefixItems"` tuple indices, and array `"items"` keywords are translated accurately.
 */
export function buildLocalRefType(ref: string): ts.TypeNode {
  const segments = parseLocalJsonPointer(ref);
  if (!segments || segments.length === 0) {
    return UNKNOWN;
  }

  const rootSegment = segments[0];
  if (!ASYNCAPI_ROOT_SEGMENTS.has(rootSegment)) {
    return UNKNOWN;
  }

  const schemaStartIndex = getSchemaContextStartIndex(segments);
  let type: ts.TypeNode = ts.factory.createTypeReferenceNode(
    ts.factory.createIdentifier(rootSegment)
  );

  for (let i = 1; i < segments.length; i++) {
    const segment = segments[i];

    if (schemaStartIndex === undefined || i < schemaStartIndex) {
      type = addStringIndexedAccess(type, segment);
      continue;
    }

    if (segment === 'properties') {
      if (i + 1 >= segments.length) {
        return UNKNOWN;
      }
      type = addStringIndexedAccess(type, segments[i + 1]);
      i += 1;
      continue;
    }

    if (
      (segment === '$defs' || segment === 'definitions') &&
      i + 1 < segments.length
    ) {
      type = addStringIndexedAccess(type, segment);
      type = addStringIndexedAccess(type, segments[i + 1]);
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
      type = addNumericIndexedAccess(type, Number(segments[i + 1]));
      i += 1;
      continue;
    }

    if (segment === 'items') {
      if (
        i + 1 < segments.length &&
        RFC6901_ARRAY_INDEX_RE.test(segments[i + 1])
      ) {
        type = addNumericIndexedAccess(type, Number(segments[i + 1]));
        i += 1;
      } else {
        type = ts.factory.createIndexedAccessTypeNode(
          type,
          ts.factory.createKeywordTypeNode(ts.SyntaxKind.NumberKeyword)
        );
      }
      continue;
    }

    type = addStringIndexedAccess(type, segment);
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
 * Parses a local RFC 6901 URI fragment JSON Pointer (`#/...`) into decoded reference tokens.
 *
 * @returns An array of decoded pointer segments, or `undefined` if `ref` is not a local JSON Pointer.
 * @remarks Decodes URI percent-encoding across the fragment before splitting on `/` (falling back
 * to raw bytes on malformed percent sequences) and then applies RFC 6901 unescaping (`~1` -> `/`,
 * `~0` -> `~`) within each token in order.
 */
export function parseLocalJsonPointer(ref: string): string[] | undefined {
  if (!ref.startsWith('#')) {
    return undefined;
  }

  const decodedPointer = decodeUriFragment(ref.slice(1));
  if (!decodedPointer.startsWith('/')) {
    return undefined;
  }

  return decodedPointer.slice(1).split('/').map(unescapeJsonPointerSegment);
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

function decodeUriFragment(fragment: string): string {
  return fragment.replace(/(?:%[0-9a-fA-F]{2})+/g, safeDecodeURIComponent);
}

function unescapeJsonPointerSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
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
      (segments[3] === 'payload' || segments[3] === 'headers') &&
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
  }

  if (
    segments[0] === 'channels' &&
    segments[2] === 'messages' &&
    (segments[4] === 'payload' || segments[4] === 'headers') &&
    segments.length > 5
  ) {
    return 5;
  }

  return undefined;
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
