import {
  createAllCallbacksReactAPIClient,
  createAPIClient,
  InternalReactAPIClientContext,
  APIClientContext,
} from '../generated/context-api';
import { useContext } from 'react';

import {
  useQuery,
  useIsFetching,
  useMutation,
  useSuspenseQuery,
  useInfiniteQuery,
  useQueries,
  useMutationState,
} from '@tanstack/react-query';

const DEFAULT_HEADER = {
  'x-monite-version': '2023-06-04',
  'x-monite-entity-id': 'entity-1',
} as const;

export function ContextPolicyView({ policyId }: { policyId: string }) {
  const apiOptions = useContext(InternalReactAPIClientContext);
  const apiClient = createAllCallbacksReactAPIClient(apiOptions!);
  const query = useQuery(apiClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }), apiOptions!.queryClient);

  const fetchingCount =
    useIsFetching(apiClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }
    }), apiOptions!.queryClient);

  const mutation =
    useMutation(apiClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }), apiOptions!.queryClient);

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
  const apiOptions = useContext(APIClientContext);
  const apiClient = createAPIClient(apiOptions!);
  const query = useQuery(apiClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }), apiOptions!.queryClient);

  const fetchingCount =
    useIsFetching(apiClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }
    }), apiOptions!.queryClient);

  const mutation =
    useMutation(apiClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }), apiOptions!.queryClient);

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
  const apiOptions = useContext(APIClientContext);
  const apiClient = createAPIClient(apiOptions!);
  const suspenseQuery =
    useSuspenseQuery(apiClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }), apiOptions!.queryClient);

  const infiniteFeed = useInfiniteQuery(apiClient.files.getFiles.infiniteQueryOptions({
    query: { id__in: ['1', '2'] },
    header: DEFAULT_HEADER,
  }, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }), apiOptions!.queryClient);

  const batchQueries =
    useQueries({
      queries: [apiClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      })]
    }, apiOptions!.queryClient);

  const dynamicMutation =
    useMutation(
      apiClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(),
      apiOptions!.queryClient
    );

  const pendingMutations =
    useMutationState({
      filters: apiClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter({ status: 'pending' }),
      select: (mutation) => mutation.state.status
    }, apiOptions!.queryClient);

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
