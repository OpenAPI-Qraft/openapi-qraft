import type {
  DeepReadonly,
  OperationError,
  OperationInfiniteData,
  PartialParameters,
  ServiceOperationFetchQueryOptions,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
  ServiceOperationTaggedInfiniteQueryKey,
  ServiceOperationTaggedQueryKey,
  ServiceOperationUseQueryUndefinedOptions,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DataTag } from '@tanstack/react-query';
import type { CustomOperationError } from './fixtures/type-overrides/operation-error.js';
import { requestFn } from '@openapi-qraft/react';
import {
  QueryClient,
  skipToken,
  useInfiniteQuery,
  useQueries,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { expectTypeOf } from 'vitest';
import { createAPIClient } from './fixtures/api/index.js';
import { createAPIClient as createOverrideErrorAPIClient } from './fixtures/queryable-write-operations-api/index.js';

const queryClient = new QueryClient();
const baseUrl = 'https://api.sandbox.monite.com/v1';

const fullClient = createAPIClient({
  requestFn,
  baseUrl,
  queryClient,
});

const policyParams = {
  path: { approval_policy_id: 'policy-1' },
  header: { 'x-monite-version': '2023-06-04' },
} as const;

const filesParams = {
  query: { id__in: ['1', '2'] },
  header: { 'x-monite-version': '2023-06-04' },
} as const;

type GetPolicySchema =
  typeof fullClient.approvalPolicies.getApprovalPoliciesId.schema;
type GetPolicyParams =
  typeof fullClient.approvalPolicies.getApprovalPoliciesId.types.parameters;
type GetPolicyData =
  typeof fullClient.approvalPolicies.getApprovalPoliciesId.types.data;
type GetPolicyError =
  typeof fullClient.approvalPolicies.getApprovalPoliciesId.types.error;

type GetFilesSchema = typeof fullClient.files.getFiles.schema;
type GetFilesParams = typeof fullClient.files.getFiles.types.parameters;
type GetFilesData = typeof fullClient.files.getFiles.types.data;
type GetFilesError = typeof fullClient.files.getFiles.types.error;

type UntaggedPolicyKey = ServiceOperationQueryKey<
  GetPolicySchema,
  GetPolicyParams
>;
type TaggedPolicyKey = ServiceOperationTaggedQueryKey<
  GetPolicySchema,
  GetPolicyParams,
  GetPolicyData,
  OperationError<GetPolicyError>
>;

type UntaggedFilesInfiniteKey = ServiceOperationInfiniteQueryKey<
  GetFilesSchema,
  GetFilesParams
>;
type TaggedFilesInfiniteKey = ServiceOperationTaggedInfiniteQueryKey<
  GetFilesSchema,
  GetFilesParams,
  GetFilesData,
  OperationError<GetFilesError>
>;

const taggedPolicyKey =
  fullClient.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams);
expectTypeOf(taggedPolicyKey).toEqualTypeOf<TaggedPolicyKey>();

const manualUntaggedPolicyKey: UntaggedPolicyKey = [
  {
    ...fullClient.approvalPolicies.getApprovalPoliciesId.schema,
    infinite: false,
  },
  {
    path: { approval_policy_id: 'policy-1' },
    header: { 'x-monite-version': '2023-06-04' },
  },
];

const taggedFilesInfiniteKey =
  fullClient.files.getFiles.getInfiniteQueryKey(filesParams);
expectTypeOf(taggedFilesInfiniteKey).toEqualTypeOf<TaggedFilesInfiniteKey>();

const manualUntaggedFilesInfiniteKey: UntaggedFilesInfiniteKey = [
  {
    ...fullClient.files.getFiles.schema,
    infinite: true,
  },
  {
    query: { id__in: ['1', '2'] },
    header: { 'x-monite-version': '2023-06-04' },
  },
];

const policyDataStub: GetPolicyData = {
  path: { approval_policy_id: 'policy-1' },
  header: { 'x-monite-version': '2023-06-04' },
};

const filesDataStub: GetFilesData = {
  query: { id__in: ['1', '2'], page: '1' },
};

const filesInitialDataStub = {
  pages: [filesDataStub],
  pageParams: [{ query: { page: '1' } }],
};

// Sanity assertions: OperationError<TError> is distinct from bare Error and bare TError
expectTypeOf<OperationError<GetPolicyError>>().not.toEqualTypeOf<Error>();
expectTypeOf<
  OperationError<GetPolicyError>
>().not.toEqualTypeOf<GetPolicyError>();
expectTypeOf<OperationError<GetFilesError>>().not.toEqualTypeOf<Error>();
expectTypeOf<
  OperationError<GetFilesError>
>().not.toEqualTypeOf<GetFilesError>();

expectTypeOf(queryClient.getQueryState(taggedPolicyKey)?.error).toEqualTypeOf<
  OperationError<GetPolicyError> | null | undefined
>();
expectTypeOf(
  queryClient.getQueryState(taggedFilesInfiniteKey)?.error
).toEqualTypeOf<OperationError<GetFilesError> | null | undefined>();

// ============================================================================
// 1. queryOptions — tagged queryFn + select, untagged compat, inline DataTag
// ============================================================================

// Exact repro (unused skipToken overload): tagged queryFn + select inference
const policyTaggedUnusedSkipTokenOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      queryFn: async ({ queryKey }: { queryKey: typeof taggedPolicyKey }) => {
        expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
        return policyDataStub;
      },
      select: (data) => data.path?.approval_policy_id ?? 'none',
    }
  );
expectTypeOf(useQuery(policyTaggedUnusedSkipTokenOpts).data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(
  useSuspenseQuery(policyTaggedUnusedSkipTokenOpts).data
).toEqualTypeOf<string>();
expectTypeOf(
  queryClient.getQueryData(policyTaggedUnusedSkipTokenOpts.queryKey)
).toEqualTypeOf<GetPolicyData | undefined>();
expectTypeOf(
  queryClient.getQueryState(policyTaggedUnusedSkipTokenOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();

// Defined initialData overload: tagged queryFn + select inference
const policyTaggedDefinedOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      initialData: policyDataStub,
      queryFn: taggedPolicyQueryFn,
      select: (data) => data.path?.approval_policy_id?.length ?? 0,
    }
  );
expectTypeOf(useQuery(policyTaggedDefinedOpts).data).toEqualTypeOf<number>();
expectTypeOf(
  useSuspenseQuery(policyTaggedDefinedOpts).data
).toEqualTypeOf<number>();
expectTypeOf(
  queryClient.getQueryState(policyTaggedDefinedOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();

const policyTaggedDefinedNoSelectOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      initialData: policyDataStub,
      queryFn: taggedPolicyQueryFn,
    }
  );

const policyTaggedUseQueries = useQueries({
  queries: [policyTaggedUnusedSkipTokenOpts, policyTaggedDefinedNoSelectOpts],
});
expectTypeOf(policyTaggedUseQueries[0].data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(policyTaggedUseQueries[1].data).toEqualTypeOf<GetPolicyData>();

// Undefined initialData overload: tagged queryFn + select inference
const policyTaggedUndefinedOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      initialData: undefined,
      queryFn: taggedPolicyQueryFn,
      select: (data) => data.path?.approval_policy_id ?? 'none',
    }
  );
expectTypeOf(useQuery(policyTaggedUndefinedOpts).data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(
  useSuspenseQuery(policyTaggedUndefinedOpts).data
).toEqualTypeOf<string>();

// Conditional skipToken overload: tagged queryFn + select inference
const policyTaggedConditionalSkipOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      queryFn: Math.random() > 0.5 ? taggedPolicyQueryFn : skipToken,
      select: (data) => data.path?.approval_policy_id ?? 'none',
    }
  );
