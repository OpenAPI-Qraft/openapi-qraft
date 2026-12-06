import type {
  DeepReadonly,
  IsFetchingQueryFilters,
  OperationError,
  OperationInfiniteData,
  QueryFiltersByParameters,
  ServiceOperationFetchInfiniteQueryOptions,
  ServiceOperationFetchQueryOptions,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type { Services } from './generated/api';
import { requestFn } from '@openapi-qraft/react';
import {
  QueryClient,
  useInfiniteQuery,
  useIsFetching,
  useQueries,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { expectTypeOf } from 'vitest';
import { createAPIClient } from './generated/api';
import {
  qraftShimInfiniteQueryParams,
  qraftShimQueryFilter,
  qraftShimQueryParams,
  qraftShimSplitInfiniteQueryOptions,
  qraftShimSplitQueryOptions,
  qraftShimWithInfinitePages,
} from './snapshots/qraft-migration-shims';

type RegularOperationQueryKeyTuple<TParams = unknown> = readonly [
  { readonly url: string; readonly method: string; readonly infinite: false },
  TParams,
];

type InfiniteOperationQueryKeyTuple<TParams = unknown> = readonly [
  { readonly url: string; readonly method: string; readonly infinite: true },
  TParams,
];

const queryClient = new QueryClient();
const api = createAPIClient({
  requestFn,
  baseUrl: 'https://api.sandbox.monite.com/v1',
  queryClient,
});

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicySchema = PolicyOp['schema'];
type PolicyParams = PolicyOp['types']['parameters'];
type PolicyData = PolicyOp['types']['data'];
type PolicyError = PolicyOp['types']['error'];

type FilesOp = Services['files']['getFiles'];
type FilesSchema = FilesOp['schema'];
type FilesParams = FilesOp['types']['parameters'];
type FilesData = FilesOp['types']['data'];
type FilesError = FilesOp['types']['error'];

type FindAllOp = Services['files']['findAll'];
type FindAllParams = FindAllOp['types']['parameters'];
type FindAllData = FindAllOp['types']['data'];

declare const policyParams: PolicyParams;
declare const filesParams: FilesParams;
declare const policyData: PolicyData;
declare const sharedOpts: { staleTime: number };

// ============================================================================
// 1. Structural regular/infinite key matching & DataTag preservation
// ============================================================================

const taggedRegKey =
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams);
declare const untaggedRegKey: ServiceOperationQueryKey<
  PolicySchema,
  PolicyParams
>;
const constUntaggedRegKey = [
  {
    url: '/approval_policies/{approval_policy_id}',
    method: 'get',
    infinite: false,
  },
  policyParams,
] as const;

const cachedFromTagged = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(taggedRegKey)
  )
);
expectTypeOf(cachedFromTagged).toEqualTypeOf<PolicyData | undefined>();

const cachedFromUntagged = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(untaggedRegKey)
  )
);
expectTypeOf(cachedFromUntagged).toEqualTypeOf<PolicyData | undefined>();

const cachedFromConstUntagged = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(constUntaggedRegKey)
  )
);
expectTypeOf(cachedFromConstUntagged).toEqualTypeOf<PolicyData | undefined>();

const cachedFromParams = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(policyParams)
  )
);
expectTypeOf(cachedFromParams).toEqualTypeOf<PolicyData | undefined>();

const updatedPolicy = queryClient.setQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(taggedRegKey)
  ),
  (prev) => {
    expectTypeOf(prev).toEqualTypeOf<PolicyData | undefined>();
    return prev;
  }
);
expectTypeOf(updatedPolicy).toEqualTypeOf<PolicyData | undefined>();

const policyState = queryClient.getQueryState(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(taggedRegKey)
  )
);
expectTypeOf(policyState?.data).toEqualTypeOf<PolicyData | undefined>();

declare const paramsOrRegKey: PolicyParams | typeof taggedRegKey;
const cachedFromUnion = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(paramsOrRegKey)
  )
);
expectTypeOf(cachedFromUnion).toEqualTypeOf<PolicyData | undefined>();

declare const optionalParamsOrKey:
  | FindAllParams
  | ReturnType<FindAllOp['getQueryKey']>
  | undefined;
const cachedOptional = queryClient.getQueryData(
  api.files.findAll.getQueryKey(qraftShimQueryParams(optionalParamsOrKey))
);
expectTypeOf(cachedOptional).toEqualTypeOf<FindAllData | undefined>();

