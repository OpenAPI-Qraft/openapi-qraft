import type { AsyncAPISchemaObject } from '@qraft/asyncapi-plugin';
import type { AsyncAPITSOptions } from './types.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSchema } from '@qraft/asyncapi-plugin';
import * as yaml from 'js-yaml';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import asyncapiTS, { astToString, resolveRef } from './asyncapi.js';
import {
  buildEnumValuesRefType,
  buildLocalRefType,
  extractChannelKeyFromRef,
  extractChannelMessageKeyFromRef,
  extractComponentKeyFromRef,
  extractMessageTraitKeyFromRef,
  extractServerKeyFromRef,
  parseLocalJsonPointer,
} from './utils/json-pointer.js';
import { applyTraits, mergeJsonPatch } from './utils/merge-traits.js';
import {
  isMultiFormatSchemaObject,
  isSupportedSchemaFormat,
  unwrapMultiFormatSchema,
} from './utils/multi-format-schema.js';

const SNAPSHOTS_DIR = fileURLToPath(
  new URL('./__snapshots__/', import.meta.url)
);
const ENCODED_SLASH = '%2F';
const ENCODED_TILDE_ONE = '%7E1';
const UTF8_CHECK_MARK = '%E2%9C%93';
const INVALID_UTF8_BYTE = '%FF';

function renderAsyncAPI(
  schema: AsyncAPISchemaObject,
  options?: AsyncAPITSOptions
): string {
  return astToString(asyncapiTS(schema, options));
}

/**
 * Resolves a fixture path relative to `src/__snapshots__/`.
 *
 * @returns The absolute path to the fixture file.
 */
function fixturePath(relativePath: string): string {
  return path.join(SNAPSHOTS_DIR, relativePath);
}

/**
 * Reads and parses a YAML fixture file from `src/__snapshots__/`.
 *
 * @returns The parsed YAML root object.
 * @throws {Error} When the parsed YAML document is not a plain object.
 */
