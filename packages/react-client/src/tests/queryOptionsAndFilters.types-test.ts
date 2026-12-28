import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import type {
  DeepReadonly,
  OperationError,
  OperationInfiniteData,
  OperationSchema,
  PartialParameters,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQuery,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import type {
  Mutation,
  UnusedSkipTokenInfiniteOptions,
  UnusedSkipTokenOptions,
} from '@tanstack/react-query';
import type { ComposedQueryOptions } from '../lib/composeQueryOptions.js';
import {
  qraftAPIClient,
  qraftReactAPIClient,
  requestFn,
} from '@openapi-qraft/react';
import * as callbacks from '@openapi-qraft/react/callbacks/index';
import {
  QueryClient,
  skipToken,
  useInfiniteQuery,
  useIsFetching,
  useIsMutating,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createContext } from 'react';
import { expectTypeOf } from 'vitest';
import { createAPIClient, services } from './fixtures/api/index.js';
import {
  createAllCallbacksReactAPIClient,
  createInternalNodeAPIClient,
  InternalReactAPIClientContext,
} from './fixtures/files-api/index.js';
import { createAPIClient as createQueryableWriteAPIClient } from './fixtures/queryable-write-operations-api/index.js';

/* eslint-disable @typescript-eslint/no-unused-expressions */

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

type GetPolicyData =
  typeof fullClient.approvalPolicies.getApprovalPoliciesId.types.data;
type GetPolicyError =
  typeof fullClient.approvalPolicies.getApprovalPoliciesId.types.error;

type GetFilesData = typeof fullClient.files.getFiles.types.data;
type GetFilesError = typeof fullClient.files.getFiles.types.error;
type GetFilesParams = typeof fullClient.files.getFiles.types.parameters;

type FindAllFilesData = typeof fullClient.files.findAll.types.data;
type FindAllFilesParams = typeof fullClient.files.findAll.types.parameters;

type PatchPolicyData =
  typeof fullClient.approvalPolicies.patchApprovalPoliciesId.types.data;
type PatchPolicyError =
  typeof fullClient.approvalPolicies.patchApprovalPoliciesId.types.error;
type PatchPolicyBody =
  typeof fullClient.approvalPolicies.patchApprovalPoliciesId.types.body;

type PostDocsData =
  typeof fullClient.entities.postEntitiesIdDocuments.types.data;
type PostDocsError =
  typeof fullClient.entities.postEntitiesIdDocuments.types.error;

// ============================================================================
// 1. DataTag inference on real generated getQueryKey, getInfiniteQueryKey,
//    queryOptions, infiniteQueryOptions, getQueriesData, setQueriesData
// ============================================================================

const policyKey =
  fullClient.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams);
const cachedPolicyFromKey = queryClient.getQueryData(policyKey);
expectTypeOf(cachedPolicyFromKey).toEqualTypeOf<GetPolicyData | undefined>();

const updatedPolicyFromKey = queryClient.setQueryData(policyKey, (prev) => {
  expectTypeOf(prev).toEqualTypeOf<GetPolicyData | undefined>();
  return prev;
});
expectTypeOf(updatedPolicyFromKey).toEqualTypeOf<GetPolicyData | undefined>();

const policyOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams);
const cachedPolicyFromOpts = queryClient.getQueryData(policyOpts.queryKey);
expectTypeOf(cachedPolicyFromOpts).toEqualTypeOf<GetPolicyData | undefined>();

const filesInfiniteKey =
  fullClient.files.getFiles.getInfiniteQueryKey(filesParams);
const cachedInfiniteFromKey = queryClient.getQueryData(filesInfiniteKey);
expectTypeOf(cachedInfiniteFromKey).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

const filesInfiniteOpts = fullClient.files.getFiles.infiniteQueryOptions(
  filesParams,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: (lastPage) =>
      lastPage.query?.page
        ? { query: { page: String(Number(lastPage.query.page) + 1) } }
        : undefined,
  }
);
const cachedInfiniteFromOpts = queryClient.getQueryData(
  filesInfiniteOpts.queryKey
);
expectTypeOf(cachedInfiniteFromOpts).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

const findAllInfiniteKey = fullClient.files.findAll.getInfiniteQueryKey();
expectTypeOf(queryClient.getQueryData(findAllInfiniteKey)).toEqualTypeOf<
  OperationInfiniteData<FindAllFilesData, FindAllFilesParams> | undefined
>();

// DataTag on getQueriesData & setQueriesData returned keys
const regularQueriesData = fullClient.files.getFiles.getQueriesData({
  parameters: filesParams,
});
for (const [taggedKey, data] of regularQueriesData) {
  expectTypeOf(data).toEqualTypeOf<GetFilesData | undefined>();
  expectTypeOf(queryClient.getQueryData(taggedKey)).toEqualTypeOf<
    GetFilesData | undefined
  >();
}

const infiniteQueriesData = fullClient.files.getFiles.getQueriesData({
  infinite: true,
  parameters: filesParams,
});
for (const [taggedInfiniteKey, data] of infiniteQueriesData) {
  expectTypeOf(data).toEqualTypeOf<
    OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
  >();
  expectTypeOf(queryClient.getQueryData(taggedInfiniteKey)).toEqualTypeOf<
    OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
  >();
}

const setRegularQueriesResult = fullClient.files.getFiles.setQueriesData(
  { parameters: filesParams },
  (prev) => prev
);
for (const [taggedKey] of setRegularQueriesResult) {
  expectTypeOf(queryClient.getQueryData(taggedKey)).toEqualTypeOf<
    GetFilesData | undefined
  >();
}

const setInfiniteQueriesResult = fullClient.files.getFiles.setQueriesData(
  { infinite: true, parameters: filesParams },
  (prev) => prev
);
for (const [taggedInfiniteKey] of setInfiniteQueriesResult) {
  expectTypeOf(queryClient.getQueryData(taggedInfiniteKey)).toEqualTypeOf<
    OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
  >();
}

// ============================================================================
// 2. queryOptions overloads: defined initialData vs undefined vs skipToken
// ============================================================================

