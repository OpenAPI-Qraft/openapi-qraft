// @vitest-environment jsdom
import type { ReactNode } from 'react';
import type { Services } from './bundler/generated/api';
import { requestFn } from '@openapi-qraft/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Suspense } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { api, queryClient } from './bundler/clients/apiClient';
import { queryClient as spaQueryClient } from './bundler/clients/spa/lib/queryClient';
import {
  InfiniteFilesView as LegacyInfiniteFilesView,
  PatchPolicyView as LegacyPatchPolicyView,
  PolicyQueryView as LegacyPolicyQueryView,
} from './bundler/fixtures/BasicHooksScenario';
import {
  ExternalCallbacksView as LegacyExternalCallbacksView,
  InlineSubpathCallbacksView as LegacyInlineSubpathCallbacksView,
  LocalBarrelCallbacksView as LegacyLocalBarrelCallbacksView,
  NamespaceCallbacksView as LegacyNamespaceCallbacksView,
  ReactContextCallbacksView as LegacyReactContextCallbacksView,
} from './bundler/fixtures/CallbacksMigrationScenario';
import {
  ContextPolicyView as LegacyContextPolicyView,
  DefaultContextPolicyView as LegacyDefaultContextPolicyView,
} from './bundler/fixtures/ContextClientScenario';
import {
  ImperativeEnsureDataView as LegacyImperativeEnsureDataView,
  ImperativeEnsureInfiniteDataView as LegacyImperativeEnsureInfiniteDataView,
  ImperativeFetchView as LegacyImperativeFetchView,
  ImperativeInfiniteFetchView as LegacyImperativeInfiniteFetchView,
} from './bundler/fixtures/ImperativeFetchScenario';
import {
  OptimisticInfiniteFilesCache as LegacyOptimisticInfiniteFilesCache,
  OptimisticPolicyCache as LegacyOptimisticPolicyCache,
} from './bundler/fixtures/OptimisticCacheScenario';
import {
  MultiPolicyQueriesView as LegacyMultiPolicyQueriesView,
  SuspensePolicyView as LegacySuspensePolicyView,
} from './bundler/fixtures/QueriesAndSuspenseScenario';
import { SkipTokenPolicyView as LegacySkipTokenPolicyView } from './bundler/fixtures/SkipTokenQueryFixture';
import { SpaPolicyCard as LegacySpaPolicyCard } from './bundler/fixtures/spa/SpaPolicyCard';
import {
  DynamicFilterInvalidationView as LegacyDynamicFilterInvalidationView,
  UnscopedInvalidationView as LegacyUnscopedInvalidationView,
} from './bundler/fixtures/UnscopedInvalidationScenario';
import {
  APIClientContext,
  InternalReactAPIClientContext,
} from './bundler/generated/context-api';
import {
  InfiniteFilesView as MigratedInfiniteFilesView,
  PatchPolicyView as MigratedPatchPolicyView,
  PolicyQueryView as MigratedPolicyQueryView,
} from './bundler/snapshots/BasicHooksScenario';
import {
  ExternalCallbacksView as MigratedExternalCallbacksView,
  InlineSubpathCallbacksView as MigratedInlineSubpathCallbacksView,
  LocalBarrelCallbacksView as MigratedLocalBarrelCallbacksView,
  NamespaceCallbacksView as MigratedNamespaceCallbacksView,
  ReactContextCallbacksView as MigratedReactContextCallbacksView,
} from './bundler/snapshots/CallbacksMigrationScenario';
import {
  ContextPolicyView as MigratedContextApiOptionsPolicyView,
  DefaultContextPolicyView as MigratedDefaultContextApiOptionsPolicyView,
} from './bundler/snapshots/ContextClientScenarioApiOptions';
import {
  ContextPolicyView as MigratedContextProviderPolicyView,
  DefaultContextPolicyView as MigratedDefaultContextProviderPolicyView,
} from './bundler/snapshots/ContextClientScenarioProvider';
import {
  ImperativeEnsureDataView as MigratedImperativeEnsureDataView,
  ImperativeEnsureInfiniteDataView as MigratedImperativeEnsureInfiniteDataView,
  ImperativeFetchView as MigratedImperativeFetchView,
  ImperativeInfiniteFetchView as MigratedImperativeInfiniteFetchView,
} from './bundler/snapshots/ImperativeFetchScenario';
import {
  OptimisticInfiniteFilesCache as MigratedOptimisticInfiniteFilesCache,
  OptimisticPolicyCache as MigratedOptimisticPolicyCache,
} from './bundler/snapshots/OptimisticCacheScenario';
import {
  MultiPolicyQueriesView as MigratedMultiPolicyQueriesView,
  SuspensePolicyView as MigratedSuspensePolicyView,
} from './bundler/snapshots/QueriesAndSuspenseScenario';
import { SkipTokenPolicyView as MigratedSkipTokenPolicyView } from './bundler/snapshots/SkipTokenQueryFixture';
import { SpaPolicyCard as MigratedSpaPolicyCard } from './bundler/snapshots/spa/SpaPolicyCard';
import {
  DynamicFilterInvalidationView as MigratedDynamicFilterInvalidationView,
  UnscopedInvalidationView as MigratedUnscopedInvalidationView,
} from './bundler/snapshots/UnscopedInvalidationScenario';

