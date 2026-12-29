import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { QueryMode } from './qraftQueryFn.js';
import type {
  ComposedQueryOptions,
  QueryParametersInput,
  ResolvedQueryKey,
} from './resolveQueryOptions.js';
import {
  bindQueryFn,
  resolveInitialPageParamDefault,
  resolveQueryKey,
} from './resolveQueryOptions.js';

export type ComposeQueryOptionsInput = Record<string, any> & {
  queryFn?: ComposedQueryOptions['queryFn'];
  requestFn?: CreateAPIBasicClientOptions['requestFn'] | undefined;
  baseUrl?: string | undefined;
};

export type ComposeQueryOptionsArgs = [
  parameters?: QueryParametersInput,
  options?: ComposeQueryOptionsInput | void,
];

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

  const queryFn =
    queryFnOption ??
    bindQueryFn(
      requestFnOption ?? qraftOptions?.requestFn,
      baseUrlOption ?? qraftOptions?.baseUrl,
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