const regularQuery = useQuery(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
);
expectTypeOf(regularQuery.data).toEqualTypeOf<GetPolicyData | undefined>();
expectTypeOf(
  regularQuery.error
).toEqualTypeOf<OperationError<GetPolicyError> | null>();

// Required parameters cannot be omitted
// @ts-expect-error - path and header parameters are required for getApprovalPoliciesId
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions();

// All-optional parameters can be omitted
const optionalParamsQuery = useQuery(fullClient.files.findAll.queryOptions());
expectTypeOf(optionalParamsQuery.data).toEqualTypeOf<
  FindAllFilesData | undefined
>();

const definedQuery = useQuery(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    initialData: {
      path: { approval_policy_id: 'policy-1' },
      header: { 'x-monite-version': '2023-06-04' },
    },
  })
);
expectTypeOf(definedQuery.data).toEqualTypeOf<GetPolicyData>();

const selectedQuery = useQuery(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    select: (policy) => policy.path?.approval_policy_id ?? 'none',
  })
);
expectTypeOf(selectedQuery.data).toEqualTypeOf<string | undefined>();

const definedSelectedQuery = useQuery(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    initialData: { path: { approval_policy_id: 'policy-1' } },
    select: (policy) => policy.path?.approval_policy_id?.length ?? 0,
  })
);
expectTypeOf(definedSelectedQuery.data).toEqualTypeOf<number>();

const selectedWithBaseUrlOpts = fullClient.files.findAll.queryOptions(
  undefined,
  {
    select: (data) => data.data.length,
    baseUrl,
  }
);
expectTypeOf(useQuery(selectedWithBaseUrlOpts).data).toEqualTypeOf<
  number | undefined
>();
expectTypeOf(
  useSuspenseQuery(selectedWithBaseUrlOpts).data
).toEqualTypeOf<number>();

// initialData: undefined / () => undefined must NOT select the defined overload
const undefinedInitialDataOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    initialData: undefined,
  });
expectTypeOf(useQuery(undefinedInitialDataOpts).data).toEqualTypeOf<
  GetPolicyData | undefined
>();
expectTypeOf(
  useSuspenseQuery(undefinedInitialDataOpts).data
).toEqualTypeOf<GetPolicyData>();

const maybeInitialDataOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    initialData: () =>
      Math.random() > 0.5
        ? { path: { approval_policy_id: 'policy-1' } }
        : undefined,
  });
expectTypeOf(useQuery(maybeInitialDataOpts).data).toEqualTypeOf<
  GetPolicyData | undefined
>();

const suspenseQuery = useSuspenseQuery(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams)
);
expectTypeOf(suspenseQuery.data).toEqualTypeOf<GetPolicyData>();

// Explicit queryFn: undefined resolves to UnusedSkipTokenOptions and is accepted by useSuspenseQuery
const explicitUndefinedQueryFnOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn: undefined,
  });
expectTypeOf(explicitUndefinedQueryFnOpts).toEqualTypeOf<
  UnusedSkipTokenOptions<
    GetPolicyData,
    OperationError<GetPolicyError>,
    GetPolicyData,
    typeof policyKey
  >
>();
expectTypeOf(
  useSuspenseQuery(explicitUndefinedQueryFnOpts).data
).toEqualTypeOf<GetPolicyData>();

const combinedQueries = useQueries({
  queries: [
    fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
      policyParams
    ),
    fullClient.files.findAll.queryOptions(),
  ],
});
expectTypeOf(combinedQueries[0].data).toEqualTypeOf<
  GetPolicyData | undefined
>();
expectTypeOf(combinedQueries[1].data).toEqualTypeOf<
  FindAllFilesData | undefined
>();

// skipToken in options.queryFn accepted by useQuery, rejected by useSuspenseQuery
const skippedQueryOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn: skipToken,
  });
const skippedQuery = useQuery(skippedQueryOpts);
expectTypeOf(skippedQuery.data).toEqualTypeOf<GetPolicyData | undefined>();

// @ts-expect-error - skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(skippedQueryOpts);

const isQueryEnabled = Math.random() > 0.5;
const conditionalQueryOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn: isQueryEnabled ? undefined : skipToken,
  });
const conditionalQuery = useQuery(conditionalQueryOpts);
expectTypeOf(conditionalQuery.data).toEqualTypeOf<GetPolicyData | undefined>();

// @ts-expect-error - conditional skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(conditionalQueryOpts);

const conditionalCustomFnQueryOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn: isQueryEnabled
      ? async () => ({ path: { approval_policy_id: '1' } })
      : skipToken,
  });
expectTypeOf(useQuery(conditionalCustomFnQueryOpts).data).toEqualTypeOf<
  GetPolicyData | undefined
>();

// @ts-expect-error - conditional custom queryFn | skipToken queryOptions cannot be passed to useSuspenseQuery
useSuspenseQuery(conditionalCustomFnQueryOpts);

// initialData with queryFn: skipToken falls back to UndefinedInitialDataOptions (not DefinedInitialDataOptions)
const initialDataWithSkipTokenOpts =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    initialData: { path: { approval_policy_id: 'policy-1' } },
    queryFn: skipToken,
  });
expectTypeOf(useQuery(initialDataWithSkipTokenOpts).data).toEqualTypeOf<
  GetPolicyData | undefined
>();

// @ts-expect-error - initialData with queryFn: skipToken cannot be passed to useSuspenseQuery
useSuspenseQuery(initialDataWithSkipTokenOpts);

// skipToken is rejected as the first (parameters) argument
// @ts-expect-error - skipToken is not accepted as the first (parameters) argument for required parameters
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(skipToken);
// @ts-expect-error - skipToken is not accepted as the first (parameters) argument for all-optional parameters
fullClient.files.findAll.queryOptions(skipToken);

// Mutually exclusive queryFn (including skipToken) vs requestFn / baseUrl
// @ts-expect-error - queryFn and requestFn are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: async () => ({ path: { approval_policy_id: '1' } }),
  requestFn,
});

// @ts-expect-error - queryFn and baseUrl are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: async () => ({ path: { approval_policy_id: '1' } }),
  baseUrl,
});

