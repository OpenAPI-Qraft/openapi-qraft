import type {
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunction, SkipToken } from '@tanstack/react-query';
import type {
  CreateAPIBasicClientOptions,
  CreateAPIQueryClientOptions,
} from '../qraftAPIClient.js';
import type { OperationSchema } from './requestFn.js';
import { skipToken } from '@tanstack/react-query';
import { composeInfiniteQueryKey } from './composeInfiniteQueryKey.js';
import { composeQueryKey } from './composeQueryKey.js';
import { qraftQueryFn } from './qraftQueryFn.js';

export type ComposeQueryOptionsInput = Record<string, any> & {
  queryFn?: QueryFunction<any, any>;
  requestFn?: CreateAPIBasicClientOptions['requestFn'];
  baseUrl?: string | undefined;
};

export type ComposeQueryOptionsArgs = [
  parameters?: unknown | SkipToken,
  options?: ComposeQueryOptionsInput | void,
];

export type ComposedQueryOptions = Record<string, unknown> & {
  queryKey:
    | ServiceOperationQueryKey<OperationSchema, unknown>
    | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>;
  queryFn: QueryFunction<any, any> | SkipToken | undefined;
};

/**
 * Composes TanStack Query options for `queryOptions` and `infiniteQueryOptions`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @internal
 */
export function composeQueryOptions(
  qraftOptions: Partial<CreateAPIQueryClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: boolean
): ComposedQueryOptions {
  const [parameters, options] = args;

  const {
    requestFn: requestFnOption,
    baseUrl: baseUrlOption,
    queryFn: queryFnOption,
    ...restOptions
  } = options ?? {};

  if (queryFnOption && requestFnOption) {
    throw new Error(
      'composeQueryOptions: options.queryFn and options.requestFn are mutually exclusive'
    );
  }

  if (parameters === skipToken) {
    const queryKey = infinite
      ? composeInfiniteQueryKey(schema, undefined)
      : composeQueryKey(schema, undefined);

    return {
      ...restOptions,
      queryKey,
      queryFn: skipToken,
    };
  }

  const queryKey = Array.isArray(parameters)
    ? (parameters as
        | ServiceOperationQueryKey<OperationSchema, unknown>
        | ServiceOperationInfiniteQueryKey<OperationSchema, unknown>)
    : infinite
      ? composeInfiniteQueryKey(schema, parameters)
      : composeQueryKey(schema, parameters);

  const requestFn = requestFnOption ?? qraftOptions?.requestFn;
  const baseUrl = baseUrlOption ?? qraftOptions?.baseUrl;

  const queryFn =
    queryFnOption ??
    (requestFn ? qraftQueryFn.bind(null, requestFn, baseUrl) : undefined);

  return {
    ...restOptions,
    queryKey,
    queryFn,
  };
}