interface RequestCounters {
  policyGets: Array<{
    readonly id: string;
    readonly itemsOrder: readonly string[];
  }>;
  policyPatches: Array<{
    readonly id: string;
    readonly name: string;
    readonly description: string;
  }>;
  regularFilesGets: number;
  infiniteFilesGets: Array<{
    readonly idIn: readonly string[];
    readonly page: string;
  }>;
}

const DEFAULT_BASE_URL = 'https://api.sandbox.monite.com/v1';
const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

const counters: RequestCounters = {
  policyGets: [],
  policyPatches: [],
  regularFilesGets: 0,
  infiniteFilesGets: [],
};

const mswServer = setupServer(
  http.get(
    `${DEFAULT_BASE_URL}/approval_policies/:approval_policy_id`,
    ({ params, request }) => {
      const url = new URL(request.url);
      const itemsOrder = url.searchParams.getAll('items_order');
      const id = String(params.approval_policy_id ?? '');
      counters.policyGets.push({ id, itemsOrder });

      return HttpResponse.json({
        path: { approval_policy_id: id },
        header: {
          'x-monite-version':
            request.headers.get('x-monite-version') ?? undefined,
        },
        ...(itemsOrder.length > 0
          ? { query: { items_order: itemsOrder } }
          : {}),
      });
    }
  ),
  http.patch(
    `${DEFAULT_BASE_URL}/approval_policies/:approval_policy_id`,
    async ({ params, request }) => {
      const id = String(params.approval_policy_id ?? '');
      const body = (await request.json()) as {
        readonly name?: string;
        readonly description?: string;
      };
      const entry = {
        id,
        name: body.name ?? '',
        description: body.description ?? '',
      };
      counters.policyPatches.push(entry);

      return HttpResponse.json(entry);
    }
  ),
  http.get(`${DEFAULT_BASE_URL}/files`, ({ request }) => {
    const url = new URL(request.url);
    const idIn = url.searchParams.getAll('id__in');
    const page = url.searchParams.get('page');

    if (page !== null) {
      counters.infiniteFilesGets.push({ idIn, page });
    } else {
      counters.regularFilesGets += 1;
    }

    return HttpResponse.json({
      header: {
        'x-monite-version':
          request.headers.get('x-monite-version') ?? undefined,
      },
      query: {
        id__in: idIn,
        ...(page !== null ? { page } : {}),
      },
    });
  })
);

beforeAll(() => {
  mswServer.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  spaQueryClient.clear();
  mswServer.resetHandlers();
  resetCounters();
});

afterAll(() => {
  mswServer.close();
});

