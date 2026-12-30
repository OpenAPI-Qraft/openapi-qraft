import type {
  OperationError,
  QueryFnOptionsByQueryKey,
  RequestFnResponse,
  ServiceOperationMutationFnClientOptions,
  ServiceOperationMutationFnOptions,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationQueryableMutationFn<
  TSchema extends { url: string; method: string },
  TBody,
  TMutationData,
  TMutationParams,
  TQueryParams,
  TError,
> {
  <
    TMeta extends Record<string, any>,
    TSignal extends AbortSignal = AbortSignal,
  >(
    options:
      | QueryFnOptionsByQueryKey<TSchema, TQueryParams, TMeta, TSignal>
      | ServiceOperationMutationFnOptions<
          TBody,
          TMutationParams,
          TMeta,
          TSignal
        >,
    client?: (
      schema: TSchema,
      options: ServiceOperationMutationFnClientOptions<
        TBody,
        TMutationParams,
        TMeta,
        TSignal
      >
    ) => Promise<RequestFnResponse<TMutationData, OperationError<TError>>>
  ): Promise<RequestFnResponse<TMutationData, OperationError<TError>>>;
}