expectTypeOf(useQuery(policyTaggedConditionalSkipOpts).data).toEqualTypeOf<
  string | undefined
>();
// @ts-expect-error - conditional skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(policyTaggedConditionalSkipOpts);

const policyLiteralSkipOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      queryFn: skipToken,
    }
  );
expectTypeOf(
  queryClient.getQueryData(policyLiteralSkipOpts.queryKey)
).toEqualTypeOf<GetPolicyData | undefined>();
expectTypeOf(
  queryClient.getQueryState(policyLiteralSkipOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();
// @ts-expect-error - literal queryFn: skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(policyLiteralSkipOpts);

const policyConditionalUndefinedSkipOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    taggedPolicyKey,
    {
      queryFn: Math.random() > 0.5 ? undefined : skipToken,
    }
  );
expectTypeOf(
  queryClient.getQueryData(policyConditionalUndefinedSkipOpts.queryKey)
).toEqualTypeOf<GetPolicyData | undefined>();
expectTypeOf(
  queryClient.getQueryState(policyConditionalUndefinedSkipOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();
// @ts-expect-error - conditional undefined | skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(policyConditionalUndefinedSkipOpts);

// @ts-expect-error - skipToken is not accepted as the first (parameters) argument
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(skipToken);

// Backward compatibility: manually constructed untagged key + untagged queryFn across all 3 overloads
const policyUntaggedUnusedSkipTokenOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    manualUntaggedPolicyKey,
    {
      queryFn: untaggedPolicyQueryFn,
      select: (data) => data.path?.approval_policy_id ?? 'none',
    }
  );
expectTypeOf(useQuery(policyUntaggedUnusedSkipTokenOpts).data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(
  queryClient.getQueryData(policyUntaggedUnusedSkipTokenOpts.queryKey)
).toEqualTypeOf<GetPolicyData | undefined>();
expectTypeOf(
  queryClient.getQueryState(policyUntaggedUnusedSkipTokenOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();

const policyUntaggedDefinedOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    manualUntaggedPolicyKey,
    {
      initialData: policyDataStub,
      queryFn: untaggedPolicyQueryFn,
      select: (data) => data.path?.approval_policy_id?.length ?? 0,
    }
  );
expectTypeOf(useQuery(policyUntaggedDefinedOpts).data).toEqualTypeOf<number>();
expectTypeOf(
  queryClient.getQueryState(policyUntaggedDefinedOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();

const policyUntaggedConditionalSkipOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    manualUntaggedPolicyKey,
    {
      queryFn: Math.random() > 0.5 ? untaggedPolicyQueryFn : skipToken,
      select: (data) => data.path?.approval_policy_id ?? 'none',
    }
  );
expectTypeOf(useQuery(policyUntaggedConditionalSkipOpts).data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(
  queryClient.getQueryData(policyUntaggedConditionalSkipOpts.queryKey)
).toEqualTypeOf<GetPolicyData | undefined>();
expectTypeOf(
  queryClient.getQueryState(policyUntaggedConditionalSkipOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetPolicyError> | null | undefined>();

// Inline queryFn DataTag inference across all 3 queryOptions overloads
const policyInlineUnusedSkipTokenOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  });
expectTypeOf(
  queryClient.getQueryData(policyInlineUnusedSkipTokenOpts.queryKey)
).toEqualTypeOf<GetPolicyData | undefined>();

const policyInlineDefinedOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
    manualUntaggedPolicyKey,
    {
      initialData: policyDataStub,
      queryFn: async ({ queryKey, client }) => {
        expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
        expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
          GetPolicyData | undefined
        >();
        expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
          OperationError<GetPolicyError> | null | undefined
        >();
        return policyDataStub;
      },
    }
  );
expectTypeOf(
  useQuery(policyInlineDefinedOpts).data
).toEqualTypeOf<GetPolicyData>();

const policyInlineConditionalSkipOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn:
      Math.random() > 0.5
        ? async ({ queryKey, client }) => {
            expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
            expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
              GetPolicyData | undefined
            >();
            expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
              OperationError<GetPolicyError> | null | undefined
            >();
            return policyDataStub;
          }
        : skipToken,
  });
expectTypeOf(useQuery(policyInlineConditionalSkipOpts).data).toEqualTypeOf<
  GetPolicyData | undefined
>();

// ============================================================================
// 2. infiniteQueryOptions — tagged queryFn + select, untagged compat, inline DataTag
// ============================================================================

// Unused skipToken overload: tagged queryFn + select inference
const filesInfiniteTaggedUnusedSkipTokenOpts =
  fullClient.files.getFiles.infiniteQueryOptions(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  });
expectTypeOf(
  useInfiniteQuery(filesInfiniteTaggedUnusedSkipTokenOpts).data
).toEqualTypeOf<number | undefined>();
expectTypeOf(
  useSuspenseInfiniteQuery(filesInfiniteTaggedUnusedSkipTokenOpts).data
).toEqualTypeOf<number>();
expectTypeOf(
  queryClient.getQueryData(filesInfiniteTaggedUnusedSkipTokenOpts.queryKey)
).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();
expectTypeOf(
  queryClient.getQueryState(filesInfiniteTaggedUnusedSkipTokenOpts.queryKey)
    ?.error
).toEqualTypeOf<OperationError<GetFilesError> | null | undefined>();

// Defined initialData overload: tagged queryFn + select + returned queryFn key tag
const filesInfiniteTaggedDefinedOpts =
  fullClient.files.getFiles.infiniteQueryOptions(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    initialData: filesInitialDataStub,
    queryFn: taggedFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  });
expectTypeOf(
  useInfiniteQuery(filesInfiniteTaggedDefinedOpts).data
).toEqualTypeOf<number>();
expectTypeOf(
  useSuspenseInfiniteQuery(filesInfiniteTaggedDefinedOpts).data
).toEqualTypeOf<number>();
type DefinedInfiniteQueryFnParam = Parameters<
  Exclude<
    typeof filesInfiniteTaggedDefinedOpts.queryFn,
    typeof skipToken | undefined
  >
>[0];
expectTypeOf<
  DefinedInfiniteQueryFnParam['queryKey']
>().toEqualTypeOf<TaggedFilesInfiniteKey>();

// Conditional skipToken overload: tagged queryFn + select inference
const filesInfiniteTaggedConditionalSkipOpts =
  fullClient.files.getFiles.infiniteQueryOptions(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: Math.random() > 0.5 ? taggedFilesInfiniteQueryFn : skipToken,
    select: (data) => data.pages.length,
  });
expectTypeOf(
  useInfiniteQuery(filesInfiniteTaggedConditionalSkipOpts).data
).toEqualTypeOf<number | undefined>();
// @ts-expect-error - conditional skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(filesInfiniteTaggedConditionalSkipOpts);

const filesInfiniteLiteralSkipOpts =
  fullClient.files.getFiles.infiniteQueryOptions(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: skipToken,
  });
expectTypeOf(
  queryClient.getQueryData(filesInfiniteLiteralSkipOpts.queryKey)
).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();
expectTypeOf(
  queryClient.getQueryState(filesInfiniteLiteralSkipOpts.queryKey)?.error
).toEqualTypeOf<OperationError<GetFilesError> | null | undefined>();
// @ts-expect-error - literal queryFn: skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(filesInfiniteLiteralSkipOpts);

const filesInfiniteConditionalUndefinedSkipOpts =
  fullClient.files.getFiles.infiniteQueryOptions(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: Math.random() > 0.5 ? undefined : skipToken,
  });
