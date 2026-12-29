import type {
  OperationSchema,
  RequestFnInfo,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunction, QueryKey, SkipToken } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';
import { qraftInfiniteQueryFn, qraftQueryFn } from './qraftQueryFn.js';

export type OperationParameters = NonNullable<RequestFnInfo['parameters']> & {
  readonly body?: RequestFnInfo['body'];
};

export type QueryParametersInput = OperationParameters | QueryKey | void;

export interface ResolveQueryFnOptions<
  TQueryFn extends
    | QueryFunction<any, any>
    | QueryFunction<any, any, any>
    | SkipToken
    | undefined =
    | QueryFunction<any, any>
    | QueryFunction<any, any, any>
    | SkipToken
    | undefined,
> {
  queryFn?: TQueryFn;
  requestFn?: CreateAPIBasicClientOptions['requestFn'] | undefined;
  baseUrl?: string | undefined;
}

export type ComposeQueryOptionsInput = Record<string, any> &
  ResolveQueryFnOptions;

export type ComposeQueryOptionsArgs = [
  parameters?: QueryParametersInput,
  options?: ComposeQueryOptionsInput | void,
];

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
 * Validates that `options.queryFn` and `options.requestFn` are not both provided.
 * @throws {Error} When both `options.queryFn` and `options.requestFn` are provided.
 * @internal
 */
export function assertExclusiveQueryFnOptions(
  options?: ResolveQueryFnOptions | void
): void {
  if (options?.queryFn && options?.requestFn) {
    throw new Error(
      'assertExclusiveQueryFnOptions: options.queryFn and options.requestFn are mutually exclusive'
    );
  }
}

/**
 * Resolves the TanStack Query `queryFn` from client defaults and per-call options.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The resolved `queryFn`, `options.queryFn` (including `skipToken` when explicitly provided), or `undefined` when no request function is configured.
 * @remarks Does not validate mutual exclusivity between `options.queryFn` and `options.requestFn`; call `assertExclusiveQueryFnOptions` at the boundary when both options are accepted.
 * @internal
 */
export function resolveQueryFn<
  TQueryFn extends
    | QueryFunction<any, any>
    | QueryFunction<any, any, any>
    | SkipToken
    | undefined = undefined,
>(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  options?: ResolveQueryFnOptions<TQueryFn>,
  queryFnImpl: typeof qraftQueryFn = qraftQueryFn
): TQueryFn | QueryFunction<any, any> | undefined {
  const {
    requestFn: requestFnOption,
    baseUrl: baseUrlOption,
    queryFn: queryFnOption,
  } = options ?? {};

  const requestFn = requestFnOption ?? qraftOptions?.requestFn;
  const baseUrl = baseUrlOption ?? qraftOptions?.baseUrl;

  return (
    queryFnOption ??
    (requestFn ? queryFnImpl.bind(null, requestFn, baseUrl) : undefined)
  );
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

/**
 * Composes TanStack Query options for `infiniteQueryOptions` and infinite imperative fetch methods.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns TanStack Query options with an infinite `queryKey` and resolved `queryFn`, omitting Qraft-only fields.
 * @throws {Error} When both `options.queryFn` and `options.requestFn` are provided.
 * @internal
 */
export function composeQueryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: true
): ComposedQueryOptions<true>;
/**
 * Composes TanStack Query options for `queryOptions` and standard imperative fetch methods.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns TanStack Query options with a standard `queryKey` and resolved `queryFn`, omitting Qraft-only fields.
 * @throws {Error} When both `options.queryFn` and `options.requestFn` are provided.
 * @internal
 */
export function composeQueryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: false
): ComposedQueryOptions<false>;
/**
 * Composes TanStack Query options for `queryOptions`, `infiniteQueryOptions`, and imperative fetch methods.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns TanStack Query options with a resolved standard or infinite `queryKey` and `queryFn`, omitting Qraft-only fields.
 * @throws {Error} When both `options.queryFn` and `options.requestFn` are provided.
 * @internal
 */
export function composeQueryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: boolean
): ComposedQueryOptions;
export function composeQueryOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: boolean
): ComposedQueryOptions {
  return composeQueryOptionsWithFn(
    qraftOptions,
    schema,
    args,
    infinite,
    infinite ? qraftInfiniteQueryFn : qraftQueryFn
  );
}

/**
 * Composes TanStack Query options using an explicit `queryFn` implementation
 * so non-infinite callers do not pull in infinite `pageParam` merging code.
 * @returns TanStack Query options with a resolved standard or infinite `queryKey` and `queryFn`, omitting Qraft-only fields.
 * @throws {Error} When both `options.queryFn` and `options.requestFn` are provided.
 * @internal
 */
export function composeQueryOptionsWithFn(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: true,
  queryFnImpl: typeof qraftQueryFn
): ComposedQueryOptions<true>;
export function composeQueryOptionsWithFn(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: false,
  queryFnImpl: typeof qraftQueryFn
): ComposedQueryOptions<false>;
export function composeQueryOptionsWithFn(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: boolean,
  queryFnImpl: typeof qraftQueryFn
): ComposedQueryOptions;
export function composeQueryOptionsWithFn(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  infinite: boolean,
  queryFnImpl: typeof qraftQueryFn
): ComposedQueryOptions {
  const [parameters, options] = args;

  assertExclusiveQueryFnOptions(options);

  const {
    requestFn: _requestFn,
    baseUrl: _baseUrl,
    queryFn: _queryFn,
    ...restOptions
  } = options ?? {};

  const queryFn = resolveQueryFn(
    qraftOptions,
    options ?? undefined,
    queryFnImpl
  );
  const queryKey = resolveQueryKey(schema, parameters, infinite);

  const composedOptions: ComposedQueryOptions = {
    ...resolveInitialPageParamDefault(options, infinite),
    ...restOptions,
    queryKey,
  };
  if (queryFn !== undefined) composedOptions.queryFn = queryFn;

  return composedOptions;
}
