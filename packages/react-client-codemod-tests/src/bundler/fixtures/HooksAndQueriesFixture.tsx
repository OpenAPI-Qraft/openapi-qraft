import type { OperationInfiniteData } from '@openapi-qraft/tanstack-query-react-types';
import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';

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
    api.approvalPolicies.getApprovalPoliciesId.useQuery(policyParams);
  assertType<AssertEqual<typeof regularQuery.data, PolicyData | undefined>>();

  const definedQuery = api.approvalPolicies.getApprovalPoliciesId.useQuery(
    policyParams,
    { initialData: policySeed }
  );
  assertType<AssertEqual<typeof definedQuery.data, PolicyData>>();

  const conditionalQuery = api.approvalPolicies.getApprovalPoliciesId.useQuery(
    {
      path: { approval_policy_id: policyId ?? '' },
      header: DEFAULT_HEADER,
    },
    { enabled: Boolean(policyId) }
  );
  assertType<
    AssertEqual<typeof conditionalQuery.data, PolicyData | undefined>
  >();

  const selectedQuery = api.approvalPolicies.getApprovalPoliciesId.useQuery(
    policyParams,
    {
      select: (policy) => policy.path?.approval_policy_id ?? '',
    }
  );
  assertType<AssertEqual<typeof selectedQuery.data, string | undefined>>();

  const suspenseQuery =
    api.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery(policyParams);
  assertType<AssertEqual<typeof suspenseQuery.data, PolicyData>>();

  const optionalZeroArgQuery = api.files.findAll.useQuery();
  assertType<
    AssertEqual<typeof optionalZeroArgQuery.data, FindAllData | undefined>
  >();
  const optionalZeroArgSuspense = api.files.findAll.useSuspenseQuery();
  assertType<AssertEqual<typeof optionalZeroArgSuspense.data, FindAllData>>();

  const infiniteQuery = api.files.getFiles.useInfiniteQuery(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  });
  assertType<
    AssertEqual<
      typeof infiniteQuery.data,
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >
  >();

  const suspenseInfiniteQuery = api.files.getFiles.useSuspenseInfiniteQuery(
    filesParams,
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
    }
  );
  assertType<
    AssertEqual<
      typeof suspenseInfiniteQuery.data,
      OperationInfiniteData<FilesData, FilesParams>
    >
  >();

  const boundMutation =
    api.approvalPolicies.patchApprovalPoliciesId.useMutation(patchPolicyParams);
  const dynamicMutation =
    api.approvalPolicies.patchApprovalPoliciesId.useMutation();
  const mutatingCount =
    api.approvalPolicies.patchApprovalPoliciesId.useIsMutating({
      parameters: patchPolicyParams,
    });
  assertType<AssertEqual<typeof mutatingCount, number>>();

  const allMutations =
    api.approvalPolicies.patchApprovalPoliciesId.useMutationState();
  const filteredMutations =
    api.approvalPolicies.patchApprovalPoliciesId.useMutationState({
      filters: { status: 'pending' },
      select: (mutation) => mutation.state.status,
    });

  const queriesLiteral = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: [
      { parameters: policyParams, staleTime: 5_000 },
      { queryKey: existingPolicyKey, staleTime: 10_000 },
    ],
    combine: (results) =>
      results.map((result) => result.data?.path?.approval_policy_id ?? ''),
  });
  assertType<AssertEqual<typeof queriesLiteral, string[]>>();

  const queriesMapped = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: ['p1', 'p2'].map((id) => ({
      parameters: {
        path: { approval_policy_id: id },
        header: DEFAULT_HEADER,
      },
      staleTime: 1_000,
    })),
  });
  assertType<
    AssertEqual<(typeof queriesMapped)[number]['data'], PolicyData | undefined>
  >();

  const queriesSpread = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: [{ ...sharedOpts, parameters: policyParams }],
  });
  assertType<
    AssertEqual<(typeof queriesSpread)[number]['data'], PolicyData | undefined>
  >();

  const queriesDynamic = api.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: dynamicConfigs,
  });
  assertType<
    AssertEqual<(typeof queriesDynamic)[number]['data'], PolicyData | undefined>
  >();

  const suspenseLiteral =
    api.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
      queries: [{ parameters: policyParams }, { queryKey: existingPolicyKey }],
    });
  assertType<AssertEqual<(typeof suspenseLiteral)[0]['data'], PolicyData>>();
  assertType<AssertEqual<(typeof suspenseLiteral)[1]['data'], PolicyData>>();

  const suspenseSpread =
    api.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
      queries: [{ ...sharedOpts, parameters: policyParams }],
    });
  assertType<AssertEqual<(typeof suspenseSpread)[0]['data'], PolicyData>>();

  const suspenseDynamic =
    api.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
      queries: dynamicSuspenseConfigs,
    });
  assertType<
    AssertEqual<(typeof suspenseDynamic)[number]['data'], PolicyData>
  >();

  const typedInfiniteQuery = api.files.getFiles.useInfiniteQuery<
    FilesParams,
    FilesData,
    number
  >(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    select: (data) => data.pages.length,
  });
  assertType<AssertEqual<typeof typedInfiniteQuery.data, number | undefined>>();

  const typedMutation =
    api.approvalPolicies.patchApprovalPoliciesId.useMutation<
      PatchPolicyBody,
      PatchPolicyContext
    >(patchPolicyParams, {
      onMutate: () => ({ previousName: 'old' }),
    });
  assertType<
    AssertEqual<typeof typedMutation.context, PatchPolicyContext | undefined>
  >();
  assertType<
    AssertEqual<typeof typedMutation.variables, PatchPolicyBody | undefined>
  >();

  const typedMutationStates =
    api.approvalPolicies.patchApprovalPoliciesId.useMutationState<
      PatchPolicyContext,
      string
    >({
      filters: { status: 'pending' },
      select: (mutation) => mutation.state.status,
    });
  assertType<AssertEqual<typeof typedMutationStates, string[]>>();

  const dynamicMutationStates =
    api.approvalPolicies.patchApprovalPoliciesId.useMutationState(
      mutationStateOpts
    );
  const spreadSelectedMutationStates =
    api.approvalPolicies.patchApprovalPoliciesId.useMutationState({
      ...mutationStateOpts,
      select: (mutation) => mutation.state.status,
    });
  assertType<
    AssertEqual<
      typeof spreadSelectedMutationStates,
      Array<'idle' | 'pending' | 'success' | 'error'>
    >
  >();

  const queriesFromOptsVar =
    api.approvalPolicies.getApprovalPoliciesId.useQueries(queriesOptsVar);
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
