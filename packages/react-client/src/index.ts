import type { RequestFnInfo } from '@openapi-qraft/tanstack-query-react-types';

export {
  qraftAPIClient,
  type CreateAPIClientOptions,
  type CreateAPIBasicQueryClientOptions,
  type CreateAPIBasicClientOptions,
  type CreateAPIQueryClientOptions,
  type APIQueryClientServices,
  type APIDefaultQueryClientServices,
  type APIBasicQueryClientServices,
  type APIBasicClientServices,
  type APIUtilityClientServices,
  type UnionServiceOperationsDeclaration,
  type QraftClientOptions,
} from './qraftAPIClient.js';
export {
  qraftReactAPIClient,
  type APIQueryClientHooksServices,
  type APIQueryClientMethodsServices,
  type APIBasicQueryClientMethodsServices,
  type APIBasicClientMethodsServices,
  type APIUtilityClientMethodsServices,
} from './qraftReactAPIClient.js';
export { mergeHeaders } from './lib/mergeHeaders.js';
export { baseRequestFn } from './lib/baseRequestFn.js';
export { bodySerializer } from './lib/bodySerializer.js';
export { urlSerializer } from './lib/urlSerializer.js';
export { requestFn } from './lib/requestFn.js';
export type {
  RequestFn,
  RequestFnResponse,
  HeadersOptions,
  RequestFnOptions,
  RequestFnInfo,
  OperationSchema,
} from '@openapi-qraft/tanstack-query-react-types';

/**
 * @deprecated use `RequestFnInfo` instead
 */
export type RequestFnPayload = RequestFnInfo;
