import type { Services } from '../generated/api/index.js';
import { api } from '../clients/nodenextClient.js';
import { createContextAPIClient } from '../generated/api/index.js';

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = PolicyOp['types']['parameters'];
type PolicyKey = ReturnType<PolicyOp['getQueryKey']>;

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

const contextApi = createContextAPIClient();

export function NodeNextShimView({
  target,
  dynamicConfigs,
}: {
  target: PolicyParams | PolicyKey;
  dynamicConfigs: Array<{ readonly parameters: PolicyParams }>;
}) {
  const results = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: dynamicConfigs,
  });
  const cached =
    api.approvalPolicies.getApprovalPoliciesId.getQueryData(target);

  return { results, cached };
}

export function NodeNextContextView({ policyId }: { policyId: string }) {
  const query = contextApi.approvalPolicies.getApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });
  const mutation =
    contextApi.approvalPolicies.patchApprovalPoliciesId.useMutation({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  return { query, mutation };
}