function loadFixture(relativePath: string): Record<string, unknown> {
  const fullPath = fixturePath(relativePath);
  const parsed: unknown = yaml.load(fs.readFileSync(fullPath, 'utf-8'));

  if (!isPlainObject(parsed)) {
    throw new Error(
      `Expected YAML fixture at "${relativePath}" to parse to a plain object`
    );
  }

  return parsed;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

describe('RFC 6901 JSON Pointer helpers', () => {
  it('decodes percent-encoding before ~1 and ~0 escapes', () => {
    expect(parseLocalJsonPointer('#/channels/user~1signedUp')).toEqual([
      'channels',
      'user/signedUp',
    ]);
    expect(parseLocalJsonPointer('#/channels/tilde~01name')).toEqual([
      'channels',
      'tilde~1name',
    ]);
    expect(
      parseLocalJsonPointer(`#/channels/hello%20world${ENCODED_TILDE_ONE}sub`)
    ).toEqual(['channels', 'hello world/sub']);
    expect(parseLocalJsonPointer('#/channels/100%raw')).toEqual([
      'channels',
      '100%raw',
    ]);
    expect(parseLocalJsonPointer(`#/channels${ENCODED_SLASH}orders`)).toEqual([
      'channels',
      'orders',
    ]);
    expect(
      parseLocalJsonPointer(`#${ENCODED_SLASH}channels${ENCODED_SLASH}orders`)
    ).toEqual(['channels', 'orders']);
    expect(parseLocalJsonPointer(`#/channels${ENCODED_SLASH}100%raw`)).toEqual([
      'channels',
      '100%raw',
    ]);
    expect(parseLocalJsonPointer(`#/channels/check${UTF8_CHECK_MARK}`)).toEqual(
      ['channels', 'check✓']
    );
    expect(
      parseLocalJsonPointer(`#/channels/invalid${INVALID_UTF8_BYTE}`)
    ).toEqual(['channels', 'invalid%FF']);
    expect(parseLocalJsonPointer(`#/channels/a${ENCODED_SLASH}b`)).toEqual([
      'channels',
      'a',
      'b',
    ]);
    expect(extractChannelKeyFromRef(`#/channels${ENCODED_SLASH}orders`)).toBe(
      'orders'
    );
    expect(
      extractChannelKeyFromRef(`#/channels/a${ENCODED_SLASH}b`)
    ).toBeUndefined();
  });

  it('rejects non-local pointers and mismatched structures', () => {
    expect(parseLocalJsonPointer('external.yaml#/channels/a')).toBeUndefined();
    expect(parseLocalJsonPointer('#')).toBeUndefined();
    expect(parseLocalJsonPointer('')).toBeUndefined();

    expect(extractChannelKeyFromRef('#/channels/lighting')).toBe('lighting');
    expect(
      extractChannelKeyFromRef('#/components/channels/lighting')
    ).toBeUndefined();
    expect(extractChannelKeyFromRef('#/channels/')).toBeUndefined();
    expect(
      extractChannelKeyFromRef('other.yaml#/channels/lighting')
    ).toBeUndefined();

    expect(
      extractChannelMessageKeyFromRef('#/channels/ch~1a/messages/msg~11')
    ).toBe('msg/1');
    expect(
      extractChannelMessageKeyFromRef('#/components/messages/msg1')
    ).toBeUndefined();
    expect(
      extractChannelMessageKeyFromRef('#/channels/ch/messages/')
    ).toBeUndefined();

    expect(extractServerKeyFromRef('#/servers/prod~1eu')).toBe('prod/eu');
    expect(
      extractServerKeyFromRef('#/components/servers/prod')
    ).toBeUndefined();

    expect(
      extractMessageTraitKeyFromRef(
        '#/components/messageTraits/common~1headers'
      )
    ).toBe('common/headers');
    expect(
      extractMessageTraitKeyFromRef('#/messageTraits/common')
    ).toBeUndefined();

    expect(
      extractComponentKeyFromRef(
        '#/components/replyAddresses/reply~1addr',
        'replyAddresses'
      )
    ).toBe('reply/addr');
    expect(
      extractComponentKeyFromRef(
        '#/components/correlationIds/corr~0id',
        'correlationIds'
      )
    ).toBe('corr~id');
    expect(
      extractComponentKeyFromRef('#/components/schemas/User~1V1', 'servers')
    ).toBeUndefined();
  });
});

function printTypeNode(node: ts.TypeNode): string {
  return astToString(
    ts.factory.createTypeAliasDeclaration(undefined, 'T', undefined, node)
  )
    .trim()
    .replace(/^type T = /, '')
    .replace(/;$/, '');
}

describe('buildLocalRefType', () => {
  it('returns unknown for external, empty, or unsupported root refs', () => {
    expect(printTypeNode(buildLocalRefType(''))).toBe('unknown');
    expect(printTypeNode(buildLocalRefType('#'))).toBe('unknown');
    expect(printTypeNode(buildLocalRefType('#/'))).toBe('unknown');
    expect(
      printTypeNode(
        buildLocalRefType('external.yaml#/channels/orders/messages/ack')
      )
    ).toBe('unknown');
    expect(
      printTypeNode(buildLocalRefType('#/unknownRoot/foo/properties/bar'))
    ).toBe('unknown');
  });

  it('preserves literal "properties" keys outside JSON Schema context', () => {
    expect(
      printTypeNode(buildLocalRefType('#/components/messages/properties'))
    ).toBe('components["messages"]["properties"]');
    expect(
      printTypeNode(buildLocalRefType('#/channels/orders/messages/properties'))
    ).toBe('channels["orders"]["messages"]["properties"]');
    expect(printTypeNode(buildLocalRefType('#/servers/properties'))).toBe(
      'servers["properties"]'
    );
  });

  it('handles schema properties, items, prefixItems, tuple indices, $defs, and definitions', () => {
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/schemas/Container/properties/properties'
        )
      )
    ).toBe('components["schemas"]["Container"]["properties"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/schemas/Container/properties/properties/properties/nested'
        )
      )
    ).toBe('components["schemas"]["Container"]["properties"]["nested"]');
    expect(
      printTypeNode(buildLocalRefType('#/components/schemas/Foo/properties'))
    ).toBe('unknown');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Order/properties/items')
      )
    ).toBe('components["schemas"]["Order"]["items"]');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Order/properties/items/items')
      )
    ).toBe('components["schemas"]["Order"]["items"][number]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/schemas/Order/properties/items/items/properties/id'
        )
      )
    ).toBe('components["schemas"]["Order"]["items"][number]["id"]');
    expect(
      printTypeNode(buildLocalRefType('#/components/schemas/List/items'))
    ).toBe('components["schemas"]["List"][number]');
    expect(
      printTypeNode(buildLocalRefType('#/components/schemas/Tuple/items/0'))
    ).toBe('components["schemas"]["Tuple"][0]');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Tuple/prefixItems/0')
      )
    ).toBe('components["schemas"]["Tuple"][0]');
    expect(
      printTypeNode(buildLocalRefType('#/components/schemas/Tuple/prefixItems'))
    ).toBe('unknown');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Tuple/prefixItems/foo')
      )
    ).toBe('unknown');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Tuple/prefixItems/01')
      )
    ).toBe('unknown');
    expect(
      printTypeNode(buildLocalRefType('#/components/schemas/Tuple/items/01'))
    ).toBe('components["schemas"]["Tuple"][number]["01"]');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Tuple/items/0/properties/id')
      )
    ).toBe('components["schemas"]["Tuple"][0]["id"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/schemas/List/items/properties/identifier'
        )
      )
    ).toBe('components["schemas"]["List"][number]["identifier"]');
    expect(
      printTypeNode(
        buildLocalRefType('#/components/schemas/Envelope/$defs/properties')
      )
    ).toBe('components["schemas"]["Envelope"]["$defs"]["properties"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/schemas/Foo/$defs/properties/properties/bar'
        )
      )
    ).toBe('components["schemas"]["Foo"]["$defs"]["properties"]["bar"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/schemas/Envelope/definitions/properties/properties/name'
        )
      )
    ).toBe(
      'components["schemas"]["Envelope"]["definitions"]["properties"]["name"]'
    );
  });

  it('enters schema context for message payload/headers and trait headers', () => {
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/messages/orderCreated/payload/properties/items'
        )
      )
    ).toBe('components["messages"]["orderCreated"]["payload"]["items"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/messageTraits/common/headers/properties/properties'
        )
      )
    ).toBe('components["messageTraits"]["common"]["headers"]["properties"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/channels/orders/messages/created/payload/properties/status'
        )
      )
    ).toBe('channels["orders"]["messages"]["created"]["payload"]["status"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/operations/sendOrder/messages/0/payload/properties/id'
        )
      )
    ).toBe('operations["sendOrder"]["messages"]["0"]["payload"]["id"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/operations/sendOrder/messages/0/headers/properties/traceId'
        )
      )
    ).toBe('operations["sendOrder"]["messages"]["0"]["headers"]["traceId"]');
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/operations/sendOrder/reply/messages/0/payload/properties/outcome'
        )
      )
    ).toBe(
      'operations["sendOrder"]["reply"]["messages"]["0"]["payload"]["outcome"]'
    );
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/operations/sendOrder/messages/0/payload/properties/id'
        )
      )
    ).toBe(
      'components["operations"]["sendOrder"]["messages"]["0"]["payload"]["id"]'
    );
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/operations/sendOrder/reply/messages/0/headers/properties/correlationId'
        )
      )
    ).toBe(
      'components["operations"]["sendOrder"]["reply"]["messages"]["0"]["headers"]["correlationId"]'
    );
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/replies/orderReply/messages/0/payload/properties/status'
        )
      )
    ).toBe(
      'components["replies"]["orderReply"]["messages"]["0"]["payload"]["status"]'
    );
    expect(
      printTypeNode(
        buildLocalRefType(
          '#/components/operationTraits/withReply/reply/messages/0/payload/properties/status'
        )
      )
    ).toBe(
      'components["operationTraits"]["withReply"]["reply"]["messages"]["0"]["payload"]["status"]'
    );
  });

  it('builds FlattenedDeepRequired refs for --enum-values without rewriting property names', () => {
    expect(
      printTypeNode(
        buildEnumValuesRefType(['components', 'schemas', 'Order', 'status'])
      )
    ).toBe('FlattenedDeepRequired<components>["schemas"]["Order"]["status"]');

    expect(
      printTypeNode(
        buildEnumValuesRefType(['components', 'schemas', 'Order', 'items'])
      )
    ).toBe('FlattenedDeepRequired<components>["schemas"]["Order"]["items"]');

    expect(
      printTypeNode(
        buildEnumValuesRefType([
          'components',
          'schemas',
          'Container',
          'properties',
          'status',
        ])
      )
    ).toBe(
      'FlattenedDeepRequired<components>["schemas"]["Container"]["properties"]["status"]'
    );

    expect(
      printTypeNode(
        buildEnumValuesRefType(
          ['components', 'schemas', 'Union', 'status'],
          ['status']
        )
      )
    ).toBe(
      'Extract<FlattenedDeepRequired<components>["schemas"]["Union"], {\n    status: unknown;\n}>["status"]'
    );
  });

  it('emits valid --enum-values types for properties named items and nested properties', () => {
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Enum Values Keyword Properties', version: '1.0.0' },
        components: {
          schemas: {
            Order: {
              type: 'object',
              properties: {
                items: { type: 'string', enum: ['book', 'pen'] },
              },
              required: ['items'],
            },
            Container: {
              type: 'object',
              properties: {
                properties: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', enum: ['ready', 'pending'] },
                  },
                  required: ['status'],
                },
              },
              required: ['properties'],
            },
          },
        },
      },
      { enumValues: true }
    );

    expect(code).toContain(
      'export const orderItemsValues: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["Order"]["items"]> = ["book", "pen"];'
    );
    expect(code).toContain(
      'export const containerPropertiesStatusValues: ReadonlyArray<FlattenedDeepRequired<components>["schemas"]["Container"]["properties"]["status"]> = ["ready", "pending"];'
    );
  });

  it('decodes percent-encoding and preserves malformed percent sequences', () => {
    expect(
      printTypeNode(
        buildLocalRefType(
          `#/components/schemas/hello%20world${ENCODED_TILDE_ONE}sub`
        )
      )
    ).toBe('components["schemas"]["hello world/sub"]');
    expect(
      printTypeNode(buildLocalRefType('#/components/schemas/100%raw'))
    ).toBe('components["schemas"]["100%raw"]');
  });
});

