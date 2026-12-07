import type { QueryClient } from '@tanstack/react-query';
import type { Services } from '../generated/api/index.js';
import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import { externalCallbacks } from '../clients/externalCallbacks.js';
import { APIClientContext, services } from '../generated/api/index.js';
import { qraftShimQueryParams } from './qraft-migration-shims.js';
import { useContext } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';
import { mutationOptions } from '@openapi-qraft/react/callbacks/mutationOptions';
import { getQueryKey } from '@openapi-qraft/react/callbacks/getQueryKey';

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = PolicyOp['types']['parameters'];
type PolicyKey = ReturnType<PolicyOp['getQueryKey']>;

const DEFAULT_BASE_URL = 'https://api.sandbox.monite.com/v1';
const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

const contextCallbacks = {
  queryOptions,
  mutationOptions,
};

export async function runNodeNextCallbacks(
  queryClient: QueryClient,
  policyId: string,
  target: PolicyParams | PolicyKey
) {
  const client = qraftAPIClient(
    services,
    { queryOptions, getQueryKey },
    {
      requestFn,
      baseUrl: DEFAULT_BASE_URL,
      queryClient,
    }
  );

  const fetched =
    await queryClient.fetchQuery(client.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }));
  const cached =
    queryClient.getQueryData(
      client.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(target))
    );

  return { fetched, cached };
}

export async function runNodeNextExternalCallbacks(
  queryClient: QueryClient,
  policyId: string
) {
  // TODO(@openapi-qraft/codemod): ensure callbacks imported from '../clients/externalCallbacks.js' includes: queryOptions
  const client = qraftAPIClient(services, externalCallbacks, {
    requestFn,
    baseUrl: DEFAULT_BASE_URL,
    queryClient,
  });

  return await queryClient.fetchQuery(client.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }));
}

export function NodeNextContextCallbacksView({
  policyId,
}: {
  policyId: string;
}) {
  const apiOptions = useContext(APIClientContext);
  const apiClient = qraftReactAPIClient(services, contextCallbacks, apiOptions!);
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
