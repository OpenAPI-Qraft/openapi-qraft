import type {
  DefaultError,
  DefinedInitialDataInfiniteOptions,
  UndefinedInitialDataInfiniteOptions,
} from '@tanstack/react-query';
import type { DeepReadonly } from './DeepReadonly.js';
import type { OperationError } from './OperationError.js';
import type { OperationInfiniteData } from './OperationInfiniteData.js';
import type { PartialParameters } from './PartialParameters.js';
import type { ServiceOperationInitialPageParamOptions } from './ServiceOperationInitialPageParamOptions.js';
import type { ServiceOperationTaggedInfiniteQueryKey } from './ServiceOperationKey.js';

export type ServiceOperationUseInfiniteQueryDefinedOptions<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = Omit<
  DefinedInitialDataInfiniteOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TParams,
      TQueryFnData,
      OperationError<TError>
    >,
    PartialParameters<DeepReadonly<TPageParam>>
  >,
  'queryKey' | 'initialPageParam'
> &
  ServiceOperationInitialPageParamOptions<TParams, TPageParam>;

export type ServiceOperationUseInfiniteQueryUndefinedOptions<
  TSchema extends { url: string; method: string },
  TQueryFnData,
  TParams,
  TPageParam,
  TError = DefaultError,
  TData = OperationInfiniteData<TQueryFnData, TParams>,
> = Omit<
  UndefinedInitialDataInfiniteOptions<
    TQueryFnData,
    TError,
    TData,
    ServiceOperationTaggedInfiniteQueryKey<
      TSchema,
      TParams,
      TQueryFnData,
      OperationError<TError>
    >,
    PartialParameters<DeepReadonly<TPageParam>>
  >,
  'queryKey' | 'initialPageParam'
> &
  ServiceOperationInitialPageParamOptions<TParams, TPageParam>;
