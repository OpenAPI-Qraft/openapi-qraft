import { requestFn } from '@openapi-qraft/react';
import {
  QueryClient,
  skipToken,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createAPIClient } from './api/index.js';

/**
 * Verifies strict TypeScript consumer compatibility under:
 * - exactOptionalPropertyTypes: true
 * - noUncheckedIndexedAccess: true
 * - isolatedDeclarations: true (declaration: true, emitDeclarationOnly: true)
 */
export function runStrictTypeChecks(): void {
  const client = createAPIClient({
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  });

  type FindPetsData = typeof client.pet.findPetsByStatus.types.data;

  // 1. initialData: undefined with useSuspenseQuery & useSuspenseInfiniteQuery
  const queryOptsUndefinedInitialData =
    client.pet.findPetsByStatus.queryOptions(undefined, {
      initialData: undefined,
    });
  useSuspenseQuery(queryOptsUndefinedInitialData).data satisfies FindPetsData;

  const infiniteOptsUndefinedInitialData =
    client.pet.findPetsByStatus.infiniteQueryOptions(undefined, {
      initialData: undefined,
      initialPageParam: undefined,
      getNextPageParam: () => undefined,
    });
  useSuspenseInfiniteQuery(infiniteOptsUndefinedInitialData).data
    .pages satisfies Array<FindPetsData>;

  // 2. queryFn: undefined, requestFn: undefined, baseUrl: undefined
  const queryOptsUndefinedCallbacks = client.pet.findPetsByStatus.queryOptions(
    undefined,
    {
      queryFn: undefined,
      requestFn: undefined,
      baseUrl: undefined,
    }
  );
  useSuspenseQuery(queryOptsUndefinedCallbacks).data satisfies FindPetsData;

  const infiniteOptsUndefinedCallbacks =
    client.pet.findPetsByStatus.infiniteQueryOptions(undefined, {
      queryFn: undefined,
      requestFn: undefined,
      baseUrl: undefined,
      initialData: undefined,
      initialPageParam: undefined,
      getNextPageParam: () => undefined,
    });
  useSuspenseInfiniteQuery(infiniteOptsUndefinedCallbacks).data
    .pages satisfies Array<FindPetsData>;

  // 3. initialPageParam: undefined when all params are optional (hook & options)
  client.pet.findPetsByStatus.useSuspenseInfiniteQuery(undefined, {
    initialPageParam: undefined,
    getNextPageParam: () => undefined,
  }).data.pages satisfies Array<FindPetsData>;

  // Upstream TanStack Query UseSuspenseQueryOptions does not include `| undefined` on `initialData`
  // under exactOptionalPropertyTypes, so `initialData: undefined` is verified via `queryOptions` above.
  client.pet.findPetsByStatus.useSuspenseQuery(undefined, {
    queryFn: undefined,
  }).data satisfies FindPetsData;

  // 4. Negative checks: mutual exclusion of queryFn (function & skipToken) with requestFn & baseUrl
  // @ts-expect-error - queryFn and requestFn are mutually exclusive
  client.pet.findPetsByStatus.queryOptions(undefined, {
    queryFn: () => Promise.resolve([]),
    requestFn,
  });

  // @ts-expect-error - queryFn and baseUrl are mutually exclusive
  client.pet.findPetsByStatus.queryOptions(undefined, {
    queryFn: () => Promise.resolve([]),
    baseUrl: 'https://api.example.com',
  });

  // @ts-expect-error - skipToken queryFn and requestFn are mutually exclusive
  client.pet.findPetsByStatus.queryOptions(undefined, {
    queryFn: skipToken,
    requestFn,
  });

  // @ts-expect-error - skipToken queryFn and baseUrl are mutually exclusive
  client.pet.findPetsByStatus.queryOptions(undefined, {
    queryFn: skipToken,
    baseUrl: 'https://api.example.com',
  });

  // @ts-expect-error - infinite queryFn and requestFn are mutually exclusive
  client.pet.findPetsByStatus.infiniteQueryOptions(undefined, {
    queryFn: () => Promise.resolve([]),
    requestFn,
    getNextPageParam: () => undefined,
  });

  // @ts-expect-error - infinite queryFn and baseUrl are mutually exclusive
  client.pet.findPetsByStatus.infiniteQueryOptions(undefined, {
    queryFn: () => Promise.resolve([]),
    baseUrl: 'https://api.example.com',
    getNextPageParam: () => undefined,
  });

  // @ts-expect-error - infinite skipToken queryFn and requestFn are mutually exclusive
  client.pet.findPetsByStatus.infiniteQueryOptions(undefined, {
    queryFn: skipToken,
    requestFn,
    getNextPageParam: () => undefined,
  });

  // @ts-expect-error - infinite skipToken queryFn and baseUrl are mutually exclusive
  client.pet.findPetsByStatus.infiniteQueryOptions(undefined, {
    queryFn: skipToken,
    baseUrl: 'https://api.example.com',
    getNextPageParam: () => undefined,
  });
}
