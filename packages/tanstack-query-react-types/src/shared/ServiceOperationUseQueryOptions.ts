import type {
  DefaultError,
  DefinedInitialDataOptions,
  UndefinedInitialDataOptions,
} from '@tanstack/react-query';
import type { OperationError } from './OperationError.js';
import type { ServiceOperationTaggedQueryKey } from './ServiceOperationKey.js';

export type ServiceOperationUseQueryDefinedOptions<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> = Omit<
  DefinedInitialDataOptions<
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
>;

export type ServiceOperationUseQueryUndefinedOptions<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TError = DefaultError,
  TData = TQueryFnData,
> = Omit<
  UndefinedInitialDataOptions<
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
>;
