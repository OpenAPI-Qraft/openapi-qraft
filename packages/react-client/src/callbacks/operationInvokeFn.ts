import type {
  OperationError,
  OperationSchema,
  RequestFnResponse,
  ServiceOperationMutationFn,
  ServiceOperationQueryFn,
} from '@openapi-qraft/tanstack-query-react-types';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';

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
) => Promise<RequestFnResponse<TData, OperationError<TError>>> = (
  qraftOptions,
  schema,
  args
) => {
  const [options, requestFn = qraftOptions.requestFn] = args;

  const queryKey =
    options &&
    /^(?:get|head|options)$/.test(schema.method) &&
    'queryKey' in options
      ? options.queryKey
      : undefined;

  return requestFn(queryKey ? queryKey[0] : schema, {
    ...options,
    baseUrl:
      (options && 'baseUrl' in options ? options.baseUrl : undefined) ??
      qraftOptions.baseUrl,
    parameters: queryKey
      ? queryKey[1]
      : options && 'parameters' in options
        ? options.parameters
        : undefined,
  } as never);
};
