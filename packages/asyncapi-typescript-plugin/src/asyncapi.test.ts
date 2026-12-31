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
    expect(parseLocalJsonPointer('#/channels/hello%20world%7E1sub')).toEqual([
      'channels',
      'hello world/sub',
    ]);
    expect(parseLocalJsonPointer('#/channels/100%raw')).toEqual([
      'channels',
      '100%raw',
    ]);
    expect(parseLocalJsonPointer('#/channels%2Forders')).toEqual([
      'channels',
      'orders',
    ]);
    expect(parseLocalJsonPointer('#%2Fchannels%2Forders')).toEqual([
      'channels',
      'orders',
    ]);
    expect(parseLocalJsonPointer('#/channels%2F100%raw')).toEqual([
      'channels',
      '100%raw',
    ]);
    expect(extractChannelKeyFromRef('#/channels%2Forders')).toBe('orders');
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
  });

  it('inherits headers, contentType, and correlationId from inline message traits', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      components: {
        messageTraits: {
          baseTrait: {
            contentType: 'text/plain',
            headers: {
              type: 'object',
              properties: { baseHeader: { type: 'string' } },
              required: ['baseHeader'],
            },
            correlationId: { location: '$message.header#/baseId' },
          },
        },
        correlationIds: {
          'trace/id': { location: '$message.header#/traceId' },
        },
        messages: {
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
                correlationId: { location: '$message.header#/inlineCorr' },
              },
            ],
            payload: { type: 'string' },
          },
        },
      },
    });

    expect(code).toMatch(
      /overriddenByInlineTrait:\s*\{[\s\S]*?headers:\s*\{\s*inlineHeader: number;\s*\};[\s\S]*?contentType: "application\/json";[\s\S]*?correlationId: components\["correlationIds"\]\["trace\/id"\];/
    );
    expect(code).toMatch(
      /inlineCorrelationOnly:\s*\{[\s\S]*?correlationId:\s*\{\s*location: "\$message\.header#\/inlineCorr";\s*\};/
    );
  });
});

