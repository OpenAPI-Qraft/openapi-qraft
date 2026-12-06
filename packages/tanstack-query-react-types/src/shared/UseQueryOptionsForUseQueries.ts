import type {
  QueriesPlaceholderDataFunction,
  UseQueryOptions,
} from '@tanstack/react-query';
import type { DeepReadonly } from './DeepReadonly.js';
import type { OperationError } from './OperationError.js';
import type {
  ServiceOperationQueryKey,
  ServiceOperationTaggedQueryKey,
} from './ServiceOperationKey.js';

export type UseQueryOptionsForUseQueries<
  TSchema extends { url: string; method: string },
  TParams,
  TQueryFnData,
  TError,
  TData = TQueryFnData,
> = Omit<
  UseQueryOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationTaggedQueryKey<
      TSchema,
      TParams,
      TQueryFnData,
      OperationError<TError>
    >
  >,
  'placeholderData' | 'subscribed' | 'queryKey'
> & {
  subscribed?: never;
} & (
    | {
        parameters: DeepReadonly<TParams>;
        placeholderData?:
          | TQueryFnData
          | QueriesPlaceholderDataFunction<TQueryFnData>;
        queryKey?: never;
      }
    | {
        queryKey: ServiceOperationQueryKey<TSchema, TParams>;
        placeholderData?:
          | TQueryFnData
          | QueriesPlaceholderDataFunction<TQueryFnData>;
        parameters?: never;
      }
  );
