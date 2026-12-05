import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateToOptionsAndFiltersCodemod } from '@openapi-qraft/react-client-codemod';
import jscodeshiftModule from 'jscodeshift';
import { afterEach, describe, expect, it } from 'vitest';

interface TscInvocationResult {
  readonly status: number | null;
  readonly output: string;
}

const require = createRequire(import.meta.url);
const tscBinaryPath = require.resolve('typescript/bin/tsc');

const testFileDir = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(testFileDir, '..');
const repoRoot = path.resolve(packageRoot, '../..');
const repoNodeModules = path.join(repoRoot, 'node_modules');
const generatedApiEntry = path.join(testFileDir, 'bundler/generated/api/index');
const jscodeshift = jscodeshiftModule.withParser('tsx');

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('shims TypeScript contracts (tsc --noEmit)', () => {
  it('compiles generated qraft-migration-shims.ts standalone under strict compiler flags', () => {
    const workspaceDir = createTypecheckWorkspace();
    const shimPath = path.join(workspaceDir, 'qraft-migration-shims.ts');
    generateShimFile(workspaceDir, shimPath);

    const tsconfigPath = createTsConfig({
      workspaceDir,
      files: ['qraft-migration-shims.ts'],
      moduleMode: 'NodeNext',
      extraCompilerOptions: {
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        declaration: true,
        isolatedDeclarations: true,
      },
    });

    const result = runTsc(tsconfigPath);
    expect(result.output).toBe('');
    expect(result.status).toBe(0);
  });

  it.each([
    {
      label: 'standard strict mode',
      extraCompilerOptions: {},
    },
    {
      label: 'exactOptionalPropertyTypes + noUncheckedIndexedAccess',
      extraCompilerOptions: {
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
      },
    },
  ])(
    'typechecks all 6 shims against the generated Qraft client under $label',
    ({ extraCompilerOptions }) => {
      const workspaceDir = createTypecheckWorkspace();
      const shimPath = path.join(workspaceDir, 'qraft-migration-shims.ts');
      generateShimFile(workspaceDir, shimPath);

      const consumerSource = `
import { createAPIClient, type Services } from ${JSON.stringify(generatedApiEntry)};
import { requestFn } from '@openapi-qraft/react';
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
import {
  qraftShimInfiniteQueryParams,
  qraftShimQueryFilter,
  qraftShimQueryParams,
  qraftShimSplitInfiniteQueryOptions,
  qraftShimSplitQueryOptions,
  qraftShimWithInfinitePages,
} from './qraft-migration-shims';

type AssertEqual<X, Y> = (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y
  ? 1
  : 2
  ? true
  : false;
function assertType<T extends true>(_proof?: T): void {}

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

// 1. Structural regular/infinite key matching & DataTag preservation
const taggedRegKey =
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(policyParams);
declare const untaggedRegKey: ServiceOperationQueryKey<PolicySchema, PolicyParams>;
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
assertType<AssertEqual<typeof cachedFromTagged, PolicyData | undefined>>();

const cachedFromUntagged = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(untaggedRegKey)
  )
);
assertType<AssertEqual<typeof cachedFromUntagged, PolicyData | undefined>>();

const cachedFromConstUntagged = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(constUntaggedRegKey)
  )
);
assertType<
  AssertEqual<typeof cachedFromConstUntagged, PolicyData | undefined>
>();

const cachedFromParams = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(policyParams)
  )
);
assertType<AssertEqual<typeof cachedFromParams, PolicyData | undefined>>();

const updatedPolicy = queryClient.setQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(taggedRegKey)
  ),
  (prev) => {
    assertType<AssertEqual<typeof prev, PolicyData | undefined>>();
    return prev;
  }
);
assertType<AssertEqual<typeof updatedPolicy, PolicyData | undefined>>();

const policyState = queryClient.getQueryState(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(taggedRegKey)
  )
);
assertType<
  AssertEqual<typeof policyState extends undefined ? never : NonNullable<typeof policyState>['data'], PolicyData | undefined>
>();

declare const paramsOrRegKey: PolicyParams | typeof taggedRegKey;
const cachedFromUnion = queryClient.getQueryData(
  api.approvalPolicies.getApprovalPoliciesId.getQueryKey(
    qraftShimQueryParams(paramsOrRegKey)
  )
);
assertType<AssertEqual<typeof cachedFromUnion, PolicyData | undefined>>();

declare const optionalParamsOrKey:
  | FindAllParams
  | ReturnType<FindAllOp['getQueryKey']>
  | undefined;
const cachedOptional = queryClient.getQueryData(
  api.files.findAll.getQueryKey(qraftShimQueryParams(optionalParamsOrKey))
);
assertType<AssertEqual<typeof cachedOptional, FindAllData | undefined>>();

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
assertType<
  AssertEqual<
    typeof cachedInfFromTagged,
    OperationInfiniteData<FilesData, FilesParams> | undefined
  >
>();

const cachedInfFromUntagged = queryClient.getQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(untaggedInfKey)
  )
);
assertType<
  AssertEqual<
    typeof cachedInfFromUntagged,
    OperationInfiniteData<FilesData, FilesParams> | undefined
  >
>();

const cachedInfFromConstUntagged = queryClient.getQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(constUntaggedInfKey)
  )
);
assertType<
  AssertEqual<
    typeof cachedInfFromConstUntagged,
    OperationInfiniteData<FilesData, FilesParams> | undefined
  >
>();

queryClient.setQueryData(
  api.files.getFiles.getInfiniteQueryKey(
    qraftShimInfiniteQueryParams(taggedInfKey)
  ),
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

// Cross-kind rejection
// @ts-expect-error tagged infinite key passed to qraftShimQueryParams must fail getQueryKey
api.files.getFiles.getQueryKey(qraftShimQueryParams(taggedInfKey));
// @ts-expect-error untagged infinite key passed to qraftShimQueryParams must fail getQueryKey
api.files.getFiles.getQueryKey(qraftShimQueryParams(untaggedInfKey));
// @ts-expect-error tagged regular key passed to qraftShimInfiniteQueryParams must fail getInfiniteQueryKey
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(api.files.getFiles.getQueryKey(filesParams)));
// @ts-expect-error untagged regular key passed to qraftShimInfiniteQueryParams must fail getInfiniteQueryKey
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams([{ url: '/files', method: 'get', infinite: false }, filesParams] as const));

// 2. ...qraftShimSplitQueryOptions overload resolution & inference
const zeroArgQuery = useQuery(
  api.files.findAll.queryOptions(...qraftShimSplitQueryOptions())
);
assertType<AssertEqual<typeof zeroArgQuery.data, FindAllData | undefined>>();

const optionsOnlyQuery = useQuery(
  api.files.findAll.queryOptions(
    ...qraftShimSplitQueryOptions({ staleTime: 5_000 })
  )
);
assertType<AssertEqual<typeof optionsOnlyQuery.data, FindAllData | undefined>>();

const undefArgQuery = useQuery(
  api.files.findAll.queryOptions(...qraftShimSplitQueryOptions(undefined))
);
assertType<AssertEqual<typeof undefArgQuery.data, FindAllData | undefined>>();

const undefSuspenseQuery = useSuspenseQuery(
  api.files.findAll.queryOptions(...qraftShimSplitQueryOptions(undefined))
);
assertType<AssertEqual<typeof undefSuspenseQuery.data, FindAllData>>();

const definedQuery = useQuery(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions({
      ...sharedOpts,
      parameters: policyParams,
      initialData: policyData,
    })
  )
);
assertType<AssertEqual<typeof definedQuery.data, PolicyData>>();

declare const maybeDefinedFindAll:
  | { parameters?: FindAllParams; initialData: FindAllData }
  | undefined;
const maybeDefinedQuery = useQuery(
  api.files.findAll.queryOptions(
    ...qraftShimSplitQueryOptions(maybeDefinedFindAll)
  )
);
assertType<
  AssertEqual<typeof maybeDefinedQuery.data, FindAllData | undefined>
>();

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
assertType<AssertEqual<typeof enumParamQuery.data, PolicyData | undefined>>();

declare const dynamicSuspenseConfigs: Array<{
  parameters: PolicyParams;
  staleTime?: number;
  select: (policy: PolicyData) => string;
}>;
const suspenseResults = useSuspenseQueries({
  queries: dynamicSuspenseConfigs.map((item) =>
    api.approvalPolicies.getApprovalPoliciesId.queryOptions(
      ...qraftShimSplitQueryOptions(item)
    )
  ),
});
assertType<AssertEqual<(typeof suspenseResults)[number]['data'], string>>();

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
assertType<AssertEqual<(typeof queriesResults)[0]['data'], number | undefined>>();
assertType<
  AssertEqual<(typeof queriesResults)[1]['data'], PolicyData | undefined>
>();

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
assertType<AssertEqual<typeof fetchedPolicy, Promise<PolicyData>>>();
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
assertType<AssertEqual<typeof ensuredPolicy, Promise<PolicyData>>>();
const executedPolicy = queryClient.query(
  api.approvalPolicies.getApprovalPoliciesId.queryOptions(
    ...qraftShimSplitQueryOptions(legacyFetchOpts)
  )
);
assertType<AssertEqual<typeof executedPolicy, Promise<PolicyData>>>();

// 3. ...qraftShimSplitInfiniteQueryOptions + qraftShimWithInfinitePages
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
assertType<AssertEqual<(typeof infWithPagesResult)['pages'], number>>();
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
assertType<
  AssertEqual<(typeof infOptPagesResult)['pages'], number | undefined>
>();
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
assertType<
  AssertEqual<(typeof infNullableResult)['pages'], number | undefined>
>();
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
      select: (data: OperationInfiniteData<FilesData, DeepReadonly<FilesParams>>) =>
        data.pages.length,
    })
  )
);
assertType<AssertEqual<typeof infFromKeyHook.data, number | undefined>>();

const infSuspenseZero = useSuspenseInfiniteQuery(
  api.files.findAll.infiniteQueryOptions(
    ...qraftShimSplitInfiniteQueryOptions({
      getNextPageParam: () => undefined,
    })
  )
);
assertType<
  AssertEqual<
    typeof infSuspenseZero.data,
    OperationInfiniteData<FindAllData, FindAllParams>
  >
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

// 4. qraftShimQueryFilter with invalidateQueries, cancelQueries, removeQueries, resetQueries, refetchQueries, isFetching, useIsFetching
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
`;

      fs.writeFileSync(
        path.join(workspaceDir, 'consumer.ts'),
        consumerSource,
        'utf-8'
      );

      const tsconfigPath = createTsConfig({
        workspaceDir,
        files: ['qraft-migration-shims.ts', 'consumer.ts'],
        moduleMode: 'Bundler',
        extraCompilerOptions,
      });

      const result = runTsc(tsconfigPath);
      expect(result.output).toBe('');
      expect(result.status).toBe(0);
    }
  );

  it('locates QueryKey vs parameters call sites accurately when narrowing shim input types', () => {
    const workspaceDir = createTypecheckWorkspace();
    const shimPath = path.join(workspaceDir, 'qraft-migration-shims.ts');
    generateShimFile(workspaceDir, shimPath);
    const baseShimSource = fs.readFileSync(shimPath, 'utf-8');

    // Ensure the generated TSDoc instructions match the narrowing expressions tested here
    expect(baseShimSource).toContain(
      'TInput extends RegularOperationQueryKeyTuple ? never : TInput'
    );
    expect(baseShimSource).toContain(
      'TInput extends RegularOperationQueryKeyTuple ? TInput : never'
    );
    expect(baseShimSource).toContain(
      'TInput extends InfiniteOperationQueryKeyTuple ? never : TInput'
    );
    expect(baseShimSource).toContain(
      'TInput extends InfiniteOperationQueryKeyTuple ? TInput : never'
    );

    const consumerSource = `
import type { Services } from ${JSON.stringify(generatedApiEntry)};
import type {
  ServiceOperationInfiniteQueryKey,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import {
  qraftShimInfiniteQueryParams,
  qraftShimQueryParams,
} from './qraft-migration-shims';

declare const api: Services;

type PolicyOp = Services['approvalPolicies']['getApprovalPoliciesId'];
type PolicySchema = PolicyOp['schema'];
type PolicyParams = PolicyOp['types']['parameters'];

type FilesOp = Services['files']['getFiles'];
type FilesSchema = FilesOp['schema'];
type FilesParams = FilesOp['types']['parameters'];

declare const policyParams: PolicyParams;
declare const filesParams: FilesParams;
declare const taggedRegKey: ReturnType<PolicyOp['getQueryKey']>;
declare const untaggedRegKey: ServiceOperationQueryKey<PolicySchema, PolicyParams>;
declare const taggedInfKey: ReturnType<FilesOp['getInfiniteQueryKey']>;
declare const untaggedInfKey: ServiceOperationInfiniteQueryKey<FilesSchema, FilesParams>;
declare const regUnion: PolicyParams | typeof taggedRegKey;
declare const infUnion: FilesParams | typeof taggedInfKey;

// MARKER_REG_TAGGED_KEY
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(taggedRegKey));
// MARKER_REG_UNTAGGED_KEY
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(untaggedRegKey));
// MARKER_REG_PARAMS
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(policyParams));
// MARKER_REG_UNION
api.approvalPolicies.getApprovalPoliciesId.getQueryKey(qraftShimQueryParams(regUnion));

// MARKER_INF_TAGGED_KEY
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(taggedInfKey));
// MARKER_INF_UNTAGGED_KEY
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(untaggedInfKey));
// MARKER_INF_PARAMS
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(filesParams));
// MARKER_INF_UNION
api.files.getFiles.getInfiniteQueryKey(qraftShimInfiniteQueryParams(infUnion));
`;

    const markers = findMarkedLines(consumerSource, [
      'MARKER_REG_TAGGED_KEY',
      'MARKER_REG_UNTAGGED_KEY',
      'MARKER_REG_PARAMS',
      'MARKER_REG_UNION',
      'MARKER_INF_TAGGED_KEY',
      'MARKER_INF_UNTAGGED_KEY',
      'MARKER_INF_PARAMS',
      'MARKER_INF_UNION',
    ]);

    const callLine = (marker: string): number => markers[marker] + 1;

    fs.writeFileSync(
      path.join(workspaceDir, 'consumer.ts'),
      consumerSource,
      'utf-8'
    );

    const tsconfigPath = createTsConfig({
      workspaceDir,
      files: ['qraft-migration-shims.ts', 'consumer.ts'],
      moduleMode: 'Bundler',
    });

    // Baseline passes cleanly
    const baselineResult = runTsc(tsconfigPath);
    expect(baselineResult.output).toBe('');
    expect(baselineResult.status).toBe(0);

    // Mode A: reject QueryKey call sites (Step 1 in TSDoc)
    const findQueryKeySitesShim = baseShimSource
      .replace(
        'export function qraftShimQueryParams<TInput>(\n  input: TInput',
        'export function qraftShimQueryParams<TInput>(\n  input: TInput extends RegularOperationQueryKeyTuple ? never : TInput'
      )
      .replace(
        'export function qraftShimInfiniteQueryParams<TInput>(\n  input: TInput',
        'export function qraftShimInfiniteQueryParams<TInput>(\n  input: TInput extends InfiniteOperationQueryKeyTuple ? never : TInput'
      );
    expect(findQueryKeySitesShim).not.toBe(baseShimSource);
    fs.writeFileSync(shimPath, findQueryKeySitesShim, 'utf-8');

    const findKeysResult = runTsc(tsconfigPath);
    expect(findKeysResult.status).not.toBe(0);
    expect(extractFileErrorLines(findKeysResult.output, 'consumer.ts')).toEqual(
      [
        callLine('MARKER_REG_TAGGED_KEY'),
        callLine('MARKER_REG_UNTAGGED_KEY'),
        callLine('MARKER_REG_UNION'),
        callLine('MARKER_INF_TAGGED_KEY'),
        callLine('MARKER_INF_UNTAGGED_KEY'),
        callLine('MARKER_INF_UNION'),
      ].sort((a, b) => a - b)
    );
    expect(
      extractFileErrorLines(findKeysResult.output, 'qraft-migration-shims.ts')
    ).toEqual([]);

    // Mode B: reject parameters call sites (Step 2 in TSDoc)
    const findParamsSitesShim = baseShimSource
      .replace(
        'export function qraftShimQueryParams<TInput>(\n  input: TInput',
        'export function qraftShimQueryParams<TInput>(\n  input: TInput extends RegularOperationQueryKeyTuple ? TInput : never'
      )
      .replace(
        'export function qraftShimInfiniteQueryParams<TInput>(\n  input: TInput',
        'export function qraftShimInfiniteQueryParams<TInput>(\n  input: TInput extends InfiniteOperationQueryKeyTuple ? TInput : never'
      );
    expect(findParamsSitesShim).not.toBe(baseShimSource);
    fs.writeFileSync(shimPath, findParamsSitesShim, 'utf-8');

    const findParamsResult = runTsc(tsconfigPath);
    expect(findParamsResult.status).not.toBe(0);
    expect(
      extractFileErrorLines(findParamsResult.output, 'consumer.ts')
    ).toEqual(
      [
        callLine('MARKER_REG_PARAMS'),
        callLine('MARKER_REG_UNION'),
        callLine('MARKER_INF_PARAMS'),
        callLine('MARKER_INF_UNION'),
      ].sort((a, b) => a - b)
    );
    expect(
      extractFileErrorLines(findParamsResult.output, 'qraft-migration-shims.ts')
    ).toEqual([]);
  });
});

function createTypecheckWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-shims-typecheck-'));
  tempDirs.push(dir);

  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ type: 'module' }),
    'utf-8'
  );
  fs.symlinkSync(repoNodeModules, path.join(dir, 'node_modules'), 'junction');

  return dir;
}

function generateShimFile(workspaceDir: string, shimPath: string): void {
  const triggerPath = path.join(workspaceDir, 'trigger.ts');
  const triggerSource = [
    "import { api } from './clients/apiClient';",
    'export function ReadCached({ target }: { target: unknown }) {',
    '  return api.files.getFiles.getQueryData(target);',
    '}',
    '',
  ].join('\n');

  const configPath = path.join(workspaceDir, 'qraft-codemod.json');
  fs.writeFileSync(
    configPath,
    JSON.stringify(
      {
        clients: [
          {
            modules: [{ filePath: './clients/apiClient.ts', export: 'api' }],
          },
        ],
        shim: {
          filePath: shimPath,
        },
      },
      null,
      2
    ),
    'utf-8'
  );

  const output = migrateToOptionsAndFiltersCodemod(
    { source: triggerSource, path: triggerPath },
    {
      jscodeshift,
      j: jscodeshift,
      stats: () => {},
      report: () => {},
    },
    {
      cwd: workspaceDir,
      dry: false,
      config: configPath,
    }
  );

  expect(output).toBeDefined();
  expect(fs.existsSync(shimPath)).toBe(true);
}

