import type {
  DeepReadonly,
  OperationError,
  OperationInfiniteData,
  QueryFiltersByParameters,
  QueryFiltersByQueryKey,
  ServiceOperationTaggedInfiniteQueryKey,
  ServiceOperationTaggedQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { SetDataOptions, Updater } from '@tanstack/react-query';

export interface ServiceOperationSetQueriesData<
  TSchema extends { url: string; method: string },
  TOperationQueryFnData,
  TQueryParams,
  TError,
> {
  setQueriesData<TInfinite extends boolean = false>(
    filters:
      | QueryFiltersByParameters<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          OperationError<TError>
        >
      | QueryFiltersByQueryKey<
          TSchema,
          TOperationQueryFnData,
          TInfinite,
          TQueryParams,
          OperationError<TError>
        >,
    updater: TInfinite extends true
      ? Updater<
          | OperationInfiniteData<TOperationQueryFnData, TQueryParams>
          | undefined,
          | DeepReadonly<
              OperationInfiniteData<TOperationQueryFnData, TQueryParams>
            >
          | undefined
        >
      : Updater<
          TOperationQueryFnData | undefined,
          DeepReadonly<TOperationQueryFnData> | undefined
        >,
    options?: SetDataOptions
  ): TInfinite extends true
    ? Array<
        [
          queryKey: ServiceOperationTaggedInfiniteQueryKey<
            TSchema,
            TQueryParams,
            TOperationQueryFnData,
            OperationError<TError>
          >,
          data:
            | OperationInfiniteData<TOperationQueryFnData, TQueryParams>
            | undefined,
        ]
      >
    : Array<
        [
          queryKey: ServiceOperationTaggedQueryKey<
            TSchema,
            TQueryParams,
            TOperationQueryFnData,
            OperationError<TError>
          >,
          data: TOperationQueryFnData | undefined,
        ]
      >;
}