describe('resolveRef', () => {
  it('follows chained local $refs to the final target', () => {
    const schema = {
      components: {
        schemas: {
          Target: { type: 'string' },
          AliasB: { $ref: '#/components/schemas/Target' },
          AliasA: { $ref: '#/components/schemas/AliasB' },
        },
      },
    };

    expect(resolveRef(schema, '#/components/schemas/AliasA')).toEqual({
      type: 'string',
    });
  });

  it('returns undefined on direct, indirect, and differently-encoded cycles', () => {
    const schema = {
      components: {
        schemas: {
          Self: { $ref: '#/components/schemas/Self' },
          CycleA: { $ref: '#/components/schemas/CycleB' },
          CycleB: { $ref: '#/components/schemas/CycleA' },
          'a/b': { $ref: `#/components/schemas/a${ENCODED_TILDE_ONE}b` },
        },
      },
    };

    expect(resolveRef(schema, '#/components/schemas/Self')).toBeUndefined();
    expect(resolveRef(schema, '#/components/schemas/CycleA')).toBeUndefined();
    expect(resolveRef(schema, '#/components/schemas/a~1b')).toBeUndefined();
  });

  it('returns undefined when a chain ends in an external or missing ref', () => {
    const schema = {
      components: {
        schemas: {
          ToExternal: { $ref: 'external.yaml#/components/schemas/Remote' },
          ToMissing: { $ref: '#/components/schemas/DoesNotExist' },
        },
      },
    };

    expect(
      resolveRef(schema, '#/components/schemas/ToExternal')
    ).toBeUndefined();
    expect(
      resolveRef(schema, '#/components/schemas/ToMissing')
    ).toBeUndefined();
  });

  it('returns undefined for non-index array properties such as length', () => {
    const schema = {
      components: {
        schemas: {
          Combined: {
            allOf: [{ type: 'string' }],
          },
        },
      },
    };

    expect(resolveRef(schema, '#/components/schemas/Combined/allOf/0')).toEqual(
      { type: 'string' }
    );
    expect(
      resolveRef(schema, '#/components/schemas/Combined/allOf/length')
    ).toBeUndefined();
    expect(
      resolveRef(schema, '#/components/schemas/Combined/allOf/1')
    ).toBeUndefined();
  });
});

