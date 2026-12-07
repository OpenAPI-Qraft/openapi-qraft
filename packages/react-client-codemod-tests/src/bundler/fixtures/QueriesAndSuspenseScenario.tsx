import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';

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
  const combinedIds = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: [
      {
        parameters: {
          path: { approval_policy_id: 'pol-a' },
          header: DEFAULT_HEADER,
        },
      },
      {
        parameters: {
          path: { approval_policy_id: 'pol-b' },
          header: DEFAULT_HEADER,
        },
      },
    ],
    combine: (results) =>
      results.map(
        (result) => result.data?.path?.approval_policy_id ?? 'loading'
      ),
  });

  const dynamicResults = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: dynamicConfigs,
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
  const { data } = api.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });

  return (
    <div data-testid="suspense-policy-id">
      {data.path?.approval_policy_id ?? 'missing'}
    </div>
  );
}
