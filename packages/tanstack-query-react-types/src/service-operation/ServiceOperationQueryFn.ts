import type {
  AreAllOptional,
  OperationError,
  QueryFnOptions,
  QueryFnOptionsByParameters,
  QueryFnOptionsByQueryKey,
  RequestFnResponse,
  ServiceOperationQueryFnClientOptions,
} from '@openapi-qraft/tanstack-query-react-types';

export interface ServiceOperationQueryFn<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  <
    TMeta extends Record<string, any>,
    TSignal extends AbortSignal = AbortSignal,
  >(
    options:
      | QueryFnOptionsByQueryKey<TSchema, TQueryParams, TMeta, TSignal>
      | (AreAllOptional<TQueryParams> extends true
          ?
              | QueryFnOptionsByParameters<TQueryParams, TMeta, TSignal>
              | QueryFnOptions<TMeta, TSignal>
              | void
          : QueryFnOptionsByParameters<TQueryParams, TMeta, TSignal>),
    client?: (
      schema: TSchema,
      options: ServiceOperationQueryFnClientOptions<
        TQueryParams,
        TMeta,
        TSignal
      >
    ) => Promise<
      RequestFnResponse<TOperationQueryFnData, OperationError<TError>>
    >
  ): Promise<RequestFnResponse<TOperationQueryFnData, OperationError<TError>>>;
}