expectTypeOf(
  queryClient.getQueryData(filesInfiniteConditionalUndefinedSkipOpts.queryKey)
).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();
expectTypeOf(
  queryClient.getQueryState(filesInfiniteConditionalUndefinedSkipOpts.queryKey)
    ?.error
).toEqualTypeOf<OperationError<GetFilesError> | null | undefined>();
// @ts-expect-error - conditional undefined | skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(filesInfiniteConditionalUndefinedSkipOpts);

fullClient.files.getFiles.infiniteQueryOptions(
  // @ts-expect-error - skipToken is not accepted as the first (parameters) argument
  skipToken,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }
);

// Backward compatibility: manually constructed untagged infinite key + untagged queryFn across all 3 overloads
const filesInfiniteUntaggedUnusedSkipTokenOpts =
  fullClient.files.getFiles.infiniteQueryOptions(
    manualUntaggedFilesInfiniteKey,
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      queryFn: untaggedFilesInfiniteQueryFn,
      select: (data) => data.pages.length,
    }
  );
expectTypeOf(
  useInfiniteQuery(filesInfiniteUntaggedUnusedSkipTokenOpts).data
).toEqualTypeOf<number | undefined>();
expectTypeOf(
  queryClient.getQueryData(filesInfiniteUntaggedUnusedSkipTokenOpts.queryKey)
).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

const filesInfiniteUntaggedDefinedOpts =
  fullClient.files.getFiles.infiniteQueryOptions(
    manualUntaggedFilesInfiniteKey,
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      initialData: filesInitialDataStub,
      queryFn: untaggedFilesInfiniteQueryFn,
      select: (data) => data.pages.length,
    }
  );
expectTypeOf(
  useInfiniteQuery(filesInfiniteUntaggedDefinedOpts).data
).toEqualTypeOf<number>();

const filesInfiniteUntaggedConditionalSkipOpts =
  fullClient.files.getFiles.infiniteQueryOptions(
    manualUntaggedFilesInfiniteKey,
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      queryFn: Math.random() > 0.5 ? untaggedFilesInfiniteQueryFn : skipToken,
      select: (data) => data.pages.length,
    }
  );
expectTypeOf(
  useInfiniteQuery(filesInfiniteUntaggedConditionalSkipOpts).data
).toEqualTypeOf<number | undefined>();

// Inline queryFn DataTag inference across all 3 infiniteQueryOptions overloads
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: async ({ queryKey, pageParam, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
    expectTypeOf(pageParam).toEqualTypeOf<
      PartialParameters<DeepReadonly<GetFilesParams>>
    >();
    expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
      OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
    >();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      OperationError<GetFilesError> | null | undefined
    >();
    return filesDataStub;
  },
});

fullClient.files.getFiles.infiniteQueryOptions(manualUntaggedFilesInfiniteKey, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  initialData: filesInitialDataStub,
  queryFn: async ({ queryKey, pageParam, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
    expectTypeOf(pageParam).toEqualTypeOf<
      PartialParameters<DeepReadonly<GetFilesParams>>
    >();
    expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
      OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
    >();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      OperationError<GetFilesError> | null | undefined
    >();
    return filesDataStub;
  },
});

fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn:
    Math.random() > 0.5
      ? async ({ queryKey, pageParam, client }) => {
          expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
          expectTypeOf(pageParam).toEqualTypeOf<
            PartialParameters<DeepReadonly<GetFilesParams>>
          >();
          expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
            OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
          >();
          expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
            OperationError<GetFilesError> | null | undefined
          >();
          return filesDataStub;
        }
      : skipToken,
});

// ============================================================================
// 3. Single-query React Hooks: useQuery, useInfiniteQuery, useSuspenseQuery,
//    useSuspenseInfiniteQuery
// ============================================================================

// useQuery — undefined & defined initialData overloads
const useQueryTaggedUndefined =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(taggedPolicyKey, {
    queryFn: taggedPolicyQueryFn,
    select: (data) => data.path?.approval_policy_id ?? 'none',
  });
expectTypeOf(useQueryTaggedUndefined.data).toEqualTypeOf<string | undefined>();
expectTypeOf(
  useQueryTaggedUndefined.error
).toEqualTypeOf<OperationError<GetPolicyError> | null>();

const useQueryTaggedDefined =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(taggedPolicyKey, {
    initialData: policyDataStub,
    queryFn: taggedPolicyQueryFn,
    select: (data) => data.path?.approval_policy_id?.length ?? 0,
  });
expectTypeOf(useQueryTaggedDefined.data).toEqualTypeOf<number>();
expectTypeOf(
  useQueryTaggedDefined.error
).toEqualTypeOf<OperationError<GetPolicyError> | null>();

const useQueryUntaggedUndefined =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(
    manualUntaggedPolicyKey,
    {
      queryFn: untaggedPolicyQueryFn,
    }
  );
expectTypeOf(useQueryUntaggedUndefined.data).toEqualTypeOf<
  GetPolicyData | undefined
>();

const useQueryUntaggedDefined =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(
    manualUntaggedPolicyKey,
    {
      initialData: policyDataStub,
      queryFn: untaggedPolicyQueryFn,
    }
  );
expectTypeOf(useQueryUntaggedDefined.data).toEqualTypeOf<GetPolicyData>();

fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(policyParams, {
  queryFn: async ({ queryKey, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
    expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
      GetPolicyData | undefined
    >();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      OperationError<GetPolicyError> | null | undefined
    >();
    return policyDataStub;
  },
});

fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(
  manualUntaggedPolicyKey,
  {
    initialData: policyDataStub,
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  }
);

// useInfiniteQuery — undefined & defined initialData overloads
const useInfiniteQueryTaggedUndefined =
  fullClient.files.getFiles.useInfiniteQuery(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  });
expectTypeOf(useInfiniteQueryTaggedUndefined.data).toEqualTypeOf<
  number | undefined
>();
expectTypeOf(
  useInfiniteQueryTaggedUndefined.error
).toEqualTypeOf<OperationError<GetFilesError> | null>();

const useInfiniteQueryTaggedDefined =
  fullClient.files.getFiles.useInfiniteQuery(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    initialData: filesInitialDataStub,
    queryFn: taggedFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  });
expectTypeOf(useInfiniteQueryTaggedDefined.data).toEqualTypeOf<number>();
expectTypeOf(
  useInfiniteQueryTaggedDefined.error
).toEqualTypeOf<OperationError<GetFilesError> | null>();

const useInfiniteQueryUntaggedUndefined =
  fullClient.files.getFiles.useInfiniteQuery(manualUntaggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: untaggedFilesInfiniteQueryFn,
  });
expectTypeOf(useInfiniteQueryUntaggedUndefined.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

const useInfiniteQueryUntaggedDefined =
  fullClient.files.getFiles.useInfiniteQuery(manualUntaggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    initialData: filesInitialDataStub,
    queryFn: untaggedFilesInfiniteQueryFn,
  });
