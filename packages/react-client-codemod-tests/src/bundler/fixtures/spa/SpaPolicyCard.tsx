import petClient from '../../clients/spa/api/client';

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function SpaPolicyCard({ policyId }: { policyId: string }) {
  const { data, isFetching } =
    petClient.approvalPolicies.getApprovalPoliciesId.useQuery({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  const handleRefresh = () => {
    void petClient.approvalPolicies.getApprovalPoliciesId.invalidateQueries({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      },
    });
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
  const { data } = petClient.approvalPolicies.getApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });

  const filesFeed = petClient.files.getFiles.useInfiniteQuery(
    {
      query: { id__in: ['1', '2'] },
      header: DEFAULT_HEADER,
    },
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
    }
  );

  const updatePolicy =
    petClient.approvalPolicies.patchApprovalPoliciesId.useMutation({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  const fetching =
    petClient.approvalPolicies.getApprovalPoliciesId.useIsFetching({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      },
    });

  const handleRefresh = () => {
    void petClient.approvalPolicies.getApprovalPoliciesId.invalidateQueries({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      },
    });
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
