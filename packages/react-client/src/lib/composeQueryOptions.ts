import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { QueryFunction, SkipToken } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { QueryMode } from './qraftQueryFn.js';
import type {
  QueryParametersInput,
  ResolvedQueryKey,
  ResolveQueryFnOptions,
} from './resolveQueryOptions.js';
import {
  assertExclusiveQueryFnOptions,
  resolveInitialPageParamDefault,
  resolveQueryFn,
  resolveQueryKey,
} from './resolveQueryOptions.js';

export type ComposeQueryOptionsInput = Record<string, any> &
  ResolveQueryFnOptions;

export type ComposeQueryOptionsArgs = [
  parameters?: QueryParametersInput,
  options?: ComposeQueryOptionsInput | void,
];

export type ComposedQueryOptions<TInfinite extends boolean = boolean> = Record<
  string,
  unknown
> & {
  queryKey: ResolvedQueryKey<TInfinite>;
  queryFn?: QueryFunction<any, any> | QueryFunction<any, any, any> | SkipToken;
};

/**
 * Composes TanStack Query options for `queryOptions`, `infiniteQueryOptions`, and imperative fetch methods.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns TanStack Query options with a resolved standard or infinite `queryKey` and `queryFn`, omitting Qraft-only fields.
 * @throws {Error} When both `options.queryFn` and `options.requestFn` are provided.
 * @internal
 */
export function composeQueryOptions<TInfinite extends boolean>(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeQueryOptionsArgs,
  mode: QueryMode<TInfinite>
): ComposedQueryOptions<TInfinite> {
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
    mode.queryFn
  );
  const queryKey = resolveQueryKey(
    schema,
    parameters,
    mode.infinite
  ) as ResolvedQueryKey<TInfinite>;

  const composedOptions: ComposedQueryOptions<TInfinite> = {
    ...resolveInitialPageParamDefault(options, mode.infinite),
    ...restOptions,
    queryKey,
  };
  if (queryFn !== undefined) composedOptions.queryFn = queryFn;

  return composedOptions;
}
