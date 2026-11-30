import type {
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunctionContext } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { OperationSchema } from './requestFn.js';
import { createQueryRequestFnInfo } from './createRequestFnInfo.js';
import { prepareRequestFnParameters } from './prepareRequestFnParameters.js';
import { requestFnResponseRejecter } from './requestFnResponseRejecter.js';
import { requestFnResponseResolver } from './requestFnResponseResolver.js';

/**
 * Shared TanStack Query `queryFn` adapter backed by Qraft's `requestFn`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @internal
 */
export function qraftQueryFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'],
  baseUrl: CreateAPIBasicClientOptions['baseUrl'] | undefined,
  context: QueryFunctionContext<
    | ServiceOperationQueryKey<OperationSchema, unknown>
    | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
  >,
  schemaOverride?: OperationSchema,
  infiniteOverride?: boolean
) {
  const {
    queryKey: [queryKeySchema, queryParams],
    meta,
    pageParam,
  } = context;
  const infinite =
    infiniteOverride ??
    Boolean(
      queryKeySchema &&
      typeof queryKeySchema === 'object' &&
      'infinite' in queryKeySchema &&
      queryKeySchema.infinite
    );
  const { parameters, body } = prepareRequestFnParameters(
    queryParams,
    pageParam,
    infinite
  );

  return requestFn(
    schemaOverride ?? queryKeySchema,
    createQueryRequestFnInfo(context, {
      parameters: parameters as never,
      baseUrl,
      body,
      meta,
    })
  ).then(requestFnResponseResolver, requestFnResponseRejecter);
}