describe('$refs key metadata on operations and channels', () => {
  const richSchema = {
    asyncapi: '3.0.0',
    info: { title: 'T', version: '1.0.0' },
    servers: {
      public: { host: 'public.example.com', protocol: 'wss' },
      'prod/eu': { host: 'eu.example.com', protocol: 'wss' },
    },
    channels: {
      orders: {
        address: '/orders',
        messages: {
          orderCreated: { $ref: '#/components/messages/orderCreated' },
          orderAck: { $ref: '#/components/messages/orderAck' },
        },
        servers: [{ $ref: '#/servers/public' }, { $ref: '#/servers/prod~1eu' }],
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
          'event/v1~beta': { $ref: '#/components/messages/orderCreated' },
        },
        servers: [{ $ref: '#/servers/prod~1eu' }],
      },
    },
    operations: {
      fullReplyOp: {
        action: 'receive',
        channel: { $ref: '#/channels/orders' },
        messages: [{ $ref: '#/channels/orders/messages/orderCreated' }],
        reply: {
          address: { $ref: '#/components/replyAddresses/replyAddr' },
          channel: { $ref: '#/channels/orders' },
          messages: [{ $ref: '#/channels/orders/messages/orderAck' }],
        },
      },
      replyMessagesOnlyOp: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
        messages: [{ $ref: '#/channels/orders/messages/orderCreated' }],
        reply: {
          messages: [{ $ref: '#/channels/orders/messages/orderAck' }],
        },
      },
      replyAddressOnlyOp: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
        reply: {
          address: { location: '$message.header#/replyTo' },
        },
      },
      noMessagesOp: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
      },
      emptyMessagesOp: {
        action: 'send',
        channel: { $ref: '#/channels/orders' },
        messages: [],
      },
      escapedKeysOp: {
        action: 'send',
        channel: { $ref: '#/channels/user~1signedUp' },
        messages: [
          { $ref: '#/channels/user~1signedUp/messages/event~1v1~0beta' },
        ],
      },
      nonMatchingRefsOp: {
        action: 'send',
        channel: { $ref: 'external.yaml#/channels/orders' },
        messages: [
          { $ref: '#/components/messages/orderCreated' },
          { payload: { type: 'string' } },
        ],
        reply: {
          channel: { $ref: '#/components/channels/orders' },
          messages: [{ $ref: 'external.yaml#/channels/orders/messages/ack' }],
        },
      },
    },
    components: {
      messages: {
        orderCreated: { payload: { type: 'string' } },
        orderAck: { payload: { type: 'boolean' } },
      },
      replyAddresses: {
        replyAddr: { location: '$message.header#/replyTo' },
      },
    },
  };

  it('emits readonly $refs metadata by default even when immutable is false', () => {
    const code = renderAsyncAPI(richSchema, { immutable: false });

    // Channel with servers emits readonly $refs with decoded server keys
    expect(code).toContain(
      `    orders: {
        address: "/orders";
        messages: {
            orderCreated: components["messages"]["orderCreated"];
            orderAck: components["messages"]["orderAck"];
        };
        servers: [
            servers["public"],
            servers["prod/eu"]
        ];
        readonly $refs?: {
            readonly servers: readonly [
                "public",
                "prod/eu"
            ];
        };
    };`
    );

    // Channels without servers or with empty servers omit $refs completely
    expect(code).toMatch(
      /noServersChannel:\s*\{[\s\S]*?messages:\s*\{[\s\S]*?\};\s*\};/
    );
    expect(code).toMatch(
      /emptyServersChannel:\s*\{\s*address: "\/empty-servers";\s*\};/
    );

    // Operation with full channel + messages + reply (reply.address excluded from $refs)
    expect(code).toContain(
      `    fullReplyOp: {
        action: "receive";
        channel: channels["orders"];
        messages: [
            channels["orders"]["messages"]["orderCreated"]
        ];
        reply: {
            address: components["replyAddresses"]["replyAddr"];
            channel: channels["orders"];
            messages: [
                channels["orders"]["messages"]["orderAck"]
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly messages: readonly [
                "orderCreated"
            ];
            readonly reply: {
                readonly channel: "orders";
                readonly messages: readonly [
                    "orderAck"
                ];
            };
        };
    };`
    );

    // Operation with reply.messages but no reply.channel does NOT infer reply.channel
    expect(code).toContain(
      `    replyMessagesOnlyOp: {
        action: "send";
        channel: channels["orders"];
        messages: [
            channels["orders"]["messages"]["orderCreated"]
        ];
        reply: {
            messages: [
                channels["orders"]["messages"]["orderAck"]
            ];
        };
        readonly $refs?: {
            readonly channel: "orders";
            readonly messages: readonly [
                "orderCreated"
            ];
            readonly reply: {
                readonly messages: readonly [
                    "orderAck"
                ];
            };
        };
    };`
    );

    // Operation with reply containing only inline address omits reply from $refs
    expect(code).toContain(
      `    replyAddressOnlyOp: {
        action: "send";
        channel: channels["orders"];
        reply: {
            address: {
                location: "$message.header#/replyTo";
            };
        };
        readonly $refs?: {
            readonly channel: "orders";
        };
    };`
    );

    // Operation with omitted or empty messages omits messages from $refs (does NOT infer from channel)
    expect(code).toContain(
      `    noMessagesOp: {
        action: "send";
        channel: channels["orders"];
        readonly $refs?: {
            readonly channel: "orders";
        };
    };`
    );
    expect(code).toContain(
      `    emptyMessagesOp: {
        action: "send";
        channel: channels["orders"];
        readonly $refs?: {
            readonly channel: "orders";
        };
    };`
    );

    // RFC 6901 escaped channel/message/server keys decode properly in both indexed access and $refs
    expect(code).toContain(
      `    escapedKeysOp: {
        action: "send";
        channel: channels["user/signedUp"];
        messages: [
            channels["user/signedUp"]["messages"]["event/v1~beta"]
        ];
        readonly $refs?: {
            readonly channel: "user/signedUp";
            readonly messages: readonly [
                "event/v1~beta"
            ];
        };
    };`
    );

    // Operation with no matching local refs omits $refs completely (never emits $refs?: {})
    expect(code).not.toContain('$refs?: {}');
    expect(code).toMatch(
      /nonMatchingRefsOp:\s*\{[\s\S]*?action: "send";[\s\S]*?\};\s*\n\}/
    );
    expect(code.slice(code.indexOf('nonMatchingRefsOp:'))).not.toContain(
      '$refs'
    );
  });

  it('keeps $refs readonly when immutable is true', () => {
    const code = renderAsyncAPI(richSchema, { immutable: true });

    expect(code).toContain('readonly $refs?: {');
    expect(code).toContain('readonly servers: readonly [');
    expect(code).toContain('readonly channel: "orders";');
    expect(code).toContain('readonly messages: readonly [');
  });

  it('disables $refs on both operations and channels when refMetadata is false', () => {
    const code = renderAsyncAPI(richSchema, { refMetadata: false });

    expect(code).not.toContain('$refs');
    expect(code).toContain('channel: channels["user/signedUp"];');
    expect(code).toContain('servers["prod/eu"]');
  });

  it('resolves RFC 6901 escaped $ref targets in resolveRef', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      channels: {
        'a/b': {
          parameters: {
            env: { $ref: '#/components/parameters/env~1param' },
          },
        },
      },
      components: {
        parameters: {
          'env/param': {
            enum: ['dev', 'prod'],
          },
        },
      },
    });

    expect(code).toContain('env: "dev" | "prod";');
  });

  it('decodes RFC 6901 escaped component $refs in replyAddresses, correlationIds, parameter schemas, and component servers', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      channels: {
        events: { address: '/events' },
      },
      operations: {
        sendEvent: {
          action: 'send',
          channel: { $ref: '#/channels/events' },
          reply: {
            address: { $ref: '#/components/replyAddresses/reply~1addr' },
          },
        },
      },
      components: {
        schemas: {
          'User/Id': { type: 'string' },
        },
        parameters: {
          userId: {
            schema: { $ref: '#/components/schemas/User~1Id' },
          },
        },
        servers: {
          'prod/eu': { host: 'eu.example.com', protocol: 'wss' },
          euAlias: { $ref: '#/components/servers/prod~1eu' },
        },
        replyAddresses: {
          'reply/addr': { location: '$message.header#/replyTo' },
        },
        correlationIds: {
          'corr~id': { location: '$message.header#/corrId' },
        },
        messages: {
          event: {
            correlationId: { $ref: '#/components/correlationIds/corr~0id' },
          },
        },
      },
    });

    expect(code).toContain(
      'address: components["replyAddresses"]["reply/addr"];'
    );
    expect(code).toContain(
      'correlationId: components["correlationIds"]["corr~id"];'
    );
    expect(code).toContain('schema: components["schemas"]["User/Id"];');
    expect(code).toContain('euAlias: components["servers"]["prod/eu"];');
  });

  it('preserves channel and $refs links for percent-encoded pointer separators', () => {
    const code = renderAsyncAPI({
      asyncapi: '3.0.0',
      info: { title: 'T', version: '1.0.0' },
      channels: {
        orders: { address: '/orders' },
      },
      operations: {
        receiveOrder: {
          action: 'receive',
          channel: { $ref: '#/channels%2Forders' },
        },
      },
    });

    expect(code).toContain('channel: channels["orders"];');
    expect(code).toContain('readonly channel: "orders";');
  });
});
