import { api } from '../clients/apiClient';
import { useQuery, useInfiniteQuery, useMutation } from '@tanstack/react-query';

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function PolicyQueryView({ policyId }: { policyId?: string }) {
  const query = useQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId ?? '' },
    header: DEFAULT_HEADER,
  }, {
    enabled: Boolean(policyId),
  }));

  return (
    <div>
      <div data-testid="policy-fetch-status">{query.fetchStatus}</div>
      <div data-testid="policy-id">
        {query.data?.path?.approval_policy_id ?? 'none'}
      </div>
    </div>
  );
}

export function InfiniteFilesView() {
  const { data, fetchNextPage, hasNextPage } =
    useInfiniteQuery(api.files.getFiles.infiniteQueryOptions({
      query: { id__in: ['f1', 'f2'] },
      header: DEFAULT_HEADER,
    }, {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: (lastPage) => {
        const currentPage = Number(lastPage.query?.page ?? '1');
        return currentPage < 2
          ? { query: { page: String(currentPage + 1) } }
          : undefined;
      },
    }));

  return (
    <div>
      <div data-testid="infinite-pages">
        {data?.pages.map((page) => page.query?.page ?? '').join(',') ?? ''}
      </div>
      {hasNextPage ? (
        <button type="button" onClick={() => void fetchNextPage()}>
          Load more
        </button>
      ) : null}
    </div>
  );
}

export function PatchPolicyView({ policyId }: { policyId: string }) {
  const { data, mutate } =
    useMutation(api.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }));

  return (
    <div>
      <button
        type="button"
        onClick={() =>
          mutate({
            name: 'Updated Policy',
            description: 'Migrated safely',
          })
        }
      >
        Update policy
      </button>
      <div data-testid="mutation-result">{data?.name ?? 'idle'}</div>
    </div>
  );
}
