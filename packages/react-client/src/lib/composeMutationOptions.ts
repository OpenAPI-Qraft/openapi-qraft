import type { ServiceOperationMutationKey } from '@openapi-qraft/tanstack-query-react-types';
import type { MutationFunction } from '@tanstack/react-query';
import type {
  CreateAPIBasicClientOptions,
  CreateAPIQueryClientOptions,
} from '../qraftAPIClient.js';
import type { OperationSchema } from './requestFn.js';
import { composeMutationKey } from './composeMutationKey.js';
import { qraftMutationFn } from './qraftMutationFn.js';

export type ComposeMutationOptionsInput = Record<string, any> & {
  mutationKey?: ServiceOperationMutationKey<OperationSchema, unknown>;
  mutationFn?: MutationFunction<any, any>;
  requestFn?: CreateAPIBasicClientOptions['requestFn'];
  baseUrl?: string | undefined;
};

export type ComposeMutationOptionsArgs = [
  parameters?: unknown,
  options?: ComposeMutationOptionsInput | void,
];

export type ComposedMutationOptions = Record<string, unknown> & {
  mutationKey: ServiceOperationMutationKey<OperationSchema, unknown>;
  mutationFn: MutationFunction<any, any> | undefined;
};

/**
 * Composes TanStack Query options for `mutationOptions`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @internal
 */
export function composeMutationOptions(
  qraftOptions: Partial<CreateAPIQueryClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeMutationOptionsArgs
): ComposedMutationOptions {
  const [parameters, options] = args;

  const {
    requestFn: requestFnOption,
    baseUrl: baseUrlOption,
    mutationFn: mutationFnOption,
    ...restOptions
  } = options ?? {};

  const optionsMutationKey =
    'mutationKey' in restOptions
      ? (restOptions.mutationKey as ServiceOperationMutationKey<
          typeof schema,
          unknown
        >)
      : undefined;

  if (parameters && typeof parameters === 'object' && optionsMutationKey) {
    throw new Error(
      `'composeMutationOptions': parameters and 'options.mutationKey' cannot be used together`
    );
  }

  if (mutationFnOption && requestFnOption) {
    throw new Error(
      'composeMutationOptions: options.mutationFn and options.requestFn are mutually exclusive'
    );
  }

  const mutationKey =
    optionsMutationKey ?? composeMutationKey(schema, parameters);

  const requestFn = requestFnOption ?? qraftOptions?.requestFn;
  const baseUrl = baseUrlOption ?? qraftOptions?.baseUrl;

  const mutationFn =
    mutationFnOption ??
    (requestFn
      ? qraftMutationFn.bind(null, requestFn, baseUrl, schema, parameters)
      : undefined);

  return {
    ...restOptions,
    mutationKey,
    mutationFn,
  };
}
