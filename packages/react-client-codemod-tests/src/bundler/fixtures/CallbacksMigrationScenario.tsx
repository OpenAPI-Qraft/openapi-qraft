import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks';
import {
  getQueryData as barrelGetQueryData,
  useMutation as barrelUseMutation,
  getMutationKey,
} from '@openapi-qraft/react/callbacks';
import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
import { getInfiniteQueryData } from '@openapi-qraft/react/callbacks/getInfiniteQueryData';
import { getQueryData } from '@openapi-qraft/react/callbacks/getQueryData';
import { invalidateQueries } from '@openapi-qraft/react/callbacks/invalidateQueries';
import { useInfiniteQuery } from '@openapi-qraft/react/callbacks/useInfiniteQuery';
import { useIsFetching } from '@openapi-qraft/react/callbacks/useIsFetching';
import { useIsMutating } from '@openapi-qraft/react/callbacks/useIsMutating';
import { useMutation } from '@openapi-qraft/react/callbacks/useMutation';
import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';
import { useState } from 'react';
import { queryClient } from '../clients/apiClient';
import { externalCallbacks } from '../clients/externalCallbacks';
import { services } from '../generated/api';
import { APIClientContext } from '../generated/context-api';

const DEFAULT_BASE_URL = 'https://api.sandbox.monite.com/v1';
const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

const reactContextCallbacks = {
  useQuery,
  useIsFetching,
};
const reactContextClient = qraftReactAPIClient(
  services,
  reactContextCallbacks,
  APIClientContext
);

const baseBarrelCallbacks = { getMutationKey };
const barrelCallbacks = {
  ...baseBarrelCallbacks,
  getQueryData: barrelGetQueryData,
  useMutation: barrelUseMutation,
};
const barrelClient = qraftAPIClient(services, barrelCallbacks, {
  requestFn,
  baseUrl: DEFAULT_BASE_URL,
  queryClient,
});

const inlineClient = qraftAPIClient(
  services,
  {
    fetchQuery,
    useQuery,
    useInfiniteQuery,
    useMutation,
    invalidateQueries,
    useIsMutating,
    getQueryData,
    getInfiniteQueryData,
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
    inlineClient.approvalPolicies.getApprovalPoliciesId.useQuery(policyParams);
  const infinite = inlineClient.files.getFiles.useInfiniteQuery(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: (lastPage) => {
      const page = Number(lastPage.query?.page ?? '1');
      return page < 2 ? { query: { page: String(page + 1) } } : undefined;
    },
  });
  const mutation =
    inlineClient.approvalPolicies.patchApprovalPoliciesId.useMutation(
      policyParams
    );
  const mutatingCount =
    inlineClient.approvalPolicies.patchApprovalPoliciesId.useIsMutating();
  const cachedPolicy =
    inlineClient.approvalPolicies.getApprovalPoliciesId.getQueryData(
      policyParams
    );
  const cachedInfinite =
    inlineClient.files.getFiles.getInfiniteQueryData(filesParams);

  const [probeId, setProbeId] = useState('idle');

  const handleProbeFetch = async () => {
    const data = await policyProbe.fetchQuery({
      parameters: {
        path: { approval_policy_id: `${policyId}-probe` },
        header: DEFAULT_HEADER,
      },
    });
    setProbeId(data.path?.approval_policy_id ?? 'missing');
  };

  const handleInvalidate = async () => {
    await inlineClient.approvalPolicies.getApprovalPoliciesId.invalidateQueries(
      {
        parameters: policyParams,
      }
    );
    await inlineClient.files.getFiles.invalidateQueries({ infinite: true });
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
    barrelClient.approvalPolicies.patchApprovalPoliciesId.useMutation(
      policyParams
    );

  const handleReadCached = () => {
    const cachedPolicy =
      barrelClient.approvalPolicies.getApprovalPoliciesId.getQueryData(
        policyParams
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
  const query = namespaceClient.approvalPolicies.getApprovalPoliciesId.useQuery(
    {
      path: { approval_policy_id: policyId },
      header: DEFAULT_HEADER,
    }
  );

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
      await externalClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
        parameters: {
          path: { approval_policy_id: policyId },
          header: DEFAULT_HEADER,
        },
      });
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
  const policyParams = {
    path: { approval_policy_id: policyId },
    header: DEFAULT_HEADER,
  } as const;

  const query =
    reactContextClient.approvalPolicies.getApprovalPoliciesId.useQuery(
      policyParams
    );
  const fetchingCount =
    reactContextClient.approvalPolicies.getApprovalPoliciesId.useIsFetching({
      parameters: policyParams,
    });

  return (
    <div>
      <div data-testid="cb-ctx-policy-id">
        {query.data?.path?.approval_policy_id ?? 'loading'}
      </div>
      <div data-testid="cb-ctx-fetching">{String(fetchingCount)}</div>
    </div>
  );
}
