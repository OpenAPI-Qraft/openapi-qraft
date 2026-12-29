import type {
  OperationSchema,
  ServiceOperationMutationKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { MutationFunction } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { OperationParameters } from './resolveQueryOptions.js';
import { composeMutationKey } from './composeMutationKey.js';
import { qraftMutationFn } from './qraftMutationFn.js';

export type ResolvedMutationKey =
  | ServiceOperationMutationKey<OperationSchema, unknown>
  | ServiceOperationMutationKey<OperationSchema, undefined>;

export interface ResolveMutationFnOptions {
  mutationFn?: MutationFunction<any, any> | undefined;
  requestFn?: CreateAPIBasicClientOptions['requestFn'] | undefined;
  baseUrl?: string | undefined;
}

/**
 * Resolves a mutation key from an operation schema and parameters, or an explicit `options.mutationKey`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The resolved mutation key tuple.
 * @throws {Error} When both `parameters` (as an object) and `optionsMutationKey` are provided.
 * @internal
 */
export function resolveMutationKey(
  schema: OperationSchema,
  parameters: OperationParameters | void,
  optionsMutationKey: ResolvedMutationKey | undefined,
  callerName: string
): ResolvedMutationKey {
  if (parameters && typeof parameters === 'object' && optionsMutationKey) {
    throw new Error(
      `'${callerName}': parameters and 'options.mutationKey' cannot be used together`
    );
  }

  return optionsMutationKey ?? composeMutationKey(schema, parameters);
}

/**
 * Resolves the TanStack Query `mutationFn` from client defaults and per-call options.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The resolved `mutationFn`, `options.mutationFn` when explicitly provided, or `undefined` when no request function is configured.
 * @remarks Does not validate mutual exclusivity between `options.mutationFn` and `options.requestFn`; validate that at the composition boundary when both options are accepted.
 * @internal
 */
export function resolveMutationFn(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  parameters: OperationParameters | void,
  options?: ResolveMutationFnOptions | void
): MutationFunction<any, any> | undefined {
  const {
    requestFn: requestFnOption,
    baseUrl: baseUrlOption,
    mutationFn: mutationFnOption,
  } = options ?? {};

  const requestFn = requestFnOption ?? qraftOptions?.requestFn;
  const baseUrl = baseUrlOption ?? qraftOptions?.baseUrl;

  return (
    mutationFnOption ??
    (requestFn
      ? qraftMutationFn.bind(null, requestFn, baseUrl, schema, parameters)
      : undefined)
  );
}