// @ts-expect-error - queryFn: skipToken and requestFn are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: skipToken,
  requestFn,
});

// @ts-expect-error - queryFn: skipToken and baseUrl are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: skipToken,
  baseUrl,
});

fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  // @ts-expect-error - conditional queryFn: skipToken and requestFn are mutually exclusive
  queryFn: isQueryEnabled ? undefined : skipToken,
  requestFn,
});

fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  // @ts-expect-error - conditional queryFn: skipToken and baseUrl are mutually exclusive
  queryFn: isQueryEnabled ? undefined : skipToken,
  baseUrl,
});

// ============================================================================
// 3. infiniteQueryOptions overloads: defined initialData vs undefined vs skipToken
// ============================================================================

const regularInfinite = useInfiniteQuery(filesInfiniteOpts);
expectTypeOf(regularInfinite.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

const definedInfiniteOpts = fullClient.files.getFiles.infiniteQueryOptions(
  filesParams,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    initialData: {
      pages: [{ query: { id__in: ['1', '2'], page: '1' } }],
      pageParams: [{ query: { page: '1' } }],
    },
  }
);
const definedInfinite = useInfiniteQuery(definedInfiniteOpts);
expectTypeOf(definedInfinite.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams>
>();
expectTypeOf(useSuspenseInfiniteQuery(definedInfiniteOpts).data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams>
>();

const selectedInfiniteOpts = fullClient.files.getFiles.infiniteQueryOptions(
  filesParams,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    select: (data) => data.pages.length,
  }
);
expectTypeOf(useInfiniteQuery(selectedInfiniteOpts).data).toEqualTypeOf<
  number | undefined
>();
expectTypeOf(
  useSuspenseInfiniteQuery(selectedInfiniteOpts).data
).toEqualTypeOf<number>();

const suspenseInfinite = useSuspenseInfiniteQuery(filesInfiniteOpts);
expectTypeOf(suspenseInfinite.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams>
>();

// Explicit queryFn: undefined resolves to UnusedSkipTokenInfiniteOptions and is accepted by useSuspenseInfiniteQuery
const explicitUndefinedInfiniteQueryFnOpts =
  fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: undefined,
  });
expectTypeOf(explicitUndefinedInfiniteQueryFnOpts).toEqualTypeOf<
  UnusedSkipTokenInfiniteOptions<
    GetFilesData,
    OperationError<GetFilesError>,
    OperationInfiniteData<GetFilesData, GetFilesParams>,
    typeof filesInfiniteKey,
    PartialParameters<DeepReadonly<GetFilesParams>>
  >
>();
expectTypeOf(
  useSuspenseInfiniteQuery(explicitUndefinedInfiniteQueryFnOpts).data
).toEqualTypeOf<OperationInfiniteData<GetFilesData, GetFilesParams>>();

const skippedInfiniteOpts = fullClient.files.getFiles.infiniteQueryOptions(
  filesParams,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: skipToken,
  }
);
const skippedInfinite = useInfiniteQuery(skippedInfiniteOpts);
expectTypeOf(skippedInfinite.data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

// @ts-expect-error - skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(skippedInfiniteOpts);

const conditionalInfiniteOpts = fullClient.files.getFiles.infiniteQueryOptions(
  filesParams,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    queryFn: isQueryEnabled ? undefined : skipToken,
  }
);
expectTypeOf(useInfiniteQuery(conditionalInfiniteOpts).data).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

// @ts-expect-error - conditional skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(conditionalInfiniteOpts);

const initialDataWithSkipTokenInfiniteOpts =
  fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
    initialData: {
      pages: [{ query: { id__in: ['1', '2'], page: '1' } }],
      pageParams: [{ query: { page: '1' } }],
    },
    queryFn: skipToken,
  });
expectTypeOf(
  useInfiniteQuery(initialDataWithSkipTokenInfiniteOpts).data
).toEqualTypeOf<
  OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
>();

// @ts-expect-error - initialData with queryFn: skipToken cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(initialDataWithSkipTokenInfiniteOpts);

// skipToken is rejected as the first (parameters) argument
fullClient.files.getFiles.infiniteQueryOptions(
  // @ts-expect-error - skipToken is not accepted as the first (parameters) argument for required parameters
  skipToken,
  {
    initialPageParam: { query: { page: '1' } },
    getNextPageParam: () => undefined,
  }
);
fullClient.files.findAll.infiniteQueryOptions(
  // @ts-expect-error - skipToken is not accepted as the first (parameters) argument for all-optional parameters
  skipToken,
  {
    getNextPageParam: () => undefined,
  }
);

// Mutually exclusive queryFn (including skipToken) vs requestFn / baseUrl on infiniteQueryOptions
// @ts-expect-error - queryFn and requestFn are mutually exclusive on infiniteQueryOptions
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: async () => ({ query: { id__in: ['1', '2'], page: '1' } }),
  requestFn,
});

// @ts-expect-error - queryFn and baseUrl are mutually exclusive on infiniteQueryOptions
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: async () => ({ query: { id__in: ['1', '2'], page: '1' } }),
  baseUrl,
});

// @ts-expect-error - queryFn: skipToken and requestFn are mutually exclusive on infiniteQueryOptions
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: skipToken,
  requestFn,
});

// @ts-expect-error - queryFn: skipToken and baseUrl are mutually exclusive on infiniteQueryOptions
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  queryFn: skipToken,
  baseUrl,
});

fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - conditional queryFn: skipToken and requestFn are mutually exclusive on infiniteQueryOptions
  queryFn: isQueryEnabled ? undefined : skipToken,
  requestFn,
});

fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
  // @ts-expect-error - conditional queryFn: skipToken and baseUrl are mutually exclusive on infiniteQueryOptions
  queryFn: isQueryEnabled ? undefined : skipToken,
  baseUrl,
});

const findAllInfinite = useInfiniteQuery(
  fullClient.files.findAll.infiniteQueryOptions(undefined, {
    initialPageParam: {},
    getNextPageParam: () => undefined,
  })
);
expectTypeOf(findAllInfinite.data).toEqualTypeOf<
  OperationInfiniteData<FindAllFilesData, FindAllFilesParams> | undefined
