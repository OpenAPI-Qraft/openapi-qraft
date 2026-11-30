import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import type {
  OperationError,
  OperationInfiniteData,
  QraftServiceOperationsToken,
  ServiceOperationMutation,
  ServiceOperationQuery,
} from '@openapi-qraft/tanstack-query-react-types';
import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import * as callbacks from '@openapi-qraft/react/callbacks/index';
import {
  QueryClient,
  skipToken,
  useInfiniteQuery,
  useIsFetching,
  useIsMutating,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createContext } from 'react';
import { expectTypeOf } from 'vitest';

/* eslint-disable @typescript-eslint/no-unused-expressions */

type GetItemSchema = {
  readonly method: 'get';
  readonly url: '/items/{id}';
};
type GetItemParams = {
  path: { id: string };
  query?: { expand?: boolean };
};
type GetItemData = {
  id: string;
  name: string;
};
type GetItemError = {
  message: string;
};

type ListItemsSchema = {
  readonly method: 'get';
  readonly url: '/items';
};
type ListItemsParams = {
  query?: { cursor?: string; limit?: number };
};
type ListItemsData = {
  items: Array<{ id: string; name: string }>;
  nextCursor?: string;
};
type ListItemsError = {
  message: string;
};

type UpdateItemSchema = {
  readonly method: 'patch';
  readonly url: '/items/{id}';
};
type UpdateItemParams = {
  path: { id: string };
};
type UpdateItemBody = {
  name: string;
};
type UpdateItemData = {
  id: string;
  name: string;
};
type UpdateItemError = {
  message: string;
};

const services = {
  items: {
    getItem: {
      schema: {
        method: 'get',
        url: '/items/{id}',
      } as const,
    } as {
      schema: GetItemSchema;
      [QraftServiceOperationsToken]: ServiceOperationQuery<
        GetItemSchema,
        GetItemData,
        GetItemParams,
        GetItemError
      >;
    },
    listItems: {
      schema: {
        method: 'get',
        url: '/items',
      } as const,
    } as {
      schema: ListItemsSchema;
      [QraftServiceOperationsToken]: ServiceOperationQuery<
        ListItemsSchema,
        ListItemsData,
        ListItemsParams,
        ListItemsError
      >;
    },
    updateItem: {
      schema: {
        method: 'patch',
        url: '/items/{id}',
      } as const,
    } as {
      schema: UpdateItemSchema;
      [QraftServiceOperationsToken]: ServiceOperationMutation<
        UpdateItemSchema,
        UpdateItemBody,
        UpdateItemData,
        UpdateItemParams,
        UpdateItemError
      >;
    },
  },
};

const queryClient = new QueryClient();
const baseUrl = 'https://api.example.com';

const fullClient = qraftAPIClient(services, callbacks, {
  requestFn,
  baseUrl,
  queryClient,
});

// ============================================================================
// 1. DataTag inference on getQueryKey, getInfiniteQueryKey, queryOptions, infiniteQueryOptions
// ============================================================================

const itemKey = fullClient.items.getItem.getQueryKey({ path: { id: '1' } });
const cachedItemFromKey = queryClient.getQueryData(itemKey);
expectTypeOf(cachedItemFromKey).toEqualTypeOf<GetItemData | undefined>();

const updatedItemFromKey = queryClient.setQueryData(itemKey, (prev) => {
  expectTypeOf(prev).toEqualTypeOf<GetItemData | undefined>();
  return prev;
});
expectTypeOf(updatedItemFromKey).toEqualTypeOf<GetItemData | undefined>();

const itemOpts = fullClient.items.getItem.queryOptions({ path: { id: '1' } });
const cachedItemFromOpts = queryClient.getQueryData(itemOpts.queryKey);
expectTypeOf(cachedItemFromOpts).toEqualTypeOf<GetItemData | undefined>();

const listInfiniteKey = fullClient.items.listItems.getInfiniteQueryKey();
const cachedInfiniteFromKey = queryClient.getQueryData(listInfiniteKey);
expectTypeOf(cachedInfiniteFromKey).toEqualTypeOf<
  OperationInfiniteData<ListItemsData, ListItemsParams> | undefined
>();

const listInfiniteOpts = fullClient.items.listItems.infiniteQueryOptions(
  undefined,
  {
    initialPageParam: { query: { cursor: '0' } },
    getNextPageParam: (lastPage) =>
      lastPage.nextCursor
        ? { query: { cursor: lastPage.nextCursor } }
        : undefined,
  }
);
const cachedInfiniteFromOpts = queryClient.getQueryData(
  listInfiniteOpts.queryKey
);
expectTypeOf(cachedInfiniteFromOpts).toEqualTypeOf<
  OperationInfiniteData<ListItemsData, ListItemsParams> | undefined
