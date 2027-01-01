import type * as AsyncAPICli from './asyncapi-cli/asyncapi.js';
import type * as AsyncAPIExternal from './asyncapi-external/asyncapi.js';
import type * as AsyncAPIRedocly from './asyncapi-redocly/asyncapi.js';
import type * as OpenAPICli from './openapi-cli/schema.js';
import type * as OpenAPIRedocly from './openapi-redocly/schema.js';

type ExpectEqual<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Assert<T extends true> = T;

type OpenAPICliSchema = OpenAPICli.components['schemas'];
type AsyncAPICliSchema = AsyncAPICli.components['schemas'];
type OpenAPIRedoclySchema = OpenAPIRedocly.components['schemas'];
type AsyncAPIRedoclySchema = AsyncAPIRedocly.components['schemas'];
type AsyncAPIExternalSchema = AsyncAPIExternal.components['schemas'];

// Compile-time assertions for Streetlights AsyncAPI 3.0 output (CLI and Redocly)
type _AsyncAPIServerAssertions = [
  Assert<
    ExpectEqual<
      AsyncAPICli.servers['events-test'],
      { host: 'test-events.example.com'; protocol: 'ws' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.servers['commands-prod'],
      { host: 'prod-commands.example.com'; protocol: 'wss' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.servers['events-prod'],
      { host: 'prod-events.example.com'; protocol: 'wss' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.servers['commands-test'],
      { host: 'test-commands.example.com'; protocol: 'ws' }
    >
  >,
];

type _AsyncAPIChannelAssertions = [
  Assert<
    ExpectEqual<
      AsyncAPICli.channels['lightingMeasured']['address'],
      '/events/streetlights/{streetlightId}/lighting/measured'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.channels['lightingMeasured']['parameters']['streetlightId'],
      { location: '$message.payload#/item/id' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.channels['lightTurnOnDynamicReply']['address'],
      null
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPICli.channels['lightingMeasured']['$refs']>,
      { readonly servers: readonly ['events-test', 'events-prod'] }
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPIRedocly.channels['heartbeat']['$refs']>,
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
];

type _AsyncAPIOperationAssertions = [
  Assert<
    ExpectEqual<
      AsyncAPICli.operations['sendLightMeasurement']['action'],
      'send'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.operations['sendLightMeasurement']['channel'],
      AsyncAPICli.channels['lightingMeasured']
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.operations['sendLightMeasurement']['messages'],
      [AsyncAPICli.components['messages']['lightMeasured']]
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPICli.operations['sendLightMeasurement']['$refs']>,
      {
        readonly channel: 'lightingMeasured';
        readonly messages: readonly ['lightMeasured'];
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.operations['receiveTurnOn']['action'],
      'receive'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.operations['receiveTurnOn']['reply']['address'],
      AsyncAPIRedocly.components['replyAddresses']['turnOnReplyAddress']
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.operations['receiveTurnOn']['reply']['channel'],
      AsyncAPIRedocly.channels['lightTurnOnDynamicReply']
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.operations['receiveTurnOn']['reply']['messages'],
      [AsyncAPIRedocly.components['messages']['dynamicCommandResponse']]
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPIRedocly.operations['receiveTurnOn']['$refs']>,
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
];

type _AsyncAPIComponentAssertions = [
  // Merged message trait headers preserve required inline fields
  Assert<
    ExpectEqual<
      AsyncAPICli.components['messages']['lightMeasured']['headers'],
      {
        'my-app-header'?: number;
        replyTo?: string;
        reqid: string;
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.components['messages']['lightMeasuredResponse']['headers'],
      | {
          'my-app-header'?: number;
          replyTo?: string;
          reqid?: string;
        }
      | undefined
    >
  >,
  // defaultContentType propagation on messages without explicit contentType
  Assert<
    ExpectEqual<
      AsyncAPICli.components['messages']['turnOnOff']['contentType'],
      'application/json'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIRedocly.components['messages']['dimLight']['contentType'],
      'application/json'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.components['parameters']['streetlightId'],
      { location: '$message.payload#/item/id' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.components['schemas']['turnOnOffPayload']['command'],
      'on' | 'off' | undefined
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.components['replyAddresses']['dimLightReplyAddress'],
      { location: '$message.payload#/responseAddress' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPICli.components['correlationIds']['reqid'],
      { location: '$message.header#/reqid' }
    >
  >,
];

// Compile-time assertions for bundled multi-file YAML AsyncAPI 3.0 output
type _AsyncAPIExternalAssertions = [
  Assert<
    ExpectEqual<
      AsyncAPIExternal.servers['orders'],
      { host: 'orders.example.com'; protocol: 'wss' }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.channels['orderEvents']['address'],
      '/orders/{orderId}/events'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.channels['orderEvents']['parameters']['orderId'],
      { enum: ['order-1', 'order-2'] }
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPIExternal.channels['orderEvents']['$refs']>,
      { readonly servers: readonly ['orders'] }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.operations['receiveOrderCreated']['action'],
      'receive'
    >
  >,
  Assert<
    ExpectEqual<
      NonNullable<AsyncAPIExternal.operations['receiveOrderCreated']['$refs']>,
      {
        readonly channel: 'orderEvents';
        readonly messages: readonly ['orderCreated'];
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['schemas']['OrderPayload'],
      {
        orderId: string;
        status: 'pending' | 'confirmed' | 'shipped';
        total?: number;
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['schemas']['OrderMetadata'],
      {
        source: string;
        attempt?: number;
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['messages']['orderCreated']['payload'],
      AsyncAPIExternal.components['schemas']['OrderPayload']
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['messages']['orderCreated']['contentType'],
      'application/json'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['messages']['orderUpdated']['contentType'],
      'application/json'
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['messages']['orderUpdated']['payload'],
      {
        orderId: string;
        metadata: {
          source: string;
          attempt?: number;
        };
      }
    >
  >,
  Assert<
    ExpectEqual<
      AsyncAPIExternal.components['parameters']['orderId'],
      { enum: ['order-1', 'order-2'] }
    >
  >,
];

const _openAPICliTest: OpenAPICliSchema = {} as OpenAPICliSchema;
const _asyncAPICliTest: AsyncAPICliSchema = {} as AsyncAPICliSchema;
const _openAPIRedoclyTest: OpenAPIRedoclySchema = {} as OpenAPIRedoclySchema;
const _asyncAPIRedoclyTest: AsyncAPIRedoclySchema = {} as AsyncAPIRedoclySchema;
const _asyncAPIExternalTest: AsyncAPIExternalSchema =
  {} as AsyncAPIExternalSchema;

export type {
  OpenAPICli,
  AsyncAPICli,
  OpenAPIRedocly,
  AsyncAPIRedocly,
  AsyncAPIExternal,
  _AsyncAPIServerAssertions,
  _AsyncAPIChannelAssertions,
  _AsyncAPIOperationAssertions,
  _AsyncAPIComponentAssertions,
  _AsyncAPIExternalAssertions,
};