>();

// All-optional parameters allow omitting initialPageParam across infiniteQueryOptions and hooks
const findAllOmittedInfiniteOpts =
  fullClient.files.findAll.infiniteQueryOptions(undefined, {
    getNextPageParam: () => undefined,
  });
expectTypeOf(useInfiniteQuery(findAllOmittedInfiniteOpts).data).toEqualTypeOf<
  OperationInfiniteData<FindAllFilesData, FindAllFilesParams> | undefined
>();
expectTypeOf(
  useSuspenseInfiniteQuery(findAllOmittedInfiniteOpts).data
).toEqualTypeOf<OperationInfiniteData<FindAllFilesData, FindAllFilesParams>>();

const findAllOmittedUseInfinite = fullClient.files.findAll.useInfiniteQuery(
  undefined,
  {
    getNextPageParam: () => undefined,
  }
);
expectTypeOf(findAllOmittedUseInfinite.data).toEqualTypeOf<
  OperationInfiniteData<FindAllFilesData, FindAllFilesParams> | undefined
>();

const findAllOmittedUseSuspenseInfinite =
  fullClient.files.findAll.useSuspenseInfiniteQuery(undefined, {
    getNextPageParam: () => undefined,
  });
expectTypeOf(findAllOmittedUseSuspenseInfinite.data).toEqualTypeOf<
  OperationInfiniteData<FindAllFilesData, FindAllFilesParams>
>();

const findAllOmittedDefinedInfiniteOpts =
  fullClient.files.findAll.infiniteQueryOptions(undefined, {
    getNextPageParam: () => undefined,
    initialData: { pages: [{ data: [] }], pageParams: [{}] },
  });
expectTypeOf(
  useInfiniteQuery(findAllOmittedDefinedInfiniteOpts).data.pages
).toEqualTypeOf<Array<FindAllFilesData>>();
expectTypeOf(
  useSuspenseInfiniteQuery(findAllOmittedDefinedInfiniteOpts).data.pages
).toEqualTypeOf<Array<FindAllFilesData>>();

const findAllOmittedSelectedInfiniteOpts =
  fullClient.files.findAll.infiniteQueryOptions(undefined, {
    getNextPageParam: () => undefined,
    select: (data) => data.pages.length,
    queryFn: ({ pageParam }) => {
      pageParam.query?.id__in satisfies readonly string[] | undefined;
      return { data: [] };
    },
  });
expectTypeOf(
  useInfiniteQuery(findAllOmittedSelectedInfiniteOpts).data
).toEqualTypeOf<number | undefined>();
expectTypeOf(
  useSuspenseInfiniteQuery(findAllOmittedSelectedInfiniteOpts).data
).toEqualTypeOf<number>();

const findAllSkippedOmittedOpts = fullClient.files.findAll.infiniteQueryOptions(
  undefined,
  {
    queryFn: skipToken,
    getNextPageParam: () => undefined,
  }
);
expectTypeOf(useInfiniteQuery(findAllSkippedOmittedOpts).data).toEqualTypeOf<
  OperationInfiniteData<FindAllFilesData, FindAllFilesParams> | undefined
>();
// @ts-expect-error - skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
useSuspenseInfiniteQuery(findAllSkippedOmittedOpts);

fullClient.files.findAll.infiniteQueryOptions(undefined, {
  queryFn: skipToken,
  initialPageParam: undefined,
  getNextPageParam: () => undefined,
});

const findAllOmittedDefinedUseInfinite =
  fullClient.files.findAll.useInfiniteQuery(undefined, {
    getNextPageParam: () => undefined,
    initialData: { pages: [{ data: [] }], pageParams: [{}] },
  });
expectTypeOf(findAllOmittedDefinedUseInfinite.data.pages).toEqualTypeOf<
  Array<FindAllFilesData>
>();

const findAllOmittedSelectedUseInfinite =
  fullClient.files.findAll.useInfiniteQuery(undefined, {
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return undefined;
    },
    select: (data) => data.pages.length,
  });
expectTypeOf(findAllOmittedSelectedUseInfinite.data).toEqualTypeOf<
  number | undefined
>();

const findAllOmittedSelectedUseSuspenseInfinite =
  fullClient.files.findAll.useSuspenseInfiniteQuery(undefined, {
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
      lastPageParam.query?.id__in satisfies readonly string[] | undefined;
      return undefined;
    },
    select: (data) => data.pages.length,
  });
expectTypeOf(
  findAllOmittedSelectedUseSuspenseInfinite.data
).toEqualTypeOf<number>();

// Parameterless operation (TParams = undefined) omits initialPageParam
declare const parameterlessOp: ServiceOperationQuery<
  { url: '/items/health'; method: 'get' },
  { ok: boolean },
  undefined,
  { message: string }
>;

const healthInfOpts = parameterlessOp.infiniteQueryOptions(undefined, {
  getNextPageParam: () => undefined,
});
expectTypeOf(useInfiniteQuery(healthInfOpts).data).toEqualTypeOf<
  OperationInfiniteData<{ ok: boolean }, undefined> | undefined
>();
expectTypeOf(useSuspenseInfiniteQuery(healthInfOpts).data.pages).toEqualTypeOf<
  Array<{ ok: boolean }>
>();

parameterlessOp.infiniteQueryOptions(undefined, {
  initialPageParam: undefined,
  getNextPageParam: () => undefined,
});
expectTypeOf(
  parameterlessOp.useInfiniteQuery(undefined, {
    getNextPageParam: () => undefined,
  }).data
).toEqualTypeOf<
  OperationInfiniteData<{ ok: boolean }, undefined> | undefined
>();
expectTypeOf(
  parameterlessOp.useSuspenseInfiniteQuery(undefined, {
    getNextPageParam: () => undefined,
  }).data.pages
).toEqualTypeOf<Array<{ ok: boolean }>>();