>();

// ============================================================================
// 2. queryOptions overloads: defined initialData vs undefined vs skipToken
// ============================================================================

const regularQuery = useQuery(
  fullClient.items.getItem.queryOptions({ path: { id: '1' } })
);
expectTypeOf(regularQuery.data).toEqualTypeOf<GetItemData | undefined>();
expectTypeOf(
  regularQuery.error
).toEqualTypeOf<OperationError<GetItemError> | null>();

const definedQuery = useQuery(
  fullClient.items.getItem.queryOptions(
    { path: { id: '1' } },
    { initialData: { id: '1', name: 'Initial' } }
  )
);
expectTypeOf(definedQuery.data).toEqualTypeOf<GetItemData>();

const selectedQuery = useQuery(
  fullClient.items.getItem.queryOptions(
    { path: { id: '1' } },
    { select: (item) => item.name }
  )
);
expectTypeOf(selectedQuery.data).toEqualTypeOf<string | undefined>();

const definedSelectedQuery = useQuery(
  fullClient.items.getItem.queryOptions(
    { path: { id: '1' } },
    {
      initialData: { id: '1', name: 'Initial' },
      select: (item) => item.name.length,
    }
  )
);
expectTypeOf(definedSelectedQuery.data).toEqualTypeOf<number>();

const suspenseQuery = useSuspenseQuery(
  fullClient.items.getItem.queryOptions({ path: { id: '1' } })
);
expectTypeOf(suspenseQuery.data).toEqualTypeOf<GetItemData>();

const combinedQueries = useQueries({
  queries: [
    fullClient.items.getItem.queryOptions({ path: { id: '1' } }),
    fullClient.items.listItems.queryOptions(),
  ],
});
expectTypeOf(combinedQueries[0].data).toEqualTypeOf<GetItemData | undefined>();
expectTypeOf(combinedQueries[1].data).toEqualTypeOf<
  ListItemsData | undefined
>();

// skipToken accepted by useQuery, rejected by useSuspenseQuery
const skippedQueryOpts = fullClient.items.getItem.queryOptions(skipToken);
const skippedQuery = useQuery(skippedQueryOpts);
expectTypeOf(skippedQuery.data).toEqualTypeOf<GetItemData | undefined>();

// @ts-expect-error - skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(skippedQueryOpts);

const maybeId: string | undefined = undefined;
const conditionalQueryOpts = fullClient.items.getItem.queryOptions(
  maybeId ? { path: { id: maybeId } } : skipToken
);
const conditionalQuery = useQuery(conditionalQueryOpts);
expectTypeOf(conditionalQuery.data).toEqualTypeOf<GetItemData | undefined>();

// @ts-expect-error - conditional skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(conditionalQueryOpts);

// Mutually exclusive queryFn vs requestFn / baseUrl
// @ts-expect-error - queryFn and requestFn are mutually exclusive
fullClient.items.getItem.queryOptions(
  { path: { id: '1' } },
  {
    queryFn: async () => ({ id: '1', name: 'custom' }),
    requestFn,
  }
);

// @ts-expect-error - queryFn and baseUrl are mutually exclusive
fullClient.items.getItem.queryOptions(
  { path: { id: '1' } },
  {
    queryFn: async () => ({ id: '1', name: 'custom' }),
    baseUrl,
  }
);

// ============================================================================
// 3. infiniteQueryOptions overloads: defined initialData vs undefined vs skipToken
// ============================================================================

const regularInfinite = useInfiniteQuery(listInfiniteOpts);
expectTypeOf(regularInfinite.data).toEqualTypeOf<
  OperationInfiniteData<ListItemsData, ListItemsParams> | undefined
>();

const definedInfinite = useInfiniteQuery(
  fullClient.items.listItems.infiniteQueryOptions(undefined, {
    initialPageParam: { query: { cursor: '0' } },
    getNextPageParam: () => undefined,
    initialData: {
      pages: [{ items: [{ id: '1', name: 'Init' }] }],
      pageParams: [{ query: { cursor: '0' } }],
    },
  })
);
expectTypeOf(definedInfinite.data).toEqualTypeOf<
  OperationInfiniteData<ListItemsData, ListItemsParams>
>();

const suspenseInfinite = useSuspenseInfiniteQuery(listInfiniteOpts);
expectTypeOf(suspenseInfinite.data).toEqualTypeOf<
  OperationInfiniteData<ListItemsData, ListItemsParams>
>();