describe.each(['legacy', 'migrated'] as const)(
  'runtime equivalence (%s mode)',
  (mode) => {
    it('executes conditional enabled queries, infinite queries with initialPageParam, and mutations identically', async () => {
      const PolicyQueryView =
        mode === 'legacy' ? LegacyPolicyQueryView : MigratedPolicyQueryView;
      const InfiniteFilesView =
        mode === 'legacy' ? LegacyInfiniteFilesView : MigratedInfiniteFilesView;
      const PatchPolicyView =
        mode === 'legacy' ? LegacyPatchPolicyView : MigratedPatchPolicyView;

      // 1a. Disabled query -> active query
      const policyView = render(
        <QueryProviderWrapper client={queryClient}>
          <PolicyQueryView policyId={undefined} />
        </QueryProviderWrapper>
      );

      expect(screen.getByTestId('policy-fetch-status').textContent).toBe(
        'idle'
      );
      expect(screen.getByTestId('policy-id').textContent).toBe('none');
      expect(counters.policyGets).toHaveLength(0);

      policyView.rerender(
        <QueryProviderWrapper client={queryClient}>
          <PolicyQueryView policyId="pol-1" />
        </QueryProviderWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('policy-id').textContent).toBe('pol-1');
      });
      expect(counters.policyGets).toHaveLength(1);
      policyView.unmount();

      // 1b. Infinite query with initialPageParam and pagination
      const infiniteView = render(
        <QueryProviderWrapper client={queryClient}>
          <InfiniteFilesView />
        </QueryProviderWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('infinite-pages').textContent).toBe('1');
      });

      fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

      await waitFor(() => {
        expect(screen.getByTestId('infinite-pages').textContent).toBe('1,2');
      });
      expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
      expect(counters.infiniteFilesGets).toEqual([
        { idIn: ['f1', 'f2'], page: '1' },
        { idIn: ['f1', 'f2'], page: '2' },
      ]);
      infiniteView.unmount();

      // 1c. Mutation
      render(
        <QueryProviderWrapper client={queryClient}>
          <PatchPolicyView policyId="pol-patch" />
        </QueryProviderWrapper>
      );

      fireEvent.click(screen.getByRole('button', { name: 'Update policy' }));

      await waitFor(() => {
        expect(screen.getByTestId('mutation-result').textContent).toBe(
          'Updated Policy'
        );
      });
      expect(counters.policyPatches).toEqual([
        {
          id: 'pol-patch',
          name: 'Updated Policy',
          description: 'Migrated safely',
        },
      ]);
    });

    it('executes useQueries (literal + combine and dynamic shim) and useSuspenseQuery identically', async () => {
      const MultiPolicyQueriesView =
        mode === 'legacy'
          ? LegacyMultiPolicyQueriesView
          : MigratedMultiPolicyQueriesView;
      const SuspensePolicyView =
        mode === 'legacy'
          ? LegacySuspensePolicyView
          : MigratedSuspensePolicyView;

      render(
        <QueryProviderWrapper client={queryClient}>
          <Suspense fallback={<div data-testid="suspense-loading">...</div>}>
            <MultiPolicyQueriesView
              dynamicConfigs={[
                {
                  parameters: {
                    path: { approval_policy_id: 'dyn-1' },
                    header: DEFAULT_HEADER,
                  },
                },
                {
                  parameters: {
                    path: { approval_policy_id: 'dyn-2' },
                    header: DEFAULT_HEADER,
                  },
                },
              ]}
            />
            <SuspensePolicyView policyId="susp-1" />
          </Suspense>
        </QueryProviderWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('combined-ids').textContent).toBe(
          'pol-a,pol-b'
        );
        expect(screen.getByTestId('dynamic-ids').textContent).toBe(
          'dyn-1,dyn-2'
        );
        expect(screen.getByTestId('suspense-policy-id').textContent).toBe(
          'susp-1'
        );
      });
    });

    it.each(['useQueryClient', 'context'] as const)(
      'executes Context clients (InternalReactAPIClientContext and APIClientContext) identically under queryClient.source=%s',
      async (queryClientSource) => {
        const ContextPolicyView =
          mode === 'legacy'
            ? LegacyContextPolicyView
            : queryClientSource === 'useQueryClient'
              ? MigratedContextProviderPolicyView
              : MigratedContextApiOptionsPolicyView;
        const DefaultContextPolicyView =
          mode === 'legacy'
            ? LegacyDefaultContextPolicyView
            : queryClientSource === 'useQueryClient'
              ? MigratedDefaultContextProviderPolicyView
              : MigratedDefaultContextApiOptionsPolicyView;

        const contextQueryClient = new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        });

        const internalPolicyId = `ctx-internal-${queryClientSource}`;
        const defaultPolicyId = `ctx-default-${queryClientSource}`;
        const contextOptions = {
          requestFn,
          baseUrl: DEFAULT_BASE_URL,
          queryClient: contextQueryClient,
        };

        const coreTree = (
          <>
            <InternalReactAPIClientContext.Provider value={contextOptions}>
              <ContextPolicyView policyId={internalPolicyId} />
            </InternalReactAPIClientContext.Provider>
            <APIClientContext.Provider value={contextOptions}>
              <DefaultContextPolicyView policyId={defaultPolicyId} />
            </APIClientContext.Provider>
          </>
        );

        // When `queryClient.source` is `'context'`, render WITHOUT `<QueryClientProvider>`
        // to verify that `apiOptions!.queryClient` is wired to every native hook.
        render(
          queryClientSource === 'useQueryClient' ? (
            <QueryProviderWrapper client={contextQueryClient}>
              {coreTree}
            </QueryProviderWrapper>
          ) : (
            coreTree
          )
        );

        await waitFor(() => {
          expect(screen.getByTestId('context-policy-id').textContent).toBe(
            internalPolicyId
          );
          expect(screen.getByTestId('context-fetching').textContent).toBe('0');
          expect(
            screen.getByTestId('default-context-policy-id').textContent
          ).toBe(defaultPolicyId);
          expect(
            screen.getByTestId('default-context-fetching').textContent
          ).toBe('0');
        });

        fireEvent.click(screen.getByRole('button', { name: 'Save policy' }));
        fireEvent.click(
          screen.getByRole('button', { name: 'Save default policy' })
        );

        await waitFor(() => {
          expect(screen.getByTestId('context-mutation').textContent).toBe(
            'Context Updated'
          );
          expect(
            screen.getByTestId('default-context-mutation').textContent
          ).toBe('Default Context Updated');
        });

        expect(counters.policyPatches).toEqual([
          {
            id: internalPolicyId,
            name: 'Context Updated',
            description: 'Saved via context client',
          },
          {
            id: defaultPolicyId,
            name: 'Default Context Updated',
            description: 'Saved via default context client',
          },
        ]);

        contextQueryClient.clear();
      }
    );

    it('executes pre-created export default SPA client with passToHooks=true without QueryClientProvider', async () => {
      const SpaPolicyCard =
        mode === 'legacy' ? LegacySpaPolicyCard : MigratedSpaPolicyCard;

      // Rendered without <QueryClientProvider> to verify passToHooks + imported queryClient
      render(<SpaPolicyCard policyId="spa-1" />);

      await waitFor(() => {
        expect(screen.getByTestId('spa-policy-id').textContent).toBe('spa-1');
      });
      expect(counters.policyGets).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'Refresh SPA' }));

      await waitFor(() => {
        expect(counters.policyGets).toHaveLength(2);
      });
    });

    it('invalidates both regular and infinite queries on unscoped invalidateQueries() with default schema mode', async () => {
      const UnscopedInvalidationView =
        mode === 'legacy'
          ? LegacyUnscopedInvalidationView
          : MigratedUnscopedInvalidationView;

      render(
        <QueryProviderWrapper client={queryClient}>
          <UnscopedInvalidationView />
        </QueryProviderWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('regular-files-id').textContent).toBe(
          'regular-1'
        );
        expect(screen.getByTestId('infinite-files-pages').textContent).toBe(
          '1'
        );
        expect(screen.getByTestId('unrelated-policy-id').textContent).toBe(
          'unrelated-1'
        );
      });

      expect(counters.regularFilesGets).toBe(1);
      expect(counters.infiniteFilesGets).toHaveLength(1);
      expect(counters.policyGets).toHaveLength(1);

      fireEvent.click(
        screen.getByRole('button', { name: 'Invalidate all files' })
      );

      await waitFor(() => {
        expect(counters.regularFilesGets).toBe(2);
        expect(counters.infiniteFilesGets).toHaveLength(2);
      });
      expect(counters.policyGets).toHaveLength(1);
    });

    it.each([
      { label: 'infinite only', infinite: true },
      { label: 'regular only', infinite: false },
    ] as const)(
      'invalidates via qraftShimQueryFilter identically for dynamicFilter ($label)',
      async ({ infinite }) => {
        const DynamicFilterInvalidationView =
          mode === 'legacy'
            ? LegacyDynamicFilterInvalidationView
            : MigratedDynamicFilterInvalidationView;

        render(
          <QueryProviderWrapper client={queryClient}>
            <DynamicFilterInvalidationView dynamicFilter={{ infinite }} />
          </QueryProviderWrapper>
        );

        await waitFor(() => {
          expect(
            screen.getByTestId('dynamic-regular-files-id').textContent
          ).toBe('regular-dyn');
          expect(
            screen.getByTestId('dynamic-infinite-files-pages').textContent
          ).toBe('1');
        });

        expect(counters.regularFilesGets).toBe(1);
        expect(counters.infiniteFilesGets).toHaveLength(1);

        fireEvent.click(
          screen.getByRole('button', { name: 'Invalidate filtered files' })
        );

        if (infinite) {
          await waitFor(() => {
            expect(counters.infiniteFilesGets).toHaveLength(2);
          });
          expect(counters.regularFilesGets).toBe(1);
        } else {
          await waitFor(() => {
            expect(counters.regularFilesGets).toBe(2);
          });
          expect(counters.infiniteFilesGets).toHaveLength(1);
        }
      }
    );

    it.each(['parameters', 'queryKey'] as const)(
      'performs optimistic cache get/set updates via qraftShimQueryParams for %s target',
      async (targetKind) => {
        const OptimisticPolicyCache =
          mode === 'legacy'
            ? LegacyOptimisticPolicyCache
            : MigratedOptimisticPolicyCache;
        const OptimisticInfiniteFilesCache =
          mode === 'legacy'
            ? LegacyOptimisticInfiniteFilesCache
            : MigratedOptimisticInfiniteFilesCache;

        const policyParams: Services['approvalPolicies']['getApprovalPoliciesId']['types']['parameters'] =
          {
            path: { approval_policy_id: `opt-${targetKind}` },
            header: DEFAULT_HEADER,
            query: { items_order: ['asc'] },
          };
        const policyTarget =
          targetKind === 'parameters'
            ? policyParams
            : api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
                policyParams
              );

        const filesParams = {
          query: { id__in: [`f-${targetKind}`] },
          header: DEFAULT_HEADER,
        };
        const filesTarget =
          targetKind === 'parameters'
            ? filesParams
            : api.files.getFiles.getInfiniteQueryKey(filesParams);

        render(
          <QueryProviderWrapper client={queryClient}>
            <OptimisticPolicyCache
              params={policyParams}
              target={policyTarget}
            />
            <OptimisticInfiniteFilesCache
              params={filesParams}
              target={filesTarget}
            />
          </QueryProviderWrapper>
        );

        await waitFor(() => {
          expect(screen.getByTestId('policy-order').textContent).toBe('asc');
          expect(screen.getByTestId('infinite-cache-pages').textContent).toBe(
            '1'
          );
        });

        fireEvent.click(
          screen.getByRole('button', { name: 'Optimistic update' })
        );
        fireEvent.click(
          screen.getByRole('button', { name: 'Optimistic infinite update' })
        );

        expect(screen.getByTestId('read-snapshot').textContent).toBe('asc');
        expect(screen.getByTestId('policy-order').textContent).toBe('desc');
        expect(screen.getByTestId('infinite-read-snapshot').textContent).toBe(
          '1'
        );
        expect(screen.getByTestId('infinite-cache-pages').textContent).toBe(
          '1,optimistic'
        );
        expect(counters.policyGets).toHaveLength(1);
        expect(counters.infiniteFilesGets).toHaveLength(1);
      }
    );

    it.each(['parameters', 'queryKey'] as const)(
      'executes imperative fetchQuery via qraftShimSplitQueryOptions for %s options',
      async (optsKind) => {
        const ImperativeFetchView =
          mode === 'legacy'
            ? LegacyImperativeFetchView
            : MigratedImperativeFetchView;

        const policyId = `fetch-${optsKind}`;
        const params = {
          path: { approval_policy_id: policyId },
          header: DEFAULT_HEADER,
        };
        const fetchOpts =
          optsKind === 'parameters'
            ? { parameters: params, staleTime: 60_000 }
            : {
                queryKey:
                  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
                    params
                  ),
                staleTime: 60_000,
              };

        render(
          <QueryProviderWrapper client={queryClient}>
            <ImperativeFetchView fetchOpts={fetchOpts} />
          </QueryProviderWrapper>
        );

        fireEvent.click(
          screen.getByRole('button', { name: 'Fetch imperatively' })
        );

        await waitFor(() => {
          expect(screen.getByTestId('fetched-id').textContent).toBe(policyId);
        });
        expect(counters.policyGets).toHaveLength(1);

        // Second fetch within staleTime hits cache with zero extra network calls
        fireEvent.click(
          screen.getByRole('button', { name: 'Fetch imperatively' })
        );
        await waitFor(() => {
          expect(screen.getByTestId('fetched-id').textContent).toBe(policyId);
        });
        expect(counters.policyGets).toHaveLength(1);
      }
    );

    it('executes imperative fetchInfiniteQuery with pages: 2 via split/pages shims identically', async () => {
      const ImperativeInfiniteFetchView =
        mode === 'legacy'
          ? LegacyImperativeInfiniteFetchView
          : MigratedImperativeInfiniteFetchView;

      const infiniteOptsVar = {
        parameters: {
          query: { id__in: ['inf-fetch-1'] },
          header: DEFAULT_HEADER,
        },
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: (
          lastPage: Services['files']['getFiles']['types']['data']
        ) => {
          const currentPage = Number(lastPage.query?.page ?? '1');
          return currentPage < 2
            ? { query: { page: String(currentPage + 1) } }
            : undefined;
        },
        pages: 2,
        staleTime: 60_000,
      };

      render(
        <QueryProviderWrapper client={queryClient}>
          <ImperativeInfiniteFetchView infiniteOptsVar={infiniteOptsVar} />
        </QueryProviderWrapper>
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Fetch infinite imperatively' })
      );

      await waitFor(() => {
        expect(screen.getByTestId('fetched-infinite-pages').textContent).toBe(
          '1,2'
        );
      });
      expect(counters.infiniteFilesGets).toEqual([
        { idIn: ['inf-fetch-1'], page: '1' },
        { idIn: ['inf-fetch-1'], page: '2' },
      ]);

      // Second fetch within staleTime hits cache with zero extra network calls
      fireEvent.click(
        screen.getByRole('button', { name: 'Fetch infinite imperatively' })
      );
      await waitFor(() => {
        expect(screen.getByTestId('fetched-infinite-pages').textContent).toBe(
          '1,2'
        );
      });
      expect(counters.infiniteFilesGets).toHaveLength(2);
    });

    it('executes imperative ensureQueryData with revalidateIfStale: true identically', async () => {
      const ImperativeEnsureDataView =
        mode === 'legacy'
          ? LegacyImperativeEnsureDataView
          : MigratedImperativeEnsureDataView;

      const policyId = 'ensure-1';

      render(
        <QueryProviderWrapper client={queryClient}>
          <ImperativeEnsureDataView
            params={{
              path: { approval_policy_id: policyId },
              header: DEFAULT_HEADER,
            }}
          />
        </QueryProviderWrapper>
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Ensure policy data' })
      );

      await waitFor(() => {
        expect(screen.getByTestId('ensured-id').textContent).toBe(policyId);
      });
      expect(counters.policyGets).toHaveLength(1);

      // Cached entry is immediately stale (staleTime: 0), so revalidateIfStale: true
      // triggers a background refetch while returning cached data.
      fireEvent.click(
        screen.getByRole('button', { name: 'Ensure policy data' })
      );

      await waitFor(() => {
        expect(counters.policyGets).toHaveLength(2);
        expect(queryClient.isFetching()).toBe(0);
      });
      expect(screen.getByTestId('ensured-id').textContent).toBe(policyId);
    });

    it('executes imperative ensureInfiniteQueryData with pages: 2 and revalidateIfStale: true identically', async () => {
      const ImperativeEnsureInfiniteDataView =
        mode === 'legacy'
          ? LegacyImperativeEnsureInfiniteDataView
          : MigratedImperativeEnsureInfiniteDataView;

      render(
        <QueryProviderWrapper client={queryClient}>
          <ImperativeEnsureInfiniteDataView
            filesParams={{
              query: { id__in: ['inf-ensure-1'] },
              header: DEFAULT_HEADER,
            }}
          />
        </QueryProviderWrapper>
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Ensure infinite files data' })
      );

      await waitFor(() => {
        expect(screen.getByTestId('ensured-infinite-pages').textContent).toBe(
          '1,2'
        );
      });
      expect(counters.infiniteFilesGets).toEqual([
        { idIn: ['inf-ensure-1'], page: '1' },
        { idIn: ['inf-ensure-1'], page: '2' },
      ]);

      // Cached entry is immediately stale (staleTime: 0), so revalidateIfStale: true
      // triggers a background refetch of both pages while returning cached data.
      fireEvent.click(
        screen.getByRole('button', { name: 'Ensure infinite files data' })
      );

      await waitFor(() => {
        expect(counters.infiniteFilesGets).toEqual([
          { idIn: ['inf-ensure-1'], page: '1' },
          { idIn: ['inf-ensure-1'], page: '2' },
          { idIn: ['inf-ensure-1'], page: '1' },
          { idIn: ['inf-ensure-1'], page: '2' },
        ]);
        expect(queryClient.isFetching()).toBe(0);
      });
      expect(screen.getByTestId('ensured-infinite-pages').textContent).toBe(
        '1,2'
      );
    });

    it('stays idle with skipToken until parameters are provided', async () => {
      const SkipTokenPolicyView =
        mode === 'legacy'
          ? LegacySkipTokenPolicyView
          : MigratedSkipTokenPolicyView;

      const view = render(
        <QueryProviderWrapper client={queryClient}>
          <SkipTokenPolicyView policyId={undefined} />
        </QueryProviderWrapper>
      );

      expect(screen.getByTestId('skip-token-fetch-status').textContent).toBe(
        'idle'
      );
      expect(screen.getByTestId('skip-token-policy-id').textContent).toBe(
        'none'
      );
      expect(counters.policyGets).toHaveLength(0);

      view.rerender(
        <QueryProviderWrapper client={queryClient}>
          <SkipTokenPolicyView policyId="skip-1" />
        </QueryProviderWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('skip-token-policy-id').textContent).toBe(
          'skip-1'
        );
      });
      expect(counters.policyGets).toHaveLength(1);
    });

    it('executes tree-shaken inline qraftAPIClient across all 8 callback families and aliased operation identically', async () => {
      const InlineSubpathCallbacksView =
        mode === 'legacy'
          ? LegacyInlineSubpathCallbacksView
          : MigratedInlineSubpathCallbacksView;

      render(
        <QueryProviderWrapper client={queryClient}>
          <InlineSubpathCallbacksView policyId="cb-inline-1" />
        </QueryProviderWrapper>
      );

      await waitFor(() => {
        expect(screen.getByTestId('cb-inline-policy-id').textContent).toBe(
          'cb-inline-1'
        );
        expect(
          screen.getByTestId('cb-inline-cached-policy-id').textContent
        ).toBe('cb-inline-1');
        expect(screen.getByTestId('cb-inline-infinite-pages').textContent).toBe(
          '1'
        );
        expect(
          screen.getByTestId('cb-inline-cached-infinite-pages').textContent
        ).toBe('1');
        expect(screen.getByTestId('cb-inline-mutating').textContent).toBe('0');
      });

      expect(counters.policyGets).toHaveLength(1);
      expect(counters.infiniteFilesGets).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'Probe fetch' }));

      await waitFor(() => {
        expect(screen.getByTestId('cb-inline-probe-id').textContent).toBe(
          'cb-inline-1-probe'
        );
      });
      expect(counters.policyGets).toHaveLength(2);
      expect(counters.policyGets[1]?.id).toBe('cb-inline-1-probe');

      fireEvent.click(
        screen.getByRole('button', { name: 'Patch inline policy' })
      );

      await waitFor(() => {
        expect(screen.getByTestId('cb-inline-mutation').textContent).toBe(
          'Inline Updated'
        );
      });
      expect(counters.policyPatches).toEqual([
        {
          id: 'cb-inline-1',
          name: 'Inline Updated',
          description: 'Migrated callbacks',
        },
      ]);

      fireEvent.click(
        screen.getByRole('button', { name: 'Invalidate inline' })
      );

      await waitFor(() => {
        expect(counters.policyGets).toHaveLength(3);
        expect(counters.infiniteFilesGets).toHaveLength(2);
      });
    });

    it('executes barrel+spread, namespace, external, and qraftReactAPIClient context callbacks identically', async () => {
      const NamespaceCallbacksView =
        mode === 'legacy'
          ? LegacyNamespaceCallbacksView
          : MigratedNamespaceCallbacksView;
      const LocalBarrelCallbacksView =
        mode === 'legacy'
          ? LegacyLocalBarrelCallbacksView
          : MigratedLocalBarrelCallbacksView;
      const ExternalCallbacksView =
        mode === 'legacy'
          ? LegacyExternalCallbacksView
          : MigratedExternalCallbacksView;
      const ReactContextCallbacksView =
        mode === 'legacy'
          ? LegacyReactContextCallbacksView
          : MigratedReactContextCallbacksView;

      const contextQueryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
      const contextOptions = {
        requestFn,
        baseUrl: DEFAULT_BASE_URL,
        queryClient: contextQueryClient,
      };

      render(
        <>
          <QueryProviderWrapper client={queryClient}>
            <NamespaceCallbacksView policyId="cb-shared-1" />
            <LocalBarrelCallbacksView policyId="cb-shared-1" />
            <ExternalCallbacksView policyId="cb-ext-1" />
          </QueryProviderWrapper>
          <QueryProviderWrapper client={contextQueryClient}>
            <APIClientContext.Provider value={contextOptions}>
              <ReactContextCallbacksView policyId="cb-ctx-1" />
            </APIClientContext.Provider>
          </QueryProviderWrapper>
        </>
      );

      await waitFor(() => {
        expect(screen.getByTestId('cb-ns-policy-id').textContent).toBe(
          'cb-shared-1'
        );
        expect(screen.getByTestId('cb-barrel-mutation-key').textContent).toBe(
          '/approval_policies/{approval_policy_id}'
        );
        expect(screen.getByTestId('cb-ctx-policy-id').textContent).toBe(
          'cb-ctx-1'
        );
        expect(screen.getByTestId('cb-ctx-fetching').textContent).toBe('0');
      });

      fireEvent.click(
        screen.getByRole('button', { name: 'Read cached barrel policy' })
      );
      expect(screen.getByTestId('cb-barrel-cached-policy-id').textContent).toBe(
        'cb-shared-1'
      );

      fireEvent.click(screen.getByRole('button', { name: 'Fetch external' }));

      await waitFor(() => {
        expect(screen.getByTestId('cb-ext-policy-id').textContent).toBe(
          'cb-ext-1'
        );
      });

      fireEvent.click(
        screen.getByRole('button', { name: 'Patch barrel policy' })
      );

      await waitFor(() => {
        expect(screen.getByTestId('cb-barrel-mutation').textContent).toBe(
          'Barrel Updated'
        );
      });
      expect(counters.policyPatches).toEqual([
        {
          id: 'cb-shared-1',
          name: 'Barrel Updated',
          description: 'Migrated barrel callbacks',
        },
      ]);

      contextQueryClient.clear();
    });
  }
);

function QueryProviderWrapper({
  client,
  children,
}: {
  readonly client: QueryClient;
  readonly children: ReactNode;
}) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function resetCounters(): void {
  counters.policyGets = [];
  counters.policyPatches = [];
  counters.regularFilesGets = 0;
  counters.infiniteFilesGets = [];
}
