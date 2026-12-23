import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import type { components, paths } from './api/index.js';
import { createRequire } from 'node:module';
import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import * as callbacksIndex from '@openapi-qraft/react/callbacks';
import * as callbacks from '@openapi-qraft/react/callbacks/index';
import {
  cancelQueries,
  ensureInfiniteQueryData,
  ensureQueryData,
  fetchInfiniteQuery,
  fetchQuery,
  getInfiniteQueryData,
  getInfiniteQueryKey,
  getInfiniteQueryState,
  getMutationCache,
  getMutationKey,
  getQueriesData,
  getQueryData,
  getQueryKey,
  getQueryState,
  infiniteQueryFilter,
  infiniteQueryOptions,
  invalidateQueries,
  isFetching,
  isMutating,
  mutationFilter,
  mutationOptions,
  operationInvokeFn,
  prefetchInfiniteQuery,
  prefetchQuery,
  queryFilter,
  queryOptions,
  refetchQueries,
  removeQueries,
  resetQueries,
  setInfiniteQueryData,
  setQueriesData,
  setQueryData,
  useInfiniteQuery,
  useIsFetching,
  useIsMutating,
  useMutation as useMutationFromBarrel,
  useMutationState,
  useQueries,
  useQuery as useQueryFromBarrel,
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@openapi-qraft/react/callbacks/index';
import { useMutation } from '@openapi-qraft/react/callbacks/useMutation';
import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';
import {
  createSecureRequestFn,
  QraftSecureRequestFn,
} from '@openapi-qraft/react/Unstable_QraftSecureRequestFn';
import { QueryClient, skipToken } from '@tanstack/react-query';
import { createContext } from 'react';
import {
  createAPIClient as createAPIClientMjs,
  services,
} from './api/index.js';

const require = createRequire(import.meta.url);
const tanstackQueryPkg = require('@tanstack/react-query/package.json') as {
  version: string;
};

if (tanstackQueryPkg.version !== '5.80.0') {
  console.error(
    `Expected @tanstack/react-query@5.80.0, got ${tanstackQueryPkg.version}`
  );
  process.exit(1);
}
console.log(`Resolved @tanstack/react-query@${tanstackQueryPkg.version}`);

const typescriptPkg = require('typescript/package.json') as {
  version: string;
};

if (typescriptPkg.version !== '5.4.2') {
  console.error(`Expected typescript@5.4.2, got ${typescriptPkg.version}`);
  process.exit(1);
}
console.log(`Resolved typescript@${typescriptPkg.version}`);

console.log({} satisfies Partial<components>);
console.log({} satisfies Partial<paths>);

if (typeof createAPIClientMjs !== 'undefined') {
  console.log('Client is imported successfully from esm project.');
} else {
  console.error('Client is not imported from esm project.');
  process.exit(1);
}

if (typeof callbacks !== 'undefined') {
  console.log('Callbacks are imported successfully from esm project.');
} else {
  console.error('Callbacks are not imported from esm project.');
  process.exit(1);
}

if (typeof callbacksIndex !== 'undefined') {
  console.log('Callbacks index is imported successfully from esm project.');
} else {
  console.error('Callbacks index is not imported from esm project.');
  process.exit(1);
}

if (typeof useMutation !== 'undefined') {
  console.log('useMutation is imported successfully from esm project.');
} else {
  console.error('useMutation is not imported from esm project.');
  process.exit(1);
}

if (typeof useQuery !== 'undefined') {
  console.log('useQuery is imported successfully from esm project.');
} else {
  console.error('useQuery is not imported from esm project.');
  process.exit(1);
}

if (typeof createSecureRequestFn !== 'undefined') {
  console.log(
    'createSecureRequestFn is imported successfully from esm project.'
  );
} else {
  console.error('createSecureRequestFn is not imported from esm project.');
  process.exit(1);
}

if (typeof QraftSecureRequestFn !== 'undefined') {
  console.log(
    'QraftSecureRequestFn is imported successfully from esm project.'
  );
} else {
  console.error('QraftSecureRequestFn is not imported from esm project.');
  process.exit(1);
}

// Explicit 42-callback map for @tanstack/react-query 5.80.0 (omits query/infiniteQuery)
// used to verify @openapi-qraft/react library types independently of generated code.
const allCallbacks580 = {
  operationInvokeFn,
  cancelQueries,
  ensureInfiniteQueryData,
  ensureQueryData,
  fetchInfiniteQuery,
  fetchQuery,
  getInfiniteQueryData,
  getInfiniteQueryKey,
  getInfiniteQueryState,
  getMutationCache,
  getMutationKey,
  getQueriesData,
  getQueryData,
  getQueryKey,
  getQueryState,
  infiniteQueryFilter,
  infiniteQueryOptions,
  invalidateQueries,
  isFetching,
  isMutating,
  mutationFilter,
  mutationOptions,
  prefetchInfiniteQuery,
  prefetchQuery,
  queryFilter,
  queryOptions,
  refetchQueries,
  removeQueries,
  resetQueries,
  setInfiniteQueryData,
  setQueriesData,
  setQueryData,
  useInfiniteQuery,
  useIsFetching,
  useIsMutating,
  useMutation: useMutationFromBarrel,
  useMutationState,
  useQueries,
  useQuery: useQueryFromBarrel,
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
  useSuspenseQuery,
} as const;

if (Object.keys(allCallbacks580).length !== 42) {
  console.error(
    `Expected 42 callbacks for @tanstack/react-query@5.80.0, got ${Object.keys(allCallbacks580).length}`
  );
  process.exit(1);
}

const runtimeClient = createAPIClientMjs({
  baseUrl: 'https://api.example.com',
  queryClient: new QueryClient(),
  requestFn,
});

const queryKey = runtimeClient.pet.findPetsByStatus.getQueryKey();
if (!Array.isArray(queryKey) || queryKey[0].url !== '/pet/findByStatus') {
  console.error(
    'Expected runtimeClient.pet.findPetsByStatus.getQueryKey() to return a query key.'
  );
  process.exit(1);
}

for (const unsupportedMethod of ['query', 'infiniteQuery'] as const) {
  let errorMessage = '';
  try {
    (
      runtimeClient.pet.findPetsByStatus as unknown as Record<
        string,
        (...args: unknown[]) => unknown
      >
    )[unsupportedMethod]();
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
  }

  const expectedErrorMessage = `Callback for 'qraft.<service>.<operation>.${unsupportedMethod}()' is not provided in the 'callbacks' object.`;
  if (!errorMessage.includes(expectedErrorMessage)) {
    console.error(
      `Expected generated 5.80.0 client to reject runtime call to ${unsupportedMethod}() with "${expectedErrorMessage}", received: "${errorMessage}".`
    );
    process.exit(1);
  }
}

function useTsCheck() {
  const client = createAPIClientMjs({
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  });

  // fetchInfiniteQuery / prefetchInfiniteQuery / ensureInfiniteQueryData: 5.80.0 allows omitted getNextPageParam when params are all-optional
  void client.pet.findPetsByStatus.fetchInfiniteQuery();
  void client.pet.findPetsByStatus.fetchInfiniteQuery({});
  void client.pet.findPetsByStatus.fetchInfiniteQuery({
    initialPageParam: {
      query: {
        status: 'sold',
      },
    },
    getNextPageParam: () => undefined,
    queryFn: ({ pageParam }) => {
      pageParam.query?.status satisfies
        | 'available'
        | 'pending'
        | 'sold'
        | undefined;
      return Promise.resolve([]);
    },
  });
  void client.pet.findPetsByStatus.prefetchInfiniteQuery();
  void client.pet.findPetsByStatus.prefetchInfiniteQuery({});
  void client.pet.findPetsByStatus.prefetchInfiniteQuery({
    initialPageParam: {
      query: {
        status: 'sold',
      },
    },
    getNextPageParam: () => undefined,
  });
  void client.pet.findPetsByStatus.ensureInfiniteQueryData();
  void client.pet.findPetsByStatus.ensureInfiniteQueryData({});
  void client.pet.findPetsByStatus.ensureInfiniteQueryData({
    initialPageParam: {
      query: {
        status: 'sold',
      },
    },
    getNextPageParam: () => undefined,
  });

  // query / infiniteQuery are not available on @tanstack/react-query < 5.108.1
  // @ts-expect-error - query() requires TanStack Query >= 5.108.1
  void client.pet.findPetsByStatus.query();
  // @ts-expect-error - infiniteQuery() requires TanStack Query >= 5.108.1
  void client.pet.findPetsByStatus.infiniteQuery({
    initialPageParam: {
      query: {
        status: 'sold',
      },
    },
    getNextPageParam: () => undefined,
  });

  // isFetching / useIsFetching: fetchStatus forbidden; parameters and queryKey mutually exclusive
  client.pet.findPetsByStatus.isFetching({ stale: true, parameters: {} });
  client.pet.findPetsByStatus.useIsFetching({ stale: true, parameters: {} });
  // @ts-expect-error - fetchStatus is forbidden on isFetching
  client.pet.findPetsByStatus.isFetching({ fetchStatus: 'fetching' });
  // @ts-expect-error - fetchStatus is forbidden on useIsFetching
  client.pet.findPetsByStatus.useIsFetching({ fetchStatus: 'fetching' });
  client.pet.findPetsByStatus.isFetching({
    parameters: {},
    // @ts-expect-error - parameters and queryKey are mutually exclusive on isFetching
    queryKey: client.pet.findPetsByStatus.getQueryKey(),
  });
  client.pet.findPetsByStatus.useIsFetching({
    parameters: {},
    // @ts-expect-error - parameters and queryKey are mutually exclusive on useIsFetching
    queryKey: client.pet.findPetsByStatus.getQueryKey(),
  });

  // isMutating / useIsMutating / getMutationCache: status forbidden; parameters and mutationKey mutually exclusive
  client.pet.deletePet.isMutating({
    exact: true,
    parameters: { path: { petId: 1 } },
  });
  client.pet.deletePet.useIsMutating({
    exact: true,
    parameters: { path: { petId: 1 } },
  });
  // @ts-expect-error - status is forbidden on isMutating
  client.pet.deletePet.isMutating({ status: 'pending' });
  // @ts-expect-error - status is forbidden on useIsMutating
  client.pet.deletePet.useIsMutating({ status: 'pending' });
  client.pet.deletePet.isMutating({
    parameters: { path: { petId: 1 } },
    // @ts-expect-error - parameters and mutationKey are mutually exclusive on isMutating
    mutationKey: client.pet.deletePet.getMutationKey({ path: { petId: 1 } }),
  });
  client.pet.deletePet.useIsMutating({
    parameters: { path: { petId: 1 } },
    // @ts-expect-error - parameters and mutationKey are mutually exclusive on useIsMutating
    mutationKey: client.pet.deletePet.getMutationKey({ path: { petId: 1 } }),
  });
  client.pet.deletePet.getMutationCache().findAll({ exact: true });

  // useSuspenseQueries: defined data in combine; skipToken disallowed
  client.pet.findPetsByStatus.useSuspenseQueries({
    queries: [{ parameters: {} }],
    combine: (results) => results.map((result) => result.data),
  }) satisfies Array<typeof client.pet.findPetsByStatus.types.data>;
  client.pet.findPetsByStatus.useSuspenseQueries({
    queries: [
      {
        parameters: {},
        // @ts-expect-error - skipToken is not allowed in useSuspenseQueries
        queryFn: skipToken,
      },
      {
        parameters: {},
        // @ts-expect-error - enabled is not allowed in useSuspenseQueries
        enabled: false,
        // @ts-expect-error - throwOnError is not allowed in useSuspenseQueries
        throwOnError: false,
        // @ts-expect-error - placeholderData is not allowed in useSuspenseQueries
        placeholderData: [],
      },
    ],
  });

  // useSuspenseInfiniteQuery: default, select, and 2-arg explicit generic call
  const query = client.pet.findPetsByStatus.useSuspenseInfiniteQuery(
    {},
    {
      initialPageParam: {
        query: {
          status: 'sold',
        },
      },
      getNextPageParam: (lastPage, allPages, lastPageParam, allPageParams) => {
        // @ts-expect-error - should not be never or any
        lastPageParam.query?.status satisfies never;
        lastPageParam.query?.status satisfies
          | undefined
          | 'sold'
          | 'available'
          | 'pending';

        return lastPageParam.query?.status === 'sold'
          ? {
              query: {
                status: 'sold',
              },
            }
          : undefined;
      },
    }
  );

  query.data.pages[0] satisfies typeof client.pet.findPetsByStatus.types.data;
  // @ts-expect-error - should not be never or any
  query.data.pages[0] satisfies never;

  client.pet.findPetsByStatus.useSuspenseInfiniteQuery(
    {},
    {
      initialPageParam: {},
      getNextPageParam: () => undefined,
      select: (data) => data.pages.length,
    }
  ).data satisfies number;

  client.pet.findPetsByStatus.useSuspenseInfiniteQuery<
    typeof client.pet.findPetsByStatus.types.parameters,
    { custom: string }
  >(
    {},
    {
      initialPageParam: {},
      getNextPageParam: (lastPage) => {
        lastPage satisfies { custom: string };
        return undefined;
      },
    }
  ).data.pages satisfies Array<{ custom: string }>;

  // setQueriesData: tuple return type and infinite: true branching
  client.pet.findPetsByStatus.setQueriesData({ parameters: {} }, (prev) => {
    prev satisfies typeof client.pet.findPetsByStatus.types.data | undefined;
    return prev;
  }) satisfies Array<
    [
      queryKey: ReturnType<typeof client.pet.findPetsByStatus.getQueryKey>,
      data: typeof client.pet.findPetsByStatus.types.data | undefined,
    ]
  >;

  client.pet.findPetsByStatus.setQueriesData(
    { parameters: {}, infinite: true },
    (prev) => {
      prev satisfies ReturnType<
        typeof client.pet.findPetsByStatus.getInfiniteQueryData
      >;
      return prev;
    }
  ) satisfies Array<
    [
      queryKey: ReturnType<
        typeof client.pet.findPetsByStatus.getInfiniteQueryKey
      >,
      data: ReturnType<typeof client.pet.findPetsByStatus.getInfiniteQueryData>,
    ]
  >;

  // useQueries: top-level subscribed allowed, per-query subscribed disallowed
  client.pet.findPetsByStatus.useQueries({
    subscribed: false,
    queries: [{ parameters: {} }],
  });
  client.pet.findPetsByStatus.useQueries({
    queries: [
      {
        parameters: {},
        // @ts-expect-error - subscribed is only allowed at top-level in useQueries
        subscribed: false,
      },
    ],
  });

  // Generated createAPIClient overloads using AllCallbacks (42 callbacks without query/infiniteQuery)
  const queryClient = new QueryClient();
  const basicQueryClient = createAPIClientMjs({ queryClient });
  basicQueryClient.pet.findPetsByStatus.getQueryData();
  basicQueryClient.pet.findPetsByStatus.getQueryKey();
  // @ts-expect-error - query() requires TanStack Query >= 5.108.1
  void basicQueryClient.pet.findPetsByStatus.query();

  const basicClient = createAPIClientMjs({
    baseUrl: 'https://api.example.com',
    requestFn,
  });
  basicClient.pet.findPetsByStatus.useQuery({});
  // @ts-expect-error - query() requires TanStack Query >= 5.108.1
  void basicClient.pet.findPetsByStatus.query();

  const utilityClient = createAPIClientMjs();
  utilityClient.pet.findPetsByStatus.getQueryKey();
  utilityClient.pet.findPetsByStatus.queryFilter();

  // Direct qraftAPIClient with 5.80 callbacks:all object (42 callbacks without query/infiniteQuery)
  const directQraftClient = qraftAPIClient(services, allCallbacks580, {
    baseUrl: 'https://api.example.com',
    queryClient,
    requestFn,
  });
  void directQraftClient.pet.findPetsByStatus.fetchQuery();
  directQraftClient.pet.findPetsByStatus.useQuery({});
  directQraftClient.pet.findPetsByStatus.queryOptions({});
  // @ts-expect-error - query() is omitted from 5.80 allCallbacks
  void directQraftClient.pet.findPetsByStatus.query();
  // @ts-expect-error - infiniteQuery() is omitted from 5.80 allCallbacks
  void directQraftClient.pet.findPetsByStatus.infiniteQuery({
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });

  const directBasicQueryClient = qraftAPIClient(services, allCallbacks580, {
    queryClient,
  });
  directBasicQueryClient.pet.findPetsByStatus.getQueryData();
  const directUtilityClient = qraftAPIClient(services, allCallbacks580);
  directUtilityClient.pet.findPetsByStatus.getQueryKey();

  // Direct qraftReactAPIClient with 5.80 callbacks:all object (42 callbacks without query/infiniteQuery)
  const directReactMethodsClient = qraftReactAPIClient(
    services,
    allCallbacks580,
    {
      baseUrl: 'https://api.example.com',
      queryClient,
      requestFn,
    }
  );
  void directReactMethodsClient.pet.findPetsByStatus.fetchQuery();
  directReactMethodsClient.pet.findPetsByStatus.queryOptions({});
  // @ts-expect-error - query() is omitted from 5.80 allCallbacks
  void directReactMethodsClient.pet.findPetsByStatus.query();
  // @ts-expect-error - infiniteQuery() is omitted from 5.80 allCallbacks
  void directReactMethodsClient.pet.findPetsByStatus.infiniteQuery({
    initialPageParam: {},
    getNextPageParam: () => undefined,
  });

  const directReactBasicQueryClient = qraftReactAPIClient(
    services,
    allCallbacks580,
    { queryClient }
  );
  directReactBasicQueryClient.pet.findPetsByStatus.getQueryData();

  const directReactBasicClient = qraftReactAPIClient(
    services,
    allCallbacks580,
    {
      baseUrl: 'https://api.example.com',
      requestFn,
    }
  );
  void directReactBasicClient.pet.findPetsByStatus();
  directReactBasicClient.pet.findPetsByStatus.getQueryKey();

  const apiContext = createContext<CreateAPIQueryClientOptions | undefined>(
    undefined
  );
  const directReactHooksClient = qraftReactAPIClient(
    services,
    allCallbacks580,
    apiContext
  );
  directReactHooksClient.pet.findPetsByStatus.useQuery({});
  directReactHooksClient.pet.findPetsByStatus.getQueryKey();
  // @ts-expect-error - query() is omitted from 5.80 allCallbacks
  void directReactHooksClient.pet.findPetsByStatus.query();
}