const taggedInfKey = api.files.getFiles.getInfiniteQueryKey(filesParams);
declare const untaggedInfKey: ServiceOperationInfiniteQueryKey<
  FilesSchema,
  FilesParams
>;
const constUntaggedInfKey = [
  { url: '/files', method: 'get', infinite: true },
  filesParams,
] as const;

const cachedInfFromTagged = queryClient.getQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(taggedInfKey)
  )
);
expectTypeOf(cachedInfFromTagged).toEqualTypeOf<
  OperationInfiniteData<FilesData, FilesParams> | undefined
>();

const cachedInfFromUntagged = queryClient.getQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(untaggedInfKey)
  )
);
expectTypeOf(cachedInfFromUntagged).toEqualTypeOf<
  OperationInfiniteData<FilesData, FilesParams> | undefined
>();

const cachedInfFromConstUntagged = queryClient.getQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(constUntaggedInfKey)
  )
);
expectTypeOf(cachedInfFromConstUntagged).toEqualTypeOf<
  OperationInfiniteData<FilesData, FilesParams> | undefined
>();

queryClient.setQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(taggedInfKey)
  ),
  (prev) => {
    expectTypeOf(prev).toEqualTypeOf<
      OperationInfiniteData<FilesData, FilesParams> | undefined
    >();
    return prev;
  }
);

// Cross-kind rejection
// @ts-expect-error tagged infinite key passed to qraftShimQueryParams must fail getQueryKey
api.files.getFiles.getQueryKey(qraftShimQueryParams(taggedInfKey));
// @ts-expect-error untagged infinite key passed to qraftShimQueryParams must fail getQueryKey
api.files.getFiles.getQueryKey(qraftShimQueryParams(untaggedInfKey));
api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error tagged regular key passed to qraftShimInfiniteQueryParams must fail getInfiniteQueryKey
  qraftShimInfiniteQueryParams(api.files.getFiles.getQueryKey(filesParams))
);
api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error untagged regular key passed to qraftShimInfiniteQueryParams must fail getInfiniteQueryKey
  qraftShimInfiniteQueryParams([
    { url: '/files', method: 'get', infinite: false },
    filesParams,
  ] as const)
);

// ============================================================================
// 2. ...qraftShimSplitQueryOptions overload resolution & inference
// ============================================================================

const zeroArgQuery = useQuery(
  api.files.findAll.queryOptions(...qraftShimSplitQueryOptions())
);
expectTypeOf(zeroArgQuery.data).toEqualTypeOf<FindAllData | undefined>();

const optionsOnlyQuery = useQuery(
  api.files.findAll.queryOptions(
    ...qraftShimSplitQueryOptions({ staleTime: 5_000 })
  )
);
expectTypeOf(optionsOnlyQuery.data).toEqualTypeOf<FindAllData | undefined>();

const undefArgQuery = useQuery(
  api.files.findAll.queryOptions(...qraftShimSplitQueryOptions(undefined))
);
expectTypeOf(undefArgQuery.data).toEqualTypeOf<FindAllData | undefined>();

const undefSuspenseQuery = useSuspenseQuery(
  api.files.findAll.queryOptions(...qraftShimSplitQueryOptions(undefined))
);
expectTypeOf(undefSuspenseQuery.data).toEqualTypeOf<FindAllData>();

const definedQuery = useQuery(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions({
      ...sharedOpts,
      parameters: policyParams,
      initialData: policyData,
    })
  )
);
expectTypeOf(definedQuery.data).toEqualTypeOf<PolicyData>();

declare const maybeDefinedFindAll:
  | { parameters?: FindAllParams; initialData: FindAllData }
  | undefined;
const maybeDefinedQuery = useQuery(
  api.files.findAll.queryOptions(
    ...qraftShimSplitQueryOptions(maybeDefinedFindAll)
  )
);
expectTypeOf(maybeDefinedQuery.data).toEqualTypeOf<FindAllData | undefined>();

declare const maybeRequiredOpts: { parameters: PolicyParams } | undefined;
api.approvalPolicies.getApprovalPoliciesId.queryOptions(
  // @ts-expect-error undefined options cannot satisfy required parameters
  ...qraftShimSplitQueryOptions(maybeRequiredOpts)
);

