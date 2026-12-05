import type { Services } from '../generated/api';
import { useState } from 'react';
import { api } from '../clients/apiClient';

type GetPolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = GetPolicyOp['types']['parameters'];
type PolicyQueryKey = ReturnType<GetPolicyOp['getQueryKey']>;

type GetFilesOp = Services['files']['getFiles'];
type FilesParams = GetFilesOp['types']['parameters'];
type FilesInfiniteKey = ReturnType<GetFilesOp['getInfiniteQueryKey']>;

export function OptimisticPolicyCache({
  params,
  target,
}: {
  params: PolicyParams;
  target: PolicyParams | PolicyQueryKey;
}) {
  const { data } = api.approvalPolicies.getApprovalPoliciesId.useQuery(params);
  const [readOrder, setReadOrder] = useState<string>('unset');

  const handleOptimisticUpdate = () => {
    const current =
      api.approvalPolicies.getApprovalPoliciesId.getQueryData(target);
    setReadOrder(current?.query?.items_order?.join(',') ?? 'empty');

    api.approvalPolicies.getApprovalPoliciesId.setQueryData(target, (prev) => ({
      path: prev?.path ?? params.path,
      header: prev?.header ?? params.header,
      query: { items_order: ['desc' as const] },
    }));
  };

  return (
    <div>
      <div data-testid="policy-order">
        {data?.query?.items_order?.join(',') ?? 'none'}
      </div>
      <div data-testid="read-snapshot">{readOrder}</div>
      <button type="button" onClick={handleOptimisticUpdate}>
        Optimistic update
      </button>
    </div>
  );
}

export function OptimisticInfiniteFilesCache({
  params,
  target,
}: {
  params: FilesParams;
  target: FilesParams | FilesInfiniteKey;
}) {
  const { data } = api.files.getFiles.useInfiniteQuery(params, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  });
  const [readPages, setReadPages] = useState<string>('unset');

  const handleOptimisticInfinite = () => {
    const current = api.files.getFiles.getInfiniteQueryData(target);
    setReadPages(
      current?.pages.map((page) => page.query?.page ?? '').join(',') ?? 'empty'
    );

    api.files.getFiles.setInfiniteQueryData(target, (prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        pages: [
          ...prev.pages,
          { query: { id__in: ['f1'], page: 'optimistic' } },
        ],
        pageParams: [...prev.pageParams, { query: { page: 'optimistic' } }],
      };
    });
  };

  return (
    <div>
      <div data-testid="infinite-cache-pages">
        {data?.pages.map((page) => page.query?.page ?? '').join(',') ?? 'none'}
      </div>
      <div data-testid="infinite-read-snapshot">{readPages}</div>
      <button type="button" onClick={handleOptimisticInfinite}>
        Optimistic infinite update
      </button>
    </div>
  );
}