// Required parameters still require initialPageParam
// @ts-expect-error - initialPageParam is required when parameters are required
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  getNextPageParam: () => undefined,
});
// @ts-expect-error - initialPageParam is required when parameters are required, even with queryFn: skipToken
fullClient.files.getFiles.infiniteQueryOptions(filesParams, {
  queryFn: skipToken,
  getNextPageParam: () => undefined,
});
// @ts-expect-error - initialPageParam is required in useInfiniteQuery when parameters are required
fullClient.files.getFiles.useInfiniteQuery(filesParams, {
  getNextPageParam: () => undefined,
});
// @ts-expect-error - initialPageParam is required in useSuspenseInfiniteQuery when parameters are required
fullClient.files.getFiles.useSuspenseInfiniteQuery(filesParams, {
  getNextPageParam: () => undefined,
});

// ============================================================================
// 4. mutationOptions overloads: predefined parameters vs dynamic variables
// ============================================================================

const boundPatchMutation = useMutation(
  fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
    policyParams
  )
);
boundPatchMutation.mutate({ name: 'New Policy', description: 'Updated' });
// @ts-expect-error - body is required when requestBody.required is true
boundPatchMutation.mutate();
expectTypeOf(boundPatchMutation.data).toEqualTypeOf<
  PatchPolicyData | undefined
>();
expectTypeOf(
  boundPatchMutation.error
).toEqualTypeOf<OperationError<PatchPolicyError> | null>();

const dynamicPatchMutation = useMutation(
  fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions()
);
dynamicPatchMutation.mutate({
  path: { approval_policy_id: 'policy-1' },
  header: { 'x-monite-version': '2023-06-04' },
  body: { name: 'Dynamic Policy', description: 'Dynamic' },
});
expectTypeOf(dynamicPatchMutation.data).toEqualTypeOf<
  PatchPolicyData | undefined
>();

const boundDocsMutation = useMutation(
  fullClient.entities.postEntitiesIdDocuments.mutationOptions({
    path: { entity_id: 'entity-1' },
  })
);
boundDocsMutation.mutate({ verification_document_front: 'front.png' });
expectTypeOf(boundDocsMutation.data).toEqualTypeOf<PostDocsData | undefined>();
expectTypeOf(
  boundDocsMutation.error
).toEqualTypeOf<OperationError<PostDocsError> | null>();

const boundDeleteFilesMutation = useMutation(
  fullClient.files.deleteFiles.mutationOptions({ query: { all: true } })
);
boundDeleteFilesMutation.mutate();

// @ts-expect-error - mutationFn and requestFn are mutually exclusive
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams,
  {
    mutationFn: async (body: PatchPolicyBody) => ({
      id: 'policy-1',
      name: body.name ?? '',
      description: body.description ?? '',
    }),
    requestFn,
  }
);

// @ts-expect-error - mutationFn and baseUrl are mutually exclusive
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams,
  {
    mutationFn: async (body: PatchPolicyBody) => ({
      id: 'policy-1',
      name: body.name ?? '',
      description: body.description ?? '',
    }),
    baseUrl,
  }
);

// ============================================================================
// 5. Strict queryFilter (infinite: false), infiniteQueryFilter (infinite: true),
//    and mutationFilter assignability & negative checks
// ============================================================================

// queryFilter — strictly regular queries
void queryClient.invalidateQueries(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter()
);
void queryClient.invalidateQueries(
  fullClient.files.getFiles.queryFilter({
    parameters: { query: { id__in: ['1'] } },
    predicate: (query) => {
      expectTypeOf(query.state.data).toEqualTypeOf<GetFilesData | undefined>();
      return true;
    },
  })
);
void queryClient.cancelQueries(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter({
    queryKey: policyKey,
    exact: true,
  })
);
queryClient.removeQueries(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter()
);
void queryClient.resetQueries(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter()
);
void queryClient.refetchQueries(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter()
);
queryClient.isFetching(
  fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter()
);
useIsFetching(fullClient.approvalPolicies.getApprovalPoliciesId.queryFilter());

// Reject infinite flag and infinite queryKey on queryFilter
// @ts-expect-error - queryFilter rejects infinite: false
fullClient.files.getFiles.queryFilter({ infinite: false });
// @ts-expect-error - queryFilter rejects infinite: true
fullClient.files.getFiles.queryFilter({ infinite: true });
// @ts-expect-error - queryFilter rejects infinite: undefined
fullClient.files.getFiles.queryFilter({ infinite: undefined });
// @ts-expect-error - exact: true requires parameters or queryKey on queryFilter
fullClient.files.getFiles.queryFilter({ exact: true });
fullClient.files.getFiles.queryFilter({
  parameters: filesParams,
  // @ts-expect-error - parameters and queryKey are mutually exclusive on queryFilter
  queryKey: fullClient.files.getFiles.getQueryKey(filesParams),
});
fullClient.files.getFiles.queryFilter({
  // @ts-expect-error - queryFilter rejects infinite query keys
  queryKey: filesInfiniteKey,
});
fullClient.files.getFiles.queryFilter({
  fetchStatus: 'fetching',
  refetchType: 'active',
});

// Legacy invalidateQueries filter contracts
void fullClient.files.getFiles.invalidateQueries({
  infinite: true,
  fetchStatus: 'fetching',
  refetchType: 'none',
});
void fullClient.files.getFiles.invalidateQueries({
  queryKey: filesInfiniteKey,
  // @ts-expect-error - queryKey and infinite are mutually exclusive on invalidateQueries
  infinite: true,
});

// infiniteQueryFilter — strictly infinite queries
void queryClient.invalidateQueries(
  fullClient.files.getFiles.infiniteQueryFilter()
);
void queryClient.invalidateQueries(
  fullClient.files.getFiles.infiniteQueryFilter({
    parameters: { query: { id__in: ['1'] } },
    predicate: (query) => {
      expectTypeOf(query.state.data).toEqualTypeOf<
        OperationInfiniteData<GetFilesData, GetFilesParams> | undefined
      >();
      return true;
    },
  })
);
void queryClient.cancelQueries(
  fullClient.files.getFiles.infiniteQueryFilter({
    queryKey: filesInfiniteKey,
    exact: true,
  })
);
queryClient.removeQueries(fullClient.files.getFiles.infiniteQueryFilter());
void queryClient.resetQueries(fullClient.files.getFiles.infiniteQueryFilter());
void queryClient.refetchQueries(
  fullClient.files.getFiles.infiniteQueryFilter()
);
queryClient.isFetching(fullClient.files.getFiles.infiniteQueryFilter());
useIsFetching(fullClient.files.getFiles.infiniteQueryFilter());