const enumParamQuery = useQuery(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions({
      ...sharedOpts,
      parameters: {
        path: { approval_policy_id: '1' },
        header: { 'x-monite-version': '2023-06-04' },
        query: { items_order: ['asc'] },
      },
      staleTime: 'static',
    })
  )
);
expectTypeOf(enumParamQuery.data).toEqualTypeOf<PolicyData | undefined>();

declare const dynamicSuspenseConfigs: Array<{
  parameters: PolicyParams;
  staleTime?: number;
  select: (policy: PolicyData) => string;
}>;
const _suspenseResults = useSuspenseQueries({
  queries: dynamicSuspenseConfigs.map((item) =>
    api.approvalPolicies.getApprovalPoliciesId.queryOptions(
      ...qraftShimSplitQueryOptions(item)
    )
  ),
});
expectTypeOf<
  (typeof _suspenseResults)[number]['data']
>().toEqualTypeOf<string>();

const queriesResults = useQueries({
  queries: [
    api.approvalPolicies.getApprovalPoliciesId.queryOptions(
      ...qraftShimSplitQueryOptions({
        ...sharedOpts,
        parameters: policyParams,
        select: (policy: PolicyData) =>
          policy.path?.approval_policy_id?.length ?? 0,
      })
    ),
    api.approvalPolicies.getApprovalPoliciesId.queryOptions(
      ...qraftShimSplitQueryOptions({
        ...sharedOpts,
        queryKey: taggedRegKey,
      })
    ),
  ],
});
expectTypeOf(queriesResults[0].data).toEqualTypeOf<number | undefined>();
expectTypeOf(queriesResults[1].data).toEqualTypeOf<PolicyData | undefined>();

declare const legacyFetchOpts: ServiceOperationFetchQueryOptions<
  PolicySchema,
  PolicyData,
  PolicyParams,
  OperationError<PolicyError>
>;
const fetchedPolicy = queryClient.fetchQuery(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions(legacyFetchOpts)
  )
);
expectTypeOf(fetchedPolicy).toEqualTypeOf<Promise<PolicyData>>();
void queryClient.prefetchQuery(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions(legacyFetchOpts)
  )
);
const ensuredPolicy = queryClient.ensureQueryData(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions(legacyFetchOpts)
  )
);
expectTypeOf(ensuredPolicy).toEqualTypeOf<Promise<PolicyData>>();
const executedPolicy = queryClient.query(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions(legacyFetchOpts)
  )
);
expectTypeOf(executedPolicy).toEqualTypeOf<Promise<PolicyData>>();

// ============================================================================
// 3. ...qraftShimSplitInfiniteQueryOptions + qraftShimWithInfinitePages
// ============================================================================

declare const infVarWithPages: {
  parameters: FilesParams;
  initialPageParam: { query: { page: string } };
  getNextPageParam: () => undefined;
  pages: number;
  staleTime?: number;
};
const infWithPagesResult = qraftShimWithInfinitePages(
  api.files.getFiles.infiniteQueryOptions(
    ...qraftShimSplitInfiniteQueryOptions(infVarWithPages)
  ),
  infVarWithPages
);
expectTypeOf(infWithPagesResult.pages).toEqualTypeOf<number>();
void queryClient.fetchInfiniteQuery(infWithPagesResult);
void queryClient.prefetchInfiniteQuery(infWithPagesResult);
void queryClient.ensureInfiniteQueryData(infWithPagesResult);
void queryClient.infiniteQuery(infWithPagesResult);

declare const infVarOptionalPages: {
  parameters: FilesParams;
  initialPageParam: { query: { page: string } };
  getNextPageParam: () => undefined;
  pages?: number;
};
const infOptPagesResult = qraftShimWithInfinitePages(
  api.files.getFiles.infiniteQueryOptions(
    ...qraftShimSplitInfiniteQueryOptions(infVarOptionalPages)
  ),
  infVarOptionalPages
);
expectTypeOf(infOptPagesResult.pages).toEqualTypeOf<number | undefined>();
void queryClient.fetchInfiniteQuery(infOptPagesResult);

declare const infVarNullable:
  | {
      parameters: FilesParams;
      initialPageParam: { query: { page: string } };
      getNextPageParam: () => undefined;
      pages: number;
    }
  | undefined;
