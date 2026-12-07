import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks';
import {
  getMutationKey,
  mutationOptions,
  getQueryKey,
} from '@openapi-qraft/react/callbacks';
import { useState, useContext } from 'react';
import { queryClient } from '../clients/apiClient';
import { externalCallbacks } from '../clients/externalCallbacks';
import { services } from '../generated/api';
import { APIClientContext } from '../generated/context-api';

import {
  useQuery as useQuery2,
  useInfiniteQuery as useInfiniteQuery2,
  useMutation as useMutation2,
  useIsMutating as useIsMutating2,
  useIsFetching as useIsFetching2,
} from '@tanstack/react-query';
import { qraftShimQueryParams, qraftShimInfiniteQueryParams } from './qraft-migration-shims';
import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';
import { queryFilter } from '@openapi-qraft/react/callbacks/queryFilter';
import { infiniteQueryOptions } from '@openapi-qraft/react/callbacks/infiniteQueryOptions';
import { mutationFilter } from '@openapi-qraft/react/callbacks/mutationFilter';
import { getInfiniteQueryKey } from '@openapi-qraft/react/callbacks/getInfiniteQueryKey';
import { infiniteQueryFilter } from '@openapi-qraft/react/callbacks/infiniteQueryFilter';

const DEFAULT_BASE_URL = 'https://api.sandbox.monite.com/v1';
const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

const reactContextCallbacks = {
  queryOptions,
  queryFilter,
};

const baseBarrelCallbacks = { getMutationKey };
const barrelCallbacks = {
  ...baseBarrelCallbacks,
  mutationOptions,
  getQueryKey,
};
const barrelClient = qraftAPIClient(services, barrelCallbacks, {
  requestFn,
  baseUrl: DEFAULT_BASE_URL,
  queryClient,
});

const inlineClient = qraftAPIClient(
  services,
  {
    queryOptions,
    infiniteQueryOptions,
    mutationOptions,
    mutationFilter,
    getQueryKey,
    getInfiniteQueryKey,
    queryFilter,
    infiniteQueryFilter,
  },
  {
    requestFn,
    baseUrl: DEFAULT_BASE_URL,
    queryClient,
  }
);
const policyProbe = inlineClient.approvalPolicies.getApprovalPoliciesId;

const namespaceClient = qraftAPIClient(services, allCallbacks, {
  requestFn,
  baseUrl: DEFAULT_BASE_URL,
  queryClient,
});

// TODO(@openapi-qraft/codemod): ensure callbacks imported from '../clients/externalCallbacks' includes: queryOptions
const externalClient = qraftAPIClient(services, externalCallbacks, {
  requestFn,
  baseUrl: DEFAULT_BASE_URL,
  queryClient,
});

export function InlineSubpathCallbacksView({ policyId }: { policyId: string }) {
  const policyParams = {
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  } as const;
  const filesParams = {
    query: { id__in: ['cb-1', 'cb-2'] },
    header: DEFAULT_HEADER,
  } as const;

  const query =
    useQuery2(
      inlineClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
    );
  const infinite = useInfiniteQuery2(inlineClient.files.getFiles.infiniteQueryOptions(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: (lastPage) => {
      const page = Number(lastPage.query?.page ?? '1');
      return page < 2 ? { query: { page: String(page + 1) } } : undefined;
    },
  }));
  const mutation =
    useMutation2(
      inlineClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(policyParams)
    );
  const mutatingCount =
    useIsMutating2(inlineClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter());
  const cachedPolicy =
    queryClient.getQueryData(
      inlineClient.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(policyParams))
    );
  const cachedInfinite =
    queryClient.getQueryData(
      inlineClient.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(filesParams))
    );

  const [probeId, setProbeId] = useState('idle');

  const handleProbeFetch = async () => {
    const data = await queryClient.fetchQuery(policyProbe.queryOptions({
      path: { approval_policy_id: `${policyId}-probe` },
      header: DEFAULT_HEADER,
    }));
    setProbeId(data.path?.approval_policy_id ?? 'missing');
  };

  const handleInvalidate = async () => {
    await queryClient.invalidateQueries(inlineClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: policyParams
    }));
    await queryClient.invalidateQueries(inlineClient.files.getFiles.infiniteQueryFilter());
  };

  return (
    <div>
      <div data-testid="cb-inline-policy-id">
        {query.data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <div data-testid="cb-inline-cached-policy-id">
        {cachedPolicy?.path?.approval_policy_id ?? 'none'}
      </div>
      <div data-testid="cb-inline-infinite-pages">
        {infinite.data?.pages.map((page) => page.query?.page ?? '').join(',') ??
          ''}
      </div>
      <div data-testid="cb-inline-cached-infinite-pages">
        {cachedInfinite?.pages
          .map((page) => page.query?.page ?? '')
          .join(',') ?? ''}
      </div>
      <div data-testid="cb-inline-mutating">{String(mutatingCount)}</div>
      <div data-testid="cb-inline-mutation">
        {mutation.data?.name ?? 'idle'}
      </div>
      <div data-testid="cb-inline-probe-id">{probeId}</div>
      <button type="button" onClick={() => void handleProbeFetch()}>
        Probe fetch
      </button>
      <button
        type="button"
        onClick={() =>
          mutation.mutate({
            name: 'Inline Updated',
            description: 'Migrated callbacks',
          })
        }
      >
        Patch inline policy
      </button>
      <button type="button" onClick={() => void handleInvalidate()}>
        Invalidate inline
      </button>
    </div>
  );
}