expectTypeOf(useInfiniteQueryUntaggedDefined.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams>
>();

fullClient.files.getFiles.useInfiniteQuery(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: async ({ queryKey, pageParam, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
    expectTypeOf(pageParam).toEqualTypeOf<
      PartialParameters<DeepReadonly<GetFilesParams>>
    >();
    expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
      OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
    >();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      OperationError<GetFilesError> | null | undefined
    >();
    return filesDataStub;
  },
});

fullClient.files.getFiles.useInfiniteQuery(manualUntaggedFilesInfiniteKey, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  initialData: filesInitialDataStub,
  queryFn: async ({ queryKey, pageParam, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
    expectTypeOf(pageParam).toEqualTypeOf<
      PartialParameters<DeepReadonly<GetFilesParams>>
    >();
    expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
      OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
    >();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      OperationError<GetFilesError> | null | undefined
    >();
    return filesDataStub;
  },
});

// useSuspenseQuery
const useSuspenseQueryTagged =
  fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery(
    taggedPolicyKey,
    {
      queryFn: taggedPolicyQueryFn,
      select: (data) => data.path?.approval_policy_id ?? 'none',
    }
  );
expectTypeOf(useSuspenseQueryTagged.data).toEqualTypeOf<string>();
expectTypeOf(
  useSuspenseQueryTagged.error
).toEqualTypeOf<OperationError<GetPolicyError> | null>();

const useSuspenseQueryUntagged =
  fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery(
    manualUntaggedPolicyKey,
    {
      queryFn: untaggedPolicyQueryFn,
    }
  );
expectTypeOf(useSuspenseQueryUntagged.data).toEqualTypeOf<GetPolicyData>();

fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery(
  policyParams,
  {
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  }
);

// useSuspenseInfiniteQuery
const useSuspenseInfiniteQueryTagged =
  fullClient.files.getFiles.useSuspenseInfiniteQuery(taggedFilesInfiniteKey, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  });
expectTypeOf(useSuspenseInfiniteQueryTagged.data).toEqualTypeOf<number>();
expectTypeOf(
  useSuspenseInfiniteQueryTagged.error
).toEqualTypeOf<OperationError<GetFilesError> | null>();

const useSuspenseInfiniteQueryUntagged =
  fullClient.files.getFiles.useSuspenseInfiniteQuery(
    manualUntaggedFilesInfiniteKey,
    {
      initialPageParam: { query: { page: '1' } },
      getNextPageParam: () => undefined,
      queryFn: untaggedFilesInfiniteQueryFn,
    }
  );
expectTypeOf(useSuspenseInfiniteQueryUntagged.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams>
>();

fullClient.files.getFiles.useSuspenseInfiniteQuery(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: async ({ queryKey, pageParam, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
    expectTypeOf(pageParam).toEqualTypeOf<
      PartialParameters<DeepReadonly<GetFilesParams>>
    >();
    expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
      OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
    >();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      OperationError<GetFilesError> | null | undefined
    >();
    return filesDataStub;
  },
});

// ============================================================================
// 4. Multi-query React Hooks: useQueries & useSuspenseQueries
//    (kept in separate homogeneous arrays to avoid cross-element inference)
// ============================================================================

// useQueries
const useQueriesTagged =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: [{ queryKey: taggedPolicyKey, queryFn: taggedPolicyQueryFn }],
  });
expectTypeOf(useQueriesTagged[0].data).toEqualTypeOf<
  GetPolicyData | undefined
>();

const useQueriesCombined =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: [{ queryKey: taggedPolicyKey, queryFn: taggedPolicyQueryFn }],
    combine: (results) => results.map((result) => result.data),
  });
expectTypeOf(useQueriesCombined).toEqualTypeOf<
  Array<GetPolicyData | undefined>
>();

const useQueriesUntagged =
  fullClient.approvalPolicies.getApprovalPoliciesId.useQueries({
    queries: [
      { queryKey: manualUntaggedPolicyKey, queryFn: untaggedPolicyQueryFn },
    ],
  });
expectTypeOf(useQueriesUntagged[0].data).toEqualTypeOf<
  GetPolicyData | undefined
>();

fullClient.approvalPolicies.getApprovalPoliciesId.useQueries({
  queries: [
    {
      parameters: policyParams,
      queryFn: async ({ queryKey, client }) => {
        expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
        expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
          GetPolicyData | undefined
        >();
        expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
          OperationError<GetPolicyError> | null | undefined
        >();
        return policyDataStub;
      },
    },
  ],
});

fullClient.approvalPolicies.getApprovalPoliciesId.useQueries({
  queries: [
    {
      queryKey: manualUntaggedPolicyKey,
      queryFn: async ({ queryKey, client }) => {
        expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
        expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
          GetPolicyData | undefined
        >();
        expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
          OperationError<GetPolicyError> | null | undefined
        >();
        return policyDataStub;
      },
    },
  ],
});

// useSuspenseQueries
const useSuspenseQueriesTagged =
  fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
    queries: [{ queryKey: taggedPolicyKey, queryFn: taggedPolicyQueryFn }],
  });
expectTypeOf(useSuspenseQueriesTagged[0].data).toEqualTypeOf<GetPolicyData>();

const useSuspenseQueriesCombined =
  fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
    queries: [{ queryKey: taggedPolicyKey, queryFn: taggedPolicyQueryFn }],
    combine: (results) => results.map((result) => result.data),
  });
expectTypeOf(useSuspenseQueriesCombined).toEqualTypeOf<Array<GetPolicyData>>();

const useSuspenseQueriesUntagged =
  fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
    queries: [
      { queryKey: manualUntaggedPolicyKey, queryFn: untaggedPolicyQueryFn },
    ],
  });
expectTypeOf(useSuspenseQueriesUntagged[0].data).toEqualTypeOf<GetPolicyData>();

fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
  queries: [
    {
      parameters: policyParams,
      queryFn: async ({ queryKey, client }) => {
        expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
        expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
          GetPolicyData | undefined
        >();
        expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
          OperationError<GetPolicyError> | null | undefined
        >();
        return policyDataStub;
      },
    },
  ],
});

fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
  queries: [
    {
      queryKey: manualUntaggedPolicyKey,
      queryFn: async ({ queryKey, client }) => {
        expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
        expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
          GetPolicyData | undefined
        >();
        expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
          OperationError<GetPolicyError> | null | undefined
        >();
        return policyDataStub;
      },
    },
  ],
});

// ============================================================================
// 5. Fetch & Imperative Query Methods: fetchQuery, prefetchQuery, ensureQueryData,
//    fetchInfiniteQuery, prefetchInfiniteQuery, ensureInfiniteQueryData,
//    query, infiniteQuery
// ============================================================================

// fetchQuery / prefetchQuery / ensureQueryData
const fetchPolicyTaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
    queryKey: taggedPolicyKey,
    queryFn: taggedPolicyQueryFn,
  });
expectTypeOf(fetchPolicyTaggedPromise).toEqualTypeOf<Promise<GetPolicyData>>();

const fetchPolicyUntaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
    queryKey: manualUntaggedPolicyKey,
    queryFn: untaggedPolicyQueryFn,
  });
expectTypeOf(fetchPolicyUntaggedPromise).toEqualTypeOf<
  Promise<GetPolicyData>
>();

const fetchPolicyInlinePromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
    parameters: policyParams,
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  });
expectTypeOf(fetchPolicyInlinePromise).toEqualTypeOf<Promise<GetPolicyData>>();

const prefetchPolicyTaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.prefetchQuery({
    queryKey: taggedPolicyKey,
    queryFn: taggedPolicyQueryFn,
  });
expectTypeOf(prefetchPolicyTaggedPromise).toEqualTypeOf<Promise<void>>();

const prefetchPolicyUntaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.prefetchQuery({
    queryKey: manualUntaggedPolicyKey,
    queryFn: untaggedPolicyQueryFn,
  });
expectTypeOf(prefetchPolicyUntaggedPromise).toEqualTypeOf<Promise<void>>();

const prefetchPolicyInlinePromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.prefetchQuery({
    queryKey: manualUntaggedPolicyKey,
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  });
expectTypeOf(prefetchPolicyInlinePromise).toEqualTypeOf<Promise<void>>();

const ensurePolicyTaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.ensureQueryData({
    queryKey: taggedPolicyKey,
    queryFn: taggedPolicyQueryFn,
  });
expectTypeOf(ensurePolicyTaggedPromise).toEqualTypeOf<Promise<GetPolicyData>>();

const ensurePolicyUntaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.ensureQueryData({
    queryKey: manualUntaggedPolicyKey,
    queryFn: untaggedPolicyQueryFn,
  });
expectTypeOf(ensurePolicyUntaggedPromise).toEqualTypeOf<
  Promise<GetPolicyData>
>();

const ensurePolicyInlinePromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.ensureQueryData({
    parameters: policyParams,
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  });
expectTypeOf(ensurePolicyInlinePromise).toEqualTypeOf<Promise<GetPolicyData>>();

// fetchInfiniteQuery / prefetchInfiniteQuery / ensureInfiniteQueryData
const fetchFilesInfiniteTaggedPromise =
  fullClient.files.getFiles.fetchInfiniteQuery({
    queryKey: taggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
  });
expectTypeOf(fetchFilesInfiniteTaggedPromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

const fetchFilesInfiniteUntaggedPromise =
  fullClient.files.getFiles.fetchInfiniteQuery({
    queryKey: manualUntaggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: untaggedFilesInfiniteQueryFn,
  });
expectTypeOf(fetchFilesInfiniteUntaggedPromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

const fetchFilesInfiniteInlinePromise =
  fullClient.files.getFiles.fetchInfiniteQuery({
    parameters: filesParams,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: async ({ queryKey, pageParam, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
      expectTypeOf(pageParam).toEqualTypeOf<
        PartialParameters<DeepReadonly<GetFilesParams>>
      >();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetFilesError> | null | undefined
      >();
      return filesDataStub;
    },
  });
expectTypeOf(fetchFilesInfiniteInlinePromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

const prefetchFilesInfiniteTaggedPromise =
  fullClient.files.getFiles.prefetchInfiniteQuery({
    queryKey: taggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
  });
expectTypeOf(prefetchFilesInfiniteTaggedPromise).toEqualTypeOf<Promise<void>>();

const prefetchFilesInfiniteUntaggedPromise =
  fullClient.files.getFiles.prefetchInfiniteQuery({
    queryKey: manualUntaggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: untaggedFilesInfiniteQueryFn,
  });
expectTypeOf(prefetchFilesInfiniteUntaggedPromise).toEqualTypeOf<
  Promise<void>
>();

const prefetchFilesInfiniteInlinePromise =
  fullClient.files.getFiles.prefetchInfiniteQuery({
    queryKey: manualUntaggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: async ({ queryKey, pageParam, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
      expectTypeOf(pageParam).toEqualTypeOf<
        PartialParameters<DeepReadonly<GetFilesParams>>
      >();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetFilesError> | null | undefined
      >();
      return filesDataStub;
    },
  });
expectTypeOf(prefetchFilesInfiniteInlinePromise).toEqualTypeOf<Promise<void>>();

const ensureFilesInfiniteTaggedPromise =
  fullClient.files.getFiles.ensureInfiniteQueryData({
    queryKey: taggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
  });
expectTypeOf(ensureFilesInfiniteTaggedPromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

const ensureFilesInfiniteUntaggedPromise =
  fullClient.files.getFiles.ensureInfiniteQueryData({
    queryKey: manualUntaggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: untaggedFilesInfiniteQueryFn,
  });
expectTypeOf(ensureFilesInfiniteUntaggedPromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

const ensureFilesInfiniteInlinePromise =
  fullClient.files.getFiles.ensureInfiniteQueryData({
    parameters: filesParams,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: async ({ queryKey, pageParam, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
      expectTypeOf(pageParam).toEqualTypeOf<
        PartialParameters<DeepReadonly<GetFilesParams>>
      >();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetFilesError> | null | undefined
      >();
      return filesDataStub;
    },
  });
expectTypeOf(ensureFilesInfiniteInlinePromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

// Imperative query
const imperativeQueryTaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.query({
    queryKey: taggedPolicyKey,
    queryFn: taggedPolicyQueryFn,
    select: (data) => data.path?.approval_policy_id ?? 'none',
  });
expectTypeOf(imperativeQueryTaggedPromise).toEqualTypeOf<Promise<string>>();

const imperativeQueryUntaggedPromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.query({
    queryKey: manualUntaggedPolicyKey,
    queryFn: untaggedPolicyQueryFn,
  });
expectTypeOf(imperativeQueryUntaggedPromise).toEqualTypeOf<
  Promise<GetPolicyData>
>();

const imperativeQueryInlinePromise =
  fullClient.approvalPolicies.getApprovalPoliciesId.query({
    parameters: policyParams,
    queryFn: async ({ queryKey, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedPolicyKey>();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        GetPolicyData | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetPolicyError> | null | undefined
      >();
      return policyDataStub;
    },
  });
expectTypeOf(imperativeQueryInlinePromise).toEqualTypeOf<
  Promise<GetPolicyData>
>();

// Imperative infiniteQuery
const imperativeInfiniteTaggedPromise = fullClient.files.getFiles.infiniteQuery(
  {
    queryKey: taggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: taggedFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  }
);
expectTypeOf(imperativeInfiniteTaggedPromise).toEqualTypeOf<Promise<number>>();

const imperativeInfiniteUntaggedPromise =
  fullClient.files.getFiles.infiniteQuery({
    queryKey: manualUntaggedFilesInfiniteKey,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: untaggedFilesInfiniteQueryFn,
  });
expectTypeOf(imperativeInfiniteUntaggedPromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

const imperativeInfiniteInlinePromise = fullClient.files.getFiles.infiniteQuery(
  {
    parameters: filesParams,
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: async ({ queryKey, pageParam, client }) => {
      expectTypeOf(queryKey).toEqualTypeOf<TaggedFilesInfiniteKey>();
      expectTypeOf(pageParam).toEqualTypeOf<
        PartialParameters<DeepReadonly<GetFilesParams>>
      >();
      expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
        OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
      >();
      expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
        OperationError<GetFilesError> | null | undefined
      >();
      return filesDataStub;
    },
  }
);
expectTypeOf(imperativeInfiniteInlinePromise).toEqualTypeOf<
  Promise<OperationInfiniteData<GetFilesData, GetFilesParams>>
>();

// ============================================================================
// 6. Untagged Input Keys on Cache/Filter Methods & Negative Type-Safety Checks
// ============================================================================

expectTypeOf(
  fullClient.approvalPolicies.getApprovalPoliciesId.getQueryData(
    manualUntaggedPolicyKey
  )
).toEqualTypeOf<GetPolicyData | undefined>();
fullClient.approvalPolicies.getApprovalPoliciesId.setQueryData(
  manualUntaggedPolicyKey,
  policyDataStub
);
expectTypeOf(
  fullClient.files.getFiles.getInfiniteQueryData(manualUntaggedFilesInfiniteKey)
).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();
fullClient.files.getFiles.setInfiniteQueryData(
  manualUntaggedFilesInfiniteKey,
  filesInitialDataStub
);
void queryClient.invalidateQueries(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
    queryKey: manualUntaggedPolicyKey,
  })
);
void queryClient.invalidateQueries(
  fullClient.files.getFiles.infiniteQueryFilter({
    queryKey: manualUntaggedFilesInfiniteKey,
  })
);
void fullClient.approvalPolicies.getApprovalPoliciesId.invalidateQueries({
  queryKey: manualUntaggedPolicyKey,
});

// Reject DataTag with mismatched data type
type WrongDataTaggedPolicyKey = DataTag<
  UntaggedPolicyKey,
  string,
  OperationError<GetPolicyError>
>;
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  // @ts-expect-error - queryFn must reject DataTag with mismatched data type
  queryFn: async ({ queryKey }: { queryKey: WrongDataTaggedPolicyKey }) => {
    expectTypeOf(queryKey).toEqualTypeOf<WrongDataTaggedPolicyKey>();
    return policyDataStub;
  },
});

// Reject DataTag with unwrapped error type (proves DataTag error param is OperationError<TError>)
type UnwrappedErrorTaggedPolicyKey = DataTag<
  UntaggedPolicyKey,
  GetPolicyData,
  GetPolicyError
>;
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  // @ts-expect-error - queryFn must reject DataTag whose error omits Error via bare TError
  queryFn: async ({
    queryKey,
  }: {
    queryKey: UnwrappedErrorTaggedPolicyKey;
  }) => {
    expectTypeOf(queryKey).toEqualTypeOf<UnwrappedErrorTaggedPolicyKey>();
    return policyDataStub;
  },
});

// Reject wrong operation's tagged key on regular query methods
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  // @ts-expect-error - regular queryOptions rejects infinite files tagged key
  queryFn: taggedFilesInfiniteQueryFn,
});
fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(policyParams, {
  // @ts-expect-error - regular useQuery rejects infinite files tagged key
  queryFn: taggedFilesInfiniteQueryFn,
});
fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQuery(
  policyParams,
  {
    // @ts-expect-error - regular useSuspenseQuery rejects infinite files tagged key
    queryFn: taggedFilesInfiniteQueryFn,
  }
);
fullClient.approvalPolicies.getApprovalPoliciesId.useQueries({
  queries: [
    {
      parameters: policyParams,
      // @ts-expect-error - useQueries rejects infinite files tagged key
      queryFn: taggedFilesInfiniteQueryFn,
    },
  ],
});
fullClient.approvalPolicies.getApprovalPoliciesId.useSuspenseQueries({
  queries: [
    {
      parameters: policyParams,
      // @ts-expect-error - useSuspenseQueries rejects infinite files tagged key
      queryFn: taggedFilesInfiniteQueryFn,
    },
  ],
});
void fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
  parameters: policyParams,
  // @ts-expect-error - fetchQuery rejects infinite files tagged key
  queryFn: taggedFilesInfiniteQueryFn,
});
void fullClient.approvalPolicies.getApprovalPoliciesId.query({
  parameters: policyParams,
  // @ts-expect-error - imperative query rejects infinite files tagged key
  queryFn: taggedFilesInfiniteQueryFn,
});

// Reject regular tagged key on infinite query methods
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - infiniteQueryOptions rejects regular policy tagged key
  queryFn: taggedPolicyQueryFn,
});
fullClient.files.getFiles.useInfiniteQuery(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - useInfiniteQuery rejects regular policy tagged key
  queryFn: taggedPolicyQueryFn,
});
fullClient.files.getFiles.useSuspenseInfiniteQuery(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - useSuspenseInfiniteQuery rejects regular policy tagged key
  queryFn: taggedPolicyQueryFn,
});
void fullClient.files.getFiles.fetchInfiniteQuery({
  parameters: filesParams,
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - fetchInfiniteQuery rejects regular policy tagged key
  queryFn: taggedPolicyQueryFn,
});
void fullClient.files.getFiles.infiniteQuery({
  parameters: filesParams,
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - imperative infiniteQuery rejects regular policy tagged key
  queryFn: taggedPolicyQueryFn,
});

