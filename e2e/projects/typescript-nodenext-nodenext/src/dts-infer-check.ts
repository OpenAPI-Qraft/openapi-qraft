import { requestFn } from '@openapi-qraft/react';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from './api/index.js';
import {
  createAPIClient as createBrandedAPIClient,
  createAPIClientOptions as createBrandedAPIClientOptions,
} from './branded-api/index.js';
import { createAPIClient as createNoServiceExportsAPIClient } from './no-service-exports-api/index.js';

/**
 * Verifies declaration emit with inferred return types under strict flags
 * (exactOptionalPropertyTypes, noUncheckedIndexedAccess, declaration: true,
 * isolatedDeclarations: false) to catch TS4023/TS4058 regressions.
 */
export function createInferredStrictClient() {
  return createAPIClient({
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  });
}

export function createInferredBrandedOptions() {
  return createBrandedAPIClientOptions({
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  });
}

export function createInferredBrandedClient() {
  return createBrandedAPIClient(createInferredBrandedOptions());
}

export function createInferredNoServiceExportsClient() {
  return createNoServiceExportsAPIClient({
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  });
}

export function createInferredFindPetsQueryOptions() {
  return createInferredStrictClient().pet.findPetsByStatus.queryOptions(
    undefined,
    {
      queryFn: undefined,
      requestFn: undefined,
      baseUrl: undefined,
      initialData: undefined,
    }
  );
}

export function createInferredFindPetsInfiniteQueryOptions() {
  return createInferredStrictClient().pet.findPetsByStatus.infiniteQueryOptions(
    undefined,
    {
      queryFn: undefined,
      requestFn: undefined,
      baseUrl: undefined,
      initialData: undefined,
      initialPageParam: undefined,
      getNextPageParam: () => undefined,
    }
  );
}

export function getInferredInvalidateQueries() {
  return createInferredStrictClient().pet.findPetsByStatus.invalidateQueries;
}

export function getInferredQueryFiltersConsumer() {
  return createInferredStrictClient().pet.findPetsByStatus.getQueriesData;
}
