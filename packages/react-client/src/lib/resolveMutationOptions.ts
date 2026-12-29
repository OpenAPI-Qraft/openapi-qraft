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
 * Binds `qraftMutationFn` to `requestFn`, `baseUrl`, `schema`, and predefined `parameters`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns The bound `mutationFn`, or `undefined` when `requestFn` is not provided.
 * @internal
 */
export function bindMutationFn(
  requestFn: CreateAPIBasicClientOptions['requestFn'] | undefined,
  baseUrl: string | undefined,
  schema: OperationSchema,
  parameters: OperationParameters | void
): MutationFunction<any, any> | undefined {
  return requestFn
    ? qraftMutationFn.bind(null, requestFn, baseUrl, schema, parameters)
    : undefined;
}