// Reject cross-kind untagged input query keys
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
  // @ts-expect-error - regular queryOptions rejects infinite untagged key
  manualUntaggedFilesInfiniteKey
);
fullClient.approvalPolicies.getApprovalPoliciesId.useQuery(
  // @ts-expect-error - regular useQuery rejects infinite untagged key
  manualUntaggedFilesInfiniteKey
);
fullClient.files.getFiles.infiniteQueryOptions(
  // @ts-expect-error - infiniteQueryOptions rejects regular untagged key
  manualUntaggedPolicyKey,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }
);
fullClient.files.getFiles.useInfiniteQuery(
  // @ts-expect-error - useInfiniteQuery rejects regular untagged key
  manualUntaggedPolicyKey,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }
);

// ============================================================================
// 8. Custom OperationError via override-import-type
// ============================================================================

const overrideClient = createOverrideErrorAPIClient({
  requestFn,
  baseUrl,
  queryClient,
});

const overridePolicyOp = overrideClient.approvalPolicies.getApprovalPoliciesId;
const overrideFilesOp = overrideClient.files.getFiles;

type OverridePolicyData = typeof overridePolicyOp.types.data;
type OverridePolicyError = typeof overridePolicyOp.types.error;
type OverridePolicyKey = ReturnType<typeof overridePolicyOp.getQueryKey>;

type OverrideFilesData = typeof overrideFilesOp.types.data;
type OverrideFilesError = typeof overrideFilesOp.types.error;
type OverrideFilesInfiniteKey = ReturnType<
  typeof overrideFilesOp.getInfiniteQueryKey
>;

const overridePolicyKey = overridePolicyOp.getQueryKey(policyParams);
const overrideFilesInfiniteKey =
  overrideFilesOp.getInfiniteQueryKey(filesParams);

// Sanity: overridden OperationError is CustomOperationError (with required `code`), not `TError | Error`
expectTypeOf(queryClient.getQueryState(overridePolicyKey)?.error).toEqualTypeOf<
  CustomOperationError<OverridePolicyError> | null | undefined
>();
expectTypeOf(
  queryClient.getQueryState(overrideFilesInfiniteKey)?.error
).toEqualTypeOf<CustomOperationError<OverrideFilesError> | null | undefined>();