// Reject infinite flag and regular queryKey on infiniteQueryFilter
// @ts-expect-error - infiniteQueryFilter rejects infinite: true
fullClient.files.getFiles.infiniteQueryFilter({ infinite: true });
// @ts-expect-error - infiniteQueryFilter rejects infinite: false
fullClient.files.getFiles.infiniteQueryFilter({ infinite: false });
// @ts-expect-error - infiniteQueryFilter rejects infinite: undefined
fullClient.files.getFiles.infiniteQueryFilter({ infinite: undefined });
// @ts-expect-error - exact: true requires parameters or queryKey on infiniteQueryFilter
fullClient.files.getFiles.infiniteQueryFilter({ exact: true });
fullClient.files.getFiles.infiniteQueryFilter({
  parameters: filesParams,
  // @ts-expect-error - parameters and queryKey are mutually exclusive on infiniteQueryFilter
  queryKey: filesInfiniteKey,
});
fullClient.files.getFiles.infiniteQueryFilter({
  // @ts-expect-error - infiniteQueryFilter rejects regular query keys
  queryKey: fullClient.files.getFiles.getQueryKey(filesParams),
});
fullClient.files.getFiles.infiniteQueryFilter({
  fetchStatus: 'fetching',
  refetchType: 'active',
});

// mutationFilter
queryClient.isMutating(
  fullClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
);
useIsMutating(
  fullClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
    parameters: { path: { approval_policy_id: 'policy-1' } },
  })
);
useMutationState({
  filters: fullClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
    status: 'pending',
  }),
});
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter({
  parameters: { path: { approval_policy_id: 'policy-1' } },
  // @ts-expect-error - parameters and mutationKey are mutually exclusive on mutationFilter
  mutationKey:
    fullClient.approvalPolicies.patchApprovalPoliciesId.getMutationKey(),
});
// TanStack Query's `MutationCache.findAll` does not accept type parameters and does not
// infer mutation types from the filter, so it always returns untyped `Mutation[]`.
expectTypeOf(
  queryClient
    .getMutationCache()
    .findAll(
      fullClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
    )
).toEqualTypeOf<Mutation[]>();

// Operation kind separation
// @ts-expect-error - query operations do not expose mutationOptions
fullClient.approvalPolicies.getApprovalPoliciesId.mutationOptions;
// @ts-expect-error - query operations do not expose mutationFilter
fullClient.approvalPolicies.getApprovalPoliciesId.mutationFilter;
// @ts-expect-error - mutation operations do not expose queryOptions
fullClient.approvalPolicies.patchApprovalPoliciesId.queryOptions;
// @ts-expect-error - mutation operations do not expose infiniteQueryOptions
fullClient.approvalPolicies.patchApprovalPoliciesId.infiniteQueryOptions;
// @ts-expect-error - mutation operations do not expose queryFilter
fullClient.approvalPolicies.patchApprovalPoliciesId.queryFilter;
// @ts-expect-error - mutation operations do not expose infiniteQueryFilter
fullClient.approvalPolicies.patchApprovalPoliciesId.infiniteQueryFilter;

// ============================================================================
// 6. Queryable write operations (fixtures/queryable-write-operations-api)
// ============================================================================

const queryableWriteClient = createQueryableWriteAPIClient({
  requestFn,
  baseUrl,
  queryClient,
});

const writeQueryOpts =
  queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.queryOptions({
    path: { approval_policy_id: 'policy-1' },
    header: { 'x-monite-version': '2023-06-04' },
    body: { name: 'Search Policy' },
  });
expectTypeOf(useQuery(writeQueryOpts).data).toEqualTypeOf<
  PatchPolicyData | undefined
>();
expectTypeOf(queryClient.getQueryData(writeQueryOpts.queryKey)).toEqualTypeOf<
  PatchPolicyData | undefined
>();
// @ts-expect-error - required parameters and body cannot be omitted on queryable write operation
queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.queryOptions();

const writeInfiniteOpts =
  queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.infiniteQueryOptions(
    {
      path: { approval_policy_id: 'policy-1' },
      header: { 'x-monite-version': '2023-06-04' },
      body: { name: 'Search Policy' },
    },
    {
      initialPageParam: { query: { limit: 10 } },
      getNextPageParam: () => undefined,
    }
  );
expectTypeOf(useInfiniteQuery(writeInfiniteOpts).data).toEqualTypeOf<
  | OperationInfiniteData<
      PatchPolicyData,
      typeof queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.types.parameters & {
        body: PatchPolicyBody;
      }
    >
  | undefined
>();
void queryClient.invalidateQueries(
  queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.queryFilter({
    parameters: { body: { name: 'Search Policy' } },
  })
);
void queryClient.invalidateQueries(
  queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.infiniteQueryFilter(
    {
      parameters: { body: { name: 'Search Policy' } },
    }
  )
);
queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.queryFilter({
  // @ts-expect-error - queryFilter on queryable write operation rejects infinite flag
  infinite: false,
});
queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.infiniteQueryFilter(
  {
    // @ts-expect-error - infiniteQueryFilter on queryable write operation rejects infinite flag
    infinite: true,
  }
);
useMutation(
  queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
    policyParams
  )
).mutate({ name: 'Updated Policy' });
queryClient.isMutating(
  queryableWriteClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter()
);

// ============================================================================
// 7. Client-tier availability matrix (Section 7 of design-spec.md)
//    tested with real generated services & generated client factories
// ============================================================================

// qraftAPIClient / generated createAPIClient — Basic ({ requestFn, baseUrl })
const basicClient = createAPIClient({
  requestFn,
  baseUrl,
});
basicClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams);
basicClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
});
basicClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams
);
basicClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
basicClient.files.getFiles.infiniteQueryFilter();
basicClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();