describe('enumCache isolation and ctx.transform', () => {
  it('clears openapi-typescript enumCache between consecutive asyncapiTS runs', () => {
    const firstCode = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'First API', version: '1.0.0' },
        components: {
          schemas: {
            FirstStatus: { type: 'string', enum: ['open', 'closed'] },
          },
        },
      },
      { enum: true, dedupeEnums: true }
    );

    const secondCode = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Second API', version: '1.0.0' },
        components: {
          schemas: {
            SecondStatus: { type: 'string', enum: ['open', 'closed'] },
          },
        },
      },
      { enum: true, dedupeEnums: true }
    );

    expect(firstCode).toContain('export enum FirstStatus');
    expect(secondCode).toContain('export enum SecondStatus');
    expect(secondCode).not.toContain('FirstStatus');
  });

  it('invokes ctx.transform once per schema and applies schema + questionToken', () => {
    const transformSpy = vi.fn((schemaObject) => {
      if (schemaObject.format === 'date-time') {
        return {
          schema: ts.factory.createTypeReferenceNode('Date'),
          questionToken: true,
        };
      }
      return undefined;
    });

    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Transform Test', version: '1.0.0' },
        components: {
          schemas: {
            Timestamp: { type: 'string', format: 'date-time' },
            Event: {
              type: 'object',
              properties: {
                createdAt: { type: 'string', format: 'date-time' },
              },
              required: ['createdAt'],
            },
          },
        },
      },
      { transform: transformSpy }
    );

    expect(code).toContain('Timestamp?: Date;');
    expect(code).toContain('createdAt?: Date;');
    expect(code).not.toContain('Date | undefined');
    // Called once for Timestamp, once for Event, and once for Event.createdAt.
    expect(transformSpy).toHaveBeenCalledTimes(3);
  });

  it('preserves nullable, handles $ref/typeless/questionToken:false, and runs postTransform once', () => {
    const postTransformSpy = vi.fn((type: ts.TypeNode) => type);
    const transformSpy = vi.fn((schemaObject) => {
      if (schemaObject.format === 'date-time') {
        return {
          schema: ts.factory.createTypeReferenceNode('Date'),
          questionToken: false,
        };
      }
      if ('$ref' in schemaObject) {
        return ts.factory.createTypeReferenceNode('CustomRef');
      }
      if (!('type' in schemaObject) && 'properties' in schemaObject) {
        return ts.factory.createTypeReferenceNode('TypelessOverride');
      }
      return undefined;
    });

    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Unified Transform Test', version: '1.0.0' },
        components: {
          schemas: {
            NullableDate: {
              type: 'string',
              format: 'date-time',
              nullable: true,
            },
            Typeless: {
              properties: {
                ignored: { type: 'string' },
              },
            },
            Holder: {
              type: 'object',
              properties: {
                requiredDate: { type: 'string', format: 'date-time' },
                refProp: { $ref: '#/components/schemas/NullableDate' },
              },
              required: ['requiredDate', 'refProp'],
            },
          },
        },
      },
      {
        transform: transformSpy,
        postTransform: postTransformSpy,
      }
    );

    expect(code).toContain('NullableDate: Date | null;');
    expect(code).toContain('Typeless: TypelessOverride;');
    expect(code).toContain('requiredDate: Date;');
    expect(code).toContain('refProp: CustomRef;');
    // Once each for NullableDate, Typeless, Holder, requiredDate, and refProp.
    expect(transformSpy).toHaveBeenCalledTimes(5);
    expect(postTransformSpy).toHaveBeenCalledTimes(5);
  });

  it('preserves nullable unions for JSON Schema type arrays when ctx.transform overrides the type', () => {
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Type Array Nullable Transform', version: '1.0.0' },
        components: {
          schemas: {
            NullableDate: {
              type: ['string', 'null'],
              format: 'date-time',
            },
          },
        },
      },
      {
        transform: (schemaObject) => {
          if (schemaObject.format === 'date-time') {
            return ts.factory.createTypeReferenceNode('Date');
          }
          return undefined;
        },
      }
    );

    expect(code).toContain('NullableDate: Date | null;');
  });
});

