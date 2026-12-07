import type { Services } from '../generated/api';
import { useState } from 'react';
import { api } from '../clients/apiClient';
import { useQueryClient } from '@tanstack/react-query';

import {
  qraftShimSplitQueryOptions,
  qraftShimSplitInfiniteQueryOptions,
  qraftShimWithInfinitePages,
} from './qraft-migration-shims';

type GetPolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = GetPolicyOp['types']['parameters'];
type PolicyKey = ReturnType<GetPolicyOp['getQueryKey']>;

type FilesOp = Services['files']['getFiles'];
type FilesParams = FilesOp['types']['parameters'];
type FilesData = FilesOp['types']['data'];

export interface FilesInfiniteFetchOptions {
  readonly parameters: FilesParams;
  readonly initialPageParam: { readonly query: { readonly page: string } };
  readonly getNextPageParam: (
    lastPage: FilesData
  ) => { readonly query: { readonly page: string } } | undefined;
  readonly pages: number;
  readonly staleTime?: number;
}

export type PolicyFetchOptions =
  | {
      readonly parameters: PolicyParams;
      readonly staleTime?: number;
    }
  | {
      readonly queryKey: PolicyKey;
      readonly staleTime?: number;
    };

export function ImperativeFetchView({
  fetchOpts,
}: {
  fetchOpts: PolicyFetchOptions;
}) {
  const queryClient = useQueryClient();
  const [fetchedId, setFetchedId] = useState<string>('idle');

  const handleFetch = async () => {
    const data =
      await queryClient.fetchQuery(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(fetchOpts))
      );
    setFetchedId(data.path?.approval_policy_id ?? 'missing');
  };

  return (
    <div>
      <div data-testid="fetched-id">{fetchedId}</div>
      <button type="button" onClick={() => void handleFetch()}>
        Fetch imperatively
      </button>
    </div>
  );
}

export function ImperativeInfiniteFetchView({
  infiniteOptsVar,
}: {
  infiniteOptsVar: FilesInfiniteFetchOptions;
}) {
  const queryClient = useQueryClient();
  const [fetchedPages, setFetchedPages] = useState<string>('idle');

  const handleFetchInfinite = async () => {
    const data = await queryClient.fetchInfiniteQuery(qraftShimWithInfinitePages(
      api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(infiniteOptsVar)),
      infiniteOptsVar
    ));
    setFetchedPages(data.pages.map((page) => page.query?.page ?? '').join(','));
  };

  return (
    <div>
      <div data-testid="fetched-infinite-pages">{fetchedPages}</div>
      <button type="button" onClick={() => void handleFetchInfinite()}>
        Fetch infinite imperatively
      </button>
    </div>
  );
}

export function ImperativeEnsureDataView({ params }: { params: PolicyParams }) {
  const queryClient = useQueryClient();
  const [ensuredId, setEnsuredId] = useState<string>('idle');

  const handleEnsure = async () => {
    const data =
      await queryClient.ensureQueryData({
        ...api.approvalPolicies.getApprovalPoliciesId.queryOptions(params),
        revalidateIfStale: true
      });
    setEnsuredId(data.path?.approval_policy_id ?? 'missing');
  };

  return (
    <div>
      <div data-testid="ensured-id">{ensuredId}</div>
      <button type="button" onClick={() => void handleEnsure()}>
        Ensure policy data
      </button>
    </div>
  );
}

export function ImperativeEnsureInfiniteDataView({
  filesParams,
}: {
  filesParams: FilesParams;
}) {
  const queryClient = useQueryClient();
  const [ensuredPages, setEnsuredPages] = useState<string>('idle');

  const handleEnsureInfinite = async () => {
    const data = await queryClient.ensureInfiniteQueryData({
      ...api.files.getFiles.infiniteQueryOptions(filesParams, {
        initialPageParam: { query: { page: '1' } },

        getNextPageParam: (lastPage) => {
          const currentPage = Number(lastPage.query?.page ?? '1');
          return currentPage < 2
            ? { query: { page: String(currentPage + 1) } }
            : undefined;
        }
      }),

      pages: 2,
      revalidateIfStale: true
    });
    setEnsuredPages(data.pages.map((page) => page.query?.page ?? '').join(','));
  };

  return (
    <div>
      <div data-testid="ensured-infinite-pages">{ensuredPages}</div>
      <button type="button" onClick={() => void handleEnsureInfinite()}>
        Ensure infinite files data
      </button>
    </div>
  );
}