const skippedInfiniteOpts = fullClient.items.listItems.infiniteQueryOptions(
  skipToken,
  {
    initialPageParam: { query: { cursor: '0' } },
    getNextPageParam: () => undefined,
  }
);
const skippedInfinite = useInfiniteQuery(skippedInfiniteOpts);
expectTypeOf(skippedInfinite.data).toEqualTypeOf<
  OperationInfiniteData<ListItemsData, ListItemsParams> | undefined
>();

// @ts-expect-error - skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(skippedInfiniteOpts);

// ============================================================================
// 4. mutationOptions overloads: predefined parameters vs dynamic variables
// ============================================================================

const boundMutation = useMutation(
  fullClient.items.updateItem.mutationOptions({ path: { id: '1' } })
);
boundMutation.mutate({ name: 'New Name' });
expectTypeOf(boundMutation.data).toEqualTypeOf<UpdateItemData | undefined>();
expectTypeOf(
  boundMutation.error
).toEqualTypeOf<OperationError<UpdateItemError> | null>();

const dynamicMutation = useMutation(
  fullClient.items.updateItem.mutationOptions()
);
dynamicMutation.mutate({
  path: { id: '1' },
  body: { name: 'Dynamic Name' },
});
expectTypeOf(dynamicMutation.data).toEqualTypeOf<UpdateItemData | undefined>();

// @ts-expect-error - mutationFn and requestFn are mutually exclusive
fullClient.items.updateItem.mutationOptions(
  { path: { id: '1' } },
  {
    mutationFn: async (body: UpdateItemBody) => ({ id: '1', name: body.name }),
    requestFn,
  }
);

// @ts-expect-error - mutationFn and baseUrl are mutually exclusive
fullClient.items.updateItem.mutationOptions(
  { path: { id: '1' } },
  {
    mutationFn: async (body: UpdateItemBody) => ({ id: '1', name: body.name }),
    baseUrl,
  }
);

// ============================================================================
// 5. queryFilter and mutationFilter assignability to TanStack Query methods
// ============================================================================

void queryClient.invalidateQueries(fullClient.items.getItem.queryFilter());
void queryClient.invalidateQueries(
  fullClient.items.listItems.queryFilter({
    infinite: true,
    parameters: { query: { limit: 10 } },
  })
);
void queryClient.cancelQueries(
  fullClient.items.getItem.queryFilter({
    queryKey: itemKey,
    exact: true,
  })
);
queryClient.removeQueries(fullClient.items.getItem.queryFilter());
void queryClient.resetQueries(fullClient.items.getItem.queryFilter());
void queryClient.refetchQueries(fullClient.items.getItem.queryFilter());
queryClient.isFetching(fullClient.items.getItem.queryFilter());
useIsFetching(fullClient.items.getItem.queryFilter());

queryClient.isMutating(fullClient.items.updateItem.mutationFilter());
useIsMutating(
  fullClient.items.updateItem.mutationFilter({
    parameters: { path: { id: '1' } },
  })
);
useMutationState({
  filters: fullClient.items.updateItem.mutationFilter(),
});
queryClient
  .getMutationCache()
  .findAll(fullClient.items.updateItem.mutationFilter());

// Operation kind separation
// @ts-expect-error - query operations do not expose mutationOptions
fullClient.items.getItem.mutationOptions;
// @ts-expect-error - query operations do not expose mutationFilter
fullClient.items.getItem.mutationFilter;
// @ts-expect-error - mutation operations do not expose queryOptions
fullClient.items.updateItem.queryOptions;
// @ts-expect-error - mutation operations do not expose infiniteQueryOptions
fullClient.items.updateItem.infiniteQueryOptions;
// @ts-expect-error - mutation operations do not expose queryFilter
fullClient.items.updateItem.queryFilter;

// ============================================================================
// 6. Client-tier availability matrix (Section 7 of design-spec.md)
// ============================================================================

// qraftAPIClient — CreateAPIBasicClientOptions ({ requestFn, baseUrl })
const basicClient = qraftAPIClient(services, callbacks, {
  requestFn,
  baseUrl,
});
basicClient.items.getItem.queryOptions({ path: { id: '1' } });
basicClient.items.listItems.infiniteQueryOptions(undefined, {
  initialPageParam: { query: { cursor: '0' } },
  getNextPageParam: () => undefined,
});
basicClient.items.updateItem.mutationOptions({ path: { id: '1' } });
basicClient.items.getItem.queryFilter();
basicClient.items.updateItem.mutationFilter();

