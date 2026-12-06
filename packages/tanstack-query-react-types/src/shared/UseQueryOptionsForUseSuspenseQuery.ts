import type { UseSuspenseQueryOptions } from '@tanstack/react-query';
import type { DeepReadonly } from './DeepReadonly.js';
import type { OperationError } from './OperationError.js';
import type {
  ServiceOperationQueryKey,
  ServiceOperationTaggedQueryKey,
} from './ServiceOperationKey.js';

export type UseQueryOptionsForUseSuspenseQuery<
  TSchema extends { url: string; method: string },
  TParams,
  TQueryFnData,
  TError,
  TData = TQueryFnData,
> = Omit<
  UseSuspenseQueryOptions<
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
  'queryKey'
> & {
  enabled?: never;
  throwOnError?: never;
  placeholderData?: never;
} & (
    | {
        parameters: DeepReadonly<TParams>;
        queryKey?: never;
      }
    | {
        queryKey: ServiceOperationQueryKey<TSchema, TParams>;
        parameters?: never;
      }
  );
