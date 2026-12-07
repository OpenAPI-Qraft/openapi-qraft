import type { QueryClient } from '@tanstack/react-query';
import type { Services } from '../generated/api/index.js';
import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
import { getQueryData } from '@openapi-qraft/react/callbacks/getQueryData';
import { useMutation as useQraftMutation } from '@openapi-qraft/react/callbacks/useMutation';
import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
import { externalCallbacks } from '../clients/externalCallbacks.js';
import { APIClientContext, services } from '../generated/api/index.js';

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = PolicyOp['types']['parameters'];
type PolicyKey = ReturnType<PolicyOp['getQueryKey']>;

const DEFAULT_BASE_URL = 'https://api.sandbox.monite.com/v1';
const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

const contextCallbacks = {
  useQuery: useQraftQuery,
  useMutation: useQraftMutation,
};
const contextClient = qraftReactAPIClient(
  services,
  contextCallbacks,
  APIClientContext
);

export async function runNodeNextCallbacks(
  queryClient: QueryClient,
  policyId: string,
  target: PolicyParams | PolicyKey
) {
  const client = qraftAPIClient(
    services,
    { fetchQuery, getQueryData },
    {
      requestFn,
      baseUrl: DEFAULT_BASE_URL,
      queryClient,
    }
  );

  const fetched =
    await client.approvalPolicies.getApprovalPoliciesId.fetchQuery({
      parameters: {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      },
    });
  const cached =
    client.approvalPolicies.getApprovalPoliciesId.getQueryData(target);

  return { fetched, cached };
}

export async function runNodeNextExternalCallbacks(
  queryClient: QueryClient,
  policyId: string
) {
  const client = qraftAPIClient(services, externalCallbacks, {
    requestFn,
    baseUrl: DEFAULT_BASE_URL,
    queryClient,
  });

  return await client.approvalPolicies.getApprovalPoliciesId.fetchQuery({
    parameters: {
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    },
  });
}

export function NodeNextContextCallbacksView({
  policyId,
}: {
  policyId: string;
}) {
  const query = contextClient.approvalPolicies.getApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });
  const mutation =
    contextClient.approvalPolicies.patchApprovalPoliciesId.useMutation({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  return { query, mutation };
}