const infNullableResult = qraftShimWithInfinitePages(
  api.files.getFiles.infiniteQueryOptions(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }),
  infVarNullable
);
expectTypeOf(infNullableResult.pages).toEqualTypeOf<number | undefined>();
void queryClient.fetchInfiniteQuery(infNullableResult);

declare const infVarNoPages: {
  parameters: FilesParams;
  initialPageParam: { query: { page: string } };
  getNextPageParam: () => undefined;
};
const infNoPagesResult = qraftShimWithInfinitePages(
  api.files.getFiles.infiniteQueryOptions(
    ...qraftShimSplitInfiniteQueryOptions(infVarNoPages)
  ),
  infVarNoPages
);
void queryClient.fetchInfiniteQuery(infNoPagesResult);

const infFromKeyHook = useInfiniteQuery(
  api.files.getFiles.infiniteQueryOptions(
    ...qraftShimSplitInfiniteQueryOptions({
      queryKey: taggedInfKey,
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      select: (
        data: OperationInfiniteData<FilesData, DeepReadonly<FilesParams>>
      ) => data.pages.length,
    })
  )
);
expectTypeOf(infFromKeyHook.data).toEqualTypeOf<number | undefined>();

const infSuspenseZero = useSuspenseInfiniteQuery(
  api.files.findAll.infiniteQueryOptions(
    ...qraftShimSplitInfiniteQueryOptions({
      getNextPageParam: () => undefined,
    })
  )
);
expectTypeOf(infSuspenseZero.data).toEqualTypeOf<
  OperationInfiniteData<FindAllData, FindAllParams>
>();

// Confirm ServiceOperationFetchInfiniteQueryOptions union with infiniteQueryOptions works for parameters/queryKey
declare const legacyFetchInf: ServiceOperationFetchInfiniteQueryOptions<
  FilesSchema,
  FilesData,
  FilesParams,
  FilesParams,
  OperationError<FilesError>
>;
void legacyFetchInf;

// ============================================================================
// 4. qraftShimQueryFilter with queryClient & useIsFetching
// ============================================================================

declare const typedInvalidateFilter: QueryFiltersByParameters<
  FilesSchema,
  FilesData,
  false,
  FilesParams,
  OperationError<FilesError>
>;
declare const typedIsFetchingFilter: IsFetchingQueryFilters<
  FilesSchema,
  FilesData,
  boolean,
  FilesParams,
  OperationError<FilesError>
>;

void queryClient.invalidateQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, typedInvalidateFilter)
);
void queryClient.cancelQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, typedInvalidateFilter)
);
queryClient.removeQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, typedInvalidateFilter)
);
void queryClient.resetQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, typedInvalidateFilter)
);
void queryClient.refetchQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, typedInvalidateFilter)
);
void queryClient.invalidateQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, undefined)
);
void queryClient.invalidateQueries(
  qraftShimQueryFilter(api.files.getFiles.schema)
);
void queryClient.invalidateQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, {
    infinite: true,
    refetchType: 'active',
  })
);
void queryClient.invalidateQueries(
  qraftShimQueryFilter(api.files.getFiles.schema, {
    queryKey: taggedInfKey,
    exact: true,
  })
);

void queryClient.isFetching(
  qraftShimQueryFilter(api.files.getFiles.schema, typedIsFetchingFilter)
);
void useIsFetching(
  qraftShimQueryFilter(api.files.getFiles.schema, typedIsFetchingFilter)
);
void useIsFetching(qraftShimQueryFilter(api.files.getFiles.schema, undefined));
void useIsFetching(
  qraftShimQueryFilter(api.files.getFiles.schema, {
    infinite: false,
    type: 'active',
  })
);

// ============================================================================
// 5. TSDoc narrowing checks: Mode A (reject QueryKey) & Mode B (reject params)
// ============================================================================

declare const infUnion: FilesParams | typeof taggedInfKey;

// Baseline: un-narrowed shims accept QueryKey tuples, params, and unions cleanly.
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParams(taggedRegKey)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParams(untaggedRegKey)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParams(policyParams)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParams(paramsOrRegKey)
);

api.files.getFiles.getInfiniteQueryKey(
  qraftShimInfiniteQueryParams(taggedInfKey)
);
api.files.getFiles.getInfiniteQueryKey(
  qraftShimInfiniteQueryParams(untaggedInfKey)
);
api.files.getFiles.getInfiniteQueryKey(
  qraftShimInfiniteQueryParams(filesParams)
);
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(infUnion));

