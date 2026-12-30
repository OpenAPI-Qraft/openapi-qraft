import type { AsyncAPIDocumentInterface } from '@qraft/asyncapi-plugin';
import type { AsyncAPITSOptions } from './types.js';
import { describe, expect, it } from 'vitest';
import asyncapiTS, { astToString } from './asyncapi.js';
import {
  extractChannelKeyFromRef,
  extractChannelMessageKeyFromRef,
  extractMessageTraitKeyFromRef,
  extractServerKeyFromRef,
  parseLocalJsonPointer,
} from './utils/json-pointer.js';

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

describe('RFC 6901 JSON Pointer helpers', () => {
  it('decodes percent-encoding before ~1 and ~0 escapes', () => {
    expect(parseLocalJsonPointer('#/channels/user~1signedup')).toEqual([
      'channels',
      'user/signedup',
    ]);
    expect(parseLocalJsonPointer('#/channels/tilde~01name')).toEqual([
      'channels',
      'tilde~1name',
    ]);
    expect(parseLocalJsonPointer('#/channels/hello%20world%7E1sub')).toEqual([
      'channels',
      'hello world/sub',
    ]);
    expect(parseLocalJsonPointer('#/channels/100%raw')).toEqual([
      'channels',
      '100%raw',
    ]);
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
  });
});

describe('message name and trait inheritance', () => {
  it('omits name when absent on both message and traits', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      components: {
        messages: {
          nameless: {
            payload: { type: 'string' },
          },
        },
        messageTraits: {
          headersOnly: {
            contentType: 'application/json',
          },
        },
      },
    });

    expect(code).toContain('nameless: {');
    expect(code).not.toContain('name:');
  });

  it('emits explicit message.name when present', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      components: {
        messages: {
          userSignedUp: {
            name: 'UserSignedUpEvent',
            payload: { type: 'string' },
          },
        },
      },
    });

    expect(code).toContain('name: "UserSignedUpEvent";');
  });

  it('inherits name from message.traits with later-trait and message.name precedence', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      components: {
        messageTraits: {
          firstTrait: { name: 'FromFirstTrait' },
          secondTrait: { name: 'FromSecondTrait' },
          'escaped/trait': {
            name: 'FromEscapedTrait',
            headers: {
              type: 'object',
              properties: { traceId: { type: 'string' } },
              required: ['traceId'],
            },
          },
        },
        messages: {
          fromSingleTrait: {
            traits: [{ $ref: '#/components/messageTraits/firstTrait' }],
            payload: { type: 'string' },
          },
          fromMultipleTraits: {
            traits: [
              { $ref: '#/components/messageTraits/firstTrait' },
              { $ref: '#/components/messageTraits/secondTrait' },
            ],
            payload: { type: 'string' },
          },
          overriddenByMessage: {
            name: 'ExplicitMessageName',
            traits: [{ $ref: '#/components/messageTraits/secondTrait' }],
            payload: { type: 'string' },
          },
          fromInlineTrait: {
            traits: [
              { $ref: '#/components/messageTraits/firstTrait' },
              { name: 'FromInlineTrait' },
            ],
            payload: { type: 'string' },
          },
          fromEscapedTrait: {
            traits: [{ $ref: '#/components/messageTraits/escaped~1trait' }],
            payload: { type: 'string' },
          },
          unresolvedTrait: {
            traits: [{ $ref: '#/components/messageTraits/doesNotExist' }],
            payload: { type: 'string' },
          },
        },
      },
    });

    expect(code).toMatch(
      /fromSingleTrait:\s*\{[\s\S]*?name: "FromFirstTrait";/
    );
    expect(code).toMatch(
      /fromMultipleTraits:\s*\{[\s\S]*?name: "FromSecondTrait";/
    );
    expect(code).toMatch(
      /overriddenByMessage:\s*\{[\s\S]*?name: "ExplicitMessageName";/
    );
    expect(code).toMatch(
      /fromInlineTrait:\s*\{[\s\S]*?name: "FromInlineTrait";/
    );
    expect(code).toMatch(
      /fromEscapedTrait:\s*\{[\s\S]*?name: "FromEscapedTrait";[\s\S]*?headers: components\["messageTraits"\]\["escaped\/trait"\]\["headers"\];/
    );
    expect(code).toMatch(/unresolvedTrait:\s*\{\s*payload\?: string;\s*\};/);
