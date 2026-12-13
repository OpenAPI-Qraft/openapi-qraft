import type {
  IsFetchingQueryFilters,
  OperationError,
  OperationInfiniteData,
  QueryFiltersByParameters,
} from '@openapi-qraft/tanstack-query-react-types';
import type { Services } from '../generated/api';
import { api } from '../clients/apiClient';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';

import {
  qraftShimQueryFilter,
  qraftShimQueryParams,
  qraftShimInfiniteQueryParams,
  qraftShimSplitQueryOptions,
  qraftShimSplitInfiniteQueryOptions,
  qraftShimWithInfinitePages,
} from './qraft-migration-shims';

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
  const queryClient = useQueryClient();
  const fetchingHook = useIsFetching(qraftShimQueryFilter(api.files.getFiles.schema, dynamicFetchingFilter));
  assertType<AssertEqual<typeof fetchingHook, number>>();

  const cachedFromLiteral =
    queryClient.getQueryData(api.approvalPolicies.getApprovalPoliciesId.getQueryKey({
      path: { approval_policy_id: 'policy-1' },
      header: DEFAULT_HEADER,
    }));
  assertType<AssertEqual<typeof cachedFromLiteral, PolicyData | undefined>>();

  const cachedFromExplicitKey =
    queryClient.getQueryData(api.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams));
  assertType<
    AssertEqual<typeof cachedFromExplicitKey, PolicyData | undefined>
  >();

  const cachedFromUnion =
    queryClient.getQueryData(
      api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(paramsOrRegKey))
    );
  assertType<AssertEqual<typeof cachedFromUnion, PolicyData | undefined>>();

  const cachedZeroArgFindAll = queryClient.getQueryData(api.files.findAll.getQueryKey());
  assertType<
    AssertEqual<typeof cachedZeroArgFindAll, FindAllData | undefined>
  >();

  const cachedFromQueryOptionsKey =
    queryClient.getQueryData(api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
      .queryKey);
  assertType<
    AssertEqual<typeof cachedFromQueryOptionsKey, PolicyData | undefined>
  >();

  const cachedInfFromLiteral = queryClient.getQueryData(api.files.getFiles.getInfiniteQueryKey({
    query: { id__in: ['1'] },
    header: DEFAULT_HEADER,
  }));
  assertType<
    AssertEqual<
      typeof cachedInfFromLiteral,
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >
  >();

  const cachedInfFromUnion =
    queryClient.getQueryData(
      api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(paramsOrInfKey))
    );
  assertType<
    AssertEqual<
      typeof cachedInfFromUnion,
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >
  >();

  const runImperative = async () => {
    const findAllRes = await queryClient.query(api.files.findAll.queryOptions());
    const fetchedPolicy =
      await queryClient.fetchQuery(api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
        staleTime: 60_000
      }));
    assertType<AssertEqual<typeof fetchedPolicy, PolicyData>>();

    await queryClient.prefetchQuery(
      api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions({
        ...sharedOpts,
        parameters: policyParams,
      }))
    );
    const ensuredPolicy =
      await queryClient.ensureQueryData(
        api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions(legacyFetchOpts))
      );
    assertType<AssertEqual<typeof ensuredPolicy, PolicyData>>();
    const ensuredPolicyRevalidate =
      await queryClient.ensureQueryData({
        ...api.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
          staleTime: 60_000
        }),

        revalidateIfStale: true
      });
    assertType<AssertEqual<typeof ensuredPolicyRevalidate, PolicyData>>();
    const ensuredPolicyFromSpread =
      await queryClient.ensureQueryData({
        ...api.approvalPolicies.getApprovalPoliciesId.queryOptions(...qraftShimSplitQueryOptions({
          ...sharedOpts,
          parameters: policyParams
        })),

        revalidateIfStale: true
      });
    assertType<AssertEqual<typeof ensuredPolicyFromSpread, PolicyData>>();

    const infLiteralWithPages = await queryClient.infiniteQuery({
      ...api.files.getFiles.infiniteQueryOptions(filesParams, {
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: () => undefined
      }),

      pages: 2
    });
    await queryClient.fetchInfiniteQuery({
      ...api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
        ...sharedOpts,
        parameters: filesParams,
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: () => undefined
      })),

      pages: 2
    });
    await queryClient.prefetchInfiniteQuery(qraftShimWithInfinitePages(
      api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(infVarWithPages)),
      infVarWithPages
    ));
    await queryClient.ensureInfiniteQueryData((options => qraftShimWithInfinitePages(
      api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
      options
    ))(buildInfiniteFetchOpts(filesParams)));
    const fetchedInfFromSingleSpread =
      await queryClient.fetchInfiniteQuery(qraftShimWithInfinitePages(
        api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({ ...sharedInfiniteOpts })),
        sharedInfiniteOpts
      ));
    assertType<
      AssertEqual<typeof fetchedInfFromSingleSpread.pages, FilesData[]>
    >();
    const ensuredInfStatic = await queryClient.ensureInfiniteQueryData({
      ...api.files.getFiles.infiniteQueryOptions(filesParams, {
        initialPageParam: { query: { page: '1' } },
        getNextPageParam: () => undefined
      }),

      pages: 2,
      revalidateIfStale: true
    });
    assertType<AssertEqual<typeof ensuredInfStatic.pages, FilesData[]>>();
    const ensuredInfFromSpread =
      await queryClient.ensureInfiniteQueryData({
        ...api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
          ...sharedOpts,
          parameters: filesParams,
          initialPageParam: { query: { page: '1' } },
          getNextPageParam: () => undefined
        })),

        pages: 2,
        revalidateIfStale: true
      });
    assertType<AssertEqual<typeof ensuredInfFromSpread.pages, FilesData[]>>();
    const ensuredInfFromSingleSpread =
      await queryClient.ensureInfiniteQueryData({
        ...qraftShimWithInfinitePages(
          api.files.getFiles.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...sharedInfiniteOpts
          })),
          sharedInfiniteOpts
        ),

        revalidateIfStale: true
      });
    assertType<
      AssertEqual<typeof ensuredInfFromSingleSpread.pages, FilesData[]>
    >();

    await queryClient.invalidateQueries({
      queryKey: [api.files.getFiles.schema]
    });
    await queryClient.invalidateQueries(api.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: policyParams
    }));
    await queryClient.invalidateQueries(api.approvalPolicies.getApprovalPoliciesId.queryFilter({
      parameters: policyParams
    }));
    await queryClient.invalidateQueries(api.files.getFiles.infiniteQueryFilter({
      refetchType: 'active'
    }));
    await queryClient.cancelQueries(qraftShimQueryFilter(api.files.getFiles.schema, dynamicQueryFilter), {
      silent: true,
    });
    queryClient.removeQueries(qraftShimQueryFilter(api.files.getFiles.schema, dynamicQueryFilter));
    await queryClient.resetQueries(
      qraftShimQueryFilter(api.files.getFiles.schema, { queryKey: existingInfKey })
    );
    await queryClient.refetchQueries(qraftShimQueryFilter(api.approvalPolicies.getApprovalPoliciesId.schema, {
      queryKey: existingRegKey,
      exact: true,
    }));
    const fetchingCount = queryClient.isFetching(qraftShimQueryFilter(api.files.getFiles.schema, dynamicFetchingFilter));
    const mutatingCount =
      queryClient.isMutating(api.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
        parameters: patchPolicyParams,
      }));

    const updatedPolicy =
      queryClient.setQueryData(
        api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(paramsOrRegKey)),
        (prev) => {
          assertType<AssertEqual<typeof prev, PolicyData | undefined>>();
          return prev;
        }
      );
    assertType<AssertEqual<typeof updatedPolicy, PolicyData | undefined>>();

    const updatedInf = queryClient.setQueryData(
      api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(paramsOrInfKey)),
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
      queryClient.getQueryState(
        api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(paramsOrRegKey))
      );
    const infState = queryClient.getQueryState(
      api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(existingInfKey))
    );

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
