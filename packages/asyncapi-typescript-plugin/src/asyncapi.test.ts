import type { AsyncAPIDocumentInterface } from '@qraft/asyncapi-plugin';
import type { AsyncAPITSOptions } from './types.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import asyncapiTS, { astToString } from './asyncapi.js';
import {
  extractChannelKeyFromRef,
  extractChannelMessageKeyFromRef,
  extractComponentKeyFromRef,
  extractMessageTraitKeyFromRef,
  extractServerKeyFromRef,
  parseLocalJsonPointer,
} from './utils/json-pointer.js';

const SNAPSHOTS_DIR = fileURLToPath(
  new URL('./__snapshots__/', import.meta.url)
);
const ENCODED_SLASH = '%2F';
const ENCODED_TILDE_ONE = '%7E1';
const UTF8_CHECK_MARK = '%E2%9C%93';
const INVALID_UTF8_BYTE = '%FF';

function renderAsyncAPI(
  rawSchema: Record<string, unknown>,
  options?: AsyncAPITSOptions
): string {
  return astToString(
    asyncapiTS(
      {
        document: {} as AsyncAPIDocumentInterface,
        rawSchema,
      },
      options
    )
  );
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

describe('generated TypeScript baseline snapshots', () => {
  it('captures message name and trait inheritance (including headers overwrite bugs)', async () => {
    // Baseline for PR 3: multiple message traits with headers currently let the
    // later trait overwrite earlier trait headers, and message.headers drops
    // trait headers completely instead of applying RFC 7396 merge patch.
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

  it('captures $refs metadata with immutable: true (exposes mutable tuple bug)', async () => {
    // Baseline for PR 3: channel.servers, operation.messages, and reply.messages
    // tuples omit the readonly modifier when immutable is true.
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

  it('captures non-matching and external $refs stripping bug (known-broken)', async () => {
    // Baseline for PR 1/PR 2: non-matching refs omit $refs metadata as expected,
    // but oapiRef strips "external.yaml" and emits broken local indexed access
    // channels["orders"]["messages"]["acknowledgment"] (TS2339).
    const code = renderAsyncAPI(
      loadFixture('known-broken/non-matching-external-refs/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/non-matching-external-refs/schema.ts.snapshot.ts'
    );
  });

  it('captures RFC 6901 escaped, percent-encoded, malformed-percent, properties-named, nested property, and chained local $refs', async () => {
    // Baseline for PR 1: oapiRef only filters "properties" in pointer.slice(3)
    // (index >= 3), so #/components/messages/properties and
    // #/components/schemas/Order/properties/items emit valid indexed access,
    // while #/components/schemas/Container/properties/properties collapses to
    // components["schemas"]["Container"] (wrong type). Also exposes
    // nestedItemsPayload.payload? marked optional despite required array.
    // Note: percent-encoded refs on actual oapiRef sites live in
    // known-broken/oapi-ref-percent-encoded/schema.ts.snapshot.ts.
    const code = renderAsyncAPI(
      loadFixture('rfc6901-and-properties-refs/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/rfc6901-and-properties-refs/schema.ts.snapshot.ts'
    );
  });

  it('captures percent-encoded RFC 6901 refs on oapiRef sites (known-broken)', async () => {
    // Baseline for PR 1: @redocly/openapi-core parseRef inside oapiRef unescapes
    // ~1/~0 before decodeURIComponent, so %7E1 and %2F on oapiRef sites emit
    // invalid indexed access types (TS2339).
    const code = renderAsyncAPI(
      loadFixture('known-broken/oapi-ref-percent-encoded/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/oapi-ref-percent-encoded/schema.ts.snapshot.ts'
    );
  });

  it('captures payload optionality, parameters, metadata, and root defaultContentType', async () => {
    // Baseline for PR 3: areAllPropertiesOptional currently treats primitives,
    // arrays, oneOf/anyOf, and allOf-with-required as optional; channel parameters
    // drop default/location/description; operations.summary is emitted as a string
    // literal property; operation title/description, channel title/summary/description,
    // and root defaultContentType are omitted.
    const code = renderAsyncAPI(
      loadFixture('payload-optionality-and-parameters/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/payload-optionality-and-parameters/schema.ts.snapshot.ts'
    );
  });

  it('captures AsyncAPI 3 structures and multi-format schema objects', async () => {
    // Baseline for PR 3: inline channel messages become unknown, inline operation
    // messages are dropped, multi-format schemas become unknown, operation traits
    // are ignored, and $refs on channels/operations/reply are dropped.
    const code = renderAsyncAPI(
      loadFixture('asyncapi3-structures-and-multi-format/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/asyncapi3-structures-and-multi-format/schema.ts.snapshot.ts'
    );
  });

  it('captures reply.channel pointing to #/components/channels/... bug (known-broken)', async () => {
    // Baseline for PR 3: reply.channel referencing #/components/channels/... is
    // dropped and reply.messages emits invalid components["channels"][...] (TS2339).
    const code = renderAsyncAPI(
      loadFixture('known-broken/component-reply-channel-ref/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/component-reply-channel-ref/schema.ts.snapshot.ts'
    );
  });

  it('captures schema-object edge cases (const null, $defs readOnly, items false, nullable unions)', async () => {
    // Baseline for PR 3: const: null emits unknown, $defs checks lowercase "readonly",
    // items: false emits unknown[], and type: ['object', 'null'] with allOf/oneOf
    // duplicates the composition inside and outside the null union.
    const code = renderAsyncAPI(
      loadFixture('schema-object-edge-cases/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-edge-cases/schema.ts.snapshot.ts'
    );
  });

  it('captures Draft-07 definitions $ref bug (known-broken)', async () => {
    // Baseline for PR 3: schema-object.ts ignores Draft-07 "definitions", so local
    // $refs targeting definitions emit invalid indexed access types.
    const code = renderAsyncAPI(
      loadFixture('known-broken/schema-object-definitions/asyncapi.yaml')
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/schema-object-definitions/schema.ts.snapshot.ts'
    );
  });

  it('captures --additional-properties edge cases', async () => {
    // Baseline for PR 3: --additional-properties is skipped for { type: 'object' }
    // without properties and overrides explicit additionalProperties: false.
    const code = renderAsyncAPI(
      loadFixture('schema-object-additional-properties/asyncapi.yaml'),
      { additionalProperties: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-additional-properties/schema.ts.snapshot.ts'
    );
  });

  it('captures --empty-objects-unknown with additionalProperties: false', async () => {
    // Baseline for PR 3: --empty-objects-unknown ignores explicit additionalProperties: false
    // and emits Record<string, unknown> instead of Record<string, never>.
    const code = renderAsyncAPI(
      loadFixture('schema-object-empty-objects-unknown/asyncapi.yaml'),
      { emptyObjectsUnknown: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-empty-objects-unknown/schema.ts.snapshot.ts'
    );
  });

  it('captures --enum inside oneOf and anyOf collision bug', async () => {
    // Baseline for PR 3: collectUnionCompositions does not append union indices to
    // options.path, causing duplicate enum declarations under --enum.
    // Note: TypeScript allows declaration merging when all string enum members are
    // distinct, so tsc passes here; numeric/overlapping members would fail.
    const code = renderAsyncAPI(
      loadFixture('schema-object-enum-union/asyncapi.yaml'),
      { enum: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-enum-union/enum.ts.snapshot.ts'
    );
  });

  it('captures --enum-values inside oneOf and anyOf collision bug (known-broken)', async () => {
    // Baseline for PR 3: collectUnionCompositions does not append union indices to
    // options.path, causing duplicate *Values const declarations under --enum-values.
    const code = renderAsyncAPI(
      loadFixture('known-broken/schema-object-enum-values-union/asyncapi.yaml'),
      { enumValues: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/schema-object-enum-values-union/schema.ts.snapshot.ts'
    );
  });
});
