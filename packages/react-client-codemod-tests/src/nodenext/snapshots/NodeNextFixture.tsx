import type { Services } from '../generated/api/index.js';
import { api } from '../clients/nodenextClient.js';
import { createContextAPIClient, APIClientContext } from '../generated/api/index.js';
import { useQueries, useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { qraftShimSplitQueryOptions, qraftShimQueryParams } from './qraft-migration-shims.js';
import { useContext } from 'react';

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = PolicyOp['types']['parameters'];
type PolicyKey = ReturnType<PolicyOp['getQueryKey']>;

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function NodeNextShimView({
  target,
  dynamicConfigs,
}: {
  target: PolicyParams | PolicyKey;
  dynamicConfigs: Array<{ readonly parameters: PolicyParams }>;
}) {
  const queryClient = useQueryClient();
  const results = useQueries({
    queries: dynamicConfigs.map(
      item => api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(item))
    )
  });
  const cached =
    queryClient.getQueryData(
      api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(target))
    );

  return { results, cached };
}

export function NodeNextContextView({ policyId }: { policyId: string }) {
  const apiOptions = useContext(APIClientContext);
  const apiClient = createContextAPIClient(apiOptions!);
  const query = useQuery(apiClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }));
  const mutation =
    useMutation(apiClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }));

  return { query, mutation };
}
