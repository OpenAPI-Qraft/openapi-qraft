import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type {
  MutationFunction,
  UseMutationOptions,
} from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import type { ResolvedMutationKey } from './resolveMutationOptions.js';
import type { OperationParameters } from './resolveQueryOptions.js';
import {
  bindMutationFn,
  resolveMutationKey,
} from './resolveMutationOptions.js';

type BaseMutationOptions = Omit<
  UseMutationOptions<any, any, any, any>,
  'mutationKey' | 'mutationFn'
>;

interface ComposeMutationOptionsInput extends BaseMutationOptions {
  mutationKey?: ResolvedMutationKey;
  mutationFn?: MutationFunction<any, any> | undefined;
  requestFn?: CreateAPIBasicClientOptions['requestFn'] | undefined;
  baseUrl?: string | undefined;
}

type ComposeMutationOptionsArgs = [
  parameters?: OperationParameters | void,
  options?: ComposeMutationOptionsInput | void,
];

export interface ComposedMutationOptions extends BaseMutationOptions {
  mutationKey: ResolvedMutationKey;
  mutationFn?: MutationFunction<any, any>;
}

/**
 * Composes TanStack Query options for `mutationOptions`.
 * Pure non-hook helper safe for RSC and non-React environments.
 * @returns TanStack Query mutation options with resolved `mutationKey` and `mutationFn`, omitting Qraft-only fields.
 * @throws {Error} When both `parameters` and `options.mutationKey`, or both `options.mutationFn` and `options.requestFn`, are provided.
 * @internal
 */
export function composeMutationOptions(
  qraftOptions: Partial<CreateAPIBasicClientOptions> | undefined,
  schema: OperationSchema,
  args: ComposeMutationOptionsArgs
): ComposedMutationOptions {
  const [parameters, options] = args;

  const {
    requestFn: requestFnOption,
    baseUrl: baseUrlOption,
    mutationFn: mutationFnOption,
    mutationKey: optionsMutationKey,
    ...restOptions
  } = options ?? {};

  const mutationKey = resolveMutationKey(
    schema,
    parameters,
    optionsMutationKey,
    'composeMutationOptions'
  );

  if (mutationFnOption && requestFnOption) {
    throw new Error(
      'composeMutationOptions: options.mutationFn and options.requestFn are mutually exclusive'
    );
  }

  const mutationFn =
    mutationFnOption ??
    bindMutationFn(
      requestFnOption ?? qraftOptions?.requestFn,
      baseUrlOption ?? qraftOptions?.baseUrl,
      schema,
      parameters
    );

  const composedOptions: ComposedMutationOptions = {
    ...restOptions,
    mutationKey,
  };
  if (mutationFn !== undefined) composedOptions.mutationFn = mutationFn;

  return composedOptions;
}
