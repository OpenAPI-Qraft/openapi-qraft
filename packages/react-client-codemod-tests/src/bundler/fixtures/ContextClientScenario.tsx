import {
  createAllCallbacksReactAPIClient,
  createAPIClient,
} from '../generated/context-api';

const DEFAULT_HEADER = {
  'x-monite-version': '2023-06-04',
  'x-monite-entity-id': 'entity-1',
} as const;

const internalApi = createAllCallbacksReactAPIClient();
const defaultApi = createAPIClient();

export function ContextPolicyView({ policyId }: { policyId: string }) {
  const query = internalApi.approvalPolicies.getApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });

  const fetchingCount =
    internalApi.approvalPolicies.getApprovalPoliciesId.useIsFetching({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      },
    });

  const mutation =
    internalApi.approvalPolicies.patchApprovalPoliciesId.useMutation({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  return (
    <div>
      <div data-testid="context-policy-id">
        {query.data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <div data-testid="context-fetching">{String(fetchingCount)}</div>
      <div data-testid="context-mutation">{mutation.data?.name ?? 'idle'}</div>
      <button
        type="button"
        onClick={() =>
          mutation.mutate({
            name: 'Context Updated',
            description: 'Saved via context client',
          })
        }
      >
        Save policy
      </button>
    </div>
  );
}

export function DefaultContextPolicyView({ policyId }: { policyId: string }) {
  const query = defaultApi.approvalPolicies.getApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });

  const fetchingCount =
    defaultApi.approvalPolicies.getApprovalPoliciesId.useIsFetching({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      },
    });

  const mutation =
    defaultApi.approvalPolicies.patchApprovalPoliciesId.useMutation({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  return (
    <div>
      <div data-testid="default-context-policy-id">
        {query.data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <div data-testid="default-context-fetching">{String(fetchingCount)}</div>
      <div data-testid="default-context-mutation">
        {mutation.data?.name ?? 'idle'}
      </div>
      <button
        type="button"
        onClick={() =>
          mutation.mutate({
            name: 'Default Context Updated',
            description: 'Saved via default context client',
          })
        }
      >
        Save default policy
      </button>
    </div>
  );
}

export function ContextClientExtendedHooksFixture({
  policyId,
}: {
  policyId: string;
}) {
  const suspenseQuery =
    defaultApi.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  const infiniteFeed = defaultApi.files.getFiles.useInfiniteQuery(
    {
      query: { id__in: ['1', '2'] },
      header: DEFAULT_HEADER,
    },
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
    }
  );

  const batchQueries =
    defaultApi.approvalPolicies.getApprovalPoliciesId.useQueries({
      queries: [
        {
          parameters: {
            path: { approval_policy_id: policyId },
            header: DEFAULT_HEADER,
          },
        },
      ],
    });

  const dynamicMutation =
    defaultApi.approvalPolicies.patchApprovalPoliciesId.useMutation();

  const pendingMutations =
    defaultApi.approvalPolicies.patchApprovalPoliciesId.useMutationState({
      filters: { status: 'pending' },
      select: (mutation) => mutation.state.status,
    });

  return (
    <div>
      <span>{suspenseQuery.data.path?.approval_policy_id}</span>
      <span>{infiniteFeed.data?.pages.length ?? 0}</span>
      <span>{batchQueries[0]?.data?.path?.approval_policy_id}</span>
      <span>{pendingMutations.length}</span>
      <button
        type="button"
        onClick={() =>
          dynamicMutation.mutate({
            path: { approval_policy_id: policyId },
            header: DEFAULT_HEADER,
            body: { name: 'Default Context Dynamic' },
          })
        }
      >
        Save dynamic
      </button>
    </div>
  );
}
