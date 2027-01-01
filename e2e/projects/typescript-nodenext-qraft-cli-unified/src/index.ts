import type * as AsyncAPISelectiveSchema from './asyncapi-selective/schema.js';
import type * as AsyncAPISchema from './asyncapi/schema.js';
import type * as OpenAPISelectiveSchema from './openapi-selective/schema.js';
import type * as OpenAPISchema from './openapi/schema.js';
import { createAPIClient } from './openapi/index.js';
import { services } from './openapi/services/index.js';

type ExpectEqual<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Assert<T extends true> = T;

type AssertAsyncAPIShape<
  Servers extends {
    'events-test': { host: 'test-events.example.com'; protocol: 'ws' };
    'events-prod': { host: 'prod-events.example.com'; protocol: 'wss' };
    'commands-test': { host: 'test-commands.example.com'; protocol: 'ws' };
    'commands-prod': { host: 'prod-commands.example.com'; protocol: 'wss' };
  },
  Channels extends {
    lightingMeasured: {
      address: '/events/streetlights/{streetlightId}/lighting/measured';
      parameters: {
        streetlightId: { location: '$message.payload#/item/id' };
      };
      readonly $refs?: {
        readonly servers: readonly ['events-test', 'events-prod'];
      };
    };
    lightTurnOn: {
      address: '/commands/streetlights/{streetlightId}/turn/on';
      parameters: {
        streetlightId: { location: '$message.payload#/item/id' };
      };
    };
    lightTurnOnDynamicReply: {
      address: null;
    };
    heartbeat: {
      address: '/system/heartbeat';
      readonly $refs?: {
        readonly servers: readonly [
          'events-test',
          'events-prod',
          'commands-test',
          'commands-prod',
        ];
      };
    };
  },
  Operations extends {
    sendLightMeasurement: {
      action: 'send';
      channel: Channels['lightingMeasured'];
      messages: [Components['messages']['lightMeasured']];
      readonly $refs?: {
        readonly channel: 'lightingMeasured';
        readonly messages: readonly ['lightMeasured'];
      };
    };
    receiveTurnOn: {
      action: 'receive';
      channel: Channels['lightTurnOn'];
      messages: [Components['messages']['turnOnOff']];
      reply: {
        address: Components['replyAddresses']['turnOnReplyAddress'];
        channel: Channels['lightTurnOnDynamicReply'];
        messages: [Components['messages']['dynamicCommandResponse']];
      };
      readonly $refs?: {
        readonly channel: 'lightTurnOn';
        readonly messages: readonly ['turnOn'];
        readonly reply: {
          readonly channel: 'lightTurnOnDynamicReply';
          readonly messages: readonly ['turnOnDynamicResponse'];
        };
      };
    };
  },
  Components extends {
    schemas: {
      turnOnOffPayload: { command?: 'on' | 'off' };
      heartbeatPayload: { timestamp: string; sequenceNumber: number };
    };
    messages: {
      lightMeasured: {
        name: 'lightMeasured';
        contentType: 'application/json';
        headers: {
          'my-app-header'?: number;
          replyTo?: string;
          reqid: string;
        };
      };
      turnOnOff: {
        name: 'turnOnOff';
        contentType: 'application/json';
      };
      dynamicCommandResponse: {
        name: 'dynamicCommandResponse';
        contentType: 'application/json';
      };
    };
    parameters: {
      streetlightId: { location: '$message.payload#/item/id' };
    };
    replyAddresses: {
      turnOnReplyAddress: { location: '$message.header#/replyTo' };
      dimLightReplyAddress: {
        location: '$message.payload#/responseAddress';
      };
    };
    correlationIds: {
      reqid: { location: '$message.header#/reqid' };
    };
  },
> = [Servers, Channels, Operations, Components];

type OpenAPISchemaComponents = OpenAPISchema.components['schemas'];
type AsyncAPISchemaComponents = AsyncAPISchema.components['schemas'];
type OpenAPISelectiveComponents = OpenAPISelectiveSchema.components['schemas'];
type AsyncAPISelectiveComponents =
  AsyncAPISelectiveSchema.components['schemas'];

// Compile-time assertions for both unified and selective AsyncAPI outputs
type _AsyncAPISchemaAssertions = [
  AssertAsyncAPIShape<
    AsyncAPISchema.servers,
    AsyncAPISchema.channels,
    AsyncAPISchema.operations,
    AsyncAPISchema.components
  >,
  Assert<
    ExpectEqual<
      AsyncAPISchema.channels['lightingMeasured']['parameters']['streetlightId'],
      { location: '$message.payload#/item/id' }
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPISchema.operations['sendLightMeasurement']['$refs']>,
      {
        readonly channel: 'lightingMeasured';
        readonly messages: readonly ['lightMeasured'];
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPISchema.servers['events-test'],
      { host: 'test-events.example.com'; protocol: 'ws' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPISchema.components['messages']['lightMeasured']['headers'],
      {
        'my-app-header'?: number;
        replyTo?: string;
        reqid: string;
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPISchema.components['schemas']['turnOnOffPayload']['command'],
      'on' | 'off' | undefined
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPISchema.channels['heartbeat']['$refs']>,
      {
        readonly servers: readonly [
          'events-test',
          'events-prod',
          'commands-test',
          'commands-prod',
        ];
      }
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPISchema.channels['lightingMeasured']['$refs']>,
      { readonly servers: readonly ['events-test', 'events-prod'] }
    >
  >,
];

type _AsyncAPISelectiveSchemaAssertions = [
  AssertAsyncAPIShape<
    AsyncAPISelectiveSchema.servers,
    AsyncAPISelectiveSchema.channels,
    AsyncAPISelectiveSchema.operations,
    AsyncAPISelectiveSchema.components
  >,
  Assert<
    ExpectEqual<
      AsyncAPISelectiveSchema.channels['lightingMeasured']['parameters']['streetlightId'],
      { location: '$message.payload#/item/id' }
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPISelectiveSchema.operations['receiveTurnOn']['$refs']>,
      {
        readonly channel: 'lightTurnOn';
        readonly messages: readonly ['turnOn'];
        readonly reply: {
          readonly channel: 'lightTurnOnDynamicReply';
          readonly messages: readonly ['turnOnDynamicResponse'];
        };
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPISelectiveSchema.servers['events-test'],
      { host: 'test-events.example.com'; protocol: 'ws' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPISelectiveSchema.components['messages']['lightMeasured']['headers'],
      {
        'my-app-header'?: number;
        replyTo?: string;
        reqid: string;
      }
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<
        AsyncAPISelectiveSchema.channels['lightingMeasured']['$refs']
      >,
      { readonly servers: readonly ['events-test', 'events-prod'] }
    >
  >,
];

const _openAPITest: OpenAPISchemaComponents = {} as OpenAPISchemaComponents;
const _asyncAPITest: AsyncAPISchemaComponents = {} as AsyncAPISchemaComponents;
const _openAPISelectiveTest: OpenAPISelectiveComponents =
  {} as OpenAPISelectiveComponents;
const _asyncAPISelectiveTest: AsyncAPISelectiveComponents =
  {} as AsyncAPISelectiveComponents;

export type {
  OpenAPISchema,
  AsyncAPISchema,
  OpenAPISelectiveSchema,
  AsyncAPISelectiveSchema,
  _AsyncAPISchemaAssertions,
  _AsyncAPISelectiveSchemaAssertions,
};

export { createAPIClient, services };
