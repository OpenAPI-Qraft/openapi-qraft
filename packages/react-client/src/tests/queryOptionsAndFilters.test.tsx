import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import type {
  OperationSchema,
  QraftServiceOperationsToken,
  RequestFnInfo,
  RequestFnResponse,
  ServiceOperationMutation,
  ServiceOperationQuery,
} from '@openapi-qraft/tanstack-query-react-types';
import type { ReactNode } from 'react';
import { qraftAPIClient, qraftReactAPIClient } from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import {
  infiniteQueryOptions,
  mutationFilter,
  mutationOptions,
  queryFilter,
  queryOptions,
} from '@openapi-qraft/react/callbacks/index';
import {
  QueryClient,
  QueryClientProvider,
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
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import React, { createContext, Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';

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
  baseUrl?: string;
  expanded?: boolean;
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
  baseUrl?: string;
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
  baseUrl?: string;
};
type UpdateItemError = {
  message: string;
};

const testServices = {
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

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createMockRequestFn() {
  return vi.fn(
    async (
      schema: OperationSchema,
      requestInfo: RequestFnInfo
    ): Promise<RequestFnResponse<any, any>> => {
      const params = (requestInfo.parameters ?? {}) as {
        path?: { id?: string };
        query?: { cursor?: string; limit?: number; expand?: boolean };
      };

      if (schema.url === '/items/{id}' && schema.method === 'get') {
        return {
          data: {
            id: params.path?.id ?? 'unknown',
            name: `Item ${params.path?.id ?? 'unknown'}`,
            baseUrl: requestInfo.baseUrl,
            expanded: params.query?.expand,
          },
          response: new Response(null, { status: 200 }),
        };
      }

      if (schema.url === '/items' && schema.method === 'get') {
        const cursor = params.query?.cursor ?? '0';
        const pageIndex = Number(cursor);
        const limit = params.query?.limit ?? 2;
        const items = Array.from({ length: limit }, (_, idx) => {
          const itemId = String(pageIndex * limit + idx + 1);
          return { id: itemId, name: `Item ${itemId}` };
        });

        return {
          data: {
            items,
            nextCursor: pageIndex < 2 ? String(pageIndex + 1) : undefined,
            baseUrl: requestInfo.baseUrl,
          },
          response: new Response(null, { status: 200 }),
        };
      }

      if (schema.url === '/items/{id}' && schema.method === 'patch') {
        const body = requestInfo.body as UpdateItemBody;
        return {
          data: {
            id: params.path?.id ?? 'unknown',
            name: body.name,
            baseUrl: requestInfo.baseUrl,
          },
          response: new Response(null, { status: 200 }),
        };
      }

      throw new Error(`Unhandled schema: ${schema.method} ${schema.url}`);
    }
  );
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function TestWrapper({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

const DEFAULT_BASE_URL = 'https://api.example.com';

function createTestClient(
  mockRequestFn = createMockRequestFn(),
  queryClient = createQueryClient()
) {
  const api = qraftAPIClient(testServices, allCallbacks, {
    requestFn: mockRequestFn,
    baseUrl: DEFAULT_BASE_URL,
    queryClient,
  });

  return { api, mockRequestFn, queryClient };
}

function ItemView({
  api,
  id,
}: {
  api: ReturnType<typeof createTestClient>['api'];
  id: string;
}) {
  const { data, isPending } = useQuery(
    api.items.getItem.queryOptions({ path: { id } })
  );

  if (isPending) {
    return <div>Loading...</div>;
  }

  return <div data-testid="item-name">{data?.name}</div>;
}

function SuspenseItemView({
  api,
  id,
}: {
  api: ReturnType<typeof createTestClient>['api'];
  id: string;
}) {
  const { data } = useSuspenseQuery(
    api.items.getItem.queryOptions({ path: { id } })
  );

  return <div data-testid="suspense-item-name">{data.name}</div>;
}

function SuspenseInfiniteItemsView({
  api,
}: {
  api: ReturnType<typeof createTestClient>['api'];
}) {
  const { data, fetchNextPage, hasNextPage } = useSuspenseInfiniteQuery(
    api.items.listItems.infiniteQueryOptions(
      { query: { limit: 2 } },
      {
        initialPageParam: { query: { cursor: '0' } },
        getNextPageParam: (lastPage) =>
          lastPage.nextCursor
            ? { query: { cursor: lastPage.nextCursor } }
            : undefined,
      }
    )
  );

  return (
    <div>
      <div data-testid="infinite-items">
        {data.pages
          .flatMap((page) => page.items)
          .map((item) => item.name)
          .join(',')}
      </div>
      {hasNextPage ? (
        <button type="button" onClick={() => void fetchNextPage()}>
          Load more
        </button>
      ) : null}
    </div>
  );
}

describe('queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, mutationFilter', () => {
  describe('queryOptions with React Query hooks', () => {
    it('fetches data via useQuery and caches under getQueryKey', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useQuery(
            api.items.getItem.queryOptions({
              path: { id: '42' },
              query: { expand: true },
            })
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data).toEqual({
        id: '42',
        name: 'Item 42',
        baseUrl: DEFAULT_BASE_URL,
        expanded: true,
      });

      const key = api.items.getItem.getQueryKey({
        path: { id: '42' },
        query: { expand: true },
      });
      expect(queryClient.getQueryData(key)).toEqual(result.current.data);
    });

    it('renders cleanly inside a React component (React Compiler compatible)', async () => {
      const { api, queryClient } = createTestClient();

      render(
        <TestWrapper queryClient={queryClient}>
          <ItemView api={api} id="7" />
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('item-name').textContent).toBe('Item 7');
      });
    });

    it('supports select and initialData options', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useQuery(
            api.items.getItem.queryOptions(
              { path: { id: '5' } },
              {
                initialData: { id: '5', name: 'Initial 5' },
                select: (item) => item.name.toUpperCase(),
              }
            )
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(result.current.data).toBe('INITIAL 5');

      await waitFor(() => {
        expect(result.current.data).toBe('ITEM 5');
      });
    });

    it('supports skipToken without executing requestFn', () => {
      const { api, mockRequestFn, queryClient } = createTestClient();

      const opts = api.items.getItem.queryOptions(skipToken);
      expect(opts.queryFn).toBe(skipToken);

      const { result } = renderHook(() => useQuery(opts), {
        wrapper: ({ children }) => (
          <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
        ),
      });

      expect(result.current.fetchStatus).toBe('idle');
      expect(result.current.status).toBe('pending');
      expect(mockRequestFn).not.toHaveBeenCalled();
    });

    it('accepts queryKey as the first argument', async () => {
      const { api, queryClient } = createTestClient();
      const queryKey = api.items.getItem.getQueryKey({ path: { id: '99' } });

      const { result } = renderHook(
        () => useQuery(api.items.getItem.queryOptions(queryKey)),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data?.id).toBe('99');
      expect(queryClient.getQueryData(queryKey)).toEqual(result.current.data);
    });

    it('works with useSuspenseQuery', async () => {
      const { api, queryClient } = createTestClient();

      render(
        <TestWrapper queryClient={queryClient}>
          <Suspense fallback={<div>Suspending...</div>}>
            <SuspenseItemView api={api} id="101" />
          </Suspense>
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('suspense-item-name').textContent).toBe(
          'Item 101'
        );
      });
    });

    it('works with useQueries across heterogeneous operations', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useQueries({
            queries: [
              api.items.getItem.queryOptions({ path: { id: '1' } }),
              api.items.listItems.queryOptions(),
            ],
          }),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(result.current[0].isSuccess).toBe(true);
        expect(result.current[1].isSuccess).toBe(true);
      });

      expect(result.current[0].data?.name).toBe('Item 1');
      expect(result.current[1].data?.items).toHaveLength(2);
    });
  });

  describe('infiniteQueryOptions with React Query hooks', () => {
    it('fetches initial page and next page via useInfiniteQuery', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useInfiniteQuery(
            api.items.listItems.infiniteQueryOptions(
              { query: { limit: 2 } },
              {
                initialPageParam: { query: { cursor: '0' } },
                getNextPageParam: (lastPage) =>
                  lastPage.nextCursor
                    ? { query: { cursor: lastPage.nextCursor } }
                    : undefined,
              }
            )
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data?.pages).toHaveLength(1);
      expect(result.current.data?.pages[0].items.map((i) => i.id)).toEqual([
        '1',
        '2',
      ]);

      await act(async () => {
        await result.current.fetchNextPage();
      });

      await waitFor(() => {
        expect(result.current.data?.pages).toHaveLength(2);
      });
      expect(result.current.data?.pages[1].items.map((i) => i.id)).toEqual([
        '3',
        '4',
      ]);

      const infiniteKey = api.items.listItems.getInfiniteQueryKey({
        query: { limit: 2 },
      });
      expect(queryClient.getQueryData(infiniteKey)).toEqual(
        result.current.data
      );
    });

    it('works with useSuspenseInfiniteQuery', async () => {
      const { api, queryClient } = createTestClient();

      render(
        <TestWrapper queryClient={queryClient}>
          <Suspense fallback={<div>Suspending list...</div>}>
            <SuspenseInfiniteItemsView api={api} />
          </Suspense>
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('infinite-items').textContent).toBe(
          'Item 1,Item 2'
        );
      });

      fireEvent.click(screen.getByText('Load more'));

      await waitFor(() => {
        expect(screen.getByTestId('infinite-items').textContent).toBe(
          'Item 1,Item 2,Item 3,Item 4'
        );
      });
    });

    it('supports skipToken and getInfiniteQueryKey as first argument', async () => {
      const { api, mockRequestFn, queryClient } = createTestClient();

      const skipped = api.items.listItems.infiniteQueryOptions(skipToken, {
        initialPageParam: { query: { cursor: '0' } },
        getNextPageParam: () => undefined,
      });
      expect(skipped.queryFn).toBe(skipToken);

      const { result: skippedResult } = renderHook(
        () => useInfiniteQuery(skipped),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(skippedResult.current.fetchStatus).toBe('idle');
      expect(mockRequestFn).not.toHaveBeenCalled();

      const infiniteKey = api.items.listItems.getInfiniteQueryKey({
        query: { limit: 1 },
      });
      const { result: keyedResult } = renderHook(
        () =>
          useInfiniteQuery(
            api.items.listItems.infiniteQueryOptions(infiniteKey, {
              initialPageParam: { query: { cursor: '0' } },
              getNextPageParam: () => undefined,
            })
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(keyedResult.current.isSuccess).toBe(true);
      });

      expect(keyedResult.current.data?.pages[0].items).toEqual([
        { id: '1', name: 'Item 1' },
      ]);
    });
  });

  describe('mutationOptions with useMutation', () => {
    it('executes mutation with predefined parameters', async () => {
      const { api, queryClient } = createTestClient();
      const onSuccess = vi.fn();

      const { result } = renderHook(
        () =>
          useMutation(
            api.items.updateItem.mutationOptions(
              { path: { id: '42' } },
              { onSuccess }
            )
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      const updated = await act(async () =>
        result.current.mutateAsync({ name: 'Renamed 42' })
      );

      expect(updated).toEqual({
        id: '42',
        name: 'Renamed 42',
        baseUrl: DEFAULT_BASE_URL,
      });
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    it('executes mutation with dynamic parameters and body', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () => useMutation(api.items.updateItem.mutationOptions()),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      const updated = await act(async () =>
        result.current.mutateAsync({
          path: { id: '77' },
          body: { name: 'Dynamic 77' },
        })
      );

      expect(updated).toEqual({
        id: '77',
        name: 'Dynamic 77',
        baseUrl: DEFAULT_BASE_URL,
      });
    });

    it('throws when both parameters and options.mutationKey are provided', () => {
      const { api } = createTestClient();

      expect(() =>
        api.items.updateItem.mutationOptions(
          { path: { id: '1' } },
          {
            mutationKey: api.items.updateItem.getMutationKey({
              path: { id: '1' },
            }),
          }
        )
      ).toThrow(
        /parameters and 'options\.mutationKey' cannot be used together/
      );
    });
  });

  describe('QueryClient imperative methods', () => {
    it('works with fetchQuery, prefetchQuery, ensureQueryData, and query', async () => {
      const { api, mockRequestFn, queryClient } = createTestClient();

      const fetched = await queryClient.fetchQuery(
        api.items.getItem.queryOptions({ path: { id: '1' } })
      );
      expect(fetched).toEqual({
        id: '1',
        name: 'Item 1',
        baseUrl: DEFAULT_BASE_URL,
        expanded: undefined,
      });

      await queryClient.prefetchQuery(
        api.items.getItem.queryOptions({ path: { id: '2' } })
      );
      expect(
        queryClient.getQueryData(
          api.items.getItem.getQueryKey({ path: { id: '2' } })
        )
      ).toEqual({
        id: '2',
        name: 'Item 2',
        baseUrl: DEFAULT_BASE_URL,
        expanded: undefined,
      });

      const callCountBeforeEnsure = mockRequestFn.mock.calls.length;
      const ensuredCached = await queryClient.ensureQueryData(
        api.items.getItem.queryOptions({ path: { id: '2' } })
      );
      expect(ensuredCached.id).toBe('2');
      expect(mockRequestFn).toHaveBeenCalledTimes(callCountBeforeEnsure);

      const queried = await queryClient.query(
        api.items.getItem.queryOptions({ path: { id: '3' } })
      );
      expect(queried.id).toBe('3');
    });

    it('works with infiniteQuery, fetchInfiniteQuery, prefetchInfiniteQuery, and ensureInfiniteQueryData', async () => {
      const { api, queryClient } = createTestClient();
      const createOpts = (limit: number) =>
        api.items.listItems.infiniteQueryOptions(
          { query: { limit } },
          {
            initialPageParam: { query: { cursor: '0' } },
            getNextPageParam: (lastPage) =>
              lastPage.nextCursor
                ? { query: { cursor: lastPage.nextCursor } }
                : undefined,
          }
        );

      const infiniteResult = await queryClient.infiniteQuery(createOpts(2));
      expect(infiniteResult.pages[0].items).toHaveLength(2);

      const fetchedInfinite = await queryClient.fetchInfiniteQuery(
        createOpts(3)
      );
      expect(fetchedInfinite.pages[0].items).toHaveLength(3);

      await queryClient.prefetchInfiniteQuery(createOpts(1));
      const ensuredInfinite = await queryClient.ensureInfiniteQueryData(
        createOpts(1)
      );
      expect(ensuredInfinite.pages[0].items).toHaveLength(1);
    });
  });

  describe('requestFn, baseUrl, queryFn, and mutationFn overrides', () => {
    it('applies requestFn and baseUrl overrides without leaking them into returned queryOptions', async () => {
      const { api, mockRequestFn, queryClient } = createTestClient();
      const customRequestFn = vi.fn(
        async (
          _schema: OperationSchema,
          requestInfo: RequestFnInfo
        ): Promise<RequestFnResponse<GetItemData, GetItemError>> => ({
          data: {
            id: 'override-id',
            name: 'Overridden',
            baseUrl: requestInfo.baseUrl,
          },
          response: new Response(null, { status: 200 }),
        })
      );

      const opts = api.items.getItem.queryOptions(
        { path: { id: '1' } },
        {
          requestFn: customRequestFn,
          baseUrl: 'https://override.example.com',
        }
      );

      expect('requestFn' in opts).toBe(false);
      expect('baseUrl' in opts).toBe(false);

      const data = await queryClient.fetchQuery(opts);
      expect(data).toEqual({
        id: 'override-id',
        name: 'Overridden',
        baseUrl: 'https://override.example.com',
      });
      expect(customRequestFn).toHaveBeenCalledTimes(1);
      expect(mockRequestFn).not.toHaveBeenCalled();
    });

    it('supports custom queryFn and rejects simultaneous queryFn + requestFn', async () => {
      const { api, mockRequestFn, queryClient } = createTestClient();
      const customQueryFn = vi.fn(async () => ({
        id: 'custom',
        name: 'From custom queryFn',
      }));

      const data = await queryClient.fetchQuery(
        api.items.getItem.queryOptions(
          { path: { id: '1' } },
          { queryFn: customQueryFn }
        )
      );

      expect(data).toEqual({ id: 'custom', name: 'From custom queryFn' });
      expect(customQueryFn).toHaveBeenCalledTimes(1);
      expect(mockRequestFn).not.toHaveBeenCalled();

      expect(() =>
        api.items.getItem.queryOptions({ path: { id: '1' } }, {
          queryFn: customQueryFn,
          requestFn: mockRequestFn,
        } as never)
      ).toThrow(/mutually exclusive/);
    });

    it('applies requestFn and baseUrl overrides in mutationOptions without leaking them', async () => {
      const { api, mockRequestFn, queryClient } = createTestClient();
      const customRequestFn = vi.fn(
        async (
          _schema: OperationSchema,
          requestInfo: RequestFnInfo
        ): Promise<RequestFnResponse<UpdateItemData, UpdateItemError>> => ({
          data: {
            id: 'override-mut',
            name: (requestInfo.body as UpdateItemBody).name,
            baseUrl: requestInfo.baseUrl,
          },
          response: new Response(null, { status: 200 }),
        })
      );

      const opts = api.items.updateItem.mutationOptions(
        { path: { id: '5' } },
        {
          requestFn: customRequestFn,
          baseUrl: 'https://mut-override.example.com',
        }
      );

      expect('requestFn' in opts).toBe(false);
      expect('baseUrl' in opts).toBe(false);

      const { result } = renderHook(() => useMutation(opts), {
        wrapper: ({ children }) => (
          <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
        ),
      });

      const data = await act(async () =>
        result.current.mutateAsync({ name: 'Custom Mutated' })
      );
      expect(data).toEqual({
        id: 'override-mut',
        name: 'Custom Mutated',
        baseUrl: 'https://mut-override.example.com',
      });
      expect(customRequestFn).toHaveBeenCalledTimes(1);
      expect(mockRequestFn).not.toHaveBeenCalled();
    });

    it('supports custom mutationFn and rejects simultaneous mutationFn + requestFn', async () => {
      const { api, mockRequestFn, queryClient } = createTestClient();
      const customMutationFn = vi.fn(async (body: UpdateItemBody) => ({
        id: 'custom-mut',
        name: body.name,
      }));

      const { result } = renderHook(
        () =>
          useMutation(
            api.items.updateItem.mutationOptions(
              { path: { id: '1' } },
              { mutationFn: customMutationFn }
            )
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      const data = await act(async () =>
        result.current.mutateAsync({ name: 'Custom Fn' })
      );
      expect(data).toEqual({ id: 'custom-mut', name: 'Custom Fn' });
      expect(mockRequestFn).not.toHaveBeenCalled();

      expect(() =>
        api.items.updateItem.mutationOptions({ path: { id: '1' } }, {
          mutationFn: customMutationFn,
          requestFn: mockRequestFn,
        } as never)
      ).toThrow(/mutually exclusive/);
    });
  });

  describe('queryFilter and mutationFilter integration', () => {
    it('invalidates regular and infinite queries via queryClient.invalidateQueries(api.op.queryFilter(...))', async () => {
      const { api, queryClient } = createTestClient();

      await queryClient.fetchQuery(
        api.items.listItems.queryOptions({ query: { limit: 2 } })
      );
      await queryClient.fetchInfiniteQuery(
        api.items.listItems.infiniteQueryOptions(
          { query: { limit: 2 } },
          {
            initialPageParam: { query: { cursor: '0' } },
            getNextPageParam: () => undefined,
          }
        )
      );
      await queryClient.fetchQuery(
        api.items.getItem.queryOptions({ path: { id: '1' } })
      );

      const regularKey = api.items.listItems.getQueryKey({
        query: { limit: 2 },
      });
      const infiniteKey = api.items.listItems.getInfiniteQueryKey({
        query: { limit: 2 },
      });
      const otherKey = api.items.getItem.getQueryKey({ path: { id: '1' } });

      // Only invalidate infinite listItems queries first
      await queryClient.invalidateQueries(
        api.items.listItems.queryFilter({ infinite: true })
      );

      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);

      // Re-fetch infinite so both are fresh again, then invalidate ALL listItems queries
      await queryClient.fetchInfiniteQuery(
        api.items.listItems.infiniteQueryOptions(
          { query: { limit: 2 } },
          {
            initialPageParam: { query: { cursor: '0' } },
            getNextPageParam: () => undefined,
          }
        )
      );
      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(false);

      await queryClient.invalidateQueries(api.items.listItems.queryFilter());

      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);
    });

    it('tracks in-flight queries via useIsFetching(api.op.queryFilter(...))', async () => {
      const deferred = createDeferred<RequestFnResponse<GetItemData, never>>();
      const mockRequestFn = vi.fn(() => deferred.promise);
      const { api, queryClient } = createTestClient(mockRequestFn);

      const { result } = renderHook(
        () => ({
          query: useQuery(
            api.items.getItem.queryOptions({ path: { id: '10' } })
          ),
          matchingCount: useIsFetching(
            api.items.getItem.queryFilter({
              parameters: { path: { id: '10' } },
              exact: true,
            })
          ),
          otherCount: useIsFetching(
            api.items.getItem.queryFilter({
              parameters: { path: { id: '999' } },
              exact: true,
            })
          ),
        }),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(result.current.matchingCount).toBe(1);
        expect(result.current.otherCount).toBe(0);
      });

      await act(async () => {
        deferred.resolve({
          data: { id: '10', name: 'Item 10' },
          response: new Response(null, { status: 200 }),
        });
      });

      await waitFor(() => {
        expect(result.current.matchingCount).toBe(0);
        expect(result.current.query.data?.name).toBe('Item 10');
      });
    });

    it('tracks mutations via useIsMutating and useMutationState with api.op.mutationFilter(...)', async () => {
      const deferred =
        createDeferred<RequestFnResponse<UpdateItemData, never>>();
      const mockRequestFn = vi.fn(() => deferred.promise);
      const { api, queryClient } = createTestClient(mockRequestFn);

      const { result } = renderHook(
        () => ({
          mutation: useMutation(
            api.items.updateItem.mutationOptions({ path: { id: '42' } })
          ),
          matchingMutating: useIsMutating(
            api.items.updateItem.mutationFilter({
              parameters: { path: { id: '42' } },
            })
          ),
          otherMutating: useIsMutating(
            api.items.updateItem.mutationFilter({
              parameters: { path: { id: '99' } },
            })
          ),
          states: useMutationState({
            filters: api.items.updateItem.mutationFilter({
              parameters: { path: { id: '42' } },
            }),
            select: (mutation) => ({
              status: mutation.state.status,
              variables: mutation.state.variables,
            }),
          }),
        }),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(result.current.matchingMutating).toBe(0);
      expect(result.current.states).toEqual([]);

      act(() => {
        result.current.mutation.mutate({ name: 'In-flight name' });
      });

      await waitFor(() => {
        expect(result.current.matchingMutating).toBe(1);
        expect(result.current.otherMutating).toBe(0);
        expect(result.current.states).toEqual([
          { status: 'pending', variables: { name: 'In-flight name' } },
        ]);
      });

      await act(async () => {
        deferred.resolve({
          data: { id: '42', name: 'In-flight name' },
          response: new Response(null, { status: 200 }),
        });
      });

      await waitFor(() => {
        expect(result.current.matchingMutating).toBe(0);
        expect(result.current.states).toEqual([
          { status: 'success', variables: { name: 'In-flight name' } },
        ]);
      });
    });
  });

  describe('client-tier availability at runtime', () => {
    it('supports all 5 callbacks on CreateAPIBasicClientOptions (without queryClient)', async () => {
      const mockRequestFn = createMockRequestFn();
      const queryClient = createQueryClient();

      const basicApi = qraftAPIClient(testServices, allCallbacks, {
        requestFn: mockRequestFn,
        baseUrl: DEFAULT_BASE_URL,
      });

      const item = await queryClient.fetchQuery(
        basicApi.items.getItem.queryOptions({ path: { id: '5' } })
      );
      expect(item.name).toBe('Item 5');

      const pages = await queryClient.fetchInfiniteQuery(
        basicApi.items.listItems.infiniteQueryOptions(
          { query: { limit: 1 } },
          {
            initialPageParam: { query: { cursor: '0' } },
            getNextPageParam: () => undefined,
          }
        )
      );
      expect(pages.pages[0].items).toHaveLength(1);

      const mutOpts = basicApi.items.updateItem.mutationOptions({
        path: { id: '5' },
      });
      expect(mutOpts.mutationKey).toEqual([
        testServices.items.updateItem.schema,
        { path: { id: '5' } },
      ]);
      expect(typeof mutOpts.mutationFn).toBe('function');

      expect(basicApi.items.getItem.queryFilter()).toEqual({
        queryKey: [testServices.items.getItem.schema, {}],
      });
      expect(basicApi.items.updateItem.mutationFilter()).toEqual({
        exact: false,
        mutationKey: [testServices.items.updateItem.schema, {}],
      });
    });

    it('supports queryFilter and mutationFilter on utility client (no options) and basic query client', () => {
      const utilityApi = qraftAPIClient(testServices, {
        queryFilter,
        mutationFilter,
      });

      expect(
        utilityApi.items.getItem.queryFilter({
          parameters: { path: { id: '1' } },
        })
      ).toEqual({
        queryKey: [
          { ...testServices.items.getItem.schema, infinite: false },
          { path: { id: '1' } },
        ],
      });
      expect(
        utilityApi.items.updateItem.mutationFilter({
          parameters: { path: { id: '1' } },
        })
      ).toEqual({
        mutationKey: [
          testServices.items.updateItem.schema,
          { path: { id: '1' } },
        ],
      });

      const basicQueryApi = qraftAPIClient(testServices, allCallbacks, {
        queryClient: createQueryClient(),
      });
      expect(basicQueryApi.items.getItem.queryFilter()).toEqual({
        queryKey: [testServices.items.getItem.schema, {}],
      });
      expect(basicQueryApi.items.updateItem.mutationFilter()).toEqual({
        exact: false,
        mutationKey: [testServices.items.updateItem.schema, {}],
      });
    });

    it('supports options on qraftReactAPIClient basic/full tiers and filters on Context/utility tiers without wrapping filters in useContext', async () => {
      const mockRequestFn = createMockRequestFn();
      const queryClient = createQueryClient();

      // Basic React client (requestFn + baseUrl, no queryClient)
      const basicReactApi = qraftReactAPIClient(
        testServices,
        {
          queryOptions,
          infiniteQueryOptions,
          mutationOptions,
          queryFilter,
          mutationFilter,
        },
        {
          requestFn: mockRequestFn,
          baseUrl: DEFAULT_BASE_URL,
        }
      );

      const data = await queryClient.fetchQuery(
        basicReactApi.items.getItem.queryOptions({ path: { id: '8' } })
      );
      expect(data.name).toBe('Item 8');
      expect(basicReactApi.items.getItem.queryFilter()).toEqual({
        queryKey: [testServices.items.getItem.schema, {}],
      });
      expect(basicReactApi.items.updateItem.mutationFilter()).toEqual({
        exact: false,
        mutationKey: [testServices.items.updateItem.schema, {}],
      });

      // Context React client: filters are pure and work outside React render without Context
      const TestContext = createContext<
        CreateAPIQueryClientOptions | undefined
      >(undefined);
      const contextReactApi = qraftReactAPIClient(
        testServices,
        allCallbacks,
        TestContext
      );

      expect(contextReactApi.items.getItem.queryFilter()).toEqual({
        queryKey: [testServices.items.getItem.schema, {}],
      });
      expect(contextReactApi.items.updateItem.mutationFilter()).toEqual({
        exact: false,
        mutationKey: [testServices.items.updateItem.schema, {}],
      });

      // Utility React client (no options)
      const utilityReactApi = qraftReactAPIClient(testServices, allCallbacks);
      expect(utilityReactApi.items.getItem.queryFilter()).toEqual({
        queryKey: [testServices.items.getItem.schema, {}],
      });
      expect(utilityReactApi.items.updateItem.mutationFilter()).toEqual({
        exact: false,
        mutationKey: [testServices.items.updateItem.schema, {}],
      });
    });
  });
});
