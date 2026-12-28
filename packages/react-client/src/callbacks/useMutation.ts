'use client';

import type {
  OperationSchema,
  ServiceOperationUseMutationOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  DefaultError,
  UseMutationOptions,
  UseMutationResult,
} from '@tanstack/react-query';
import type { OperationParameters } from '../lib/composeQueryOptions.js';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useMutation as useMutationBase } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  resolveMutationFn,
  resolveMutationKey,
} from '../lib/composeMutationOptions.js';

export const useMutation: <
  TData = unknown,
  TError = DefaultError,
  TVariables = void,
  TContext = unknown,
>(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [
    parameters?: unknown,
    options?: ServiceOperationUseMutationOptions<any, any, any, any, any>,
  ]
) => UseMutationResult<TData, TError, TVariables, TContext> = (
  qraftOptions,
  schema,
  args
) => {
  const [parameters, options] = args;
  const { requestFn, baseUrl } = qraftOptions;
  const {
    mutationKey: optionsMutationKey,
    mutationFn: mutationFnOption,
    ...restOptions
  } = options ?? {};
  const mutationParameters = parameters as OperationParameters | void;

  const mutationKey = useMemo(
    () =>
      resolveMutationKey(
        schema,
        mutationParameters,
        optionsMutationKey,
        'useMutation'
      ),
    [schema, mutationParameters, optionsMutationKey]
  );

  const mutationFn = useMemo(
    () =>
      resolveMutationFn({ requestFn, baseUrl }, schema, mutationParameters, {
        mutationFn: mutationFnOption,
      }),
    [requestFn, baseUrl, schema, mutationParameters, mutationFnOption]
  );

  const mutationOptions: UseMutationOptions = {
    ...restOptions,
    mutationKey,
  };
  if (mutationFn !== undefined) mutationOptions.mutationFn = mutationFn;

  return useMutationBase(mutationOptions, qraftOptions.queryClient) as never;
};