describe('generated TypeScript baseline snapshots', () => {
  it('captures message name and trait inheritance via RFC 7396 merge patch', async () => {
    const code = renderAsyncAPI(
      loadFixture('message-traits-and-inheritance/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/message-traits-and-inheritance/schema.ts.snapshot.ts'
    );
  });

  it('captures $refs metadata with default options (immutable: false)', async () => {
    const code = renderAsyncAPI(loadFixture('ref-metadata/asyncapi.yaml'), {
      immutable: false,
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/ref-metadata/default.ts.snapshot.ts'
    );
  });

  it('captures $refs metadata with immutable: true', async () => {
    const code = renderAsyncAPI(loadFixture('ref-metadata/asyncapi.yaml'), {
      immutable: true,
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/ref-metadata/immutable.ts.snapshot.ts'
    );
  });

  it('captures output when refMetadata is disabled', async () => {
    const code = renderAsyncAPI(loadFixture('ref-metadata/asyncapi.yaml'), {
      refMetadata: false,
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/ref-metadata/disabled.ts.snapshot.ts'
    );
  });

  it('emits unknown for external $refs and preserves valid local component message $refs', async () => {
    // External $refs emit `unknown` instead of stripping the external file prefix
    // into a dangling local indexed access type.
    const code = renderAsyncAPI(
      loadFixture('non-matching-external-refs/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/non-matching-external-refs/schema.ts.snapshot.ts'
    );
  });

  it('captures RFC 6901 escaped, percent-encoded, malformed-percent, properties-named, nested property, and chained local $refs', async () => {
    // Verifies map-context vs schema-context handling for #/components/messages/properties,
    // #/components/schemas/Order/properties/items, and
    // #/components/schemas/Container/properties/properties.
    // Note: nestedItemsPayload.payload? still reflects PR 3 baseline optionality.
    const code = renderAsyncAPI(
      loadFixture('rfc6901-and-properties-refs/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/rfc6901-and-properties-refs/schema.ts.snapshot.ts'
    );
  });

  it('decodes percent-encoded and malformed-percent RFC 6901 refs on buildLocalRefType sites', async () => {
    // Verifies buildLocalRefType decodes %2F and %7E1 before unescaping ~1/~0
    // and preserves raw malformed percent sequences like 100%raw.
    const code = renderAsyncAPI(
      loadFixture('oapi-ref-percent-encoded/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/oapi-ref-percent-encoded/schema.ts.snapshot.ts'
    );
  });

  it('captures payload optionality, parameters, metadata, and root defaultContentType', async () => {
    const code = renderAsyncAPI(
      loadFixture('payload-optionality-and-parameters/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/payload-optionality-and-parameters/schema.ts.snapshot.ts'
    );
  });

  it('captures AsyncAPI 3 structures and multi-format schema objects', async () => {
    const code = renderAsyncAPI(
      loadFixture('asyncapi3-structures-and-multi-format/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/asyncapi3-structures-and-multi-format/schema.ts.snapshot.ts'
    );
  });

  it('emits valid components.channels types for reply messages referencing #/components/channels/...', async () => {
    const code = renderAsyncAPI(
      loadFixture('component-reply-channel-ref/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/component-reply-channel-ref/schema.ts.snapshot.ts'
    );
  });

  it('captures schema-object edge cases (const null, $defs readOnly, items false, nullable unions)', async () => {
    const code = renderAsyncAPI(
      loadFixture('schema-object-edge-cases/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-edge-cases/schema.ts.snapshot.ts'
    );
  });

  it('captures Draft-07 definitions $ref resolution', async () => {
    const code = renderAsyncAPI(
      loadFixture('schema-object-definitions/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-definitions/schema.ts.snapshot.ts'
    );
  });

  it('captures --additional-properties edge cases', async () => {
    const code = renderAsyncAPI(
      loadFixture('schema-object-additional-properties/asyncapi.yaml'),
      { additionalProperties: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-additional-properties/schema.ts.snapshot.ts'
    );
  });

  it('captures --empty-objects-unknown with additionalProperties: false', async () => {
    const code = renderAsyncAPI(
      loadFixture('schema-object-empty-objects-unknown/asyncapi.yaml'),
      { emptyObjectsUnknown: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-empty-objects-unknown/schema.ts.snapshot.ts'
    );
  });

  it('captures --enum inside oneOf and anyOf with unique union branch names', async () => {
    const code = renderAsyncAPI(
      loadFixture('schema-object-enum-union/asyncapi.yaml'),
      { enum: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-enum-union/enum.ts.snapshot.ts'
    );
  });

  it('captures --enum-values inside oneOf and anyOf with unique union branch names', async () => {
    const code = renderAsyncAPI(
      loadFixture('schema-object-enum-union/asyncapi.yaml'),
      { enumValues: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-enum-union/enum-values.ts.snapshot.ts'
    );
  });

  it('bundles multi-file YAML external $refs end-to-end via readSchema and asyncapiTS', async () => {
    const bundledSchema = await readSchema(
      fixturePath('external-refs-bundled/asyncapi.yaml')
    );
    const code = renderAsyncAPI(bundledSchema);

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/external-refs-bundled/schema.ts.snapshot.ts'
    );
  });

  it('handles cyclic $refs on message payload and headers without overflowing the stack', () => {
    // Kept inline because direct/mutual type-alias cycles intentionally trigger TS2502.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Cyclic Refs', version: '1.0.0' },
      components: {
        schemas: {
          DirectCycle: { $ref: '#/components/schemas/DirectCycle' },
          AllOfCycleA: {
            allOf: [{ $ref: '#/components/schemas/AllOfCycleB' }],
          },
          AllOfCycleB: {
            allOf: [{ $ref: '#/components/schemas/AllOfCycleA' }],
          },
        },
        messages: {
          directCycleMessage: {
            payload: { $ref: '#/components/schemas/DirectCycle' },
            headers: { $ref: '#/components/schemas/DirectCycle' },
          },
          allOfCycleMessage: {
            payload: { $ref: '#/components/schemas/AllOfCycleA' },
            headers: { $ref: '#/components/schemas/AllOfCycleB' },
          },
        },
      },
    });

    expect(code).toContain(
      'directCycleMessage: {\n            payload: components["schemas"]["DirectCycle"];\n            headers: components["schemas"]["DirectCycle"];\n        };'
    );
    expect(code).toContain(
      'allOfCycleMessage: {\n            payload: components["schemas"]["AllOfCycleA"];\n            headers: components["schemas"]["AllOfCycleB"];\n        };'
    );
  });

  it('handles diamond $refs and keeps payload/headers required for optionality edge cases', async () => {
    const code = renderAsyncAPI(
      loadFixture('payload-optionality-edge-cases/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/payload-optionality-edge-cases/schema.ts.snapshot.ts'
    );
  });

  it('emits boolean trait headers, parameter/serverVariable @example tags, and defaultContentType precedence', async () => {
    const code = renderAsyncAPI(
      loadFixture('default-content-type-and-trait-headers/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/default-content-type-and-trait-headers/schema.ts.snapshot.ts'
    );
  });

  it('emits all 13 components sections with $ref alias support', async () => {
    const code = renderAsyncAPI(
      loadFixture('components-all-sections/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/components-all-sections/schema.ts.snapshot.ts'
    );
  });

  it('omits deprecated component parameters and channel parameter refs under --exclude-deprecated', async () => {
    const code = renderAsyncAPI(
      loadFixture('exclude-deprecated-parameter-refs/asyncapi.yaml'),
      { excludeDeprecated: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/exclude-deprecated-parameter-refs/schema.ts.snapshot.ts'
    );
  });

  it('emits AsyncAPI 3.0 object types for parameters and serverVariables with default options', async () => {
    const code = renderAsyncAPI(
      loadFixture('parameter-and-server-variable-objects/asyncapi.yaml'),
      {}
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/parameter-and-server-variable-objects/default.ts.snapshot.ts'
    );
  });

  it('emits AsyncAPI 3.0 object types for parameters and serverVariables with immutable readonly tuples', async () => {
    const code = renderAsyncAPI(
      loadFixture('parameter-and-server-variable-objects/asyncapi.yaml'),
      { immutable: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/parameter-and-server-variable-objects/immutable.ts.snapshot.ts'
    );
  });

  it('omits malformed non-array enum values on parameters and serverVariables without throwing', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Malformed Enum', version: '1.0.0' },
      components: {
        serverVariables: {
          region: {
            default: 'us-east-1',
            enum: 'not-an-array',
          },
        },
        parameters: {
          tenantId: {
            default: 'default-tenant',
            enum: 'not-an-array',
          },
        },
      },
    });

    expect(code).toContain('default: "us-east-1";');
    expect(code).toContain('default: "default-tenant";');
    expect(code).not.toContain('enum:');
  });

  it('bundles multi-file external channels and operations end-to-end via readSchema and asyncapiTS', async () => {
    const bundledSchema = await readSchema(
      fixturePath('external-channels-and-operations/asyncapi.yaml')
    );
    const code = renderAsyncAPI(bundledSchema);

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/external-channels-and-operations/schema.ts.snapshot.ts'
    );
  });
});

describe('RFC 7396 mergeJsonPatch and applyTraits', () => {
  it('merges nested plain objects, deletes null keys, replaces arrays/primitives, and stays prototype-safe', () => {
    const target = {
      a: 'b',
      c: { d: 'e', f: 'g' },
      list: [1, 2],
    };
    const patch = JSON.parse(
      '{"a":"z","c":{"f":null,"h":"i"},"list":[3],"__proto__":{"polluted":true}}'
    ) as Record<string, unknown>;

    const merged = mergeJsonPatch(target, patch) as Record<string, unknown>;

    expect(merged.a).toBe('z');
    expect(merged.c).toEqual({ d: 'e', h: 'i' });
    expect(merged.list).toEqual([3]);
    expect(Object.prototype.hasOwnProperty.call(merged, '__proto__')).toBe(
      true
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // Original target is not mutated.
    expect(target.c.f).toBe('g');

    // Non-object patches replace target directly.
    expect(mergeJsonPatch(target, ['replacement'])).toEqual(['replacement']);
    expect(mergeJsonPatch(target, 'primitive')).toBe('primitive');
    expect(mergeJsonPatch(target, null)).toBeNull();
    expect(mergeJsonPatch('non-object', { key: 'value', drop: null })).toEqual({
      key: 'value',
    });
  });

  it('applies traits left-to-right, ignores unresolved refs, propagates TSDoc/replies, and normalizes multi-format headers', async () => {
    const code = renderAsyncAPI(
      loadFixture('traits-deep-merge-and-edge-cases/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/traits-deep-merge-and-edge-cases/schema.ts.snapshot.ts'
    );
  });

  it('ignores mutually cyclic operation trait refs without looping', () => {
    // Kept inline because mutually recursive component aliases intentionally trigger TS2456/TS2502.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Cyclic Operation Traits', version: '1.0.0' },
      channels: {
        orders: { address: '/orders' },
      },
      operations: {
        sendOrder: {
          action: 'send',
          channel: { $ref: '#/channels/orders' },
          traits: [{ $ref: '#/components/operationTraits/cyclicTraitA' }],
        },
      },
      components: {
        operationTraits: {
          cyclicTraitA: { $ref: '#/components/operationTraits/cyclicTraitB' },
          cyclicTraitB: { $ref: '#/components/operationTraits/cyclicTraitA' },
        },
      },
    });

    expect(code).toContain(
      'cyclicTraitA: components["operationTraits"]["cyclicTraitB"];'
    );
    expect(code).toContain(
      'cyclicTraitB: components["operationTraits"]["cyclicTraitA"];'
    );
  });

  it('supports applyTraits directly with cyclic and inline traits', () => {
    const schema = {
      components: {
        messageTraits: {
          self: { $ref: '#/components/messageTraits/self' },
          base: { name: 'BaseName', description: 'BaseDescription' },
        },
      },
    };
    const merged = applyTraits(
      {
        traits: [
          { $ref: '#/components/messageTraits/self' },
          { $ref: '#/components/messageTraits/base' },
          { description: null as unknown as string },
        ],
        summary: 'OwnSummary',
      },
      {
        schema,
        resolve: (ref: string) => resolveRef(schema, ref),
      } as never
    );

    expect(merged).toEqual({
      name: 'BaseName',
      summary: 'OwnSummary',
    });
  });
});

describe('Multi-Format Schema Object utilities and overrides', () => {
  it('validates supported and unsupported media types case-insensitively with parameters', () => {
    expect(
      isSupportedSchemaFormat('application/vnd.aai.asyncapi;version=3.0.0')
    ).toBe(true);
    expect(
      isSupportedSchemaFormat(
        'APPLICATION/VND.AAI.ASYNCAPI+YAML; version="3.0.0"'
      )
    ).toBe(true);
    expect(isSupportedSchemaFormat('application/schema+json')).toBe(true);
    expect(
      isSupportedSchemaFormat('application/schema+yaml; version=draft-07')
    ).toBe(true);
    expect(
      isSupportedSchemaFormat('application/vnd.oai.openapi+json;version=3.1.0')
    ).toBe(true);
    expect(
      isSupportedSchemaFormat('application/vnd.oai.openapi+yaml;version=3.0.0')
    ).toBe(true);

    expect(
      isSupportedSchemaFormat('application/vnd.apache.avro;version=1.9.0')
    ).toBe(false);
    expect(isSupportedSchemaFormat('application/xml;version=1.0')).toBe(false);
    expect(isSupportedSchemaFormat('application/octet-stream')).toBe(false);
    expect(isSupportedSchemaFormat('')).toBe(false);

    const avroSchema = {
      schemaFormat: 'application/vnd.apache.avro;version=1.9.0',
      schema: { type: 'record', name: 'Event' },
    };
    expect(isMultiFormatSchemaObject(avroSchema)).toBe(true);
    expect(unwrapMultiFormatSchema(avroSchema)).toEqual({ supported: false });
  });

  it('allows ctx.transform to override unsupported multi-format schemas', () => {
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Avro Override', version: '1.0.0' },
        components: {
          messages: {
            avroEvent: {
              payload: {
                schemaFormat: 'application/vnd.apache.avro;version=1.9.0',
                schema: { type: 'record', name: 'UserRecord', fields: [] },
              },
            },
          },
        },
      },
      {
        transform(schemaObject) {
          if (
            typeof schemaObject.schemaFormat === 'string' &&
            schemaObject.schemaFormat.startsWith('application/vnd.apache.avro')
          ) {
            return ts.factory.createTypeReferenceNode('AvroRecord');
          }
          return undefined;
        },
      }
    );

    expect(code).toContain('payload: AvroRecord;');
  });

  it('invokes ctx.transform for unsupported multi-format headers overriding trait headers', () => {
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Avro Header Override With Traits', version: '1.0.0' },
        components: {
          schemas: {
            AvroHeaderSchema: {
              schemaFormat: 'application/vnd.apache.avro;version=1.9.0',
              schema: { type: 'record', name: 'AvroHeaderRecord', fields: [] },
            },
          },
          messageTraits: {
            baseHeadersTrait: {
              headers: {
                type: 'object',
                properties: {
                  traceId: { type: 'string' },
                },
              },
            },
          },
          messages: {
            inlineAvroHeadersWithTrait: {
              traits: [{ $ref: '#/components/messageTraits/baseHeadersTrait' }],
              headers: {
                schemaFormat: 'application/vnd.apache.avro;version=1.9.0',
                schema: {
                  type: 'record',
                  name: 'InlineAvroHeaderRecord',
                  fields: [],
                },
              },
              payload: { type: 'string' },
            },
            referencedAvroHeadersWithTrait: {
              traits: [{ $ref: '#/components/messageTraits/baseHeadersTrait' }],
              headers: {
                $ref: '#/components/schemas/AvroHeaderSchema',
              },
              payload: { type: 'string' },
            },
          },
        },
      },
      {
        transform(schemaObject) {
          if (
            typeof schemaObject.schemaFormat === 'string' &&
            schemaObject.schemaFormat.startsWith('application/vnd.apache.avro')
          ) {
            return ts.factory.createTypeReferenceNode('AvroRecord');
          }
          return undefined;
        },
      }
    );

    expect(code).toContain(
      'inlineAvroHeadersWithTrait: {\n            payload: string;\n            headers: AvroRecord;\n        };'
    );
    expect(code).toContain(
      'referencedAvroHeadersWithTrait: {\n            payload: string;\n            headers: AvroRecord;\n        };'
    );
  });
});

describe('Additional AsyncAPI 3.0 structural and schema-object edge cases', () => {
  it('supports component server refs on channels, alphabetize on channel messages and defs, and schema-object guards', async () => {
    const code = renderAsyncAPI(
      loadFixture('structural-and-schema-guards/asyncapi.yaml'),
      { alphabetize: true, immutable: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/structural-and-schema-guards/schema.ts.snapshot.ts'
    );
  });

  it('throws QraftCliError when a property value is null instead of crashing with TypeError', async () => {
    const { QraftCliError } = await import('@qraft/plugin');
    expect(() =>
      renderAsyncAPI({
        asyncapi: '3.0.0',
        info: { title: 'Null Property', version: '1.0.0' },
        components: {
          schemas: {
            Broken: {
              type: 'object',
              properties: {
                bad: null as unknown as Record<string, unknown>,
              },
            },
          },
        },
      })
    ).toThrow(QraftCliError);
  });

  it('emits compilable --enum-values for inline operation and reply messages and multi-type unions', async () => {
    const code = renderAsyncAPI(
      loadFixture('inline-operation-message-enum-values/asyncapi.yaml'),
      { enumValues: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/inline-operation-message-enum-values/schema.ts.snapshot.ts'
    );
  });

  it('eliminates dangling refs across servers, channels, operations, replies, and traits under --exclude-deprecated', async () => {
    const code = renderAsyncAPI(
      loadFixture('exclude-deprecated-full-alignment/asyncapi.yaml'),
      { excludeDeprecated: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/exclude-deprecated-full-alignment/schema.ts.snapshot.ts'
    );
  });

  it('remaps filtered message tuple indices across all operation, reply, and trait paths under --exclude-deprecated', () => {
    const schema = {
      asyncapi: '3.0.0',
      info: { title: 'Tuple Index Remapping', version: '1.0.0' },
      operations: {
        sendOrder: {
          action: 'send',
          messages: [
            { deprecated: true, payload: { type: 'string' } },
            {
              payload: {
                type: 'object',
                properties: { id: { type: 'string' } },
                required: ['id'],
              },
            },
          ],
          reply: {
            messages: [
              { deprecated: true, payload: { type: 'string' } },
              {
                payload: {
                  type: 'object',
                  properties: { status: { type: 'string' } },
                  required: ['status'],
                },
              },
            ],
          },
        },
      },
      components: {
        operations: {
          compOp: {
            action: 'receive',
            messages: [
              { deprecated: true, payload: { type: 'number' } },
              {
                payload: {
                  type: 'object',
                  properties: { code: { type: 'number' } },
                  required: ['code'],
                },
              },
            ],
            reply: {
              messages: [
                { deprecated: true, payload: { type: 'boolean' } },
                {
                  payload: {
                    type: 'object',
                    properties: { ok: { type: 'boolean' } },
                    required: ['ok'],
                  },
                },
              ],
            },
          },
        },
        replies: {
          compReply: {
            messages: [
              { deprecated: true, payload: { type: 'string' } },
              {
                payload: {
                  type: 'object',
                  properties: { replyId: { type: 'string' } },
                  required: ['replyId'],
                },
              },
            ],
          },
        },
        operationTraits: {
          compTrait: {
            reply: {
              messages: [
                { deprecated: true, payload: { type: 'string' } },
                {
                  payload: {
                    type: 'object',
                    properties: { traitValue: { type: 'string' } },
                    required: ['traitValue'],
                  },
                },
              ],
            },
          },
        },
      },
    };

    const ctx = { schema, excludeDeprecated: true } as never;
    const print = (ref: string) =>
      ts
        .createPrinter()
        .printNode(
          ts.EmitHint.Unspecified,
          buildLocalRefType(ref, ctx),
          ts.createSourceFile('test.ts', '', ts.ScriptTarget.Latest)
        );

    expect(
      print('#/operations/sendOrder/messages/1/payload/properties/id')
    ).toBe('operations["sendOrder"]["messages"]["0"]["payload"]["id"]');
    expect(
      print('#/operations/sendOrder/reply/messages/1/payload/properties/status')
    ).toBe(
      'operations["sendOrder"]["reply"]["messages"]["0"]["payload"]["status"]'
    );
    expect(
      print('#/components/operations/compOp/messages/1/payload/properties/code')
    ).toBe(
      'components["operations"]["compOp"]["messages"]["0"]["payload"]["code"]'
    );
    expect(
      print(
        '#/components/operations/compOp/reply/messages/1/payload/properties/ok'
      )
    ).toBe(
      'components["operations"]["compOp"]["reply"]["messages"]["0"]["payload"]["ok"]'
    );
    expect(
      print(
        '#/components/replies/compReply/messages/1/payload/properties/replyId'
      )
    ).toBe(
      'components["replies"]["compReply"]["messages"]["0"]["payload"]["replyId"]'
    );
    expect(
      print(
        '#/components/operationTraits/compTrait/reply/messages/1/payload/properties/traitValue'
      )
    ).toBe(
      'components["operationTraits"]["compTrait"]["reply"]["messages"]["0"]["payload"]["traitValue"]'
    );
    expect(
      print('#/operations/sendOrder/messages/0/payload/properties/id')
    ).toBe('unknown');
  });

  it('omits deprecated unsupported multi-format headers overriding trait headers under --exclude-deprecated', () => {
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: {
          title: 'Deprecated Unsupported Format Headers',
          version: '1.0.0',
        },
        components: {
          messageTraits: {
            activeTrait: {
              headers: {
                type: 'object',
                properties: {
                  traceId: { type: 'string' },
                },
              },
            },
          },
          messages: {
            deprecatedAvroHeaders: {
              traits: [{ $ref: '#/components/messageTraits/activeTrait' }],
              headers: {
                schemaFormat: 'application/vnd.apache.avro;version=1.9.0',
                deprecated: true,
                schema: { type: 'record', name: 'OldHeaders', fields: [] },
              },
              payload: { type: 'string' },
            },
          },
        },
      },
      { excludeDeprecated: true }
    );

    expect(code).not.toContain('headers:');
  });
});
