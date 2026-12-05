import type { Services } from '../generated/api';
import { useState } from 'react';
import { api } from '../clients/apiClient';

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
  const [fetchedId, setFetchedId] = useState<string>('idle');

  const handleFetch = async () => {
    const data =
      await api.approvalPolicies.getApprovalPoliciesId.fetchQuery(fetchOpts);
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
  const [fetchedPages, setFetchedPages] = useState<string>('idle');

  const handleFetchInfinite = async () => {
    const data = await api.files.getFiles.fetchInfiniteQuery(infiniteOptsVar);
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