// qraftAPIClient / generated createAPIClient — BasicQuery ({ queryClient })
const basicQueryClient = createAPIClient({ queryClient });
basicQueryClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
basicQueryClient.files.getFiles.infiniteQueryFilter();
basicQueryClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();
// @ts-expect-error - basic query client lacks requestFn/baseUrl for queryOptions
basicQueryClient.approvalPolicies.getApprovalPoliciesId.queryOptions;
// @ts-expect-error - basic query client lacks requestFn/baseUrl for infiniteQueryOptions
basicQueryClient.files.getFiles.infiniteQueryOptions;
// @ts-expect-error - basic query client lacks requestFn/baseUrl for mutationOptions
basicQueryClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions;

// qraftAPIClient / generated createAPIClient — Utility client (no options)
const utilityClient = createAPIClient();
utilityClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
utilityClient.files.getFiles.infiniteQueryFilter();
utilityClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();
// @ts-expect-error - utility client lacks requestFn/baseUrl for queryOptions
utilityClient.approvalPolicies.getApprovalPoliciesId.queryOptions;
// @ts-expect-error - utility client lacks requestFn/baseUrl for infiniteQueryOptions
utilityClient.files.getFiles.infiniteQueryOptions;
// @ts-expect-error - utility client lacks requestFn/baseUrl for mutationOptions
utilityClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions;

// qraftAPIClient direct utility client with explicit subset of filter callbacks
const directUtilityClient = qraftAPIClient(services, {
  queryFilter: callbacks.queryFilter,
  infiniteQueryFilter: callbacks.infiniteQueryFilter,
  mutationFilter: callbacks.mutationFilter,
});
directUtilityClient.files.getFiles.queryFilter();
directUtilityClient.files.getFiles.infiniteQueryFilter();
directUtilityClient.files.deleteFiles.mutationFilter();

// Generated files-api node client (createInternalNodeAPIClient)
const internalNodeClient = createInternalNodeAPIClient({
  requestFn,
  baseUrl,
});
internalNodeClient.approvalPolicies.getApprovalPoliciesId.queryOptions({
  path: { approval_policy_id: 'policy-1' },
  header: {
    'x-monite-version': '2023-06-04',
    'x-monite-entity-id': 'entity-1',
  },
});
internalNodeClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
internalNodeClient.approvalPolicies.getApprovalPoliciesId.infiniteQueryFilter();

// qraftReactAPIClient — Full ({ requestFn, baseUrl, queryClient })
const fullReactClient = qraftReactAPIClient(services, callbacks, {
  requestFn,
  baseUrl,
  queryClient,
});
fullReactClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
  policyParams
);
fullReactClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
});
fullReactClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams
);
fullReactClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
fullReactClient.files.getFiles.infiniteQueryFilter();
fullReactClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();

// qraftReactAPIClient — Basic ({ requestFn, baseUrl })
const basicReactClient = qraftReactAPIClient(services, callbacks, {
  requestFn,
  baseUrl,
});
basicReactClient.approvalPolicies.getApprovalPoliciesId.queryOptions(
  policyParams
);
basicReactClient.files.getFiles.infiniteQueryOptions(filesParams, {
  initialPageParam: { query: { page: '1' } },
  getNextPageParam: () => undefined,
});
basicReactClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams
);
basicReactClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
basicReactClient.files.getFiles.infiniteQueryFilter();
basicReactClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();

// qraftReactAPIClient — BasicQuery ({ queryClient })
const basicQueryReactClient = qraftReactAPIClient(services, callbacks, {
  queryClient,
});
basicQueryReactClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
basicQueryReactClient.files.getFiles.infiniteQueryFilter();
basicQueryReactClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();
// @ts-expect-error - basic query react client lacks requestFn/baseUrl for queryOptions
basicQueryReactClient.approvalPolicies.getApprovalPoliciesId.queryOptions;
// @ts-expect-error - basic query react client lacks requestFn/baseUrl for infiniteQueryOptions
basicQueryReactClient.files.getFiles.infiniteQueryOptions;
// @ts-expect-error - basic query react client lacks requestFn/baseUrl for mutationOptions
basicQueryReactClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions;

// qraftReactAPIClient — Context (React Context hooks client)
const ReactClientContext = createContext<
  CreateAPIQueryClientOptions | undefined
>(undefined);
const contextReactClient = qraftReactAPIClient(
  services,
  callbacks,
  ReactClientContext
);
contextReactClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
contextReactClient.files.getFiles.infiniteQueryFilter();
contextReactClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();
// @ts-expect-error - context hooks client cannot expose non-hook queryOptions
contextReactClient.approvalPolicies.getApprovalPoliciesId.queryOptions;
// @ts-expect-error - context hooks client cannot expose non-hook infiniteQueryOptions
contextReactClient.files.getFiles.infiniteQueryOptions;
// @ts-expect-error - context hooks client cannot expose non-hook mutationOptions
contextReactClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions;

// Generated files-api React client (Context tier via createAllCallbacksReactAPIClient)
const generatedReactContextClient = createAllCallbacksReactAPIClient();
generatedReactContextClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
generatedReactContextClient.approvalPolicies.getApprovalPoliciesId.infiniteQueryFilter();
generatedReactContextClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();
// @ts-expect-error - generated context hooks client cannot expose non-hook queryOptions
generatedReactContextClient.approvalPolicies.getApprovalPoliciesId.queryOptions;
void InternalReactAPIClientContext;

// qraftReactAPIClient — Utility client (no options)
const utilityReactClient = qraftReactAPIClient(services, callbacks);
utilityReactClient.approvalPolicies.getApprovalPoliciesId.queryFilter();
utilityReactClient.files.getFiles.infiniteQueryFilter();
utilityReactClient.approvalPolicies.patchApprovalPoliciesId.mutationFilter();
// @ts-expect-error - utility react client lacks requestFn/baseUrl for queryOptions
utilityReactClient.approvalPolicies.getApprovalPoliciesId.queryOptions;
// @ts-expect-error - utility react client lacks requestFn/baseUrl for infiniteQueryOptions
utilityReactClient.files.getFiles.infiniteQueryOptions;
// @ts-expect-error - utility react client lacks requestFn/baseUrl for mutationOptions
utilityReactClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions;

