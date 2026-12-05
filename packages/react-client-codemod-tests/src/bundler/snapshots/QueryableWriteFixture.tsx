import type { Services } from '../generated/queryable-write-api';
import { api } from '../clients/queryableWriteClient';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { qraftShimQueryParams } from './qraft-migration-shims';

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
  const queryClient = useQueryClient();
  const deleteQuery = useQuery(api.approvalPolicies.deleteApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }));
  assertType<
    AssertEqual<typeof deleteQuery.data, DeletePolicyData | undefined>
  >();

  const patchQuery = useQuery(api.approvalPolicies.patchApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
    body: {
      name: 'Preview Policy',
      description: 'Queryable write operation',
    },
  }));
  assertType<
    AssertEqual<typeof patchQuery.data, PatchPolicyData | undefined>
  >();

  const cachedDelete =
    queryClient.getQueryData(
      api.approvalPolicies.deleteApprovalPoliciesId.getQueryKey(qraftShimQueryParams(deleteParams))
    );
  assertType<AssertEqual<typeof cachedDelete, DeletePolicyData | undefined>>();

  const patchMutation =
    useMutation(api.approvalPolicies.patchApprovalPoliciesId.mutationOptions({
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }));

  const handleInvalidate = async () => {
    await queryClient.invalidateQueries(api.approvalPolicies.deleteApprovalPoliciesId.queryFilter({
      parameters: deleteParams
    }));
    await queryClient.invalidateQueries({
      queryKey: [api.approvalPolicies.deleteApprovalPoliciesId.schema]
    });
  };

  return {
    deleteQuery,
    patchQuery,
    cachedDelete,
    patchMutation,
    handleInvalidate,
  };
}
