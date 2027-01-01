import { QraftCliError } from '@qraft/plugin';
import { describe, expect, it, vi } from 'vitest';
import {
  bundleAsyncAPIDocument,
  inferComponentBucket,
} from './bundleAsyncAPIDocument.js';

function createMemoryLoader(documents: Record<string, unknown>) {
  const calls: string[] = [];
  const loadDocument = vi.fn(async (canonicalUri: string) => {
    calls.push(canonicalUri);
    if (!(canonicalUri in documents)) {
      throw new Error(`ENOENT: ${canonicalUri}`);
    }
    return { document: documents[canonicalUri] };
  });

  return { calls, loadDocument };
}

describe('bundleAsyncAPIDocument', () => {
  it('preserves root internal $refs untouched and avoids creating empty components', async () => {
    const rootDocument = {
      asyncapi: '3.0.0',
      info: { title: 'Internal Refs', version: '1.0.0' },
      servers: {
        production: { host: 'broker.example.com', protocol: 'kafka' },
      },
      channels: {
        orders: {
          address: 'orders.created',
          servers: [{ $ref: '#/servers/production' }],
          messages: {
            created: {
              payload: {
                type: 'object',
                properties: { id: { type: 'string' } },
              },
            },
          },
        },
      },
      operations: {
        sendOrder: {
          action: 'send',
          channel: { $ref: '#/channels/orders' },
          messages: [{ $ref: '#/channels/orders/messages/created' }],
        },
      },
    };

    const { loadDocument } = createMemoryLoader({});
    const bundled = await bundleAsyncAPIDocument(rootDocument, {
      baseUri: 'file:///workspace/asyncapi.yaml',
      loadDocument,
    });

    expect(loadDocument).not.toHaveBeenCalled();
    expect(bundled).toEqual(rootDocument);
    expect(bundled).not.toBe(rootDocument);
    expect('components' in bundled).toBe(false);
  });

  it('bundles relative, parent, fragment, and nested internal external $refs with document caching', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/messages/orderCreated.yaml': {
        name: 'OrderCreated',
        headers: {
          $ref: '../shared/headers.yaml#/components/schemas/TraceHeaders',
        },
        payload: { $ref: '../shared/order.yaml' },
        traits: [{ $ref: '#/localTraits/commonTrait' }],
        localTraits: {
          commonTrait: {
            contentType: 'application/json',
          },
        },
      },
      'file:///workspace/shared/headers.yaml': {
        components: {
          schemas: {
            TraceHeaders: {
              type: 'object',
              properties: {
                traceId: { $ref: '#/components/schemas/TraceId' },
              },
            },
            TraceId: {
              type: 'string',
              format: 'uuid',
            },
          },
        },
      },
      'file:///workspace/shared/order.yaml': {
        type: 'object',
        required: ['id', 'customer'],
        properties: {
          id: { $ref: './headers.yaml#/components/schemas/TraceId' },
          customer: { $ref: '#/$defs/Customer' },
        },
        $defs: {
          Customer: {
            type: 'object',
            properties: {
              email: { type: 'string' },
            },
          },
        },
      },
    });

    const rootDocument = {
      asyncapi: '3.0.0',
      info: { title: 'Orders', version: '1.0.0' },
      channels: {
        orders: {
          address: 'orders.v1',
          messages: {
            orderCreated: { $ref: './messages/orderCreated.yaml' },
          },
        },
      },
      operations: {
        publishOrder: {
          action: 'send',
          channel: { $ref: '#/channels/orders' },
          messages: [{ $ref: '#/channels/orders/messages/orderCreated' }],
        },
      },
    };

    const bundled = await bundleAsyncAPIDocument(rootDocument, {
      baseUri: 'file:///workspace/asyncapi.yaml',
      loadDocument,
    });

    // Each unique external document is loaded only once.
    expect(loadDocument).toHaveBeenCalledTimes(3);

    // Root internal refs stay intact.
    expect(bundled.operations).toEqual(rootDocument.operations);

    // External message is hoisted into components.messages, never inlined.
    expect(bundled.channels).toEqual({
      orders: {
        address: 'orders.v1',
        messages: {
          orderCreated: { $ref: '#/components/messages/orderCreated' },
        },
      },
    });

    const components = bundled.components as Record<
      string,
      Record<string, unknown>
    >;
    expect(components.messages.orderCreated).toMatchObject({
      name: 'OrderCreated',
      headers: { $ref: '#/components/schemas/TraceHeaders' },
      payload: { $ref: '#/components/schemas/order' },
      traits: [{ $ref: '#/components/messageTraits/commonTrait' }],
    });
    expect(components.messageTraits.commonTrait).toEqual({
      contentType: 'application/json',
    });
    // TraceId referenced from two files deduplicates to one components.schemas.TraceId entry.
    expect(components.schemas.TraceId).toEqual({
      type: 'string',
      format: 'uuid',
    });
    expect(components.schemas.TraceHeaders).toEqual({
      type: 'object',
      properties: {
        traceId: { $ref: '#/components/schemas/TraceId' },
      },
    });
    expect(components.schemas.order).toMatchObject({
      type: 'object',
      required: ['id', 'customer'],
      properties: {
        id: { $ref: '#/components/schemas/TraceId' },
        customer: { $ref: '#/components/schemas/Customer' },
      },
    });
    expect(components.schemas.Customer).toEqual({
      type: 'object',
      properties: {
        email: { type: 'string' },
      },
    });
  });

  it('handles direct and mutual circular external $refs without infinite recursion', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/a.yaml': {
        type: 'object',
        properties: {
          self: { $ref: '#' },
          partner: { $ref: './b.yaml' },
        },
      },
      'file:///workspace/b.yaml': {
        type: 'object',
        properties: {
          back: { $ref: './a.yaml' },
        },
      },
      'file:///workspace/aliasA.yaml': {
        $ref: './aliasB.yaml',
      },
      'file:///workspace/aliasB.yaml': {
        $ref: './aliasA.yaml',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Cycles', version: '1.0.0' },
        components: {
          schemas: {
            RootNode: { $ref: './a.yaml' },
            RootAlias: { $ref: './aliasA.yaml' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.RootNode).toEqual({ $ref: '#/components/schemas/a' });
    expect(schemas.a).toEqual({
      type: 'object',
      properties: {
        self: { $ref: '#/components/schemas/a' },
        partner: { $ref: '#/components/schemas/b' },
      },
    });
    expect(schemas.b).toEqual({
      type: 'object',
      properties: {
        back: { $ref: '#/components/schemas/a' },
      },
    });
    expect(schemas.RootAlias).toEqual({ $ref: '#/components/schemas/aliasA' });
    expect(schemas.aliasA).toEqual({ $ref: '#/components/schemas/aliasB' });
    expect(schemas.aliasB).toEqual({ $ref: '#/components/schemas/aliasA' });
  });

  it('rewrites root back-references (with and without fragments) and empty $ref without reloading root', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/sub/external.yaml': {
        type: 'object',
        properties: {
          backToItem: { $ref: '../root.yaml#/components/schemas/RootItem' },
          backToWholeRoot: { $ref: '../root.yaml' },
          backToRootHash: { $ref: '../root.yaml#' },
          selfEmpty: { $ref: '' },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Back References', version: '1.0.0' },
        components: {
          schemas: {
            RootItem: { type: 'string' },
            EmptyLocal: { $ref: '' },
            ExternalRef: { $ref: './sub/external.yaml' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(1);
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/sub/external.yaml'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.EmptyLocal).toEqual({ $ref: '' });
    expect(schemas.external).toEqual({
      type: 'object',
      properties: {
        backToItem: { $ref: '#/components/schemas/RootItem' },
        backToWholeRoot: { $ref: '#' },
        backToRootHash: { $ref: '#' },
        selfEmpty: { $ref: '#/components/schemas/external' },
      },
    });
  });

  it('disambiguates component name collisions deterministically against root and hoisted keys', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/v1/User.yaml': {
        type: 'object',
        properties: { v1: { type: 'string' } },
      },
      'file:///workspace/v2/User.yaml': {
        type: 'object',
        properties: { v2: { type: 'number' } },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Collisions', version: '1.0.0' },
        channels: {
          users: {
            messages: {
              v1: { payload: { $ref: './v1/User.yaml' } },
              v2: { payload: { $ref: './v2/User.yaml' } },
            },
          },
        },
        components: {
          schemas: {
            User: {
              type: 'object',
              properties: { root: { type: 'boolean' } },
            },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    const channels = bundled.channels as Record<
      string,
      { messages: Record<string, { payload: { $ref: string } }> }
    >;
    expect(channels.users.messages.v1.payload).toEqual({
      $ref: '#/components/schemas/User_2',
    });
    expect(channels.users.messages.v2.payload).toEqual({
      $ref: '#/components/schemas/User_3',
    });

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.User).toEqual({
      type: 'object',
      properties: { root: { type: 'boolean' } },
    });
    expect(schemas.User_2).toEqual({
      type: 'object',
      properties: { v1: { type: 'string' } },
    });
    expect(schemas.User_3).toEqual({
      type: 'object',
      properties: { v2: { type: 'number' } },
    });
  });

  it('hoists external $refs into all 19 AsyncAPI 3 components buckets and never expands topology links inline', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/server.yaml': {
        host: 'broker.example.com',
        protocol: 'mqtt',
      },
      'file:///workspace/serverVariable.yaml': {
        default: 'prod',
        enum: ['prod', 'dev'],
      },
      'file:///workspace/channel.yaml': { address: 'events/{region}' },
      'file:///workspace/message.yaml': {
        name: 'ExternalMessage',
        payload: { type: 'string' },
      },
      'file:///workspace/parameter.yaml': { enum: ['us', 'eu'] },
      'file:///workspace/operation.yaml': { action: 'receive' },
      'file:///workspace/reply.yaml': {
        address: { location: '$message.header#/replyTo' },
      },
      'file:///workspace/replyAddress.yaml': {
        location: '$message.header#/reply',
      },
      'file:///workspace/correlationId.yaml': {
        location: '$message.header#/correlationId',
      },
      'file:///workspace/messageTrait.yaml': {
        contentType: 'application/json',
      },
      'file:///workspace/operationTrait.yaml': { summary: 'Operation trait' },
      'file:///workspace/securityScheme.yaml': {
        type: 'httpApiKey',
        name: 'X-Key',
        in: 'header',
      },
      'file:///workspace/schema.yaml': { type: 'string' },
      'file:///workspace/serverBinding.yaml': {
        kafka: { bindingVersion: '0.5.0' },
      },
      'file:///workspace/channelBinding.yaml': {
        kafka: { topic: 'orders', bindingVersion: '0.5.0' },
      },
      'file:///workspace/operationBinding.yaml': {
        kafka: { groupId: { type: 'string' }, bindingVersion: '0.5.0' },
      },
      'file:///workspace/messageBinding.yaml': {
        kafka: { key: { type: 'string' }, bindingVersion: '0.5.0' },
      },
      'file:///workspace/tag.yaml': {
        name: 'orders',
        externalDocs: { $ref: './externalDoc.yaml' },
      },
      'file:///workspace/externalDoc.yaml': {
        url: 'https://docs.example.com/orders',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: {
          title: 'All Buckets',
          version: '1.0.0',
          tags: [{ $ref: './tag.yaml' }],
          externalDocs: { $ref: './externalDoc.yaml' },
        },
        servers: {
          primary: {
            host: 'main.example.com',
            protocol: 'kafka',
            variables: {
              env: { $ref: './serverVariable.yaml' },
            },
            bindings: { $ref: './serverBinding.yaml' },
          },
          secondary: { $ref: './server.yaml' },
        },
        channels: {
          inlineChannel: {
            servers: [{ $ref: './server.yaml' }],
            parameters: {
              region: { $ref: './parameter.yaml' },
            },
            bindings: { $ref: './channelBinding.yaml' },
            messages: {
              event: {
                payload: {
                  schemaFormat:
                    'application/vnd.aai.asyncapi+json;version=3.0.0',
                  schema: { $ref: './schema.yaml' },
                },
                correlationId: { $ref: './correlationId.yaml' },
                traits: [{ $ref: './messageTrait.yaml' }],
                bindings: { $ref: './messageBinding.yaml' },
              },
            },
          },
          externalChannel: { $ref: './channel.yaml' },
        },
        operations: {
          sendEvent: {
            action: 'send',
            channel: { $ref: './channel.yaml' },
            messages: [{ $ref: './message.yaml' }],
            traits: [{ $ref: './operationTrait.yaml' }],
            bindings: { $ref: './operationBinding.yaml' },
            tags: [{ $ref: './tag.yaml' }],
            externalDocs: { $ref: './externalDoc.yaml' },
            reply: {
              channel: { $ref: './channel.yaml' },
              messages: [{ $ref: './message.yaml' }],
              address: { $ref: './replyAddress.yaml' },
            },
          },
          externalOperation: { $ref: './operation.yaml' },
          replyRefOp: {
            action: 'receive',
            reply: { $ref: './reply.yaml' },
          },
        },
        components: {
          securitySchemes: {
            apiKey: { $ref: './securityScheme.yaml' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    const components = bundled.components as Record<
      string,
      Record<string, unknown>
    >;
    expect(components.servers.server).toEqual({
      host: 'broker.example.com',
      protocol: 'mqtt',
    });
    expect(components.serverVariables.serverVariable).toEqual({
      default: 'prod',
      enum: ['prod', 'dev'],
    });
    expect(components.channels.channel).toEqual({ address: 'events/{region}' });
    expect(components.messages.message).toEqual({
      name: 'ExternalMessage',
      payload: { type: 'string' },
    });
    expect(components.parameters.parameter).toEqual({ enum: ['us', 'eu'] });
    expect(components.operations.operation).toEqual({ action: 'receive' });
    expect(components.replies.reply).toEqual({
      address: { location: '$message.header#/replyTo' },
    });
    expect(components.replyAddresses.replyAddress).toEqual({
      location: '$message.header#/reply',
    });
    expect(components.correlationIds.correlationId).toEqual({
      location: '$message.header#/correlationId',
    });
    expect(components.messageTraits.messageTrait).toEqual({
      contentType: 'application/json',
    });
    expect(components.operationTraits.operationTrait).toEqual({
      summary: 'Operation trait',
    });
    expect(components.securitySchemes.securityScheme).toEqual({
      type: 'httpApiKey',
      name: 'X-Key',
      in: 'header',
    });
    expect(components.schemas.schema).toEqual({ type: 'string' });
    expect(components.serverBindings.serverBinding).toEqual({
      kafka: { bindingVersion: '0.5.0' },
    });
    expect(components.channelBindings.channelBinding).toEqual({
      kafka: { topic: 'orders', bindingVersion: '0.5.0' },
    });
    expect(components.operationBindings.operationBinding).toEqual({
      kafka: { groupId: { type: 'string' }, bindingVersion: '0.5.0' },
    });
    expect(components.messageBindings.messageBinding).toEqual({
      kafka: { key: { type: 'string' }, bindingVersion: '0.5.0' },
    });
    expect(components.tags.tag).toEqual({
      name: 'orders',
      externalDocs: { $ref: '#/components/externalDocs/externalDoc' },
    });
    expect(components.externalDocs.externalDoc).toEqual({
      url: 'https://docs.example.com/orders',
    });

    // Topology invariant: operation.channel, operation.messages[*], reply.channel/messages[*],
    // and channel.servers[*] remain $ref objects pointing into components/*.
    const operations = bundled.operations as Record<
      string,
      Record<string, unknown>
    >;
    expect(operations.sendEvent.channel).toEqual({
      $ref: '#/components/channels/channel',
    });
    expect(operations.sendEvent.messages).toEqual([
      { $ref: '#/components/messages/message' },
    ]);
    expect(operations.sendEvent.reply).toEqual({
      channel: { $ref: '#/components/channels/channel' },
      messages: [{ $ref: '#/components/messages/message' }],
      address: { $ref: '#/components/replyAddresses/replyAddress' },
    });
  });

  it('keeps schema properties named channel, correlationId, traits, bindings, tags, or externalDocs in components.schemas', () => {
    expect(
      inferComponentBucket([
        'channels',
        'orders',
        'messages',
        'created',
        'payload',
        'properties',
        'channel',
      ])
    ).toBe('schemas');
    expect(
      inferComponentBucket([
        'components',
        'messages',
        'Order',
        'payload',
        'properties',
        'correlationId',
      ])
    ).toBe('schemas');
    expect(
      inferComponentBucket([
        'components',
        'schemas',
        'Model',
        'allOf',
        '0',
        'properties',
        'traits',
      ])
    ).toBe('schemas');
    expect(
      inferComponentBucket([
        'components',
        'schemas',
        'Model',
        'properties',
        'bindings',
      ])
    ).toBe('schemas');
    expect(
      inferComponentBucket([
        'components',
        'schemas',
        'Model',
        'properties',
        'tags',
      ])
    ).toBe('schemas');
    expect(
      inferComponentBucket([
        'components',
        'schemas',
        'Model',
        'properties',
        'externalDocs',
      ])
    ).toBe('schemas');
  });

  it('handles RFC 6901 and RFC 3986 URI fragment escaping for slashes, tildes, spaces, and hashes', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/escaped.yaml': {
        components: {
          schemas: {
            'user/event~1': { type: 'string' },
            'price#dollars': { type: 'number' },
          },
        },
        items: [{ type: 'number' }],
      },
      'file:///workspace/my%20file.yaml': {
        type: 'boolean',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'RFC 6901', version: '1.0.0' },
        components: {
          schemas: {
            First: {
              $ref: './escaped.yaml#/components/schemas/user~1event~01',
            },
            Second: {
              $ref: './escaped.yaml#/components/schemas/user%7E1event%7E01',
            },
            WithHash: {
              $ref: './escaped.yaml#/components/schemas/price%23dollars',
            },
            WithSpace: {
              $ref: './my%20file.yaml',
            },
            FromArray: { $ref: './escaped.yaml#/items/0' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    // Both percent-encoded and raw refs deduplicate to the same escaped local pointer.
    expect(schemas.First).toEqual({
      $ref: '#/components/schemas/user~1event~01',
    });
    expect(schemas.Second).toEqual({
      $ref: '#/components/schemas/user~1event~01',
    });
    expect(schemas['user/event~1']).toEqual({ type: 'string' });
    expect(schemas.WithHash).toEqual({
      $ref: '#/components/schemas/price%23dollars',
    });
    expect(schemas['price#dollars']).toEqual({ type: 'number' });
    expect(schemas.WithSpace).toEqual({
      $ref: '#/components/schemas/my%20file',
    });
    expect(schemas['my file']).toEqual({ type: 'boolean' });
    expect(schemas.FromArray).toEqual({ $ref: '#/components/schemas/0' });
    expect(schemas['0']).toEqual({ type: 'number' });

    // Reject `.length` array property access in RFC 6901 fragment.
    await expect(
      bundleAsyncAPIDocument(
        {
          asyncapi: '3.0.0',
          info: { title: 'Bad Array Index', version: '1.0.0' },
          components: {
            schemas: {
              Bad: { $ref: './escaped.yaml#/items/length' },
            },
          },
        },
        {
          baseUri: 'file:///workspace/root.yaml',
          loadDocument,
        }
      )
    ).rejects.toMatchObject({
      code: 'ERR_UNRESOLVABLE_REF',
    });
  });

  it('defines __proto__ keys as own data properties without mutating prototypes', async () => {
    const externalDoc = JSON.parse(
      '{"type":"object","properties":{"__proto__":{"type":"string"}}}'
    ) as unknown;
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/proto.json': externalDoc,
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Proto Safety', version: '1.0.0' },
        components: {
          schemas: {
            Holder: { $ref: './proto.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    const hoisted = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas.proto as { properties: Record<string, unknown> };
    expect(Object.getPrototypeOf(hoisted.properties)).toBe(Object.prototype);
    expect(
      Object.prototype.hasOwnProperty.call(hoisted.properties, '__proto__')
    ).toBe(true);
    expect(hoisted.properties['__proto__']).toEqual({ type: 'string' });
  });

  it('rejects relative external $ref without baseUri (stdin)', async () => {
    const { loadDocument } = createMemoryLoader({});

    await expect(
      bundleAsyncAPIDocument(
        {
          asyncapi: '3.0.0',
          info: { title: 'Stdin', version: '1.0.0' },
          components: {
            schemas: {
              User: { $ref: './user.yaml' },
            },
          },
        },
        {
          baseUri: undefined,
          loadDocument,
        }
      )
    ).rejects.toBeInstanceOf(QraftCliError);
  });

  it('rejects remote http(s) documents referencing local file:// URLs', async () => {
    const { loadDocument } = createMemoryLoader({});

    await expect(
      bundleAsyncAPIDocument(
        {
          asyncapi: '3.0.0',
          info: { title: 'Remote', version: '1.0.0' },
          components: {
            schemas: {
              Secret: { $ref: 'file:///etc/passwd' },
            },
          },
        },
        {
          baseUri: 'https://specs.example.com/asyncapi.yaml',
          loadDocument,
        }
      )
    ).rejects.toMatchObject({
      code: 'ERR_FORBIDDEN_REF_SCHEME',
    });
    expect(loadDocument).not.toHaveBeenCalled();
  });

  it('throws QraftCliError naming the $ref and source on missing external fragments', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/common.yaml': {
        components: { schemas: {} },
      },
    });

    await expect(
      bundleAsyncAPIDocument(
        {
          asyncapi: '3.0.0',
          info: { title: 'Broken Fragment', version: '1.0.0' },
          components: {
            schemas: {
              Missing: {
                $ref: './common.yaml#/components/schemas/DoesNotExist',
              },
            },
          },
        },
        {
          baseUri: 'file:///workspace/root.yaml',
          loadDocument,
        }
      )
    ).rejects.toThrow(/DoesNotExist/);
  });

  it('preserves literal $ref-shaped objects in schema examples/default/const/enum and message examples while still resolving properties named after those keywords', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/real-default.yaml': { type: 'string' },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Literal Data', version: '1.0.0' },
        components: {
          schemas: {
            Sample: {
              type: 'object',
              default: { $ref: './missing.json' },
              const: { $ref: './missing.json' },
              enum: [{ $ref: './missing.json' }],
              examples: [{ $ref: './missing.json' }],
              properties: {
                default: {
                  $ref: './real-default.yaml',
                  default: { $ref: './missing-sibling.json' },
                },
                examples: {
                  type: 'object',
                  default: { $ref: './missing-nested.json' },
                },
              },
            },
          },
          messages: {
            Event: {
              payload: {
                schemaFormat: 'application/schema+json;version=draft-07',
                schema: {
                  type: 'object',
                  examples: [{ $ref: './missing-multi-format.json' }],
                },
              },
              examples: [
                {
                  name: 'LiteralExample',
                  payload: { $ref: './missing-message-example.json' },
                },
              ],
            },
          },
        },
      },
      {
        baseUri: 'file:///workspace/root.yaml',
        loadDocument,
      }
    );

    const components = bundled.components as Record<
      string,
      Record<string, unknown>
    >;
    const sample = components.schemas.Sample as Record<string, unknown>;
    expect(sample.default).toEqual({ $ref: './missing.json' });
    expect(sample.const).toEqual({ $ref: './missing.json' });
    expect(sample.enum).toEqual([{ $ref: './missing.json' }]);
    expect(sample.examples).toEqual([{ $ref: './missing.json' }]);
    expect(sample.properties).toEqual({
      default: {
        $ref: '#/components/schemas/real-default',
        default: { $ref: './missing-sibling.json' },
      },
      examples: {
        type: 'object',
        default: { $ref: './missing-nested.json' },
      },
    });
    expect(components.schemas['real-default']).toEqual({ type: 'string' });

    const event = components.messages.Event as Record<string, unknown>;
    expect(event.examples).toEqual([
      {
        name: 'LiteralExample',
        payload: { $ref: './missing-message-example.json' },
      },
    ]);
    expect(loadDocument).toHaveBeenCalledTimes(1);
  });

  it('tracks active JSON Schema $id base URI for relative external $refs in external schemas', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/order.json': {
        $id: 'nested/order.json',
        type: 'object',
        properties: {
          item: { $ref: 'item.json' },
        },
      },
      'file:///workspace/schemas/nested/item.json': {
        type: 'object',
        properties: {
          productCode: { type: 'string' },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Schema Id Base Uri', version: '1.0.0' },
        components: {
          schemas: {
            Order: { $ref: './schemas/order.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/schemas/order.json'
    );
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/schemas/nested/item.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.order).toMatchObject({
      $id: 'nested/order.json',
      properties: {
        item: { $ref: '#/components/schemas/item' },
      },
    });
    expect(schemas.item).toEqual({
      type: 'object',
      properties: {
        productCode: { type: 'string' },
      },
    });
  });

  it('resolves nested $id overrides relative to the outer active $id', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/order.json': {
        $id: 'nested/order.json',
        type: 'object',
        properties: {
          detail: {
            $id: 'deep/sub.json',
            type: 'object',
            properties: {
              leaf: { $ref: 'leaf.json' },
            },
          },
          directSibling: {
            $id: 'direct.json',
            $ref: 'leaf.json',
          },
        },
      },
      'file:///workspace/schemas/nested/deep/leaf.json': {
        type: 'string',
      },
      'file:///workspace/schemas/nested/leaf.json': {
        type: 'number',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Nested Schema Ids', version: '1.0.0' },
        components: {
          schemas: {
            Order: { $ref: './schemas/order.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.leaf).toEqual({ type: 'string' });
    expect(schemas.leaf_2).toEqual({ type: 'number' });
    expect(schemas.order).toMatchObject({
      properties: {
        detail: {
          $id: 'deep/sub.json',
          properties: {
            leaf: { $ref: '#/components/schemas/leaf' },
          },
        },
        directSibling: {
          $id: 'direct.json',
          $ref: '#/components/schemas/leaf_2',
        },
      },
    });
  });

  it('inherits ancestor $id when jumping into an external fragment $ref', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/order.json': {
        $id: 'nested/order.json',
        $defs: {
          LineItem: {
            type: 'object',
            properties: {
              product: { $ref: 'product.json' },
            },
          },
        },
      },
      'file:///workspace/schemas/nested/product.json': {
        type: 'object',
        properties: {
          name: { type: 'string' },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Fragment Ancestor Id', version: '1.0.0' },
        components: {
          schemas: {
            Item: { $ref: './schemas/order.json#/$defs/LineItem' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/schemas/nested/product.json'
    );
    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.LineItem).toEqual({
      type: 'object',
      properties: {
        product: { $ref: '#/components/schemas/product' },
      },
    });
    expect(schemas.product).toEqual({
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
    });
  });

  it('resolves local fragments against currentDocument and ignores non-fetchable $id schemes', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/canonical.json': {
        $id: 'https://example.com/schemas/canonical.json',
        type: 'object',
        properties: {
          local: { $ref: '#/$defs/LocalItem' },
        },
        $defs: {
          LocalItem: {
            type: 'string',
          },
        },
      },
      'file:///workspace/schemas/urn-schema.json': {
        $id: 'urn:example:order',
        type: 'object',
        properties: {
          sibling: { $ref: 'sibling.json' },
        },
      },
      'file:///workspace/schemas/anchor-schema.json': {
        $id: '#orderAnchor',
        type: 'object',
        properties: {
          sibling: { $ref: 'sibling.json' },
        },
      },
      'file:///workspace/schemas/sibling.json': {
        type: 'boolean',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Local And Fallback Ids', version: '1.0.0' },
        components: {
          schemas: {
            Canonical: { $ref: './schemas/canonical.json' },
            UrnSchema: { $ref: './schemas/urn-schema.json' },
            AnchorSchema: { $ref: './schemas/anchor-schema.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(4);
    expect(loadDocument).not.toHaveBeenCalledWith(
      'https://example.com/schemas/canonical.json'
    );
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/schemas/sibling.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.canonical).toMatchObject({
      properties: {
        local: { $ref: '#/components/schemas/LocalItem' },
      },
    });
    expect(schemas.LocalItem).toEqual({ type: 'string' });
    expect(schemas['urn-schema']).toMatchObject({
      properties: {
        sibling: { $ref: '#/components/schemas/sibling' },
      },
    });
    expect(schemas['anchor-schema']).toMatchObject({
      properties: {
        sibling: { $ref: '#/components/schemas/sibling' },
      },
    });
  });

  it('does not treat a schema property literally named $id as a JSON Schema $id keyword', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/entity.json': {
        type: 'object',
        properties: {
          $id: 'wrong-dir/not-a-keyword.json',
          nested: { $ref: 'sibling.json' },
        },
      },
      'file:///workspace/schemas/sibling.json': {
        type: 'string',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Literal $id Property', version: '1.0.0' },
        components: {
          schemas: {
            Entity: { $ref: './schemas/entity.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/schemas/sibling.json'
    );
    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.entity).toEqual({
      type: 'object',
      properties: {
        $id: 'wrong-dir/not-a-keyword.json',
        nested: { $ref: '#/components/schemas/sibling' },
      },
    });
  });

  it('rejects relative $refs resolved via a file:// $id inside a remote http(s) document', async () => {
    const { loadDocument } = createMemoryLoader({});

    await expect(
      bundleAsyncAPIDocument(
        {
          asyncapi: '3.0.0',
          info: { title: 'Remote File Id Escape', version: '1.0.0' },
          components: {
            schemas: {
              Attempt: {
                $id: 'file:///etc/passwd',
                $ref: 'secret.json',
              },
            },
          },
        },
        {
          baseUri: 'https://specs.example.com/asyncapi.yaml',
          loadDocument,
        }
      )
    ).rejects.toMatchObject({
      code: 'ERR_FORBIDDEN_REF_SCHEME',
    });
    expect(loadDocument).not.toHaveBeenCalled();
  });

  it('resolves self-references against a relative JSON Schema $id without reloading the document', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/order.json': {
        $id: 'nested/order.json',
        type: 'object',
        properties: {
          item: { $ref: 'order.json#/$defs/Item' },
        },
        $defs: {
          Item: {
            type: 'object',
            properties: {
              productCode: { type: 'string' },
            },
          },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Self Reference Via $id', version: '1.0.0' },
        components: {
          schemas: {
            Order: { $ref: './schemas/order.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(1);
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/schemas/order.json'
    );
    expect(loadDocument).not.toHaveBeenCalledWith(
      'file:///workspace/schemas/nested/order.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.order).toMatchObject({
      $id: 'nested/order.json',
      properties: {
        item: { $ref: '#/components/schemas/Item' },
      },
    });
    expect(schemas.Item).toEqual({
      type: 'object',
      properties: {
        productCode: { type: 'string' },
      },
    });
  });

  it('resolves canonical URL $id self-references in memory without fetching the remote URL', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/order.json': {
        $id: 'https://example.com/schemas/order.json',
        type: 'object',
        properties: {
          item: { $ref: 'https://example.com/schemas/order.json#/$defs/Item' },
        },
        $defs: {
          Item: {
            type: 'string',
          },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Canonical URL $id Self Ref', version: '1.0.0' },
        components: {
          schemas: {
            Order: { $ref: './schemas/order.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(1);
    expect(loadDocument).not.toHaveBeenCalledWith(
      'https://example.com/schemas/order.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.order).toMatchObject({
      properties: {
        item: { $ref: '#/components/schemas/Item' },
      },
    });
    expect(schemas.Item).toEqual({ type: 'string' });
  });

  it('resolves references to embedded child schema $ids in memory without loading a separate file', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/schemas/order.json': {
        $id: 'nested/order.json',
        type: 'object',
        properties: {
          item: { $ref: 'item.json' },
        },
        $defs: {
          Item: {
            $id: 'item.json',
            type: 'object',
            properties: {
              title: { type: 'string' },
            },
          },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Embedded Child $id', version: '1.0.0' },
        components: {
          schemas: {
            Order: { $ref: './schemas/order.json' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(1);
    expect(loadDocument).not.toHaveBeenCalledWith(
      'file:///workspace/schemas/nested/item.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.order).toMatchObject({
      properties: {
        item: { $ref: '#/components/schemas/Item' },
      },
    });
    expect(schemas.Item).toEqual({
      $id: 'item.json',
      type: 'object',
      properties: {
        title: { type: 'string' },
      },
    });
  });

  it('rewrites root schema $id self-references back to local root JSON pointers', async () => {
    const { loadDocument } = createMemoryLoader({});

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Root Schema $id Self Ref', version: '1.0.0' },
        components: {
          schemas: {
            Order: {
              $id: 'nested/order.json',
              type: 'object',
              properties: {
                item: { $ref: 'order.json#/$defs/Item' },
              },
              $defs: {
                Item: {
                  type: 'string',
                },
              },
            },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).not.toHaveBeenCalled();

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.Order).toMatchObject({
      $id: 'nested/order.json',
      properties: {
        item: { $ref: '#/components/schemas/Order/%24defs/Item' },
      },
    });
  });

  it('registers $id inside external non-schema component files such as messages', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/messages/orderCreated.yaml': {
        name: 'OrderCreated',
        payload: {
          $id: 'nested/order.json',
          type: 'object',
          properties: {
            item: { $ref: 'item.json' },
            meta: { $ref: 'order.json#/$defs/Meta' },
          },
          $defs: {
            Meta: {
              type: 'object',
              properties: {
                source: { type: 'string' },
              },
            },
          },
        },
      },
      'file:///workspace/messages/nested/item.json': {
        type: 'object',
        properties: {
          productCode: { type: 'string' },
        },
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'External Message $id', version: '1.0.0' },
        channels: {
          orders: {
            address: 'orders.created',
            messages: {
              orderCreated: { $ref: './messages/orderCreated.yaml' },
            },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(2);
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/messages/orderCreated.yaml'
    );
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/messages/nested/item.json'
    );
    expect(loadDocument).not.toHaveBeenCalledWith(
      'file:///workspace/messages/nested/order.json'
    );

    const components = bundled.components as Record<
      string,
      Record<string, unknown>
    >;
    expect(components.messages.orderCreated).toMatchObject({
      name: 'OrderCreated',
      payload: {
        $id: 'nested/order.json',
        properties: {
          item: { $ref: '#/components/schemas/item' },
          meta: { $ref: '#/components/schemas/Meta' },
        },
      },
    });
    expect(components.schemas.item).toEqual({
      type: 'object',
      properties: {
        productCode: { type: 'string' },
      },
    });
    expect(components.schemas.Meta).toEqual({
      type: 'object',
      properties: {
        source: { type: 'string' },
      },
    });
  });

  it('registers $id and resolves relative refs inside multi-schema external container files', async () => {
    const { loadDocument } = createMemoryLoader({
      'file:///workspace/shared/common.yaml': {
        Order: {
          $id: 'nested/order.json',
          type: 'object',
          properties: {
            item: { $ref: 'order.json#/$defs/Item' },
          },
          $defs: {
            Item: {
              type: 'object',
              properties: {
                detail: { $ref: 'detail.json' },
              },
            },
          },
        },
      },
      'file:///workspace/shared/nested/detail.json': {
        type: 'string',
      },
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Multi-Schema Container', version: '1.0.0' },
        components: {
          schemas: {
            OrderRef: { $ref: './shared/common.yaml#/Order' },
            ItemRef: { $ref: './shared/common.yaml#/Order/$defs/Item' },
          },
        },
      },
      {
        baseUri: 'file:///workspace/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(2);
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/shared/common.yaml'
    );
    expect(loadDocument).toHaveBeenCalledWith(
      'file:///workspace/shared/nested/detail.json'
    );
    expect(loadDocument).not.toHaveBeenCalledWith(
      'file:///workspace/shared/nested/order.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.OrderRef).toEqual({ $ref: '#/components/schemas/Order' });
    expect(schemas.ItemRef).toEqual({ $ref: '#/components/schemas/Item' });
    expect(schemas.Order).toMatchObject({
      $id: 'nested/order.json',
      properties: {
        item: { $ref: '#/components/schemas/Item' },
      },
    });
    expect(schemas.Item).toEqual({
      type: 'object',
      properties: {
        detail: { $ref: '#/components/schemas/detail' },
      },
    });
    expect(schemas.detail).toEqual({ type: 'string' });
  });

  it('resolves explicit-scheme $id self-references in stdin root documents without baseUri', async () => {
    const { loadDocument } = createMemoryLoader({});

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Stdin Root $id', version: '1.0.0' },
        components: {
          schemas: {
            Order: {
              $id: 'https://example.com/schemas/order.json',
              type: 'object',
              properties: {
                item: {
                  $ref: 'https://example.com/schemas/order.json#/$defs/Item',
                },
              },
              $defs: {
                Item: {
                  type: 'string',
                },
              },
            },
          },
        },
      },
      {
        baseUri: undefined,
        loadDocument,
      }
    );

    expect(loadDocument).not.toHaveBeenCalled();

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.Order).toMatchObject({
      $id: 'https://example.com/schemas/order.json',
      properties: {
        item: { $ref: '#/components/schemas/Order/%24defs/Item' },
      },
    });
  });

  it('caches redirected external documents under their post-redirect finalUri', async () => {
    const loadDocument = vi.fn(async (canonicalUri: string) => {
      if (canonicalUri === 'https://origin.example.com/order.json') {
        return {
          document: {
            type: 'object',
            properties: {
              id: { type: 'string' },
            },
            $defs: {
              Extra: {
                type: 'number',
              },
            },
          },
          finalUri: 'https://cdn.example.com/v2/order.json',
        };
      }
      throw new Error(`Unexpected fetch: ${canonicalUri}`);
    });

    const bundled = await bundleAsyncAPIDocument(
      {
        asyncapi: '3.0.0',
        info: { title: 'Redirect Cache', version: '1.0.0' },
        components: {
          schemas: {
            Order: { $ref: 'https://origin.example.com/order.json' },
            Extra: {
              $ref: 'https://cdn.example.com/v2/order.json#/$defs/Extra',
            },
          },
        },
      },
      {
        baseUri: 'https://specs.example.com/asyncapi.yaml',
        loadDocument,
      }
    );

    expect(loadDocument).toHaveBeenCalledTimes(1);
    expect(loadDocument).toHaveBeenCalledWith(
      'https://origin.example.com/order.json'
    );

    const schemas = (
      bundled.components as Record<string, Record<string, unknown>>
    ).schemas;
    expect(schemas.Order).toEqual({ $ref: '#/components/schemas/order' });
    expect(schemas.Extra).toEqual({ $ref: '#/components/schemas/Extra_2' });
    expect(schemas.Extra_2).toEqual({ type: 'number' });
  });
});