// Direct callback return types narrow queryKey by infinite flag
expectTypeOf(callbacks.queryOptions).returns.toEqualTypeOf<
  ComposedQueryOptions<false>
>();
expectTypeOf<
  ReturnType<typeof callbacks.queryOptions>['queryKey']
>().toEqualTypeOf<ServiceOperationQueryKey<OperationSchema, unknown>>();
expectTypeOf(callbacks.infiniteQueryOptions).returns.toEqualTypeOf<
  ComposedQueryOptions<true>
>();
expectTypeOf<
  ReturnType<typeof callbacks.infiniteQueryOptions>['queryKey']
>().toEqualTypeOf<ServiceOperationInfiniteQueryKey<OperationSchema, unknown>>();

// exactOptionalPropertyTypes compatibility & queryFn / requestFn / baseUrl mutual exclusion
const validPolicyData: GetPolicyData & PatchPolicyData = {
  id: '1',
  name: 'Policy',
  description: 'Updated policy',
};
const validFindAllFilesData: FindAllFilesData = { data: [] };

const queryOptsWithUndefinedRequestFn =
  fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
    queryFn: undefined,
    requestFn: undefined,
    baseUrl: undefined,
  });
expectTypeOf(
  useSuspenseQuery(queryOptsWithUndefinedRequestFn).data
).toEqualTypeOf<GetPolicyData>();

const infiniteOptsWithUndefinedRequestFn =
  fullClient.files.findAll.infiniteQueryOptions(undefined, {
    queryFn: undefined,
    requestFn: undefined,
    baseUrl: undefined,
    initialData: undefined,
    initialPageParam: undefined,
    getNextPageParam: () => undefined,
  });
expectTypeOf(
  useSuspenseInfiniteQuery(infiniteOptsWithUndefinedRequestFn).data.pages
).toEqualTypeOf<Array<FindAllFilesData>>();

// Positive controls: same queryFn / mutationFn callbacks compile without conflicting requestFn / baseUrl
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: () => Promise.resolve(validPolicyData),
});
fullClient.files.findAll.infiniteQueryOptions(undefined, {
  queryFn: () => Promise.resolve(validFindAllFilesData),
  getNextPageParam: () => undefined,
});
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams,
  {
    mutationFn: () => Promise.resolve(validPolicyData),
  }
);
void fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
  parameters: policyParams,
  queryFn: () => Promise.resolve(validPolicyData),
});
void fullClient.files.findAll.fetchInfiniteQuery({
  queryFn: () => Promise.resolve(validFindAllFilesData),
  getNextPageParam: () => undefined,
});

// @ts-expect-error - queryFn and requestFn are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: () => Promise.resolve(validPolicyData),
  requestFn,
});

// @ts-expect-error - queryFn and baseUrl are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: () => Promise.resolve(validPolicyData),
  baseUrl: 'https://api.example.com',
});

// @ts-expect-error - skipToken queryFn and requestFn are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: skipToken,
  requestFn,
});

// @ts-expect-error - skipToken queryFn and baseUrl are mutually exclusive
fullClient.approvalPolicies.getApprovalPoliciesId.queryOptions(policyParams, {
  queryFn: skipToken,
  baseUrl: 'https://api.example.com',
});

// @ts-expect-error - infinite queryFn and requestFn are mutually exclusive
fullClient.files.findAll.infiniteQueryOptions(undefined, {
  queryFn: () => Promise.resolve(validFindAllFilesData),
  requestFn,
  getNextPageParam: () => undefined,
});

// @ts-expect-error - infinite queryFn and baseUrl are mutually exclusive
fullClient.files.findAll.infiniteQueryOptions(undefined, {
  queryFn: () => Promise.resolve(validFindAllFilesData),
  baseUrl: 'https://api.example.com',
  getNextPageParam: () => undefined,
});

// @ts-expect-error - infinite skipToken queryFn and requestFn are mutually exclusive
fullClient.files.findAll.infiniteQueryOptions(undefined, {
  queryFn: skipToken,
  requestFn,
  getNextPageParam: () => undefined,
});

// @ts-expect-error - infinite skipToken queryFn and baseUrl are mutually exclusive
fullClient.files.findAll.infiniteQueryOptions(undefined, {
  queryFn: skipToken,
  baseUrl: 'https://api.example.com',
  getNextPageParam: () => undefined,
});

// exactOptionalPropertyTypes compatibility & mutual exclusion for mutationOptions / fetchQuery / fetchInfiniteQuery
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams,
  {
    mutationFn: undefined,
    requestFn: undefined,
    baseUrl: undefined,
  }
);

// @ts-expect-error - mutationFn and requestFn are mutually exclusive
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams,
  {
    mutationFn: () => Promise.resolve(validPolicyData),
    requestFn,
  }
);

// @ts-expect-error - mutationFn and baseUrl are mutually exclusive
fullClient.approvalPolicies.patchApprovalPoliciesId.mutationOptions(
  policyParams,
  {
    mutationFn: () => Promise.resolve(validPolicyData),
    baseUrl: 'https://api.example.com',
  }
);

void fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
  parameters: policyParams,
  queryFn: undefined,
  requestFn: undefined,
  baseUrl: undefined,
});

// @ts-expect-error - fetchQuery queryFn and requestFn are mutually exclusive
void fullClient.approvalPolicies.getApprovalPoliciesId.fetchQuery({
  parameters: policyParams,
  queryFn: () => Promise.resolve(validPolicyData),
  requestFn,
});

void fullClient.files.findAll.fetchInfiniteQuery({
  queryFn: undefined,
  requestFn: undefined,
  baseUrl: undefined,
  initialPageParam: undefined,
  getNextPageParam: () => undefined,
});

// @ts-expect-error - fetchInfiniteQuery queryFn and baseUrl are mutually exclusive
void fullClient.files.findAll.fetchInfiniteQuery({
  queryFn: () => Promise.resolve(validFindAllFilesData),
  baseUrl: 'https://api.example.com',
  getNextPageParam: () => undefined,
});
