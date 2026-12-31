import type {
  OperationError,
  OperationSchema,
  RequestFnResponse,
  ServiceOperationMutationFn,
  ServiceOperationQueryableMutationFn,
  ServiceOperationQueryFn,
} from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { prepareQueryParameters } from '../lib/prepareQueryParameters.js';

/**
 * Called when <service>.<operation>(...) is invoked.
 */
export const operationInvokeFn: <
  TSchema extends OperationSchema,
  TBody,
  TData,
  TParams,
  TError,
>(
  qraftOptions: CreateAPIBasicClientOptions,
  schema: TSchema,
  args:
    | Parameters<ServiceOperationQueryFn<TSchema, TData, TParams, TError>>
    | Parameters<
        ServiceOperationMutationFn<TSchema, TBody, TData, TParams, TError>
      >
    | Parameters<
        ServiceOperationQueryableMutationFn<
          TSchema,
          TBody,
          TData,
          TParams,
          TParams & { body?: TBody },
          TError
        >
      >
) => Promise<RequestFnResponse<TData, OperationError<TError>>> = (
  qraftOptions,
  schema,
  args
) => {
  const [options, requestFn = qraftOptions.requestFn] = args;
  const { queryKey, body, parameters, baseUrl, ...restOptions } = (options ??
    {}) as {
    queryKey?: readonly [typeof schema, unknown];
    body?: unknown;
    parameters?: unknown;
    baseUrl?: string;
    [key: string]: unknown;
  };
  const resolved = queryKey
    ? prepareQueryParameters(queryKey[1])
    : { parameters, body };

  return requestFn(queryKey ? queryKey[0] : schema, {
    ...restOptions,
    baseUrl: baseUrl ?? qraftOptions.baseUrl,
    parameters: resolved.parameters,
    ...(resolved.body !== undefined ? { body: resolved.body } : undefined),
  } as never);
};
