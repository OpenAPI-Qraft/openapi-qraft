import type { Services } from '../generated/queryable-write-api';
import { api } from '../clients/queryableWriteClient';

type AssertEqual<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
    ? true
    : false;

function assertType<T extends true>(_proof?: T): void {}

type DeletePolicyOp = Services['approvalPolicies']['deleteApprovalPoliciesId'];
type DeletePolicyParams = DeletePolicyOp['types']['parameters'];
type DeletePolicyData = DeletePolicyOp['types']['data'];

type PatchPolicyOp = Services['approvalPolicies']['patchApprovalPoliciesId'];
type PatchPolicyData = PatchPolicyOp['types']['data'];

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function QueryableWriteFixture({
  policyId,
  deleteParams,
}: {
  policyId: string;
  deleteParams: DeletePolicyParams;
}) {
  const deleteQuery = api.approvalPolicies.deleteApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  });
  assertType<
    AssertEqual<typeof deleteQuery.data, DeletePolicyData | undefined>
  >();

  const patchQuery = api.approvalPolicies.patchApprovalPoliciesId.useQuery({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
    body: {
      name: 'Preview Policy',
      description: 'Queryable write operation',
    },
  });
  assertType<
    AssertEqual<typeof patchQuery.data, PatchPolicyData | undefined>
  >();

  const cachedDelete =
    api.approvalPolicies.deleteApprovalPoliciesId.getQueryData(deleteParams);
  assertType<AssertEqual<typeof cachedDelete, DeletePolicyData | undefined>>();

  const patchMutation =
    api.approvalPolicies.patchApprovalPoliciesId.useMutation({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    });

  const handleInvalidate = async () => {
    await api.approvalPolicies.deleteApprovalPoliciesId.invalidateQueries({
      parameters: deleteParams,
    });
    await api.approvalPolicies.deleteApprovalPoliciesId.invalidateQueries();
  };

  return {
    deleteQuery,
    patchQuery,
    cachedDelete,
    patchMutation,
    handleInvalidate,
  };
}
