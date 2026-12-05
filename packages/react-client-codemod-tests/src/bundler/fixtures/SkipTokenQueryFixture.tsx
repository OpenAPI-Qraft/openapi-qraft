import type { Services } from '../generated/api';
import { skipToken } from '@tanstack/react-query';
import { api } from '../clients/apiClient';

type AssertEqual<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
    ? true
    : false;

function assertType<T extends true>(_proof?: T): void {}

type PolicyData =
  Services['approvalPolicies']['getApprovalPoliciesId']['types']['data'];

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function SkipTokenPolicyView({ policyId }: { policyId?: string }) {
  const queryParams = policyId
    ? {
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }
    : skipToken;
  const query =
    // @ts-expect-error Legacy ServiceOperationUseQuery types do not accept SkipToken even though runtime and queryOptions support it
    api.approvalPolicies.getApprovalPoliciesId.useQuery(queryParams);
  assertType<AssertEqual<NonNullable<typeof query.data>, PolicyData>>();
  assertType<typeof query.data extends PolicyData | undefined ? true : false>();

  return (
    <div>
      <div data-testid="skip-token-fetch-status">{query.fetchStatus}</div>
      <div data-testid="skip-token-policy-id">
        {query.data?.path?.approval_policy_id ?? 'none'}
      </div>
    </div>
  );
}
