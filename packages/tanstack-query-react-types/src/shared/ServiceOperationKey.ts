import type { DataTag, DefaultError } from '@tanstack/react-query';
import type { OperationInfiniteData } from './OperationInfiniteData.js';

export type ServiceOperationBaseQueryKey<
  S extends { url: string; method: string },
  Infinite extends boolean,
  T,
> = [S & { infinite: Infinite }, T];

export type ServiceOperationQueryKey<
  S extends { url: string; method: string },
  T,
> = ServiceOperationBaseQueryKey<S, false, T>;

export type ServiceOperationInfiniteQueryKey<
  S extends { url: string; method: string },
  T,
> = ServiceOperationBaseQueryKey<S, true, T>;

export type ServiceOperationTaggedQueryKey<
  S extends { url: string; method: string },
  T,
  TData,
  TError = DefaultError,
> = DataTag<ServiceOperationQueryKey<S, T>, TData, TError>;

export type ServiceOperationTaggedInfiniteQueryKey<
  S extends { url: string; method: string },
  T,
  TData,
  TError = DefaultError,
> = DataTag<
  ServiceOperationInfiniteQueryKey<S, T>,
  OperationInfiniteData<TData, T>,
  TError
>;

export type ServiceOperationMutationKey<
  S extends Record<'url' | 'method', string>,
  T,
> = NonNullable<T> extends never ? [S] : [S, T];