function createTsConfig(params: {
  readonly workspaceDir: string;
  readonly files: readonly string[];
  readonly moduleMode: 'Bundler' | 'NodeNext';
  readonly extraCompilerOptions?: Record<string, unknown>;
}): string {
  const tsconfigPath = path.join(params.workspaceDir, 'tsconfig.json');
  const moduleOptions =
    params.moduleMode === 'NodeNext'
      ? { module: 'NodeNext', moduleResolution: 'NodeNext' }
      : {
          module: 'ESNext',
          moduleResolution: 'Bundler',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        };

  fs.writeFileSync(
    tsconfigPath,
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ESNext',
          ...moduleOptions,
          strict: true,
          verbatimModuleSyntax: true,
          skipLibCheck: true,
          noEmit: true,
          ...params.extraCompilerOptions,
        },
        files: [...params.files],
      },
      null,
      2
    ),
    'utf-8'
  );

  return tsconfigPath;
}

function runTsc(tsconfigPath: string): TscInvocationResult {
  const result = spawnSync(
    process.execPath,
    [tscBinaryPath, '-p', tsconfigPath],
    {
      encoding: 'utf-8',
    }
  );

  return {
    status: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  };
}

function extractFileErrorLines(output: string, fileName: string): number[] {
  const escapedName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `${escapedName}\\((\\d+),\\d+\\):\\s*error TS`,
    'g'
  );
  const lines = new Set<number>();

  for (const match of output.matchAll(pattern)) {
    lines.add(Number(match[1]));
  }

  return Array.from(lines).sort((a, b) => a - b);
}

function findMarkedLines(
  source: string,
  markers: readonly string[]
): Record<string, number> {
  const lines = source.split('\n');
  const result: Record<string, number> = {};

  for (const marker of markers) {
    const index = lines.findIndex((line) => line.includes(marker));
    if (index === -1) {
      throw new Error(`Expected marker "${marker}" in test source`);
    }
    result[marker] = index + 1;
  }

  return result;
}
