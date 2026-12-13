import petClient from '../../clients/spa/api/client';
import { queryClient } from '../../clients/spa/lib/queryClient';
import { useQuery, useInfiniteQuery, useMutation, useIsFetching } from '@tanstack/react-query';

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function SpaPolicyCard({ policyId }: { policyId: string }) {
  const { data, isFetching } =
    useQuery(petClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }), queryClient);

  const handleRefresh = () => {
    void queryClient.invalidateQueries(petClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }
    }));
  };

  return (
    <div>
      <div data-testid="spa-policy-id">
        {data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <div data-testid="spa-fetching">{isFetching ? 'yes' : 'no'}</div>
      <button type="button" onClick={handleRefresh}>
        Refresh SPA
      </button>
    </div>
  );
}

export function SpaDefaultClientFixture({ policyId }: { policyId: string }) {
  const { data } = useQuery(petClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }), queryClient);

  const filesFeed = useInfiniteQuery(petClient.files.getFiles.infiniteQueryOptions({
    query: { id__in: ['1', '2'] },
    header: DEFAULT_HEADER,
  }, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }), queryClient);

  const updatePolicy =
    useMutation(petClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }), queryClient);

  const fetching =
    useIsFetching(petClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }
    }), queryClient);

  const handleRefresh = () => {
    void queryClient.invalidateQueries(petClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }
    }));
  };

  return (
    <div>
      <span>{data?.path?.approval_policy_id}</span>
      <span>{filesFeed.data?.pages.length ?? 0}</span>
      <span>{fetching}</span>
      <button
        type="button"
        onClick={() => updatePolicy.mutate({ name: 'SPA Updated' })}
      >
        Update
      </button>
      <button type="button" onClick={handleRefresh}>
        Refresh
      </button>
    </div>
  );
}
