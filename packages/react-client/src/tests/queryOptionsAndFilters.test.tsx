import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import type {
  OperationSchema,
  RequestFnInfo,
  RequestFnResponse,
} from '@openapi-qraft/tanstack-query-react-types';
import type { ReactNode } from 'react';
import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import {
  infiniteQueryFilter,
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
import { createAPIClient, services } from './fixtures/api/index.js';
import { createAllCallbacksReactAPIClient } from './fixtures/files-api/index.js';
import { createAPIClient as createQueryableWriteAPIClient } from './fixtures/queryable-write-operations-api/index.js';
import { filesFindAllResponsePayloadFixtures } from './msw/handlers.js';

const DEFAULT_BASE_URL = 'https://api.sandbox.monite.com/v1';

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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

function createTestClient(
  customRequestFn: CreateAPIQueryClientOptions['requestFn'] = requestFn,
  queryClient = createQueryClient()
) {
  const api = createAPIClient({
    requestFn: customRequestFn,
    baseUrl: DEFAULT_BASE_URL,
    queryClient,
  });

  return { api, queryClient };
}

function ApprovalPolicyView({
  api,
  policyId,
}: {
  api: ReturnType<typeof createTestClient>['api'];
  policyId: string;
}) {
  const { data, isPending } = useQuery(
    api.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    })
  );

  if (isPending) {
    return <div>Loading...</div>;
  }

  return (
    <div aria-label="policy-id">{data?.path?.approval_policy_id ?? ''}</div>
  );
}

function SuspenseApprovalPolicyView({
  api,
  policyId,
}: {
  api: ReturnType<typeof createTestClient>['api'];
  policyId: string;
}) {
  const { data } = useSuspenseQuery(
    api.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    })
  );

  return (
    <div aria-label="suspense-policy-id">
      {data.path?.approval_policy_id ?? ''}
    </div>
  );
}

function SuspenseInfiniteFilesView({
  api,
}: {
  api: ReturnType<typeof createTestClient>['api'];
}) {
  const { data, fetchNextPage, hasNextPage } = useSuspenseInfiniteQuery(
    api.files.getFiles.infiniteQueryOptions(
      {
        query: { id__in: ['1', '2'] },
        header: DEFAULT_HEADER,
      },
      {
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: (lastPage) => {
          const currentPage = Number(lastPage.query?.page ?? '1');
          return currentPage < 2
            ? { query: { page: String(currentPage + 1) } }
            : undefined;
        },
      }
    )
  );

  return (
    <div>
      <div aria-label="infinite-pages">
        {data.pages.map((page) => page.query?.page ?? '').join(',')}
      </div>
      {hasNextPage ? (
        <button type="button" onClick={() => void fetchNextPage()}>
          Load more
        </button>
      ) : null}
    </div>
  );
}