// qraftAPIClient — CreateAPIBasicQueryClientOptions ({ queryClient })
const basicQueryClient = qraftAPIClient(services, callbacks, { queryClient });
basicQueryClient.items.getItem.queryFilter();
basicQueryClient.items.updateItem.mutationFilter();
// @ts-expect-error - basic query client lacks requestFn/baseUrl for queryOptions
basicQueryClient.items.getItem.queryOptions;
// @ts-expect-error - basic query client lacks requestFn/baseUrl for infiniteQueryOptions
basicQueryClient.items.listItems.infiniteQueryOptions;
// @ts-expect-error - basic query client lacks requestFn/baseUrl for mutationOptions
basicQueryClient.items.updateItem.mutationOptions;

// qraftAPIClient — Utility client (no options)
const utilityClient = qraftAPIClient(services, callbacks);
utilityClient.items.getItem.queryFilter();
utilityClient.items.updateItem.mutationFilter();
// @ts-expect-error - utility client lacks requestFn/baseUrl for queryOptions
utilityClient.items.getItem.queryOptions;
// @ts-expect-error - utility client lacks requestFn/baseUrl for infiniteQueryOptions
utilityClient.items.listItems.infiniteQueryOptions;
// @ts-expect-error - utility client lacks requestFn/baseUrl for mutationOptions
utilityClient.items.updateItem.mutationOptions;

// qraftReactAPIClient — Full ({ requestFn, baseUrl, queryClient })
const fullReactClient = qraftReactAPIClient(services, callbacks, {
  requestFn,
  baseUrl,
  queryClient,
});
fullReactClient.items.getItem.queryOptions({ path: { id: '1' } });
fullReactClient.items.listItems.infiniteQueryOptions(undefined, {
  initialPageParam: { query: { cursor: '0' } },
  getNextPageParam: () => undefined,
});
fullReactClient.items.updateItem.mutationOptions({ path: { id: '1' } });
fullReactClient.items.getItem.queryFilter();
fullReactClient.items.updateItem.mutationFilter();

// qraftReactAPIClient — Basic ({ requestFn, baseUrl })
const basicReactClient = qraftReactAPIClient(services, callbacks, {
  requestFn,
  baseUrl,
});
basicReactClient.items.getItem.queryOptions({ path: { id: '1' } });
basicReactClient.items.listItems.infiniteQueryOptions(undefined, {
  initialPageParam: { query: { cursor: '0' } },
  getNextPageParam: () => undefined,
});
basicReactClient.items.updateItem.mutationOptions({ path: { id: '1' } });
basicReactClient.items.getItem.queryFilter();
basicReactClient.items.updateItem.mutationFilter();

// qraftReactAPIClient — BasicQuery ({ queryClient })
const basicQueryReactClient = qraftReactAPIClient(services, callbacks, {
  queryClient,
});
basicQueryReactClient.items.getItem.queryFilter();
basicQueryReactClient.items.updateItem.mutationFilter();
// @ts-expect-error - basic query react client lacks requestFn/baseUrl for queryOptions
basicQueryReactClient.items.getItem.queryOptions;
// @ts-expect-error - basic query react client lacks requestFn/baseUrl for infiniteQueryOptions
basicQueryReactClient.items.listItems.infiniteQueryOptions;
// @ts-expect-error - basic query react client lacks requestFn/baseUrl for mutationOptions
basicQueryReactClient.items.updateItem.mutationOptions;

// qraftReactAPIClient — Context (React Context hooks client)
const ReactClientContext = createContext<
  CreateAPIQueryClientOptions | undefined
>(undefined);
const contextReactClient = qraftReactAPIClient(
  services,
  callbacks,
  ReactClientContext
);
contextReactClient.items.getItem.queryFilter();
contextReactClient.items.updateItem.mutationFilter();
// @ts-expect-error - context hooks client cannot expose non-hook queryOptions
contextReactClient.items.getItem.queryOptions;
// @ts-expect-error - context hooks client cannot expose non-hook infiniteQueryOptions
contextReactClient.items.listItems.infiniteQueryOptions;
// @ts-expect-error - context hooks client cannot expose non-hook mutationOptions
contextReactClient.items.updateItem.mutationOptions;

// qraftReactAPIClient — Utility client (no options)
const utilityReactClient = qraftReactAPIClient(services, callbacks);
utilityReactClient.items.getItem.queryFilter();
utilityReactClient.items.updateItem.mutationFilter();
// @ts-expect-error - utility react client lacks requestFn/baseUrl for queryOptions
utilityReactClient.items.getItem.queryOptions;
// @ts-expect-error - utility react client lacks requestFn/baseUrl for infiniteQueryOptions
utilityReactClient.items.listItems.infiniteQueryOptions;
// @ts-expect-error - utility react client lacks requestFn/baseUrl for mutationOptions
utilityReactClient.items.updateItem.mutationOptions;