// Mode A (Step 1 in TSDoc): reject QueryKey call sites, allow parameters call sites.
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  // @ts-expect-error Mode A rejects tagged regular QueryKey tuple
  qraftShimQueryParamsRejectKeys(taggedRegKey)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  // @ts-expect-error Mode A rejects untagged regular QueryKey tuple
  qraftShimQueryParamsRejectKeys(untaggedRegKey)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParamsRejectKeys(policyParams)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  // @ts-expect-error Mode A rejects union containing a regular QueryKey tuple
  qraftShimQueryParamsRejectKeys(paramsOrRegKey)
);

api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error Mode A rejects tagged infinite QueryKey tuple
  qraftShimInfiniteQueryParamsRejectKeys(taggedInfKey)
);
api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error Mode A rejects untagged infinite QueryKey tuple
  qraftShimInfiniteQueryParamsRejectKeys(untaggedInfKey)
);
api.files.getFiles.getInfiniteQueryKey(
  qraftShimInfiniteQueryParamsRejectKeys(filesParams)
);
api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error Mode A rejects union containing an infinite QueryKey tuple
  qraftShimInfiniteQueryParamsRejectKeys(infUnion)
);

// Mode B (Step 2 in TSDoc): reject parameters call sites, allow QueryKey call sites.
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParamsRejectParams(taggedRegKey)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  qraftShimQueryParamsRejectParams(untaggedRegKey)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  // @ts-expect-error Mode B rejects regular parameters object
  qraftShimQueryParamsRejectParams(policyParams)
);
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
  // @ts-expect-error Mode B rejects union containing regular parameters object
  qraftShimQueryParamsRejectParams(paramsOrRegKey)
);

api.files.getFiles.getInfiniteQueryKey(
  qraftShimInfiniteQueryParamsRejectParams(taggedInfKey)
);
api.files.getFiles.getInfiniteQueryKey(
  qraftShimInfiniteQueryParamsRejectParams(untaggedInfKey)
);
api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error Mode B rejects infinite parameters object
  qraftShimInfiniteQueryParamsRejectParams(filesParams)
);
api.files.getFiles.getInfiniteQueryKey(
  // @ts-expect-error Mode B rejects union containing infinite parameters object
  qraftShimInfiniteQueryParamsRejectParams(infUnion)
);

/**
 * Mode A test double mirroring Step 1 in `qraftShimQueryParams` TSDoc.
 *
 * @returns Extracted `parameters` when given a regular query key tuple, or `input` unchanged.
 */
function qraftShimQueryParamsRejectKeys<TInput>(
  input: TInput extends RegularOperationQueryKeyTuple ? never : TInput
): TInput extends RegularOperationQueryKeyTuple ? TInput[1] : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}

/**
 * Mode A test double mirroring Step 1 in `qraftShimInfiniteQueryParams` TSDoc.
 *
 * @returns Extracted `parameters` when given an infinite query key tuple, or `input` unchanged.
 */
function qraftShimInfiniteQueryParamsRejectKeys<TInput>(
  input: TInput extends InfiniteOperationQueryKeyTuple ? never : TInput
): TInput extends InfiniteOperationQueryKeyTuple ? TInput[1] : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}

/**
 * Mode B test double mirroring Step 2 in `qraftShimQueryParams` TSDoc.
 *
 * @returns Extracted `parameters` when given a regular query key tuple, or `input` unchanged.
 */
function qraftShimQueryParamsRejectParams<TInput>(
  input: TInput extends RegularOperationQueryKeyTuple ? TInput : never
): TInput extends RegularOperationQueryKeyTuple ? TInput[1] : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}

/**
 * Mode B test double mirroring Step 2 in `qraftShimInfiniteQueryParams` TSDoc.
 *
 * @returns Extracted `parameters` when given an infinite query key tuple, or `input` unchanged.
 */
function qraftShimInfiniteQueryParamsRejectParams<TInput>(
  input: TInput extends InfiniteOperationQueryKeyTuple ? TInput : never
): TInput extends InfiniteOperationQueryKeyTuple ? TInput[1] : TInput {
  return (Array.isArray(input) ? input[1] : input) as never;
}
