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

  if (options && 'queryKey' in options && options.queryKey) {
    const { queryKey, ...restOptions } = options;
    const { parameters, body } = prepareQueryParameters(queryKey[1]);

    return requestFn(queryKey[0], {
      ...restOptions,
      baseUrl: restOptions.baseUrl ?? qraftOptions.baseUrl,
      parameters,
      ...(body !== undefined ? { body } : undefined),
    } as never);
  }

  return requestFn(schema, {
    ...options,
    baseUrl:
      (options && 'baseUrl' in options ? options.baseUrl : undefined) ??
      qraftOptions.baseUrl,
    parameters:
      options && 'parameters' in options ? options.parameters : undefined,
  } as never);
};