// useQuery (undefined & defined overloads) with ReturnType<typeof op.getQueryKey> + select
const overrideUseQueryUndefined = overridePolicyOp.useQuery(overridePolicyKey, {
  queryFn: overridePolicyQueryFn,
  select: (data) => data.path?.approval_policy_id ?? 'none',
});
expectTypeOf(overrideUseQueryUndefined.data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(
  overrideUseQueryUndefined.error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();

const overrideUseQueryDefined = overridePolicyOp.useQuery(overridePolicyKey, {
  initialData: policyDataStub,
  queryFn: overridePolicyQueryFn,
  select: (data) => data.path?.approval_policy_id?.length ?? 0,
});
expectTypeOf(overrideUseQueryDefined.data).toEqualTypeOf<number>();
expectTypeOf(
  overrideUseQueryDefined.error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();

overridePolicyOp.useQuery(policyParams, {
  retry: (_failureCount, error) => {
    expectTypeOf(error).toEqualTypeOf<
      CustomOperationError<OverridePolicyError>
    >();
    return error.code !== 'FATAL';
  },
  throwOnError: (error) => {
    expectTypeOf(error).toEqualTypeOf<
      CustomOperationError<OverridePolicyError>
    >();
    return false;
  },
  queryFn: async ({ queryKey, client }) => {
    expectTypeOf(queryKey).toEqualTypeOf<OverridePolicyKey>();
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      CustomOperationError<OverridePolicyError> | null | undefined
    >();
    return policyDataStub;
  },
});

// useInfiniteQuery (undefined & defined overloads)
const overrideUseInfiniteUndefined = overrideFilesOp.useInfiniteQuery(
  overrideFilesInfiniteKey,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: overrideFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  }
);
expectTypeOf(overrideUseInfiniteUndefined.data).toEqualTypeOf<
  number | undefined
>();
expectTypeOf(
  overrideUseInfiniteUndefined.error
).toEqualTypeOf<CustomOperationError<OverrideFilesError> | null>();

const overrideUseInfiniteDefined = overrideFilesOp.useInfiniteQuery(
  overrideFilesInfiniteKey,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    initialData: filesInitialDataStub,
    retry: (_failureCount, error) => {
      expectTypeOf(error).toEqualTypeOf<
        CustomOperationError<OverrideFilesError>
      >();
      return false;
    },
    queryFn: overrideFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  }
);
expectTypeOf(overrideUseInfiniteDefined.data).toEqualTypeOf<number>();
expectTypeOf(
  overrideUseInfiniteDefined.error
).toEqualTypeOf<CustomOperationError<OverrideFilesError> | null>();

// useSuspenseQuery & useSuspenseInfiniteQuery
const overrideUseSuspenseQuery = overridePolicyOp.useSuspenseQuery(
  overridePolicyKey,
  {
    queryFn: overridePolicyQueryFn,
    select: (data) => data.path?.approval_policy_id ?? 'none',
  }
);
expectTypeOf(overrideUseSuspenseQuery.data).toEqualTypeOf<string>();
expectTypeOf(
  overrideUseSuspenseQuery.error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();

const overrideUseSuspenseInfinite = overrideFilesOp.useSuspenseInfiniteQuery(
  overrideFilesInfiniteKey,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    retry: (_failureCount, error) => {
      expectTypeOf(error).toEqualTypeOf<
        CustomOperationError<OverrideFilesError>
      >();
      return false;
    },
    queryFn: overrideFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  }
);
expectTypeOf(overrideUseSuspenseInfinite.data).toEqualTypeOf<number>();
expectTypeOf(
  overrideUseSuspenseInfinite.error
).toEqualTypeOf<CustomOperationError<OverrideFilesError> | null>();

// useQueries & useSuspenseQueries (options, return .error, and combine)
const overrideUseQueriesResult = overridePolicyOp.useQueries({
  queries: [
    {
      queryKey: overridePolicyKey,
      retry: (_failureCount, error) => {
        expectTypeOf(error).toEqualTypeOf<
          CustomOperationError<OverridePolicyError>
        >();
        return false;
      },
      queryFn: overridePolicyQueryFn,
    },
  ],
});
expectTypeOf(
  overrideUseQueriesResult[0].error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();

const overrideUseQueriesCombined = overridePolicyOp.useQueries({
  queries: [
    {
      queryKey: overridePolicyKey,
      queryFn: overridePolicyQueryFn,
    },
  ],
  combine: (results) => {
    expectTypeOf(
      results[0].error
    ).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();
    return results.map((result) => result.error?.code);
  },
});
expectTypeOf(overrideUseQueriesCombined).toEqualTypeOf<
  Array<string | undefined>
>();

const overrideUseSuspenseQueriesResult = overridePolicyOp.useSuspenseQueries({
  queries: [
    {
      queryKey: overridePolicyKey,
      retry: (_failureCount, error) => {
        expectTypeOf(error).toEqualTypeOf<
          CustomOperationError<OverridePolicyError>
        >();
        return false;
      },
      queryFn: overridePolicyQueryFn,
    },
  ],
});
expectTypeOf(
  overrideUseSuspenseQueriesResult[0].error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();

const overrideUseSuspenseQueriesCombined = overridePolicyOp.useSuspenseQueries({
  queries: [
    {
      queryKey: overridePolicyKey,
      queryFn: overridePolicyQueryFn,
    },
  ],
  combine: (results) => {
    expectTypeOf(
      results[0].error
    ).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();
    return results.map((result) => result.error?.code);
  },
});
expectTypeOf(overrideUseSuspenseQueriesCombined).toEqualTypeOf<
  Array<string | undefined>
>();

// Imperative query & infiniteQuery
const overrideImperativeQueryResult = overridePolicyOp.query({
  queryKey: overridePolicyKey,
  queryFn: overridePolicyQueryFn,
  select: (data) => data.path?.approval_policy_id ?? 'none',
});
expectTypeOf(overrideImperativeQueryResult).toEqualTypeOf<Promise<string>>();
void overridePolicyOp.query({
  queryKey: overridePolicyKey,
  requestFn,
});

const overrideImperativeInfiniteResult = overrideFilesOp.infiniteQuery({
  queryKey: overrideFilesInfiniteKey,
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: overrideFilesInfiniteQueryFn,
  select: (data) => data.pages.length,
});
expectTypeOf(overrideImperativeInfiniteResult).toEqualTypeOf<Promise<number>>();

// fetchQuery, prefetchQuery, ensureQueryData
void overridePolicyOp.fetchQuery({
  queryKey: overridePolicyKey,
  queryFn: overridePolicyQueryFn,
});
void overridePolicyOp.fetchQuery({
  queryKey: overridePolicyKey,
  requestFn,
});
void overridePolicyOp.fetchQuery({
  queryKey: overridePolicyKey,
  requestFn: async () => ({
    data: undefined,
    response: new Response(),
    error: {} as CustomOperationError<OverridePolicyError>,
  }),
});
void overridePolicyOp.fetchQuery({
  queryKey: overridePolicyKey,
  // @ts-expect-error - raw OverridePolicyError is not assignable to CustomOperationError<OverridePolicyError>
  requestFn: async () => ({
    data: undefined,
    response: new Response(),
    error: {} as OverridePolicyError,
  }),
});
void overridePolicyOp.prefetchQuery({
  queryKey: overridePolicyKey,
  queryFn: overridePolicyQueryFn,
});
void overridePolicyOp.ensureQueryData({
  queryKey: overridePolicyKey,
  queryFn: overridePolicyQueryFn,
});

// fetchInfiniteQuery, prefetchInfiniteQuery, ensureInfiniteQueryData
void overrideFilesOp.fetchInfiniteQuery({
  queryKey: overrideFilesInfiniteKey,
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: overrideFilesInfiniteQueryFn,
});
void overrideFilesOp.prefetchInfiniteQuery({
  queryKey: overrideFilesInfiniteKey,
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: overrideFilesInfiniteQueryFn,
});
void overrideFilesOp.ensureInfiniteQueryData({
  queryKey: overrideFilesInfiniteKey,
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: overrideFilesInfiniteQueryFn,
});

// queryOptions & infiniteQueryOptions
const overrideQueryOpts = overridePolicyOp.queryOptions(overridePolicyKey, {
  queryFn: overridePolicyQueryFn,
  select: (data) => data.path?.approval_policy_id ?? 'none',
});
expectTypeOf(useQuery(overrideQueryOpts).data).toEqualTypeOf<
  string | undefined
>();
expectTypeOf(
  queryClient.getQueryState(overrideQueryOpts.queryKey)?.error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null | undefined>();

const overrideInfiniteQueryOpts = overrideFilesOp.infiniteQueryOptions(
  overrideFilesInfiniteKey,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: overrideFilesInfiniteQueryFn,
    select: (data) => data.pages.length,
  }
);
expectTypeOf(useInfiniteQuery(overrideInfiniteQueryOpts).data).toEqualTypeOf<
  number | undefined
>();
expectTypeOf(
  queryClient.getQueryState(overrideInfiniteQueryOpts.queryKey)?.error
).toEqualTypeOf<CustomOperationError<OverrideFilesError> | null | undefined>();

// getQueryState, getInfiniteQueryState, query filters, and getMutationCache
expectTypeOf(
  overridePolicyOp.getQueryState(overridePolicyKey)?.error
).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null | undefined>();
expectTypeOf(
  overrideFilesOp.getInfiniteQueryState(overrideFilesInfiniteKey)?.error
).toEqualTypeOf<CustomOperationError<OverrideFilesError> | null | undefined>();

void overridePolicyOp.invalidateQueries({
  predicate: (query) => {
    expectTypeOf(
      query.state.error
    ).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();
    return true;
  },
});
overridePolicyOp.getQueriesData({
  predicate: (query) => {
    expectTypeOf(
      query.state.error
    ).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();
    return true;
  },
});
overridePolicyOp.isFetching({
  predicate: (query) => {
    expectTypeOf(
      query.state.error
    ).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();
    return true;
  },
});
overridePolicyOp.useIsFetching({
  predicate: (query) => {
    expectTypeOf(
      query.state.error
    ).toEqualTypeOf<CustomOperationError<OverridePolicyError> | null>();
    return true;
  },
});

const overridePatchPolicyOp =
  overrideClient.approvalPolicies.patchApprovalPoliciesId;
type OverridePatchPolicyError = typeof overridePatchPolicyOp.types.error;
expectTypeOf(
  overridePatchPolicyOp.getMutationCache().findAll()[0].state.error
).toEqualTypeOf<CustomOperationError<OverridePatchPolicyError> | null>();
expectTypeOf(
  overridePatchPolicyOp.getMutationCache().find({})?.state.error
).toEqualTypeOf<
  CustomOperationError<OverridePatchPolicyError> | null | undefined
>();

// Direct operation invocation (ServiceOperationQueryFn / ServiceOperationMutationFn)
void overridePolicyOp({ parameters: policyParams }).then((res) => {
  if (res.response && res.error) {
    expectTypeOf(res.error).toEqualTypeOf<
      CustomOperationError<OverridePolicyError>
    >();
  }
});
void overridePolicyOp({ parameters: policyParams }, requestFn);
void overridePolicyOp({ parameters: policyParams }, async () => ({
  data: undefined,
  response: new Response(),
  error: {} as CustomOperationError<OverridePolicyError>,
}));
void overridePolicyOp(
  { parameters: policyParams },
  // @ts-expect-error - raw OverridePolicyError is not assignable to CustomOperationError<OverridePolicyError>
  async () => ({
    data: undefined,
    response: new Response(),
    error: {} as OverridePolicyError,
  })
);

const patchPolicyBodyStub = {} as typeof overridePatchPolicyOp.types.body;
void overridePatchPolicyOp({
  parameters: policyParams,
  body: patchPolicyBodyStub,
}).then((res) => {
  if (res.response && res.error) {
    expectTypeOf(res.error).toEqualTypeOf<
      CustomOperationError<OverridePatchPolicyError>
    >();
  }
});
void overridePatchPolicyOp(
  { parameters: policyParams, body: patchPolicyBodyStub },
  requestFn
);

// Non-Error custom OperationError (does not extend Error)
interface NonErrorCustomOperationError<T> {
  readonly code: string;
  readonly payload: T;
}
type NonErrorUseQueryOpts = ServiceOperationUseQueryUndefinedOptions<
  typeof overridePolicyOp.schema,
  OverridePolicyData,
  typeof overridePolicyOp.types.parameters,
  NonErrorCustomOperationError<OverridePolicyError>
>;
type NonErrorFetchQueryOpts = ServiceOperationFetchQueryOptions<
  typeof overridePolicyOp.schema,
  OverridePolicyData,
  typeof overridePolicyOp.types.parameters,
  NonErrorCustomOperationError<OverridePolicyError>
>;
const nonErrorUseQueryOpts: NonErrorUseQueryOpts = {
  retry: (_failureCount, error) => {
    expectTypeOf(error).toEqualTypeOf<
      NonErrorCustomOperationError<OverridePolicyError>
    >();
    return error.code !== 'STOP';
  },
  queryFn: async ({ queryKey, client }) => {
    expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
      NonErrorCustomOperationError<OverridePolicyError> | null | undefined
    >();
    return policyDataStub;
  },
};
const nonErrorFetchQueryOpts: NonErrorFetchQueryOpts = {
  queryKey: overridePolicyKey,
  requestFn: async () => ({
    data: undefined,
    response: new Response(),
    error: {
      code: 'CUSTOM',
      payload: {} as OverridePolicyError,
    },
  }),
};
void [nonErrorUseQueryOpts, nonErrorFetchQueryOpts];

// Negative: a queryFn requiring a narrower/unrelated error tag is still rejected
declare function incompatibleErrorPolicyQueryFn(context: {
  queryKey: DataTag<
    ServiceOperationQueryKey<
      typeof overridePolicyOp.schema,
      typeof overridePolicyOp.types.parameters
    >,
    OverridePolicyData,
    { unrelatedCode: number }
  >;
}): Promise<OverridePolicyData>;

overridePolicyOp.useQuery(overridePolicyKey, {
  // @ts-expect-error - CustomOperationError is not assignable to { unrelatedCode: number }
  queryFn: incompatibleErrorPolicyQueryFn,
});

// ============================================================================
// Supporting queryFn Helpers
// ============================================================================

async function taggedPolicyQueryFn({
  queryKey,
  client,
}: {
  queryKey: typeof taggedPolicyKey;
  client: QueryClient;
}): Promise<GetPolicyData> {
  expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
    GetPolicyData | undefined
  >();
  expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
    OperationError<GetPolicyError> | null | undefined
  >();
  return policyDataStub;
}

async function untaggedPolicyQueryFn({
  queryKey,
}: {
  queryKey: UntaggedPolicyKey;
}): Promise<GetPolicyData> {
  expectTypeOf(queryKey).toEqualTypeOf<UntaggedPolicyKey>();
  return policyDataStub;
}

async function taggedFilesInfiniteQueryFn({
  queryKey,
  pageParam,
  client,
}: {
  queryKey: typeof taggedFilesInfiniteKey;
  pageParam: PartialParameters<DeepReadonly<GetFilesParams>>;
  client: QueryClient;
}): Promise<GetFilesData> {
  expectTypeOf(pageParam).toEqualTypeOf<
    PartialParameters<DeepReadonly<GetFilesParams>>
  >();
  expectTypeOf(client.getQueryData(queryKey)).toEqualTypeOf<
    OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
  >();
  expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
    OperationError<GetFilesError> | null | undefined
  >();
  return filesDataStub;
}

async function untaggedFilesInfiniteQueryFn({
  queryKey,
  pageParam,
}: {
  queryKey: UntaggedFilesInfiniteKey;
  pageParam: PartialParameters<DeepReadonly<GetFilesParams>>;
}): Promise<GetFilesData> {
  expectTypeOf(queryKey).toEqualTypeOf<UntaggedFilesInfiniteKey>();
  expectTypeOf(pageParam).toEqualTypeOf<
    PartialParameters<DeepReadonly<GetFilesParams>>
  >();
  return filesDataStub;
}

async function overridePolicyQueryFn({
  queryKey,
  client,
}: {
  queryKey: OverridePolicyKey;
  client: QueryClient;
}): Promise<OverridePolicyData> {
  expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
    CustomOperationError<OverridePolicyError> | null | undefined
  >();
  return policyDataStub;
}

async function overrideFilesInfiniteQueryFn({
  queryKey,
  client,
}: {
  queryKey: OverrideFilesInfiniteKey;
  client: QueryClient;
}): Promise<OverrideFilesData> {
  expectTypeOf(client.getQueryState(queryKey)?.error).toEqualTypeOf<
    CustomOperationError<OverrideFilesError> | null | undefined
  >();
  return filesDataStub;
}
