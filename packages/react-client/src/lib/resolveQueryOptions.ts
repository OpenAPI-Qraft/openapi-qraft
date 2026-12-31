import type {
  OperationSchema,
  RequestFnInfo,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunction, QueryKey, SkipToken } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { qraftQueryFn } from './qraftQueryFn.js';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';

export type OperationParameters = NonNullable<RequestFnInfo['parameters']> & {
  readonly body?: RequestFnInfo['body'];
};

export type QueryParametersInput = OperationParameters | QueryKey | void;

export type ResolvedQueryKey<TInfinite extends boolean = boolean> =
  TInfinite extends true
    ? ServiceOperationInfiniteQueryKey<OperationSchema, unknown>
    : ServiceOperationQueryKey<OperationSchema, unknown>;

export type ComposedQueryOptions<TInfinite extends boolean = boolean> = Record<
  string,
  unknown
> & {
  queryKey: ResolvedQueryKey<TInfinite>;
  queryFn?: QueryFunction<any, any> | QueryFunction<any, any, any> | SkipToken;
};

/**
 * Resolves an infinite query key from an operation schema and parameters, or a prebuilt query key tuple.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The resolved infinite query key tuple.
 * @internal
 */
export function resolveQueryKey(
  schema: OperationSchema,
  parameters: QueryParametersInput,
  infinite: true
): ResolvedQueryKey<true>;
/**
 * Resolves a standard query key from an operation schema and parameters, or a prebuilt query key tuple.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The resolved standard query key tuple.
 * @internal
 */
export function resolveQueryKey(
  schema: OperationSchema,
  parameters: QueryParametersInput,
  infinite: false
): ResolvedQueryKey<false>;
/**
 * Resolves a query key from an operation schema and parameters, or a prebuilt query key tuple.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The resolved standard or infinite query key tuple depending on `infinite`.
 * @internal
 */
export function resolveQueryKey(
  schema: OperationSchema,
  parameters: QueryParametersInput,
  infinite: boolean
): ResolvedQueryKey;
export function resolveQueryKey(
  schema: OperationSchema,
  parameters: QueryParametersInput,
  infinite: boolean
): ResolvedQueryKey {
  if (Array.isArray(parameters)) {
    return parameters as ResolvedQueryKey;
  }

  return composeBaseQueryKey(schema, parameters, infinite);
}

/**
 * Binds a Qraft query function implementation to `requestFn` and `baseUrl`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The bound `queryFn`, or `undefined` when `requestFn` is not provided.
 * @internal
 */
export function bindQueryFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'] | undefined,
  baseUrl: string | undefined,
  queryFnImpl: typeof qraftQueryFn
): QueryFunction<any, any> | undefined {
  return requestFn ? queryFnImpl.bind(null, requestFn, baseUrl) : undefined;
}

/**
 * Resolves the default `initialPageParam` entry for infinite queries when `initialPageParam` is not explicitly provided.
 * @returns `{ initialPageParam: {} }` when `infinite` is true and `options` does not have an `initialPageParam` property, or `undefined` otherwise.
 * @remarks Checks property presence (`'initialPageParam' in options`) so an explicit `initialPageParam: undefined` is not overwritten.
 * @internal
 */
export function resolveInitialPageParamDefault(
  options: object | null | undefined | void,
  infinite: boolean
): { initialPageParam: Record<string, never> } | undefined {
  return infinite && !(options && 'initialPageParam' in options)
    ? { initialPageParam: {} }
    : undefined;
}