export function LocalBarrelCallbacksView({ policyId }: { policyId: string }) {
  const policyParams = {
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  } as const;

  const [cachedPolicyId, setCachedPolicyId] = useState('none');

  const mutationKey =
    barrelClient.approvalPolicies.patchApprovalPoliciesId.getMutationKey(
      policyParams
    );
  const mutation =
    useMutation2(
      barrelClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(policyParams)
    );

  const handleReadCached = () => {
    const cachedPolicy =
      queryClient.getQueryData(
        barrelClient.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(policyParams))
      );
    setCachedPolicyId(cachedPolicy?.path?.approval_policy_id ?? 'none');
  };

  return (
    <div>
      <div data-testid="cb-barrel-mutation-key">{mutationKey[0].url}</div>
      <div data-testid="cb-barrel-cached-policy-id">{cachedPolicyId}</div>
      <div data-testid="cb-barrel-mutation">
        {mutation.data?.name ?? 'idle'}
      </div>
      <button type="button" onClick={handleReadCached}>
        Read cached barrel policy
      </button>
      <button
        type="button"
        onClick={() =>
          mutation.mutate({
            name: 'Barrel Updated',
            description: 'Migrated barrel callbacks',
          })
        }
      >
        Patch barrel policy
      </button>
    </div>
  );
}

export function NamespaceCallbacksView({ policyId }: { policyId: string }) {
  const query = useQuery2(namespaceClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  }));

  return (
    <div data-testid="cb-ns-policy-id">
      {query.data?.path?.approval_policy_id ?? 'loading'}
    </div>
  );
}

export function ExternalCallbacksView({ policyId }: { policyId: string }) {
  const [fetchedId, setFetchedId] = useState('idle');

  const handleFetch = async () => {
    const data =
      await queryClient.fetchQuery(externalClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
        path: { approval_policy_id: policyId },
        header: DEFAULT_HEADER,
      }));
    setFetchedId(data.path?.approval_policy_id ?? 'missing');
  };

  return (
    <div>
      <div data-testid="cb-ext-policy-id">{fetchedId}</div>
      <button type="button" onClick={() => void handleFetch()}>
        Fetch external
      </button>
    </div>
  );
}

export function ReactContextCallbacksView({ policyId }: { policyId: string }) {
  const apiOptions = useContext(APIClientContext);
  const apiClient = qraftReactAPIClient(services, reactContextCallbacks, apiOptions!);
  const policyParams = {
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  } as const;

  const query =
    useQuery2(
      apiClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
    );
  const fetchingCount =
    useIsFetching2(apiClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: policyParams
    }));

  return (
    <div>
      <div data-testid="cb-ctx-policy-id">
        {query.data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <div data-testid="cb-ctx-fetching">{String(fetchingCount)}</div>
    </div>
  );
}
