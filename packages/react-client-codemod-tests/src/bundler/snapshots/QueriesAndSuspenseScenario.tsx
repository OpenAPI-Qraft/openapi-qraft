import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';
import { useQueries, useSuspenseQuery } from '@tanstack/react-query';
import { qraftShimSplitQueryOptions } from './qraft-migration-shims';

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

type PolicyParams =
  Services['approvalPolicies']['getApprovalPoliciesId']['types']['parameters'];

export interface DynamicPolicyQueryConfig {
  readonly parameters: PolicyParams;
  readonly staleTime?: number;
}

export function MultiPolicyQueriesView({
  dynamicConfigs,
}: {
  dynamicConfigs: DynamicPolicyQueryConfig[];
}) {
  const combinedIds = useQueries({
    queries: [api.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: 'pol-a' },
      header: DEFAULT_HEADER,
    }), api.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: 'pol-b' },
      header: DEFAULT_HEADER,
    })],

    combine: (results) =>
      results.map(
        (result) => result.data?.path?.approval_policy_id ?? 'loading'
      )
  });

  const dynamicResults = useQueries({
    queries: dynamicConfigs.map(
      item => api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(item))
    )
  });

  return (
    <div>
      <div data-testid="combined-ids">{combinedIds.join(',')}</div>
      <div data-testid="dynamic-ids">
        {dynamicResults
          .map((result) => result.data?.path?.approval_policy_id ?? 'loading')
          .join(',')}
      </div>
    </div>
  );
}

export function SuspensePolicyView({ policyId }: { policyId: string }) {
  const { data } = useSuspenseQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }));

  return (
    <div data-testid="suspense-policy-id">
      {data.path?.approval_policy_id ?? 'missing'}
    </div>
  );
}
