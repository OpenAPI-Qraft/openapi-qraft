import type { AsyncAPIDocumentInterface } from '@qraft/asyncapi-plugin';
import type { AsyncAPITSOptions } from './types.js';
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
  const richRefMetadataSchema = {
    asyncapi: '3.0.0',
    info: { title: 'Reference Metadata Baseline', version: '1.0.0' },
    servers: {
      public: { host: 'public.example.com', protocol: 'wss' },
      'production/europe': { host: 'europe.example.com', protocol: 'wss' },
    },
    channels: {
      orders: {
        address: '/orders',
        messages: {
          orderCreated: { $ref: '#/components/messages/orderCreated' },
          orderAcknowledged: {
            $ref: '#/components/messages/orderAcknowledged',
          },
        },
        servers: [
          { $ref: '#/servers/public' },
          { $ref: '#/servers/production~1europe' },
        ],
      },
      noServersChannel: {
        address: '/internal',
        messages: {
          ping: { $ref: '#/components/messages/orderCreated' },
        },
      },
      emptyServersChannel: {
        address: '/empty-servers',
        servers: [],
      },
      'user/signedUp': {
        address: '/users/signedUp',
        messages: {
          'event/version1~beta': { $ref: '#/components/messages/orderCreated' },
        },
        servers: [{ $ref: '#/servers/production~1europe' }],
      },
    },
    operations: {
      fullReplyOperation: {
        action: 'receive',
        channel: { $ref: '#/channels/orders' },
        messages: [{ $ref: '#/channels/orders/messages/orderCreated' }],
        reply: {
          address: { $ref: '#/components/replyAddresses/replyAddress' },
          channel: { $ref: '#/channels/orders' },
          messages: [{ $ref: '#/channels/orders/messages/orderAcknowledged' }],
        },
      },
      replyMessagesOnlyOperation: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
        messages: [{ $ref: '#/channels/orders/messages/orderCreated' }],
        reply: {
          messages: [{ $ref: '#/channels/orders/messages/orderAcknowledged' }],
        },
      },
      replyAddressOnlyOperation: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
        reply: {
          address: { location: '$message.header#/replyTo' },
        },
      },
      noMessagesOperation: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
      },
      emptyMessagesOperation: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
        messages: [],
      },
      escapedKeysOperation: {
        action: 'send',
        channel: { $ref: '#/channels/user~1signedUp' },
        messages: [
          { $ref: '#/channels/user~1signedUp/messages/event~1version1~0beta' },
        ],
      },
    },
    components: {
      messages: {
        orderCreated: { payload: { type: 'string' } },
        orderAcknowledged: { payload: { type: 'boolean' } },
      },
      replyAddresses: {
        replyAddress: { location: '$message.header#/replyTo' },
      },
    },
  };

  const enumUnionSchema = {
    asyncapi: '3.0.0',
    info: { title: 'Enum Union Baseline', version: '1.0.0' },
    components: {
      schemas: {
        Choice: {
          oneOf: [
            { type: 'string', enum: ['alpha', 'beta'] },
            { type: 'string', enum: ['gamma', 'delta'] },
          ],
        },
        Alternative: {
          anyOf: [
            { type: 'string', enum: ['one', 'two'] },
            { type: 'string', enum: ['three', 'four'] },
          ],
        },
      },
    },
  };

  it('captures message name and trait inheritance (including headers overwrite bugs)', async () => {
    // Baseline for PR 3: multiple message traits with headers currently let the
    // later trait overwrite earlier trait headers, and message.headers drops
    // trait headers completely instead of applying RFC 7396 merge patch.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Traits Baseline', version: '1.0.0' },
      components: {
        messageTraits: {
          firstTrait: { name: 'FromFirstTrait' },
          secondTrait: { name: 'FromSecondTrait' },
          headersOnly: {
            contentType: 'application/json',
          },
          baseTrait: {
            contentType: 'text/plain',
            headers: {
              type: 'object',
              properties: { baseHeader: { type: 'string' } },
              required: ['baseHeader'],
            },
            correlationId: { location: '$message.header#/baseId' },
          },
          commonHeaders: {
            headers: {
              type: 'object',
              properties: {
                requestId: { type: 'string' },
                traceId: { type: 'string' },
              },
              required: ['requestId'],
            },
          },
          replyHeaders: {
            headers: {
              type: 'object',
              properties: {
                replyTo: { type: 'string' },
              },
              required: ['replyTo'],
            },
          },
          'escaped/trait': {
            name: 'FromEscapedTrait',
            headers: {
              type: 'object',
              properties: { traceId: { type: 'string' } },
              required: ['traceId'],
            },
          },
        },
        correlationIds: {
          'trace/id': { location: '$message.header#/traceId' },
        },
        messages: {
          nameless: {
            payload: { type: 'string' },
          },
          userSignedUp: {
            name: 'UserSignedUpEvent',
            payload: { type: 'string' },
          },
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
          overriddenByInlineTrait: {
            traits: [
              { $ref: '#/components/messageTraits/baseTrait' },
              {
                contentType: 'application/json',
                headers: {
                  type: 'object',
                  properties: { inlineHeader: { type: 'number' } },
                  required: ['inlineHeader'],
                },
                correlationId: {
                  $ref: '#/components/correlationIds/trace~1id',
                },
              },
            ],
            payload: { type: 'string' },
          },
          inlineCorrelationOnly: {
            traits: [
              {
                correlationId: {
                  location: '$message.header#/inlineCorrelation',
                },
              },
            ],
            payload: { type: 'string' },
          },
          mergedHeaders: {
            traits: [
              { $ref: '#/components/messageTraits/commonHeaders' },
              { $ref: '#/components/messageTraits/replyHeaders' },
            ],
            payload: { type: 'string' },
          },
          messageAndTraitHeaders: {
            traits: [{ $ref: '#/components/messageTraits/commonHeaders' }],
            headers: {
              type: 'object',
              properties: {
                messageHeader: { type: 'string' },
              },
              required: ['messageHeader'],
            },
            payload: { type: 'string' },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/message-traits-and-inheritance.ts.snapshot.ts'
    );
  });

  it('captures $refs metadata with default options (immutable: false)', async () => {
    const code = renderAsyncAPI(richRefMetadataSchema, { immutable: false });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/ref-metadata-default.ts.snapshot.ts'
    );
  });

  it('captures $refs metadata with immutable: true (exposes mutable tuple bug)', async () => {
    // Baseline for PR 3: channel.servers, operation.messages, and reply.messages
    // tuples omit the readonly modifier when immutable is true.
    const code = renderAsyncAPI(richRefMetadataSchema, { immutable: true });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/ref-metadata-immutable.ts.snapshot.ts'
    );
  });

  it('captures output when refMetadata is disabled', async () => {
    const code = renderAsyncAPI(richRefMetadataSchema, { refMetadata: false });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/ref-metadata-disabled.ts.snapshot.ts'
    );
  });

  it('captures non-matching and external $refs stripping bug (known-broken)', async () => {
    // Baseline for PR 1/PR 2: non-matching refs omit $refs metadata as expected,
    // but oapiRef strips "external.yaml" and emits broken local indexed access
    // channels["orders"]["messages"]["acknowledgment"] (TS2339).
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Non-Matching Refs Baseline', version: '1.0.0' },
      channels: {
        orders: {
          address: '/orders',
          messages: {
            orderCreated: { $ref: '#/components/messages/orderCreated' },
          },
        },
      },
      operations: {
        nonMatchingRefsOperation: {
          action: 'send',
          channel: { $ref: 'external.yaml#/channels/orders' },
          messages: [
            { $ref: '#/components/messages/orderCreated' },
            { payload: { type: 'string' } },
          ],
          reply: {
            channel: { $ref: '#/components/channels/orders' },
            messages: [
              {
                $ref: 'external.yaml#/channels/orders/messages/acknowledgment',
              },
            ],
          },
        },
      },
      components: {
        messages: {
          orderCreated: { payload: { type: 'string' } },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/non-matching-external-refs.ts.snapshot.ts'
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
    // known-broken/oapi-ref-percent-encoded.ts.snapshot.ts.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'RFC 6901 Baseline', version: '1.0.0' },
      channels: {
        'alpha/beta': {
          parameters: {
            environment: {
              $ref: '#/components/parameters/environment~1parameter',
            },
          },
        },
        events: { address: '/events' },
        orders: {
          address: '/orders',
          messages: {
            orderCreated: { $ref: '#/components/messages/orderCreated' },
            properties: { $ref: '#/components/messages/properties' },
          },
        },
        'hello world/sub': {
          address: '/hello',
          messages: {
            'message/version1': { $ref: '#/components/messages/orderCreated' },
          },
        },
        '100%raw': {
          address: '/raw',
          messages: {
            ping: { $ref: '#/components/messages/orderCreated' },
          },
        },
      },
      operations: {
        sendEvent: {
          action: 'send',
          channel: { $ref: '#/channels/events' },
          reply: {
            address: { $ref: '#/components/replyAddresses/reply~1address' },
          },
        },
        receiveOrder: {
          action: 'receive',
          channel: { $ref: `#/channels${ENCODED_SLASH}orders` },
          messages: [
            {
              $ref: `#/channels${ENCODED_SLASH}orders${ENCODED_SLASH}messages${ENCODED_SLASH}orderCreated`,
            },
            {
              $ref: `#${ENCODED_SLASH}channels${ENCODED_SLASH}orders${ENCODED_SLASH}messages${ENCODED_SLASH}properties`,
            },
          ],
        },
        receiveEncodedEscape: {
          action: 'receive',
          channel: {
            $ref: `#/channels/hello%20world${ENCODED_TILDE_ONE}sub`,
          },
          messages: [
            {
              $ref: `#/channels/hello%20world${ENCODED_TILDE_ONE}sub/messages/message${ENCODED_TILDE_ONE}version1`,
            },
          ],
        },
        receiveRawPercent: {
          action: 'receive',
          channel: { $ref: '#/channels/100%raw' },
          messages: [{ $ref: '#/channels/100%raw/messages/ping' }],
        },
      },
      components: {
        schemas: {
          'User/Id': { type: 'string' },
          Order: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['items'],
          },
          OrderItemsAlias: {
            $ref: '#/components/schemas/Order/properties/items',
          },
          Container: {
            type: 'object',
            properties: {
              properties: { type: 'string' },
            },
            required: ['properties'],
          },
          ContainerPropertiesAlias: {
            $ref: '#/components/schemas/Container/properties/properties',
          },
          Target: {
            type: 'object',
            properties: {
              value: { type: 'string' },
            },
            required: ['value'],
          },
          AliasB: { $ref: '#/components/schemas/Target' },
          AliasA: { $ref: '#/components/schemas/AliasB' },
        },
        parameters: {
          'environment/parameter': {
            enum: ['development', 'production'],
          },
          userId: {
            schema: { $ref: '#/components/schemas/User~1Id' },
          },
        },
        servers: {
          'production/europe': { host: 'europe.example.com', protocol: 'wss' },
          europeAlias: { $ref: '#/components/servers/production~1europe' },
        },
        replyAddresses: {
          'reply/address': { location: '$message.header#/replyTo' },
        },
        correlationIds: {
          'correlation~id': { location: '$message.header#/correlationId' },
        },
        messages: {
          orderCreated: { payload: { type: 'string' } },
          properties: { payload: { type: 'number' } },
          event: {
            correlationId: {
              $ref: '#/components/correlationIds/correlation~0id',
            },
          },
          chainedPayload: {
            payload: { $ref: '#/components/schemas/AliasA' },
          },
          nestedItemsPayload: {
            payload: { $ref: '#/components/schemas/OrderItemsAlias' },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/rfc6901-and-properties-refs.ts.snapshot.ts'
    );
  });

  it('captures percent-encoded RFC 6901 refs on oapiRef sites (known-broken)', async () => {
    // Baseline for PR 1: @redocly/openapi-core parseRef inside oapiRef unescapes
    // ~1/~0 before decodeURIComponent, so %7E1 and %2F on oapiRef sites emit
    // invalid indexed access types (TS2339).
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Percent-Encoded oapiRef Baseline', version: '1.0.0' },
      channels: {
        orders: {
          address: '/orders',
          messages: {
            encodedComponentMessage: {
              $ref: `#/components${ENCODED_SLASH}messages${ENCODED_SLASH}orderCreated`,
            },
          },
        },
      },
      components: {
        schemas: {
          'hello world/sub': { type: 'string' },
        },
        messages: {
          orderCreated: { payload: { type: 'string' } },
          encodedSchemaPayload: {
            payload: {
              $ref: `#/components/schemas/hello%20world${ENCODED_TILDE_ONE}sub`,
            },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/oapi-ref-percent-encoded.ts.snapshot.ts'
    );
  });

  it('captures payload optionality, parameters, metadata, and root defaultContentType', async () => {
    // Baseline for PR 3: areAllPropertiesOptional currently treats primitives,
    // arrays, oneOf/anyOf, and allOf-with-required as optional; channel parameters
    // drop default/location/description; operations.summary is emitted as a string
    // literal property; operation title/description, channel title/summary/description,
    // and root defaultContentType are omitted.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Optionality Baseline', version: '1.0.0' },
      defaultContentType: 'application/json',
      channels: {
        notifications: {
          title: 'Notifications Channel',
          summary: 'Channel summary text',
          description: 'Delivers notification messages',
          address: '/notifications/{region}/{topic}/{channelId}/{tenantId}',
          parameters: {
            region: { $ref: '#/components/parameters/region' },
            channelId: { $ref: '#/components/parameters/channelId' },
            topic: {
              description: 'Notification topic name',
              default: 'general',
              location: '$message.header#/topic',
              enum: ['general', 'alerts'],
            },
            tenantId: {
              description: 'Tenant identifier',
              location: '$message.header#/tenantId',
            },
          },
          messages: {
            alert: { $ref: '#/components/messages/primitiveString' },
          },
        },
      },
      operations: {
        receiveNotification: {
          action: 'receive',
          title: 'Receive Notification',
          summary: 'Summary of receive notification',
          description: 'Description of receive notification',
          channel: { $ref: '#/channels/notifications' },
          messages: [{ $ref: '#/channels/notifications/messages/alert' }],
        },
      },
      components: {
        parameters: {
          region: {
            description: 'Geographic region code',
            default: 'europe',
            location: '$message.header#/region',
            enum: ['europe', 'america'],
          },
          channelId: {
            description: 'Channel identifier',
            location: '$message.header#/channelId',
          },
        },
        messages: {
          primitiveString: {
            payload: { type: 'string' },
            headers: { type: 'string' },
          },
          primitiveNumber: {
            payload: { type: 'number' },
            headers: { type: 'number' },
          },
          primitiveBoolean: {
            payload: { type: 'boolean' },
            headers: { type: 'boolean' },
          },
          numberArray: {
            payload: { type: 'array', items: { type: 'number' } },
            headers: { type: 'array', items: { type: 'number' } },
          },
          oneOfPayload: {
            payload: {
              oneOf: [
                {
                  type: 'object',
                  properties: { kind: { const: 'alpha' } },
                  required: ['kind'],
                },
                {
                  type: 'object',
                  properties: { code: { type: 'number' } },
                  required: ['code'],
                },
              ],
            },
            headers: {
              oneOf: [{ type: 'string' }, { type: 'number' }],
            },
          },
          anyOfPayload: {
            payload: {
              anyOf: [
                {
                  type: 'object',
                  properties: { name: { type: 'string' } },
                  required: ['name'],
                },
                { type: 'null' },
              ],
            },
            headers: {
              anyOf: [{ type: 'string' }, { type: 'boolean' }],
            },
          },
          allOfAllOptional: {
            payload: {
              allOf: [
                {
                  type: 'object',
                  properties: { first: { type: 'string' } },
                },
                {
                  type: 'object',
                  properties: { second: { type: 'number' } },
                },
              ],
            },
            headers: {
              allOf: [
                {
                  type: 'object',
                  properties: { optionalHeader: { type: 'string' } },
                },
              ],
            },
          },
          allOfWithRequired: {
            payload: {
              allOf: [
                {
                  type: 'object',
                  properties: { id: { type: 'string' } },
                  required: ['id'],
                },
                {
                  type: 'object',
                  properties: { label: { type: 'string' } },
                },
              ],
            },
            headers: {
              allOf: [
                {
                  type: 'object',
                  properties: { token: { type: 'string' } },
                  required: ['token'],
                },
              ],
            },
          },
          emptySchema: {
            payload: {},
            headers: {},
          },
          emptyObject: {
            payload: { type: 'object' },
            headers: { type: 'object' },
          },
          allOptionalObject: {
            payload: {
              type: 'object',
              properties: {
                note: { type: 'string' },
              },
            },
            headers: {
              type: 'object',
              properties: {
                hint: { type: 'string' },
              },
            },
          },
          objectWithRequired: {
            payload: {
              type: 'object',
              properties: {
                id: { type: 'string' },
              },
              required: ['id'],
            },
            headers: {
              type: 'object',
              properties: {
                authorization: { type: 'string' },
              },
              required: ['authorization'],
            },
          },
          explicitContentType: {
            contentType: 'text/plain',
            payload: { type: 'string' },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/payload-optionality-and-parameters.ts.snapshot.ts'
    );
  });

  it('captures AsyncAPI 3 structures and multi-format schema objects', async () => {
    // Baseline for PR 3: inline channel messages become unknown, inline operation
    // messages are dropped, multi-format schemas become unknown, operation traits
    // are ignored, and $refs on channels/operations/reply are dropped.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'AsyncAPI 3 Structures Baseline', version: '1.0.0' },
      channels: {
        inlineChannel: {
          address: '/inline',
          messages: {
            inlineMessage: {
              payload: {
                type: 'object',
                properties: { text: { type: 'string' } },
                required: ['text'],
              },
            },
          },
        },
        referencedChannel: {
          $ref: '#/components/channels/sharedChannel',
        },
      },
      operations: {
        withInlineMessages: {
          action: 'send',
          channel: { $ref: '#/channels/inlineChannel' },
          messages: [
            {
              payload: {
                type: 'object',
                properties: { count: { type: 'number' } },
                required: ['count'],
              },
            },
          ],
          traits: [
            { $ref: '#/components/operationTraits/auditTrait' },
            { summary: 'Inline operation trait summary' },
          ],
        },
        referencedOperation: {
          $ref: '#/components/operations/sharedOperation',
        },
        withReferencedReply: {
          action: 'send',
          channel: { $ref: '#/channels/inlineChannel' },
          reply: {
            $ref: '#/components/replies/sharedReply',
          },
        },
      },
      components: {
        channels: {
          sharedChannel: {
            address: '/shared',
            messages: {
              reply: {
                payload: { type: 'boolean' },
              },
            },
          },
        },
        operations: {
          sharedOperation: {
            action: 'receive',
            channel: { $ref: '#/channels/inlineChannel' },
          },
        },
        operationTraits: {
          auditTrait: {
            summary: 'Audit trait summary',
            description: 'Adds audit metadata',
            bindings: { kafka: { clientId: 'audit-client' } },
          },
        },
        replies: {
          sharedReply: {
            address: { location: '$message.header#/replyTo' },
            channel: { $ref: '#/channels/inlineChannel' },
            messages: [
              { $ref: '#/channels/inlineChannel/messages/inlineMessage' },
            ],
          },
        },
        messages: {
          asyncapi3MultiFormat: {
            payload: {
              schemaFormat: 'application/vnd.aai.asyncapi+json;version=3.0.0',
              schema: {
                type: 'object',
                properties: { id: { type: 'string' } },
                required: ['id'],
              },
            },
          },
          jsonSchemaDraft07MultiFormat: {
            payload: {
              schemaFormat: 'application/schema+json;version=draft-07',
              schema: {
                type: 'object',
                properties: { version: { type: 'integer' } },
              },
            },
          },
          jsonSchema202012MultiFormat: {
            payload: {
              schemaFormat:
                'application/schema+json;version=https://json-schema.org/draft/2020-12/schema',
              schema: {
                type: 'object',
                properties: { active: { type: 'boolean' } },
              },
            },
          },
          openapi30MultiFormat: {
            payload: {
              schemaFormat: 'application/vnd.oai.openapi;version=3.0.0',
              schema: {
                type: 'string',
                nullable: true,
              },
            },
          },
          openapi31MultiFormat: {
            payload: {
              schemaFormat: 'application/vnd.oai.openapi;version=3.1.0',
              schema: {
                type: ['string', 'null'],
              },
            },
          },
          avroMultiFormat: {
            payload: {
              schemaFormat: 'application/vnd.apache.avro;version=1.9.0',
              schema: {
                type: 'record',
                name: 'UserRecord',
                fields: [{ name: 'identifier', type: 'string' }],
              },
            },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/asyncapi3-structures-and-multi-format.ts.snapshot.ts'
    );
  });

  it('captures reply.channel pointing to #/components/channels/... bug (known-broken)', async () => {
    // Baseline for PR 3: reply.channel referencing #/components/channels/... is
    // dropped and reply.messages emits invalid components["channels"][...] (TS2339).
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Component Reply Channel Baseline', version: '1.0.0' },
      channels: {
        inlineChannel: {
          address: '/inline',
          messages: {
            inlineMessage: {
              payload: { type: 'string' },
            },
          },
        },
      },
      operations: {
        withComponentReplyChannel: {
          action: 'send',
          channel: { $ref: '#/channels/inlineChannel' },
          reply: {
            channel: { $ref: '#/components/channels/sharedChannel' },
            messages: [
              { $ref: '#/components/channels/sharedChannel/messages/reply' },
            ],
          },
        },
      },
      components: {
        channels: {
          sharedChannel: {
            address: '/shared',
            messages: {
              reply: {
                payload: { type: 'boolean' },
              },
            },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/component-reply-channel-ref.ts.snapshot.ts'
    );
  });

  it('captures schema-object edge cases (const null, $defs readOnly, items false, nullable unions)', async () => {
    // Baseline for PR 3: const: null emits unknown, $defs checks lowercase "readonly",
    // items: false emits unknown[], and type: ['object', 'null'] with allOf/oneOf
    // duplicates the composition inside and outside the null union.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Schema Edge Cases Baseline', version: '1.0.0' },
      components: {
        schemas: {
          nullConstant: {
            const: null,
          },
          defsWithReadOnly: {
            type: 'object',
            $defs: {
              entry: {
                type: 'string',
                readOnly: true,
              },
            },
            properties: {
              entry: {
                $ref: '#/components/schemas/defsWithReadOnly/$defs/entry',
              },
            },
          },
          emptyArrayItemsFalse: {
            type: 'array',
            items: false,
          },
          nullableObjectWithAllOf: {
            type: ['object', 'null'],
            allOf: [
              {
                type: 'object',
                properties: { name: { type: 'string' } },
                required: ['name'],
              },
            ],
          },
          nullableObjectWithOneOf: {
            type: ['object', 'null'],
            oneOf: [
              {
                type: 'object',
                properties: { left: { type: 'string' } },
                required: ['left'],
              },
              {
                type: 'object',
                properties: { right: { type: 'number' } },
                required: ['right'],
              },
            ],
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-edge-cases.ts.snapshot.ts'
    );
  });

  it('captures Draft-07 definitions $ref bug (known-broken)', async () => {
    // Baseline for PR 3: schema-object.ts ignores Draft-07 "definitions", so local
    // $refs targeting definitions emit invalid indexed access types.
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'Definitions Baseline', version: '1.0.0' },
      components: {
        schemas: {
          Envelope: {
            type: 'object',
            definitions: {
              Metadata: {
                type: 'object',
                properties: { source: { type: 'string' } },
                required: ['source'],
              },
            },
            properties: {
              metadata: {
                $ref: '#/components/schemas/Envelope/definitions/Metadata',
              },
            },
          },
        },
      },
    });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/schema-object-definitions.ts.snapshot.ts'
    );
  });

  it('captures --additional-properties edge cases', async () => {
    // Baseline for PR 3: --additional-properties is skipped for { type: 'object' }
    // without properties and overrides explicit additionalProperties: false.
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Additional Properties Baseline', version: '1.0.0' },
        components: {
          schemas: {
            bareObject: {
              type: 'object',
            },
            closedObjectWithProperties: {
              type: 'object',
              properties: {
                identifier: { type: 'string' },
              },
              additionalProperties: false,
            },
          },
        },
      },
      { additionalProperties: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-additional-properties.ts.snapshot.ts'
    );
  });

  it('captures --empty-objects-unknown with additionalProperties: false', async () => {
    // Baseline for PR 3: --empty-objects-unknown ignores explicit additionalProperties: false
    // and emits Record<string, unknown> instead of Record<string, never>.
    const code = renderAsyncAPI(
      {
        asyncapi: '3.0.0',
        info: { title: 'Empty Objects Unknown Baseline', version: '1.0.0' },
        components: {
          schemas: {
            bareObject: {
              type: 'object',
            },
            closedEmptyObject: {
              type: 'object',
              additionalProperties: false,
            },
          },
        },
      },
      { emptyObjectsUnknown: true }
    );

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-empty-objects-unknown.ts.snapshot.ts'
    );
  });

  it('captures --enum inside oneOf and anyOf collision bug', async () => {
    // Baseline for PR 3: collectUnionCompositions does not append union indices to
    // options.path, causing duplicate enum declarations under --enum.
    // Note: TypeScript allows declaration merging when all string enum members are
    // distinct, so tsc passes here; numeric/overlapping members would fail.
    const code = renderAsyncAPI(enumUnionSchema, { enum: true });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/schema-object-enum-union.ts.snapshot.ts'
    );
  });

  it('captures --enum-values inside oneOf and anyOf collision bug (known-broken)', async () => {
    // Baseline for PR 3: collectUnionCompositions does not append union indices to
    // options.path, causing duplicate *Values const declarations under --enum-values.
    const code = renderAsyncAPI(enumUnionSchema, { enumValues: true });

    await expect(code).toMatchFileSnapshot(
      './__snapshots__/known-broken/schema-object-enum-values-union.ts.snapshot.ts'
    );
  });
});
