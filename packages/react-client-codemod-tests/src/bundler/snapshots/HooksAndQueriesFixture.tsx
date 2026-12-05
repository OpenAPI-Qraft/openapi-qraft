import type { OperationInfiniteData } from '@openapi-qraft/tanstack-query-react-types';
import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';

import {
  useQuery,
  useSuspenseQuery,
  useInfiniteQuery,
  useSuspenseInfiniteQuery,
  useMutation,
  useIsMutating,
  useMutationState,
  useQueries,
  useSuspenseQueries,
} from '@tanstack/react-query';
import { qraftShimSplitQueryOptions } from './qraft-migration-shims';

type AssertEqual<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
    ? true
    : false;

function assertType<T extends true>(_proof?: T): void {}

type GetPolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = GetPolicyOp['types']['parameters'];
type PolicyData = GetPolicyOp['types']['data'];
type PolicyKey = ReturnType<GetPolicyOp['getQueryKey']>;

type PatchPolicyOp = Services['approvalPolicies']['patchApprovalPoliciesId'];
type PatchPolicyParams = PatchPolicyOp['types']['parameters'];
type PatchPolicyBody = PatchPolicyOp['types']['body'];
type PatchPolicyContext = { readonly previousName: string };

type FilesOp = Services['files']['getFiles'];
type FilesParams = FilesOp['types']['parameters'];
type FilesData = FilesOp['types']['data'];
type FindAllData = Services['files']['findAll']['types']['data'];

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function HooksAndQueriesFixture({
  policyId,
  policyParams,
  patchPolicyParams,
  policySeed,
  filesParams,
  existingPolicyKey,
  sharedOpts,
  dynamicConfigs,
  dynamicSuspenseConfigs,
  mutationStateOpts,
  queriesOptsVar,
}: {
  policyId?: string;
  policyParams: PolicyParams;
  patchPolicyParams: PatchPolicyParams;
  policySeed: PolicyData;
  filesParams: FilesParams;
  existingPolicyKey: PolicyKey;
  sharedOpts: { readonly staleTime: number };
  dynamicConfigs: Array<{
    readonly parameters: PolicyParams;
    readonly staleTime?: number;
  }>;
  dynamicSuspenseConfigs: Array<{
    readonly parameters: PolicyParams;
    readonly staleTime?: number;
    readonly select?: (policy: PolicyData) => PolicyData;
  }>;
  mutationStateOpts?: {
    readonly filters?: {
      readonly status?: 'pending' | 'success' | 'error' | 'idle';
      readonly parameters?: PatchPolicyParams;
    };
  };
  queriesOptsVar: {
    readonly queries: Array<{
      readonly parameters: PolicyParams;
      readonly staleTime?: number;
    }>;
    readonly subscribed?: boolean;
  };
}) {
  const regularQuery =
    useQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams));
  assertType<AssertEqual<typeof regularQuery.data, PolicyData | undefined>>();

  const definedQuery = useQuery(
    api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, { initialData: policySeed })
  );
  assertType<AssertEqual<typeof definedQuery.data, PolicyData>>();

  const conditionalQuery = useQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: policyId ?? '' },
    header: DEFAULT_HEADER,
  }, { enabled: Boolean(policyId) }));
  assertType<
    AssertEqual<typeof conditionalQuery.data, PolicyData | undefined>
  >();

  const selectedQuery = useQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    select: (policy) => policy.path?.approval_policy_id ?? '',
  }));
  assertType<AssertEqual<typeof selectedQuery.data, string | undefined>>();

  const suspenseQuery =
    useSuspenseQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams));
  assertType<AssertEqual<typeof suspenseQuery.data, PolicyData>>();

  const optionalZeroArgQuery = useQuery(api.files.findAll.queryOptions());
  assertType<
    AssertEqual<typeof optionalZeroArgQuery.data, FindAllData | undefined>
  >();
  const optionalZeroArgSuspense = useSuspenseQuery(api.files.findAll.queryOptions());
  assertType<AssertEqual<typeof optionalZeroArgSuspense.data, FindAllData>>();

  const infiniteQuery = useInfiniteQuery(api.files.getFiles.infiniteQueryOptions(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }));
  assertType<
    AssertEqual<
      typeof infiniteQuery.data,
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >
  >();

  const suspenseInfiniteQuery = useSuspenseInfiniteQuery(api.files.getFiles.infiniteQueryOptions(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }));
  assertType<
    AssertEqual<
      typeof suspenseInfiniteQuery.data,
      OperationInfiniteData<FilesData, FilesParams>
    >
  >();

  const boundMutation =
    useMutation(
      api.approvalPolicies.patchApprovalPoliciesId.mutationOptions(patchPolicyParams)
    );
  const dynamicMutation =
    useMutation(api.approvalPolicies.patchApprovalPoliciesId.mutationOptions());
  const mutatingCount =
    useIsMutating(api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
      parameters: patchPolicyParams,
    }));
  assertType<AssertEqual<typeof mutatingCount, number>>();

  const allMutations =
    useMutationState({
      filters: api.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
    });
  const filteredMutations =
    useMutationState({
      filters: api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({ status: 'pending' }),
      select: (mutation) => mutation.state.status
    });

  const queriesLiteral = useQueries({
    queries: [api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
      staleTime: 5_000
    }), api.approvalPolicies.getApprovalPoliciesId.queryOptions(existingPolicyKey, {
      staleTime: 10_000
    })],

    combine: (results) =>
      results.map((result) => result.data?.path?.approval_policy_id ?? '')
  });
  assertType<AssertEqual<typeof queriesLiteral, string[]>>();

  const queriesMapped = useQueries({
    queries: ['p1', 'p2'].map((id) => (api.approvalPolicies.getApprovalPoliciesId.queryOptions({
      path: { approval_policy_id: id },
      header: DEFAULT_HEADER,
    }, {
      staleTime: 1_000
    })))
  });
  assertType<
    AssertEqual<(typeof queriesMapped)[number]['data'], PolicyData | undefined>
  >();

  const queriesSpread = useQueries({
    queries: [
      api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions({ ...sharedOpts, parameters: policyParams }))
    ]
  });
  assertType<
    AssertEqual<(typeof queriesSpread)[number]['data'], PolicyData | undefined>
  >();

  const queriesDynamic = useQueries({
    queries: dynamicConfigs.map(
      item => api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(item))
    )
  });
  assertType<
    AssertEqual<(typeof queriesDynamic)[number]['data'], PolicyData | undefined>
  >();

  const suspenseLiteral =
    useSuspenseQueries({
      queries: [
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams),
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(existingPolicyKey)
      ]
    });
  assertType<AssertEqual<(typeof suspenseLiteral)[0]['data'], PolicyData>>();
  assertType<AssertEqual<(typeof suspenseLiteral)[1]['data'], PolicyData>>();

  const suspenseSpread =
    useSuspenseQueries({
      queries: [
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions({ ...sharedOpts, parameters: policyParams }))
      ]
    });
  assertType<AssertEqual<(typeof suspenseSpread)[0]['data'], PolicyData>>();

  const suspenseDynamic =
    useSuspenseQueries({
      queries: dynamicSuspenseConfigs.map(
        item => api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(item))
      )
    });
  assertType<
    AssertEqual<(typeof suspenseDynamic)[number]['data'], PolicyData>
  >();

  const typedInfiniteQuery = useInfiniteQuery(
    api.files.getFiles.infiniteQueryOptions<FilesParams, number>(filesParams, {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      select: (data) => data.pages.length,
    })
  );
  assertType<AssertEqual<typeof typedInfiniteQuery.data, number | undefined>>();

  const typedMutation =
    useMutation(api.approvalPolicies.patchApprovalPoliciesId.mutationOptions<
      PatchPolicyBody,
      PatchPolicyContext
    >(patchPolicyParams, {
      onMutate: () => ({ previousName: 'old' }),
    }));
  assertType<
    AssertEqual<typeof typedMutation.context, PatchPolicyContext | undefined>
  >();
  assertType<
    AssertEqual<typeof typedMutation.variables, PatchPolicyBody | undefined>
  >();

  const typedMutationStates =
    useMutationState<string>({
      filters: api.approvalPolicies.patchApprovalPoliciesId.mutationFilter<PatchPolicyContext>({ status: 'pending' }),
      select: (mutation) => mutation.state.status
    });
  assertType<AssertEqual<typeof typedMutationStates, string[]>>();

  const dynamicMutationStates =
    useMutationState({
      ...mutationStateOpts,
      filters: api.approvalPolicies.patchApprovalPoliciesId.mutationFilter(mutationStateOpts?.filters)
    });
  const spreadSelectedMutationStates =
    useMutationState({
      ...mutationStateOpts,
      select: (mutation) => mutation.state.status,
      filters: api.approvalPolicies.patchApprovalPoliciesId.mutationFilter(mutationStateOpts?.filters)
    });
  assertType<
    AssertEqual<
      typeof spreadSelectedMutationStates,
      Array<'idle' | 'pending' | 'success' | 'error'>
    >
  >();

  const queriesFromOptsVar =
    useQueries({
      ...queriesOptsVar,

      queries: queriesOptsVar.queries.map(
        item => api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(item))
      )
    });
  assertType<
    AssertEqual<
      (typeof queriesFromOptsVar)[number]['data'],
      PolicyData | undefined
    >
  >();

  return {
    regularQuery,
    definedQuery,
    conditionalQuery,
    selectedQuery,
    suspenseQuery,
    optionalZeroArgQuery,
    optionalZeroArgSuspense,
    infiniteQuery,
    suspenseInfiniteQuery,
    boundMutation,
    dynamicMutation,
    mutatingCount,
    allMutations,
    filteredMutations,
    queriesLiteral,
    queriesMapped,
    queriesSpread,
    queriesDynamic,
    suspenseLiteral,
    suspenseSpread,
    suspenseDynamic,
    typedInfiniteQuery,
    typedMutation,
    typedMutationStates,
    dynamicMutationStates,
    spreadSelectedMutationStates,
    queriesFromOptsVar,
  };
}
