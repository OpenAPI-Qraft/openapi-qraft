import type { Services } from '../generated/api';
import { useState } from 'react';
import { api } from '../clients/apiClient';
import { useQuery, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { qraftShimQueryParams, qraftShimInfiniteQueryParams } from './qraft-migration-shims';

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
  const queryClient = useQueryClient();
  const { data } = useQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions(params));
  const [readOrder, setReadOrder] = useState<string>('unset');

  const handleOptimisticUpdate = () => {
    const current =
      queryClient.getQueryData(
        api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(target))
      );
    setReadOrder(current?.query?.items_order?.join(',') ?? 'empty');

    queryClient.setQueryData(
      api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(target)),
      (prev) => ({
        path: prev?.path ?? params.path,
        header: prev?.header ?? params.header,
        query: { items_order: ['desc' as const] },
      })
    );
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
  const queryClient = useQueryClient();
  const { data } = useInfiniteQuery(api.files.getFiles.infiniteQueryOptions(params, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }));
  const [readPages, setReadPages] = useState<string>('unset');

  const handleOptimisticInfinite = () => {
    const current = queryClient.getQueryData(
      api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(target))
    );
    setReadPages(
      current?.pages.map((page) => page.query?.page ?? '').join(',') ?? 'empty'
    );

    queryClient.setQueryData(
      api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(target)),
      (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          pages: [
            ...prev.pages,
            { query: { id__in: ['f1'], page: 'optimistic' } },
          ],
          pageParams: [...prev.pageParams, { query: { page: 'optimistic' } }],
        };
      }
    );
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