describe('queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, mutationFilter', () => {
  describe('queryOptions with React Query hooks', () => {
    it('fetches data via useQuery and caches under getQueryKey', async () => {
      const { api, queryClient } = createTestClient();

      const params = {
        path: { approval_policy_id: 'policy-42' },
        header: DEFAULT_HEADER,
        query: { items_order: ['asc'] as const },
      };

      const { result } = renderHook(
        () =>
          useQuery(
            api.approvalPolicies.getApprovalPoliciesId.queryOptions(params)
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
        path: { approval_policy_id: 'policy-42' },
        header: { 'x-monite-version': '2023-06-04' },
        query: { items_order: 'asc' },
      });

      const key =
        api.approvalPolicies.getApprovalPoliciesId.getQueryKey(params);
      expect(queryClient.getQueryData(key)).toEqual(result.current.data);
    });

    it('renders cleanly inside a React component (React Compiler compatible)', async () => {
      const { api, queryClient } = createTestClient();

      render(
        <TestWrapper queryClient={queryClient}>
          <ApprovalPolicyView api={api} policyId="policy-7" />
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByLabelText('policy-id').textContent).toBe('policy-7');
      });
    });

    it('supports all-optional parameters without passing arguments', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () => useQuery(api.files.findAll.queryOptions()),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });

      expect(result.current.data).toEqual(filesFindAllResponsePayloadFixtures);
      expect(queryClient.getQueryData(api.files.findAll.getQueryKey())).toEqual(
        filesFindAllResponsePayloadFixtures
      );
    });

    it('supports select and initialData options', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useQuery(
            api.approvalPolicies.getApprovalPoliciesId.queryOptions(
              {
                path: { approval_policy_id: 'policy-5' },
                header: DEFAULT_HEADER,
              },
              {
                initialData: {
                  path: { approval_policy_id: 'initial-policy-5' },
                },
                select: (policy) =>
                  (policy.path?.approval_policy_id ?? '').toUpperCase(),
              }
            )
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(result.current.data).toBe('INITIAL-POLICY-5');

      await waitFor(() => {
        expect(result.current.data).toBe('POLICY-5');
      });
    });

    it('supports skipToken and conditional options.queryFn without executing requestFn while skipped', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);

      const params = {
        path: { approval_policy_id: 'policy-skip' },
        header: DEFAULT_HEADER,
      };
      const opts = api.approvalPolicies.getApprovalPoliciesId.queryOptions(
        params,
        { queryFn: skipToken }
      );
      expect(opts.queryFn).toBe(skipToken);
      expect(opts.queryKey).toEqual(
        api.approvalPolicies.getApprovalPoliciesId.getQueryKey(params)
      );

      const { result } = renderHook(() => useQuery(opts), {
        wrapper: ({ children }) => (
          <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
        ),
      });

      expect(result.current.fetchStatus).toBe('idle');
      expect(result.current.status).toBe('pending');
      expect(spyRequestFn).not.toHaveBeenCalled();

      const conditionalParams = {
        path: { approval_policy_id: 'policy-conditional' },
        header: DEFAULT_HEADER,
      };
      const { result: conditionalResult, rerender } = renderHook(
        ({ enabled }: { enabled: boolean }) =>
          useQuery(
            api.approvalPolicies.getApprovalPoliciesId.queryOptions(
              conditionalParams,
              {
                queryFn: enabled ? undefined : skipToken,
              }
            )
          ),
        {
          initialProps: { enabled: false },
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(conditionalResult.current.fetchStatus).toBe('idle');
      expect(conditionalResult.current.status).toBe('pending');
      expect(spyRequestFn).not.toHaveBeenCalled();

      rerender({ enabled: true });

      await waitFor(() => {
        expect(conditionalResult.current.isSuccess).toBe(true);
      });

      expect(conditionalResult.current.data?.path?.approval_policy_id).toBe(
        'policy-conditional'
      );
      expect(spyRequestFn).toHaveBeenCalledTimes(1);
    });

    it('accepts queryKey as the first argument', async () => {
      const { api, queryClient } = createTestClient();
      const queryKey = api.approvalPolicies.getApprovalPoliciesId.getQueryKey({
        path: { approval_policy_id: 'policy-99' },
        header: DEFAULT_HEADER,
      });

      const { result } = renderHook(
        () =>
          useQuery(
            api.approvalPolicies.getApprovalPoliciesId.queryOptions(queryKey)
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

      expect(result.current.data?.path?.approval_policy_id).toBe('policy-99');
      expect(queryClient.getQueryData(queryKey)).toEqual(result.current.data);
    });

    it('works with useSuspenseQuery', async () => {
      const { api, queryClient } = createTestClient();

      render(
        <TestWrapper queryClient={queryClient}>
          <Suspense fallback={<div>Suspending...</div>}>
            <SuspenseApprovalPolicyView api={api} policyId="policy-101" />
          </Suspense>
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByLabelText('suspense-policy-id').textContent).toBe(
          'policy-101'
        );
      });
    });

    it('works with useQueries across heterogeneous operations', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useQueries({
            queries: [
              api.approvalPolicies.getApprovalPoliciesId.queryOptions({
                path: { approval_policy_id: 'policy-1' },
                header: DEFAULT_HEADER,
              }),
              api.files.findAll.queryOptions(),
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

      expect(result.current[0].data?.path?.approval_policy_id).toBe('policy-1');
      expect(result.current[1].data?.data).toHaveLength(3);
    });
  });

  describe('infiniteQueryOptions with React Query hooks', () => {
    it('fetches initial page and next page via useInfiniteQuery', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useInfiniteQuery(
            api.files.getFiles.infiniteQueryOptions(
              {
                query: { id__in: ['1', '2'] },
                header: DEFAULT_HEADER,
              },
              {
                initialPageParam: { query: { page: '1' } },
                getNextPageParam: (lastPage) => {
                  const currentPage = Number(lastPage.query?.page ?? '1');
                  return currentPage < 2
                    ? { query: { page: String(currentPage + 1) } }
                    : undefined;
                },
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
      expect(result.current.data?.pages[0].query).toEqual({
        id__in: ['1', '2'],
        page: '1',
      });

      await act(async () => {
        await result.current.fetchNextPage();
      });

      await waitFor(() => {
        expect(result.current.data?.pages).toHaveLength(2);
      });
      expect(result.current.data?.pages[1].query).toEqual({
        id__in: ['1', '2'],
        page: '2',
      });

      const infiniteKey = api.files.getFiles.getInfiniteQueryKey({
        query: { id__in: ['1', '2'] },
        header: DEFAULT_HEADER,
      });
      expect(queryClient.getQueryData(infiniteKey)).toEqual(
        result.current.data
      );
    });

    it('works with useSuspenseInfiniteQuery', async () => {
      const { api, queryClient } = createTestClient();

      render(
        <TestWrapper queryClient={queryClient}>
          <Suspense fallback={<div>Suspending files...</div>}>
            <SuspenseInfiniteFilesView api={api} />
          </Suspense>
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByLabelText('infinite-pages').textContent).toBe('1');
      });

      fireEvent.click(screen.getByText('Load more'));

      await waitFor(() => {
        expect(screen.getByLabelText('infinite-pages').textContent).toBe('1,2');
      });
    });

    it('supports skipToken in options.queryFn, conditional options.queryFn, and getInfiniteQueryKey as first argument', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);

      const skippedParams = {
        query: { id__in: ['10'] },
        header: DEFAULT_HEADER,
      };
      const skipped = api.files.getFiles.infiniteQueryOptions(skippedParams, {
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: () => undefined,
        queryFn: skipToken,
      });
      expect(skipped.queryFn).toBe(skipToken);
      expect(skipped.queryKey).toEqual(
        api.files.getFiles.getInfiniteQueryKey(skippedParams)
      );

      const { result: skippedResult } = renderHook(
        () => useInfiniteQuery(skipped),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(skippedResult.current.fetchStatus).toBe('idle');
      expect(spyRequestFn).not.toHaveBeenCalled();

      const conditionalParams = {
        query: { id__in: ['11'] },
        header: DEFAULT_HEADER,
      };
      const { result: conditionalResult, rerender } = renderHook(
        ({ enabled }: { enabled: boolean }) =>
          useInfiniteQuery(
            api.files.getFiles.infiniteQueryOptions(conditionalParams, {
              initialPageParam: { query: { page: '1' } },
              getNextPageParam: () => undefined,
              queryFn: enabled ? undefined : skipToken,
            })
          ),
        {
          initialProps: { enabled: false },
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      expect(conditionalResult.current.fetchStatus).toBe('idle');
      expect(spyRequestFn).not.toHaveBeenCalled();

      rerender({ enabled: true });

      await waitFor(() => {
        expect(conditionalResult.current.isSuccess).toBe(true);
      });

      expect(conditionalResult.current.data?.pages[0].query).toEqual({
        id__in: '11',
        page: '1',
      });
      expect(spyRequestFn).toHaveBeenCalledTimes(1);

      const infiniteKey = api.files.getFiles.getInfiniteQueryKey({
        query: { id__in: ['10'] },
        header: DEFAULT_HEADER,
      });
      const { result: keyedResult } = renderHook(
        () =>
          useInfiniteQuery(
            api.files.getFiles.infiniteQueryOptions(infiniteKey, {
              initialPageParam: { query: { page: '1' } },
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

      expect(keyedResult.current.data?.pages[0].query).toEqual({
        id__in: '10',
        page: '1',
      });
    });

    it('defaults omitted initialPageParam to empty object for all-optional operations across infiniteQueryOptions, useInfiniteQuery, and useSuspenseInfiniteQuery', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);

      const { result: optionsUseInfiniteResult } = renderHook(
        () =>
          useInfiniteQuery(
            api.files.findAll.infiniteQueryOptions(undefined, {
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
        expect(optionsUseInfiniteResult.current.isSuccess).toBe(true);
      });

      expect(optionsUseInfiniteResult.current.data?.pages).toEqual([
        filesFindAllResponsePayloadFixtures,
      ]);
      expect(optionsUseInfiniteResult.current.data?.pageParams).toEqual([{}]);

      const { result: hookUseInfiniteResult } = renderHook(
        () =>
          api.files.findAll.useInfiniteQuery(undefined, {
            getNextPageParam: () => undefined,
          }),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      await waitFor(() => {
        expect(hookUseInfiniteResult.current.isSuccess).toBe(true);
      });

      expect(hookUseInfiniteResult.current.data?.pages).toEqual([
        filesFindAllResponsePayloadFixtures,
      ]);
      expect(hookUseInfiniteResult.current.data?.pageParams).toEqual([{}]);

      const suspenseClient = createTestClient(spyRequestFn);

      function SuspenseFindAllFromOptions() {
        const { data } = useSuspenseInfiniteQuery(
          suspenseClient.api.files.findAll.infiniteQueryOptions(undefined, {
            getNextPageParam: () => undefined,
          })
        );

        return (
          <div aria-label="suspense-find-all-options">
            {JSON.stringify(data.pageParams)}:{data.pages[0]?.data.length}
          </div>
        );
      }

      function SuspenseFindAllFromHook() {
        const { data } =
          suspenseClient.api.files.findAll.useSuspenseInfiniteQuery(undefined, {
            getNextPageParam: () => undefined,
          });

        return (
          <div aria-label="suspense-find-all-hook">
            {JSON.stringify(data.pageParams)}:{data.pages[0]?.data.length}
          </div>
        );
      }

      render(
        <TestWrapper queryClient={suspenseClient.queryClient}>
          <Suspense fallback={<div>Loading...</div>}>
            <SuspenseFindAllFromOptions />
            <SuspenseFindAllFromHook />
          </Suspense>
        </TestWrapper>
      );

      await waitFor(() => {
        expect(
          screen.getByLabelText('suspense-find-all-options').textContent
        ).toBe('[{}]:3');
        expect(
          screen.getByLabelText('suspense-find-all-hook').textContent
        ).toBe('[{}]:3');
      });
    });
  });

  describe('mutationOptions with useMutation', () => {
    it('executes mutation with predefined parameters', async () => {
      const { api, queryClient } = createTestClient();
      const onSuccess = vi.fn();

      const { result } = renderHook(
        () =>
          useMutation(
            api.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
              {
                path: { approval_policy_id: 'policy-42' },
                header: DEFAULT_HEADER,
              },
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
        result.current.mutateAsync({
          name: 'Renamed 42',
          description: 'Updated description',
        })
      );

      expect(updated).toEqual({
        id: 'policy-42',
        name: 'Renamed 42',
        description: 'Updated description',
        trigger: undefined,
      });
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    it('executes mutation with dynamic parameters and body', async () => {
      const { api, queryClient } = createTestClient();

      const { result } = renderHook(
        () =>
          useMutation(
            api.approvalPolicies.patchApprovalPoliciesId.mutationOptions()
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      const updated = await act(async () =>
        result.current.mutateAsync({
          path: { approval_policy_id: 'policy-77' },
          header: DEFAULT_HEADER,
          body: {
            name: 'Dynamic 77',
            description: 'Dynamic description',
          },
        })
      );

      expect(updated).toEqual({
        id: 'policy-77',
        name: 'Dynamic 77',
        description: 'Dynamic description',
        trigger: undefined,
      });
    });

    it('throws when both parameters and options.mutationKey are provided', () => {
      const { api } = createTestClient();

      expect(() =>
        api.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
          {
            path: { approval_policy_id: 'policy-1' },
            header: DEFAULT_HEADER,
          },
          {
            mutationKey:
              api.approvalPolicies.patchApprovalPoliciesId.getMutationKey({
                path: { approval_policy_id: 'policy-1' },
                header: DEFAULT_HEADER,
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
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);

      const fetched = await queryClient.fetchQuery(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions({
          path: { approval_policy_id: 'policy-1' },
          header: DEFAULT_HEADER,
        })
      );
      expect(fetched.path?.approval_policy_id).toBe('policy-1');

      await queryClient.prefetchQuery(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions({
          path: { approval_policy_id: 'policy-2' },
          header: DEFAULT_HEADER,
        })
      );
      expect(
        queryClient.getQueryData(
          api.approvalPolicies.getApprovalPoliciesId.getQueryKey({
            path: { approval_policy_id: 'policy-2' },
            header: DEFAULT_HEADER,
          })
        )?.path?.approval_policy_id
      ).toBe('policy-2');

      const callCountBeforeEnsure = spyRequestFn.mock.calls.length;
      const ensuredCached = await queryClient.ensureQueryData(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions({
          path: { approval_policy_id: 'policy-2' },
          header: DEFAULT_HEADER,
        })
      );
      expect(ensuredCached.path?.approval_policy_id).toBe('policy-2');
      expect(spyRequestFn).toHaveBeenCalledTimes(callCountBeforeEnsure);

      const queried = await queryClient.query(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions({
          path: { approval_policy_id: 'policy-3' },
          header: DEFAULT_HEADER,
        })
      );
      expect(queried.path?.approval_policy_id).toBe('policy-3');
    });

    it('works with infiniteQuery, fetchInfiniteQuery, prefetchInfiniteQuery, and ensureInfiniteQueryData', async () => {
      const { api, queryClient } = createTestClient();
      const createOpts = (ids: string[]) =>
        api.files.getFiles.infiniteQueryOptions(
          {
            query: { id__in: ids },
            header: DEFAULT_HEADER,
          },
          {
            initialPageParam: { query: { page: '1' } },
            getNextPageParam: () => undefined,
          }
        );

      const infiniteResult = await queryClient.infiniteQuery(
        createOpts(['1', '2'])
      );
      expect(infiniteResult.pages[0].query).toEqual({
        id__in: ['1', '2'],
        page: '1',
      });

      const fetchedInfinite = await queryClient.fetchInfiniteQuery(
        createOpts(['3', '4'])
      );
      expect(fetchedInfinite.pages[0].query).toEqual({
        id__in: ['3', '4'],
        page: '1',
      });

      await queryClient.prefetchInfiniteQuery(createOpts(['5', '6']));
      const ensuredInfinite = await queryClient.ensureInfiniteQueryData(
        createOpts(['5', '6'])
      );
      expect(ensuredInfinite.pages[0].query).toEqual({
        id__in: ['5', '6'],
        page: '1',
      });
    });
  });

  describe('requestFn, baseUrl, queryFn, and mutationFn overrides', () => {
    it('applies requestFn and baseUrl overrides without leaking them into returned queryOptions', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);
      const customRequestFn = vi.fn(
        async (
          _schema: OperationSchema,
          requestInfo: RequestFnInfo
        ): Promise<
          RequestFnResponse<
            typeof api.approvalPolicies.getApprovalPoliciesId.types.data,
            typeof api.approvalPolicies.getApprovalPoliciesId.types.error
          >
        > => ({
          data: {
            path: { approval_policy_id: `from:${requestInfo.baseUrl}` },
          },
          response: new Response(null, { status: 200 }),
        })
      );

      const opts = api.approvalPolicies.getApprovalPoliciesId.queryOptions(
        {
          path: { approval_policy_id: 'policy-1' },
          header: DEFAULT_HEADER,
        },
        {
          requestFn: customRequestFn,
          baseUrl: 'https://override.example.com',
        }
      );

      expect('requestFn' in opts).toBe(false);
      expect('baseUrl' in opts).toBe(false);

      const data = await queryClient.fetchQuery(opts);
      expect(data).toEqual({
        path: { approval_policy_id: 'from:https://override.example.com' },
      });
      expect(customRequestFn).toHaveBeenCalledTimes(1);
      expect(spyRequestFn).not.toHaveBeenCalled();
    });

    it('supports custom queryFn and rejects simultaneous queryFn + requestFn', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);
      const customQueryFn = vi.fn(async () => ({
        path: { approval_policy_id: 'from-custom-query-fn' },
      }));

      const data = await queryClient.fetchQuery(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(
          {
            path: { approval_policy_id: 'policy-1' },
            header: DEFAULT_HEADER,
          },
          { queryFn: customQueryFn }
        )
      );

      expect(data).toEqual({
        path: { approval_policy_id: 'from-custom-query-fn' },
      });
      expect(customQueryFn).toHaveBeenCalledTimes(1);
      expect(spyRequestFn).not.toHaveBeenCalled();

      expect(() =>
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(
          {
            path: { approval_policy_id: 'policy-1' },
            header: DEFAULT_HEADER,
          },
          {
            queryFn: customQueryFn,
            requestFn: spyRequestFn,
          } as never
        )
      ).toThrow(/mutually exclusive/);

      expect(() =>
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(
          {
            path: { approval_policy_id: 'policy-1' },
            header: DEFAULT_HEADER,
          },
          {
            queryFn: skipToken,
            requestFn: spyRequestFn,
          } as never
        )
      ).toThrow(/mutually exclusive/);

      expect(() =>
        api.files.getFiles.infiniteQueryOptions(
          {
            query: { id__in: ['1'] },
            header: DEFAULT_HEADER,
          },
          {
            initialPageParam: { query: { page: '1' } },
            getNextPageParam: () => undefined,
            queryFn: skipToken,
            requestFn: spyRequestFn,
          } as never
        )
      ).toThrow(/mutually exclusive/);
    });

    it('applies requestFn and baseUrl overrides in mutationOptions without leaking them', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);
      const customRequestFn = vi.fn(
        async (
          _schema: OperationSchema,
          requestInfo: RequestFnInfo
        ): Promise<
          RequestFnResponse<
            typeof api.approvalPolicies.patchApprovalPoliciesId.types.data,
            typeof api.approvalPolicies.patchApprovalPoliciesId.types.error
          >
        > => {
          const body = requestInfo.body as {
            name?: string;
            description?: string;
          };
          return {
            data: {
              id: `from:${requestInfo.baseUrl}`,
              name: body.name ?? '',
              description: body.description ?? '',
            },
            response: new Response(null, { status: 200 }),
          };
        }
      );

      const opts = api.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
        {
          path: { approval_policy_id: 'policy-5' },
          header: DEFAULT_HEADER,
        },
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
        result.current.mutateAsync({
          name: 'Custom Mutated',
          description: 'Custom Desc',
        })
      );
      expect(data).toEqual({
        id: 'from:https://mut-override.example.com',
        name: 'Custom Mutated',
        description: 'Custom Desc',
      });
      expect(customRequestFn).toHaveBeenCalledTimes(1);
      expect(spyRequestFn).not.toHaveBeenCalled();
    });

    it('supports custom mutationFn and rejects simultaneous mutationFn + requestFn', async () => {
      const spyRequestFn = vi.fn(requestFn);
      const { api, queryClient } = createTestClient(spyRequestFn);
      const customMutationFn = vi.fn(
        async (body: { name?: string; description?: string }) => ({
          id: 'custom-mut',
          name: body.name ?? '',
          description: body.description ?? '',
        })
      );

      const { result } = renderHook(
        () =>
          useMutation(
            api.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
              {
                path: { approval_policy_id: 'policy-1' },
                header: DEFAULT_HEADER,
              },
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
        result.current.mutateAsync({ name: 'Custom Fn', description: 'Desc' })
      );
      expect(data).toEqual({
        id: 'custom-mut',
        name: 'Custom Fn',
        description: 'Desc',
      });
      expect(spyRequestFn).not.toHaveBeenCalled();

      expect(() =>
        api.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
          {
            path: { approval_policy_id: 'policy-1' },
            header: DEFAULT_HEADER,
          },
          {
            mutationFn: customMutationFn,
            requestFn: spyRequestFn,
          } as never
        )
      ).toThrow(/mutually exclusive/);
    });
  });

  describe('queryFilter, infiniteQueryFilter, and mutationFilter integration', () => {
    async function seedFilesAndPolicyQueries() {
      const { api, queryClient } = createTestClient();
      const filesParams = {
        query: { id__in: ['1', '2'] },
        header: DEFAULT_HEADER,
      };
      const policyParams = {
        path: { approval_policy_id: 'policy-1' },
        header: DEFAULT_HEADER,
      };

      await queryClient.fetchQuery(
        api.files.getFiles.queryOptions(filesParams)
      );
      await queryClient.fetchInfiniteQuery(
        api.files.getFiles.infiniteQueryOptions(filesParams, {
          initialPageParam: { query: { page: '1' } },
          getNextPageParam: () => undefined,
        })
      );
      await queryClient.fetchQuery(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
      );

      return {
        api,
        queryClient,
        filesParams,
        regularKey: api.files.getFiles.getQueryKey(filesParams),
        infiniteKey: api.files.getFiles.getInfiniteQueryKey(filesParams),
        otherKey:
          api.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams),
      };
    }

    it('queryFilter() strictly matches ONLY regular queries (never infinite) and infiniteQueryFilter() strictly matches ONLY infinite queries (never regular)', async () => {
      const {
        api,
        queryClient,
        filesParams,
        regularKey,
        infiniteKey,
        otherKey,
      } = await seedFilesAndPolicyQueries();

      // 1. queryFilter() with no args invalidates ONLY regular queries, NOT infinite
      expect(api.files.getFiles.queryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: false }, {}],
      });
      await queryClient.invalidateQueries(api.files.getFiles.queryFilter());

      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);

      // Re-fetch regular query so both regular & infinite are fresh
      await queryClient.fetchQuery(
        api.files.getFiles.queryOptions(filesParams)
      );
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(false);

      // 2. infiniteQueryFilter() with no args invalidates ONLY infinite queries, NOT regular
      expect(api.files.getFiles.infiniteQueryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
      await queryClient.invalidateQueries(
        api.files.getFiles.infiniteQueryFilter()
      );

      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);

      // 3. Re-fetch infinite, then verify queryFilter with parameters & queryKey pass-through
      await queryClient.fetchInfiniteQuery(
        api.files.getFiles.infiniteQueryOptions(filesParams, {
          initialPageParam: { query: { page: '1' } },
          getNextPageParam: () => undefined,
        })
      );
      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(false);

      await queryClient.invalidateQueries(
        api.files.getFiles.queryFilter({
          parameters: { query: { id__in: ['1', '2'] } },
        })
      );
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(false);

      // Passing explicit queryKey passes it through as-is
      expect(
        api.files.getFiles.queryFilter({ queryKey: regularKey, exact: true })
      ).toEqual({
        queryKey: regularKey,
        exact: true,
      });
      expect(
        api.files.getFiles.infiniteQueryFilter({
          queryKey: infiniteKey,
          exact: true,
        })
      ).toEqual({
        queryKey: infiniteKey,
        exact: true,
      });

      // Runtime defense: even if an untyped caller passes `infinite`, each filter enforces its own kind
      expect(
        api.files.getFiles.queryFilter({
          infinite: true,
          parameters: { query: { id__in: ['1'] } },
        } as never)
      ).toEqual({
        queryKey: [
          { ...services.files.getFiles.schema, infinite: false },
          { query: { id__in: ['1'] } },
        ],
      });
      expect(
        api.files.getFiles.infiniteQueryFilter({
          infinite: false,
          parameters: { query: { id__in: ['1'] } },
        } as never)
      ).toEqual({
        queryKey: [
          { ...services.files.getFiles.schema, infinite: true },
          { query: { id__in: ['1'] } },
        ],
      });
    });

    it('tracks in-flight regular and infinite queries separately via useIsFetching', async () => {
      const regularDeferred =
        createDeferred<
          RequestFnResponse<typeof services.files.getFiles.schema, never>
        >();
      const infiniteDeferred =
        createDeferred<
          RequestFnResponse<typeof services.files.getFiles.schema, never>
        >();
      const mockRequestFn = vi.fn(
        (_schema: OperationSchema, requestInfo: RequestFnInfo) => {
          const query = (
            requestInfo.parameters as { query?: { page?: string } } | undefined
          )?.query;
          return query?.page
            ? (infiniteDeferred.promise as never)
            : (regularDeferred.promise as never);
        }
      );
      const { api, queryClient } = createTestClient(mockRequestFn);

      const params = {
        query: { id__in: ['1'] },
        header: DEFAULT_HEADER,
      };

      const { result } = renderHook(
        () => ({
          regularQuery: useQuery(api.files.getFiles.queryOptions(params)),
          infiniteQuery: useInfiniteQuery(
            api.files.getFiles.infiniteQueryOptions(params, {
              initialPageParam: { query: { page: '1' } },
              getNextPageParam: () => undefined,
            })
          ),
          regularFetching: useIsFetching(
            api.files.getFiles.queryFilter({ parameters: params, exact: true })
          ),
          infiniteFetching: useIsFetching(
            api.files.getFiles.infiniteQueryFilter({
              parameters: params,
              exact: true,
            })
          ),
          otherRegularFetching: useIsFetching(
            api.files.getFiles.queryFilter({
              parameters: {
                query: { id__in: ['999'] },
                header: DEFAULT_HEADER,
              },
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
        expect(result.current.regularFetching).toBe(1);
        expect(result.current.infiniteFetching).toBe(1);
        expect(result.current.otherRegularFetching).toBe(0);
      });

      await act(async () => {
        regularDeferred.resolve({
          data: { query: { id__in: ['1'] } } as never,
          response: new Response(null, { status: 200 }),
        });
      });

      await waitFor(() => {
        expect(result.current.regularFetching).toBe(0);
        expect(result.current.infiniteFetching).toBe(1);
      });

      await act(async () => {
        infiniteDeferred.resolve({
          data: { query: { id__in: ['1'], page: '1' } } as never,
          response: new Response(null, { status: 200 }),
        });
      });

      await waitFor(() => {
        expect(result.current.infiniteFetching).toBe(0);
      });
    });

    it('tracks mutations via useIsMutating and useMutationState with api.op.mutationFilter(...)', async () => {
      const deferred =
        createDeferred<
          RequestFnResponse<
            { id: string; name: string; description: string },
            never
          >
        >();
      const mockRequestFn = vi.fn(() => deferred.promise);
      const { api, queryClient } = createTestClient(mockRequestFn);

      const { result } = renderHook(
        () => ({
          mutation: useMutation(
            api.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
              path: { approval_policy_id: 'policy-42' },
              header: DEFAULT_HEADER,
            })
          ),
          matchingMutating: useIsMutating(
            api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
              parameters: { path: { approval_policy_id: 'policy-42' } },
            })
          ),
          otherMutating: useIsMutating(
            api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
              parameters: { path: { approval_policy_id: 'policy-99' } },
            })
          ),
          states: useMutationState({
            filters:
              api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
                parameters: { path: { approval_policy_id: 'policy-42' } },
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
        result.current.mutation.mutate({
          name: 'In-flight name',
          description: 'In-flight desc',
        });
      });

      await waitFor(() => {
        expect(result.current.matchingMutating).toBe(1);
        expect(result.current.otherMutating).toBe(0);
        expect(result.current.states).toEqual([
          {
            status: 'pending',
            variables: {
              name: 'In-flight name',
              description: 'In-flight desc',
            },
          },
        ]);
      });

      await act(async () => {
        deferred.resolve({
          data: {
            id: 'policy-42',
            name: 'In-flight name',
            description: 'In-flight desc',
          },
          response: new Response(null, { status: 200 }),
        });
      });

      await waitFor(() => {
        expect(result.current.matchingMutating).toBe(0);
        expect(result.current.states).toEqual([
          {
            status: 'success',
            variables: {
              name: 'In-flight name',
              description: 'In-flight desc',
            },
          },
        ]);
      });
    });

    it('supports queryOptions, queryFilter, and infiniteQueryFilter on queryable write operations', async () => {
      const queryClient = createQueryClient();
      const queryableApi = createQueryableWriteAPIClient({
        requestFn,
        baseUrl: DEFAULT_BASE_URL,
        queryClient,
      });

      const writeParams = {
        path: { approval_policy_id: 'policy-2' },
        header: DEFAULT_HEADER,
        body: { name: 'Write Query', description: 'Write Query Desc' },
      };

      const data = await queryClient.fetchQuery(
        queryableApi.approvalPolicies.patchApprovalPoliciesId.queryOptions(
          writeParams
        )
      );
      expect(data).toEqual({
        id: 'policy-2',
        name: 'Write Query',
        description: 'Write Query Desc',
      });

      const regularKey =
        queryableApi.approvalPolicies.patchApprovalPoliciesId.getQueryKey(
          writeParams
        );
      await queryClient.invalidateQueries(
        queryableApi.approvalPolicies.patchApprovalPoliciesId.infiniteQueryFilter()
      );
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(false);

      await queryClient.invalidateQueries(
        queryableApi.approvalPolicies.patchApprovalPoliciesId.queryFilter({
          parameters: { body: { name: 'Write Query' } },
        })
      );
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(true);
    });

    it('treats { queryKey: undefined } as omitted in queryFilter and infiniteQueryFilter instead of matching the entire cache', async () => {
      const {
        api,
        queryClient,
        filesParams,
        regularKey,
        infiniteKey,
        otherKey,
      } = await seedFilesAndPolicyQueries();

      await queryClient.invalidateQueries(
        api.files.getFiles.queryFilter(Object.freeze({ queryKey: undefined }))
      );

      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);

      // Re-fetch regular query so both regular and infinite are fresh
      await queryClient.fetchQuery(
        api.files.getFiles.queryOptions(filesParams)
      );
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(false);

      await queryClient.invalidateQueries(
        api.files.getFiles.infiniteQueryFilter(
          Object.freeze({ queryKey: undefined })
        )
      );

      expect(queryClient.getQueryState(infiniteKey)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(regularKey)?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false);

      // Runtime defense: queryKey: undefined paired with the wrong infinite flag still enforces filter kind
      expect(
        api.files.getFiles.queryFilter({
          queryKey: undefined,
          infinite: true,
        } as never)
      ).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: false }, {}],
      });
      expect(
        api.files.getFiles.infiniteQueryFilter({
          queryKey: undefined,
          infinite: false,
        } as never)
      ).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
    });

    it('treats { mutationKey: undefined } as omitted in mutationFilter instead of matching the entire cache', async () => {
      const deferred =
        createDeferred<
          RequestFnResponse<
            { id: string; name: string; description: string },
            never
          >
        >();
      const { api, queryClient } = createTestClient(
        vi.fn(() => deferred.promise)
      );

      const { result } = renderHook(
        () =>
          useMutation(
            api.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
              path: { approval_policy_id: 'policy-42' },
              header: DEFAULT_HEADER,
            })
          ),
        {
          wrapper: ({ children }) => (
            <TestWrapper queryClient={queryClient}>{children}</TestWrapper>
          ),
        }
      );

      act(() => {
        result.current.mutate({
          name: 'In-flight name',
          description: 'In-flight desc',
        });
      });

      await waitFor(() => {
        expect(queryClient.isMutating()).toBe(1);
      });

      expect(
        queryClient.isMutating(
          api.approvalPolicies.patchApprovalPoliciesId.mutationFilter(
            Object.freeze({ mutationKey: undefined })
          )
        )
      ).toBe(1);
      expect(
        queryClient.isMutating(
          api.files.deleteFiles.mutationFilter({ mutationKey: undefined })
        )
      ).toBe(0);

      expect(
        queryClient.isMutating(
          api.approvalPolicies.patchApprovalPoliciesId.mutationFilter(
            Object.freeze({
              mutationKey: undefined,
              parameters: { path: { approval_policy_id: 'policy-42' } },
            })
          )
        )
      ).toBe(1);
      expect(
        queryClient.isMutating(
          api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
            mutationKey: undefined,
            parameters: { path: { approval_policy_id: 'policy-99' } },
          })
        )
      ).toBe(0);

      await act(async () => {
        deferred.resolve({
          data: {
            id: 'policy-42',
            name: 'In-flight name',
            description: 'In-flight desc',
          },
          response: new Response(null, { status: 200 }),
        });
      });

      await waitFor(() => {
        expect(queryClient.isMutating()).toBe(0);
      });
    });
  });

  describe('client-tier availability at runtime', () => {
    const patchMutationKeySchema = {
      method: services.approvalPolicies.patchApprovalPoliciesId.schema.method,
      url: services.approvalPolicies.patchApprovalPoliciesId.schema.url,
    };

    it('supports all 6 callbacks on CreateAPIBasicClientOptions (without queryClient)', async () => {
      const queryClient = createQueryClient();

      const basicApi = createAPIClient({
        requestFn,
        baseUrl: DEFAULT_BASE_URL,
      });

      const policy = await queryClient.fetchQuery(
        basicApi.approvalPolicies.getApprovalPoliciesId.queryOptions({
          path: { approval_policy_id: 'policy-5' },
          header: DEFAULT_HEADER,
        })
      );
      expect(policy.path?.approval_policy_id).toBe('policy-5');

      const pages = await queryClient.fetchInfiniteQuery(
        basicApi.files.getFiles.infiniteQueryOptions(
          {
            query: { id__in: ['1'] },
            header: DEFAULT_HEADER,
          },
          {
            initialPageParam: { query: { page: '1' } },
            getNextPageParam: () => undefined,
          }
        )
      );
      expect(pages.pages[0].query).toEqual({ id__in: '1', page: '1' });

      const mutOpts =
        basicApi.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
          path: { approval_policy_id: 'policy-5' },
          header: DEFAULT_HEADER,
        });
      expect(mutOpts.mutationKey).toEqual([
        patchMutationKeySchema,
        { path: { approval_policy_id: 'policy-5' }, header: DEFAULT_HEADER },
      ]);
      expect(typeof mutOpts.mutationFn).toBe('function');

      expect(
        basicApi.approvalPolicies.getApprovalPoliciesId.queryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          {},
        ],
      });
      expect(basicApi.files.getFiles.infiniteQueryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
      expect(
        basicApi.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
      ).toEqual({
        exact: false,
        mutationKey: [patchMutationKeySchema, {}],
      });
    });

    it('supports queryFilter, infiniteQueryFilter, and mutationFilter on utility client (no options) and basic query client', () => {
      const utilityApi = qraftAPIClient(services, {
        queryFilter,
        infiniteQueryFilter,
        mutationFilter,
      });

      expect(
        utilityApi.approvalPolicies.getApprovalPoliciesId.queryFilter({
          parameters: { path: { approval_policy_id: 'policy-1' } },
        })
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          { path: { approval_policy_id: 'policy-1' } },
        ],
      });
      expect(
        utilityApi.files.getFiles.infiniteQueryFilter({
          parameters: { query: { id__in: ['1'] } },
        })
      ).toEqual({
        queryKey: [
          { ...services.files.getFiles.schema, infinite: true },
          { query: { id__in: ['1'] } },
        ],
      });
      expect(
        utilityApi.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
          parameters: { path: { approval_policy_id: 'policy-1' } },
        })
      ).toEqual({
        mutationKey: [
          patchMutationKeySchema,
          { path: { approval_policy_id: 'policy-1' } },
        ],
      });

      const basicQueryApi = createAPIClient({
        queryClient: createQueryClient(),
      });
      expect(
        basicQueryApi.approvalPolicies.getApprovalPoliciesId.queryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          {},
        ],
      });
      expect(basicQueryApi.files.getFiles.infiniteQueryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
      expect(
        basicQueryApi.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
      ).toEqual({
        exact: false,
        mutationKey: [patchMutationKeySchema, {}],
      });
    });

    it('supports options on qraftReactAPIClient basic/full tiers and filters on Context/utility tiers without wrapping filters in useContext', async () => {
      const queryClient = createQueryClient();

      // Basic React client (requestFn + baseUrl, no queryClient)
      const basicReactApi = qraftReactAPIClient(
        services,
        {
          queryOptions,
          infiniteQueryOptions,
          mutationOptions,
          queryFilter,
          infiniteQueryFilter,
          mutationFilter,
        },
        {
          requestFn,
          baseUrl: DEFAULT_BASE_URL,
        }
      );

      const data = await queryClient.fetchQuery(
        basicReactApi.approvalPolicies.getApprovalPoliciesId.queryOptions({
          path: { approval_policy_id: 'policy-8' },
          header: DEFAULT_HEADER,
        })
      );
      expect(data.path?.approval_policy_id).toBe('policy-8');
      expect(
        basicReactApi.approvalPolicies.getApprovalPoliciesId.queryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          {},
        ],
      });
      expect(basicReactApi.files.getFiles.infiniteQueryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
      expect(
        basicReactApi.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
      ).toEqual({
        exact: false,
        mutationKey: [patchMutationKeySchema, {}],
      });

      // Context React client: filters are pure and work outside React render without Context
      const TestContext = createContext<
        CreateAPIQueryClientOptions | undefined
      >(undefined);
      const contextReactApi = qraftReactAPIClient(
        services,
        allCallbacks,
        TestContext
      );

      expect(
        contextReactApi.approvalPolicies.getApprovalPoliciesId.queryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          {},
        ],
      });
      expect(contextReactApi.files.getFiles.infiniteQueryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
      expect(
        contextReactApi.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
      ).toEqual({
        exact: false,
        mutationKey: [patchMutationKeySchema, {}],
      });

      // Generated files-api Context React client
      const generatedContextReactApi = createAllCallbacksReactAPIClient();
      expect(
        generatedContextReactApi.approvalPolicies.getApprovalPoliciesId.queryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          {},
        ],
      });
      expect(
        generatedContextReactApi.approvalPolicies.getApprovalPoliciesId.infiniteQueryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: true,
          },
          {},
        ],
      });

      // Utility React client (no options)
      const utilityReactApi = qraftReactAPIClient(services, allCallbacks);
      expect(
        utilityReactApi.approvalPolicies.getApprovalPoliciesId.queryFilter()
      ).toEqual({
        queryKey: [
          {
            ...services.approvalPolicies.getApprovalPoliciesId.schema,
            infinite: false,
          },
          {},
        ],
      });
      expect(utilityReactApi.files.getFiles.infiniteQueryFilter()).toEqual({
        queryKey: [{ ...services.files.getFiles.schema, infinite: true }, {}],
      });
      expect(
        utilityReactApi.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
      ).toEqual({
        exact: false,
        mutationKey: [patchMutationKeySchema, {}],
      });
    });
  });
});
