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
    const {
      queryKey,
      body: _body,
      parameters: _parameters,
      ...restOptions
    } = options;
    const { parameters, body } = prepareQueryParameters(queryKey[1]);

    return requestFn(queryKey[0], {
      ...restOptions,
      baseUrl: restOptions.baseUrl ?? qraftOptions.baseUrl,
      parameters,
      ...(body !== undefined ? { body } : undefined),
    } as never);
  }

  const restOptions =
    options && 'queryKey' in options
      ? (({ queryKey: _queryKey, ...rest }) => rest)(options)
      : options;

  return requestFn(schema, {
    ...restOptions,
    baseUrl:
      (restOptions && 'baseUrl' in restOptions
        ? restOptions.baseUrl
        : undefined) ?? qraftOptions.baseUrl,
    parameters:
      restOptions && 'parameters' in restOptions
        ? restOptions.parameters
        : undefined,
  } as never);
};
