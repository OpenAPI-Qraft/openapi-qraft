import type {
  IsFetchingQueryFilters,
  OperationError,
  OperationInfiniteData,
  QueryFiltersByParameters,
} from '@openapi-qraft/tanstack-query-react-types';
import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';

type AssertEqual<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
    ? true
    : false;

function assertType<T extends true>(_proof?: T): void {}

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicyParams = PolicyOp['types']['parameters'];
type PolicyData = PolicyOp['types']['data'];
type PolicyKey = ReturnType<PolicyOp['getQueryKey']>;

type PatchPolicyParams =
  Services['approvalPolicies']['patchApprovalPoliciesId']['types']['parameters'];

type FilesOp = Services['files']['getFiles'];
type FilesSchema = FilesOp['schema'];
type FilesParams = FilesOp['types']['parameters'];
type FilesData = FilesOp['types']['data'];
type FilesError = FilesOp['types']['error'];
type FilesInfKey = ReturnType<FilesOp['getInfiniteQueryKey']>;
type FindAllData = Services['files']['findAll']['types']['data'];

const DEFAULT_HEADER = { 'x-monite-version': '2023-06-04' } as const;

export function FetchFiltersCacheFixture({
  policyParams,
  patchPolicyParams,
  filesParams,
  sharedOpts,
  sharedInfiniteOpts,
  legacyFetchOpts,
  infVarWithPages,
  dynamicQueryFilter,
  dynamicFetchingFilter,
  paramsOrRegKey,
  paramsOrInfKey,
  existingRegKey,
  existingInfKey,
}: {
  policyParams: PolicyParams;
  patchPolicyParams: PatchPolicyParams;
  filesParams: FilesParams;
  sharedOpts: { readonly staleTime: number };
  sharedInfiniteOpts: {
    readonly parameters: FilesParams;
    readonly initialPageParam: { readonly query: { readonly page: string } };
    readonly getNextPageParam: () => undefined;
    readonly staleTime?: number;
  };
  legacyFetchOpts:
    | {
        readonly parameters: PolicyParams;
        readonly staleTime?: number;
      }
    | {
        readonly queryKey: PolicyKey;
        readonly staleTime?: number;
      };
  infVarWithPages: {
    readonly parameters: FilesParams;
    readonly initialPageParam: { readonly query: { readonly page: string } };
    readonly getNextPageParam: () => undefined;
    readonly pages: number;
    readonly staleTime?: number;
  };
  dynamicQueryFilter: QueryFiltersByParameters<
    FilesSchema,
    FilesData,
    false,
    FilesParams,
    OperationError<FilesError>
  >;
  dynamicFetchingFilter: IsFetchingQueryFilters<
    FilesSchema,
    FilesData,
    boolean,
    FilesParams,
    OperationError<FilesError>
  >;
  paramsOrRegKey: PolicyParams | PolicyKey;
  paramsOrInfKey: FilesParams | FilesInfKey;
  existingRegKey: PolicyKey;
  existingInfKey: FilesInfKey;
}) {
  const fetchingHook = api.files.getFiles.useIsFetching(dynamicFetchingFilter);
  assertType<AssertEqual<typeof fetchingHook, number>>();

  const cachedFromLiteral =
    api.approvalPolicies.getApprovalPoliciesId.getQueryData({
      path: { approval_policy_id: 'policy-1' },
      header: DEFAULT_HEADER,
    });
  assertType<AssertEqual<typeof cachedFromLiteral, PolicyData | undefined>>();

  const cachedFromExplicitKey =
    api.approvalPolicies.getApprovalPoliciesId.getQueryData(
      api.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams)
    );
  assertType<
    AssertEqual<typeof cachedFromExplicitKey, PolicyData | undefined>
  >();

  const cachedFromUnion =
    api.approvalPolicies.getApprovalPoliciesId.getQueryData(paramsOrRegKey);
  assertType<AssertEqual<typeof cachedFromUnion, PolicyData | undefined>>();

  const cachedZeroArgFindAll = api.files.findAll.getQueryData();
  assertType<
    AssertEqual<typeof cachedZeroArgFindAll, FindAllData | undefined>
  >();

  const cachedFromQueryOptionsKey =
    api.approvalPolicies.getApprovalPoliciesId.getQueryData(
      api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
        .queryKey
    );
  assertType<
    AssertEqual<typeof cachedFromQueryOptionsKey, PolicyData | undefined>
  >();

  const cachedInfFromLiteral = api.files.getFiles.getInfiniteQueryData({
    query: { id__in: ['1'] },
    header: DEFAULT_HEADER,
  });
  assertType<
    AssertEqual<
      typeof cachedInfFromLiteral,
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >
  >();

  const cachedInfFromUnion =
    api.files.getFiles.getInfiniteQueryData(paramsOrInfKey);
  assertType<
    AssertEqual<
      typeof cachedInfFromUnion,
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >
  >();

  const runImperative = async () => {
    const findAllRes = await api.files.findAll.query();
    const fetchedPolicy =
      await api.approvalPolicies.getApprovalPoliciesId.fetchQuery({
        parameters: policyParams,
        staleTime: 60_000,
      });
    assertType<AssertEqual<typeof fetchedPolicy, PolicyData>>();

    await api.approvalPolicies.getApprovalPoliciesId.prefetchQuery({
      ...sharedOpts,
      parameters: policyParams,
    });
    const ensuredPolicy =
      await api.approvalPolicies.getApprovalPoliciesId.ensureQueryData(
        legacyFetchOpts
      );
    assertType<AssertEqual<typeof ensuredPolicy, PolicyData>>();
    const ensuredPolicyRevalidate =
      await api.approvalPolicies.getApprovalPoliciesId.ensureQueryData({
        parameters: policyParams,
        staleTime: 60_000,
        revalidateIfStale: true,
      });
    assertType<AssertEqual<typeof ensuredPolicyRevalidate, PolicyData>>();
    const ensuredPolicyFromSpread =
      await api.approvalPolicies.getApprovalPoliciesId.ensureQueryData({
        ...sharedOpts,
        parameters: policyParams,
        revalidateIfStale: true,
      });
    assertType<AssertEqual<typeof ensuredPolicyFromSpread, PolicyData>>();

    const infLiteralWithPages = await api.files.getFiles.infiniteQuery({
      parameters: filesParams,
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      pages: 2,
    });
    await api.files.getFiles.fetchInfiniteQuery({
      ...sharedOpts,
      parameters: filesParams,
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      pages: 2,
    });
    await api.files.getFiles.prefetchInfiniteQuery(infVarWithPages);
    await api.files.getFiles.ensureInfiniteQueryData(
      buildInfiniteFetchOpts(filesParams)
    );
    const fetchedInfFromSingleSpread =
      await api.files.getFiles.fetchInfiniteQuery({ ...sharedInfiniteOpts });
    assertType<
      AssertEqual<typeof fetchedInfFromSingleSpread.pages, FilesData[]>
    >();
    const ensuredInfStatic = await api.files.getFiles.ensureInfiniteQueryData({
      parameters: filesParams,
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      pages: 2,
      revalidateIfStale: true,
    });
    assertType<AssertEqual<typeof ensuredInfStatic.pages, FilesData[]>>();
    const ensuredInfFromSpread =
      await api.files.getFiles.ensureInfiniteQueryData({
        ...sharedOpts,
        parameters: filesParams,
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: () => undefined,
        pages: 2,
        revalidateIfStale: true,
      });
    assertType<AssertEqual<typeof ensuredInfFromSpread.pages, FilesData[]>>();
    const ensuredInfFromSingleSpread =
      await api.files.getFiles.ensureInfiniteQueryData({
        ...sharedInfiniteOpts,
        revalidateIfStale: true,
      });
    assertType<
      AssertEqual<typeof ensuredInfFromSingleSpread.pages, FilesData[]>
    >();

    await api.files.getFiles.invalidateQueries();
    await api.approvalPolicies.getApprovalPoliciesId.invalidateQueries({
      parameters: policyParams,
    });
    await api.approvalPolicies.getApprovalPoliciesId.invalidateQueries({
      infinite: false,
      parameters: policyParams,
    });
    await api.files.getFiles.invalidateQueries({
      infinite: true,
      refetchType: 'active',
    });
    await api.files.getFiles.cancelQueries(dynamicQueryFilter, {
      silent: true,
    });
    api.files.getFiles.removeQueries(dynamicQueryFilter);
    await api.files.getFiles.resetQueries({ queryKey: existingInfKey });
    await api.approvalPolicies.getApprovalPoliciesId.refetchQueries({
      queryKey: existingRegKey,
      exact: true,
    });
    const fetchingCount = api.files.getFiles.isFetching(dynamicFetchingFilter);
    const mutatingCount =
      api.approvalPolicies.patchApprovalPoliciesId.isMutating({
        parameters: patchPolicyParams,
      });

    const updatedPolicy =
      api.approvalPolicies.getApprovalPoliciesId.setQueryData(
        paramsOrRegKey,
        (prev) => {
          assertType<AssertEqual<typeof prev, PolicyData | undefined>>();
          return prev;
        }
      );
    assertType<AssertEqual<typeof updatedPolicy, PolicyData | undefined>>();

    const updatedInf = api.files.getFiles.setInfiniteQueryData(
      paramsOrInfKey,
      (prev) => {
        assertType<
          AssertEqual<
            typeof prev,
            OperationInfiniteData<FilesData, FilesParams> | undefined
          >
        >();
        return prev;
      }
    );
    assertType<
      AssertEqual<
        typeof updatedInf,
        OperationInfiniteData<FilesData, FilesParams> | undefined
      >
    >();

    const policyState =
      api.approvalPolicies.getApprovalPoliciesId.getQueryState(paramsOrRegKey);
    const infState = api.files.getFiles.getInfiniteQueryState(existingInfKey);

    // Intentionally unmigrated methods preserved to retain Qraft type inference
    const allPolicyQueries =
      api.approvalPolicies.getApprovalPoliciesId.getQueriesData();
    const updatedQueries =
      api.approvalPolicies.getApprovalPoliciesId.setQueriesData(
        { parameters: policyParams },
        (prev) =>
          prev
            ? {
                ...prev,
                ...(prev.query?.items_order
                  ? { query: { items_order: [...prev.query.items_order] } }
                  : {}),
              }
            : undefined
      );
    const mutationEntries = api.approvalPolicies.patchApprovalPoliciesId
      .getMutationCache()
      .findAll();

    return {
      findAllRes,
      fetchedPolicy,
      ensuredPolicy,
      ensuredPolicyRevalidate,
      ensuredPolicyFromSpread,
      infLiteralWithPages,
      fetchedInfFromSingleSpread,
      ensuredInfStatic,
      ensuredInfFromSpread,
      ensuredInfFromSingleSpread,
      fetchingCount,
      mutatingCount,
      updatedPolicy,
      updatedInf,
      policyState,
      infState,
      allPolicyQueries,
      updatedQueries,
      mutationEntries,
    };
  };

  return {
    fetchingHook,
    cachedFromLiteral,
    cachedFromExplicitKey,
    cachedFromUnion,
    cachedZeroArgFindAll,
    cachedFromQueryOptionsKey,
    cachedInfFromLiteral,
    cachedInfFromUnion,
    runImperative,
  };
}

function buildInfiniteFetchOpts(filesParams: FilesParams) {
  return {
    parameters: filesParams,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    pages: 2,
  };
}
