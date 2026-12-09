import type {
  OperationError,
  OperationSchema,
  QueryFnOptionsByParameters,
  QueryFnOptionsByQueryKey,
  RequestFn,
  RequestFnResponse,
  ServiceOperationMutationFnOptions,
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
  args: [
    options?:
      | QueryFnOptionsByParameters<TParams, Record<string, any>>
      | QueryFnOptionsByQueryKey<TSchema, TParams, Record<string, any>>
      | ServiceOperationMutationFnOptions<TBody, TParams, Record<string, any>>,
    client?: RequestFn<TData, OperationError<TError>>,
  ]
) => Promise<RequestFnResponse<TData, OperationError<TError>>> = (
  qraftOptions,
  schema,
  args
) => {
  const queryOperationMethods = ['get', 'head', 'options'] as const; // todo::make it shared

  const isQueryOperationType = queryOperationMethods.includes(
    schema.method as (typeof queryOperationMethods)[number]
  );

  const [options, requestFn = qraftOptions.requestFn] = args;

  const invokeSchema =
    options && isQueryOperationType && 'queryKey' in options
      ? options.queryKey![0]
      : schema;

  const invokeParameters =
    options && isQueryOperationType && 'queryKey' in options
      ? options.queryKey![1]
      : options && 'parameters' in options
        ? options.parameters
        : undefined;

  const baseUrl = options && 'baseUrl' in options ? options.baseUrl : undefined;

  return requestFn(invokeSchema, {
    ...options,
    baseUrl: baseUrl ?? qraftOptions.baseUrl,
    parameters: invokeParameters,
  } as never);
};
