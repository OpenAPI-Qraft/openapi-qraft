import type {
  CreateAPIBasicClientOptions,
  CreateAPIBasicQueryClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import type {
  CreateBrandedAPIClientOptionsBrandedBasicClientOptions,
  CreateBrandedAPIClientOptionsBrandedBasicQueryClientOptions,
  CreateBrandedAPIClientOptionsBrandedQueryClientOptions,
  CreatePartialBrandedAPIClientOptionsBrandedBasicClientOptions,
  CreatePartialBrandedAPIClientOptionsBrandedQueryClientOptions,
  CreateQueryOnlyBrandedAPIClientOptionsBrandedBasicQueryClientOptions,
  CreateQueryOnlyBrandedAPIClientOptionsBrandedQueryClientOptions,
} from './fixtures/files-api/index.js';
import { requestFn } from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import {
  getQueryKey,
  invalidateQueries,
  useQuery,
} from '@openapi-qraft/react/callbacks/index';
import { QueryClient } from '@tanstack/react-query';
import { createElement, useContext } from 'react';
import {
  BrandedReactAPIClientContext,
  createBrandedAPIClient,
  createBrandedAPIClientOptions,
  createBrandedReactAPIClient,
  createMinimalBrandedAPIClient,
  createPartialBrandedAPIClient,
  createPartialBrandedAPIClientOptions,
  createQueryOnlyBrandedAPIClient,
  createQueryOnlyBrandedAPIClientOptions,
  services,
} from './fixtures/files-api/index.js';

const queryClient = new QueryClient();
const rogueQueryClient = new QueryClient();
const rogueRequestFn: CreateAPIQueryClientOptions['requestFn'] = requestFn;

const unbrandedFullVar: CreateAPIQueryClientOptions = {
  requestFn,
  baseUrl: 'https://unbranded.example.com',
  queryClient,
};
const unbrandedBasicVar: CreateAPIBasicClientOptions = {
  requestFn,
  baseUrl: 'https://unbranded.example.com',
};
const unbrandedBasicQueryVar: CreateAPIBasicQueryClientOptions = {
  queryClient,
};
declare const declaredUnbrandedOptions: CreateAPIQueryClientOptions;

// ============================================================================
// 1. Full brand (requestFn, baseUrl, queryClient) options helper & assignability
// ============================================================================

const brandedFull = createBrandedAPIClientOptions({
  requestFn,
  baseUrl: 'https://api.example.com',
  queryClient,
});
const brandedBasic = createBrandedAPIClientOptions({
  requestFn,
  baseUrl: 'https://api.example.com',
});
const brandedBasicQuery = createBrandedAPIClientOptions({
  queryClient,
});

// Branded objects remain assignable to standard Qraft option interfaces.
const _standardFull: CreateAPIQueryClientOptions = brandedFull;
const _standardBasic: CreateAPIBasicClientOptions = brandedBasic;
const _standardBasicQuery: CreateAPIBasicQueryClientOptions = brandedBasicQuery;

// Merging both branded subsets preserves all 3 brands.
const _mergedBrandedFull: CreateBrandedAPIClientOptionsBrandedQueryClientOptions =
  {
    ...brandedBasic,
    ...brandedBasicQuery,
  };

// @ts-expect-error unbranded full options variable is rejected by branded interface
const _badFullAssign: CreateBrandedAPIClientOptionsBrandedQueryClientOptions =
  unbrandedFullVar;
// @ts-expect-error unbranded basic options variable is rejected by branded interface
const _badBasicAssign: CreateBrandedAPIClientOptionsBrandedBasicClientOptions =
  unbrandedBasicVar;
// @ts-expect-error unbranded basicQuery options variable is rejected by branded interface
const _badBasicQueryAssign: CreateBrandedAPIClientOptionsBrandedBasicQueryClientOptions =
  unbrandedBasicQueryVar;

const _badSpreadQueryClient: CreateBrandedAPIClientOptionsBrandedQueryClientOptions =
  {
    ...brandedBasic,
    // @ts-expect-error spreading unbranded queryClient breaks full branded options
    queryClient: rogueQueryClient,
  };

// @ts-expect-error branded requestFn property is readonly
brandedFull.requestFn = brandedBasic.requestFn;
// @ts-expect-error branded baseUrl property is readonly
brandedFull.baseUrl = brandedBasic.baseUrl;
// @ts-expect-error branded queryClient property is readonly
brandedFull.queryClient = brandedBasicQuery.queryClient;

// @ts-expect-error partial { requestFn } is rejected by options helper
createBrandedAPIClientOptions({ requestFn });
// @ts-expect-error partial { baseUrl } is rejected by options helper
createBrandedAPIClientOptions({ baseUrl: 'https://api.example.com' });
// @ts-expect-error partial { requestFn, queryClient } is rejected by options helper
createBrandedAPIClientOptions({ requestFn, queryClient });
// @ts-expect-error partial { baseUrl, queryClient } is rejected by options helper
createBrandedAPIClientOptions({
  baseUrl: 'https://api.example.com',
  queryClient,
});
// @ts-expect-error empty object is rejected by options helper
createBrandedAPIClientOptions({});

// ============================================================================
// 2. Full-brand non-context clients (default & minimal services:none/callbacks:none)
// ============================================================================

const fullClient = createBrandedAPIClient(brandedFull);
fullClient.files.getFileList.useQuery();
void fullClient.files.getFileList.fetchQuery();
void fullClient.files.getFileList.invalidateQueries();
fullClient.files.getFileList.getQueryKey();
void fullClient.files.getFileList();

const basicClient = createBrandedAPIClient(brandedBasic);
basicClient.files.getFileList.useQuery();
basicClient.files.getFileList.getQueryKey();
void basicClient.files.getFileList();

const basicQueryClient = createBrandedAPIClient(brandedBasicQuery);
void basicQueryClient.files.getFileList.invalidateQueries();
basicQueryClient.files.getFileList.getQueryKey();

const utilityClient = createBrandedAPIClient();
utilityClient.files.getFileList.getQueryKey();

const minimalFullClient = createMinimalBrandedAPIClient(
  services,
  brandedFull,
  allCallbacks
);
minimalFullClient.files.getFileList.useQuery();
void minimalFullClient.files.getFileList.fetchQuery();

const minimalBasicClient = createMinimalBrandedAPIClient(
  services,
  brandedBasic,
  { getQueryKey, useQuery }
);
minimalBasicClient.files.getFileList.useQuery();
minimalBasicClient.files.getFileList.getQueryKey();

const minimalBasicQueryClient = createMinimalBrandedAPIClient(
  services,
  brandedBasicQuery,
  { invalidateQueries }
);
void minimalBasicQueryClient.files.getFileList.invalidateQueries();

const minimalUtilityClient = createMinimalBrandedAPIClient(services, {
  getQueryKey,
});
minimalUtilityClient.files.getFileList.getQueryKey();

// @ts-expect-error unbranded full literal is rejected by createBrandedAPIClient
createBrandedAPIClient({
  requestFn,
  baseUrl: 'https://unbranded.example.com',
  queryClient,
});
// @ts-expect-error unbranded basic literal is rejected by createBrandedAPIClient
createBrandedAPIClient({
  requestFn,
  baseUrl: 'https://unbranded.example.com',
});
// @ts-expect-error unbranded queryClient literal is rejected by createBrandedAPIClient
createBrandedAPIClient({ queryClient });
// @ts-expect-error unbranded variable is rejected by createBrandedAPIClient
createBrandedAPIClient(unbrandedFullVar);
// @ts-expect-error unbranded basic variable is rejected by createBrandedAPIClient
createBrandedAPIClient(unbrandedBasicVar);
// @ts-expect-error unbranded basicQuery variable is rejected by createBrandedAPIClient
createBrandedAPIClient(unbrandedBasicQueryVar);
// @ts-expect-error declared CreateAPIQueryClientOptions is rejected by createBrandedAPIClient
createBrandedAPIClient(declaredUnbrandedOptions);

// @ts-expect-error incomplete { requestFn } is rejected by createBrandedAPIClient
createBrandedAPIClient({ requestFn });
// @ts-expect-error incomplete { baseUrl } is rejected by createBrandedAPIClient
createBrandedAPIClient({ baseUrl: 'https://api.example.com' });
// @ts-expect-error empty object is rejected by createBrandedAPIClient
createBrandedAPIClient({});

// @ts-expect-error unbranded full variable is rejected by createMinimalBrandedAPIClient
createMinimalBrandedAPIClient(services, unbrandedFullVar, allCallbacks);
createMinimalBrandedAPIClient(
  services,
  // @ts-expect-error unbranded basic literal is rejected by createMinimalBrandedAPIClient
  { requestFn, baseUrl: 'https://unbranded.example.com' },
  { useQuery }
);

const rogueFullFromBasicQuery = {
  ...createBrandedAPIClientOptions({ queryClient }),
  requestFn: rogueRequestFn,
  baseUrl: 'https://rogue.example.com',
};
// @ts-expect-error non-literal variable mixing branded basicQuery options with unbranded requestFn/baseUrl is rejected
createBrandedAPIClient(rogueFullFromBasicQuery);

const rogueFullFromBasic = {
  ...createBrandedAPIClientOptions({
    requestFn,
    baseUrl: 'https://api.example.com',
  }),
  queryClient: rogueQueryClient,
};
// @ts-expect-error non-literal variable mixing branded basic options with unbranded queryClient is rejected
createBrandedAPIClient(rogueFullFromBasic);

// ============================================================================
// 3. Full-brand React Context (BrandedReactAPIClientContext & createBrandedReactAPIClient)
// ============================================================================

const reactHooksClient = createBrandedReactAPIClient();
reactHooksClient.files.getFileList.useQuery();
reactHooksClient.files.getFileList.getQueryKey();

const reactMethodsClient = createBrandedReactAPIClient(brandedFull);
void reactMethodsClient.files.getFileList.fetchQuery();
void reactMethodsClient.files.getFileList.invalidateQueries();
void reactMethodsClient.files.getFileList();

const reactBasicMethodsClient = createBrandedReactAPIClient(brandedBasic);
void reactBasicMethodsClient.files.getFileList();

const reactBasicQueryMethodsClient =
  createBrandedReactAPIClient(brandedBasicQuery);
void reactBasicQueryMethodsClient.files.getFileList.invalidateQueries();

const _validProvider = createElement(BrandedReactAPIClientContext.Provider, {
  value: brandedFull,
});
const _validEmptyProvider = createElement(
  BrandedReactAPIClientContext.Provider,
  {
    value: undefined,
  }
);

export function useBrandedContextClient() {
  const contextOptions:
    | CreateBrandedAPIClientOptionsBrandedQueryClientOptions
    | undefined = useContext(BrandedReactAPIClientContext);

  if (contextOptions) {
    void createBrandedReactAPIClient(
      contextOptions
    ).files.getFileList.fetchQuery();
  }

  return contextOptions;
}

// @ts-expect-error unbranded variable is rejected by createBrandedReactAPIClient
createBrandedReactAPIClient(unbrandedFullVar);
// @ts-expect-error rogue spread variable is rejected by createBrandedReactAPIClient
createBrandedReactAPIClient(rogueFullFromBasicQuery);
const _badUnbrandedProvider = createElement(
  BrandedReactAPIClientContext.Provider,
  {
    // @ts-expect-error unbranded options are rejected by BrandedReactAPIClientContext.Provider
    value: unbrandedFullVar,
  }
);

// ============================================================================
// 4. Partial brand (brand: [requestFn, baseUrl])
// ============================================================================

const partialBase = createPartialBrandedAPIClientOptions({
  requestFn,
  baseUrl: 'https://partial.example.com',
});
const partialFull = createPartialBrandedAPIClientOptions({
  requestFn,
  baseUrl: 'https://partial.example.com',
  queryClient,
});

// Spreading branded basic options with unbranded queryClient yields a full client.
const partialSpreadFullClient = createPartialBrandedAPIClient({
  ...partialBase,
  queryClient,
});
partialSpreadFullClient.files.getFileList.useQuery();
void partialSpreadFullClient.files.getFileList.fetchQuery();
void partialSpreadFullClient.files.getFileList.invalidateQueries();
partialSpreadFullClient.files.getFileList.getQueryKey();

const partialDirectFullClient = createPartialBrandedAPIClient(partialFull);
void partialDirectFullClient.files.getFileList.fetchQuery();

const partialBasicClient = createPartialBrandedAPIClient(partialBase);
partialBasicClient.files.getFileList.useQuery();
void partialBasicClient.files.getFileList();

// Unbranded { queryClient } works directly when queryClient is not in brand.
const partialBasicQueryClient = createPartialBrandedAPIClient({ queryClient });
void partialBasicQueryClient.files.getFileList.invalidateQueries();

const partialUtilityClient = createPartialBrandedAPIClient();
partialUtilityClient.files.getFileList.getQueryKey();

// @ts-expect-error { queryClient } alone is rejected by options helper when queryClient is unbranded
createPartialBrandedAPIClientOptions({ queryClient });

// @ts-expect-error unbranded { requestFn, baseUrl } literal is rejected by partial-branded client
createPartialBrandedAPIClient({
  requestFn,
  baseUrl: 'https://partial.example.com',
});
// @ts-expect-error unbranded full literal is rejected by partial-branded client
createPartialBrandedAPIClient({
  requestFn,
  baseUrl: 'https://partial.example.com',
  queryClient,
});
// @ts-expect-error declared CreateAPIQueryClientOptions cannot bypass partial branding via BasicQueryClientOptions overload
createPartialBrandedAPIClient(declaredUnbrandedOptions);

const _badPartialRequestFn: CreatePartialBrandedAPIClientOptionsBrandedQueryClientOptions =
  {
    ...partialBase,
    queryClient,
    // @ts-expect-error overriding branded requestFn with unbranded requestFn fails partial branding
    requestFn: rogueRequestFn,
  };
const _badPartialBaseUrl: CreatePartialBrandedAPIClientOptionsBrandedQueryClientOptions =
  {
    ...partialBase,
    queryClient,
    // @ts-expect-error overriding branded baseUrl with unbranded string fails partial branding
    baseUrl: 'https://rogue.example.com',
  };

const roguePartialRequestFnVar = {
  ...partialBase,
  queryClient,
  requestFn: rogueRequestFn,
};
// @ts-expect-error non-literal variable overriding branded requestFn is rejected by partial-branded client
createPartialBrandedAPIClient(roguePartialRequestFnVar);

const roguePartialBaseUrlVar = {
  ...partialBase,
  queryClient,
  baseUrl: 'https://rogue.example.com',
};
// @ts-expect-error non-literal variable overriding branded baseUrl is rejected by partial-branded client
createPartialBrandedAPIClient(roguePartialBaseUrlVar);

// ============================================================================
// 5. Query-only brand (brand: [queryClient])
// ============================================================================

const queryOnlyBasicQuery = createQueryOnlyBrandedAPIClientOptions({
  queryClient,
});
const queryOnlyFull = createQueryOnlyBrandedAPIClientOptions({
  requestFn,
  baseUrl: 'https://query-only.example.com',
  queryClient,
});

// BasicClientOptions remains unbranded when only queryClient is branded.
const queryOnlyBasicClient = createQueryOnlyBrandedAPIClient({
  requestFn,
  baseUrl: 'https://query-only.example.com',
});
queryOnlyBasicClient.files.getFileList.useQuery();
void queryOnlyBasicClient.files.getFileList();

const queryOnlyBasicQueryClient =
  createQueryOnlyBrandedAPIClient(queryOnlyBasicQuery);
void queryOnlyBasicQueryClient.files.getFileList.invalidateQueries();

const queryOnlyDirectFullClient =
  createQueryOnlyBrandedAPIClient(queryOnlyFull);
void queryOnlyDirectFullClient.files.getFileList.fetchQuery();

// Unbranded requestFn and baseUrl work when spreading branded queryClient options.
const queryOnlySpreadFullClient = createQueryOnlyBrandedAPIClient({
  requestFn,
  baseUrl: 'https://query-only.example.com',
  ...queryOnlyBasicQuery,
});
void queryOnlySpreadFullClient.files.getFileList.fetchQuery();

const queryOnlyUtilityClient = createQueryOnlyBrandedAPIClient();
queryOnlyUtilityClient.files.getFileList.getQueryKey();

// @ts-expect-error { requestFn, baseUrl } alone is rejected by options helper when only queryClient is branded
createQueryOnlyBrandedAPIClientOptions({
  requestFn,
  baseUrl: 'https://query-only.example.com',
});

// @ts-expect-error unbranded { queryClient } literal is rejected when queryClient is branded
createQueryOnlyBrandedAPIClient({ queryClient: rogueQueryClient });
createQueryOnlyBrandedAPIClient({
  requestFn,
  baseUrl: 'https://query-only.example.com',
  // @ts-expect-error unbranded full literal is rejected when queryClient is branded
  queryClient: rogueQueryClient,
});
// @ts-expect-error declared CreateAPIQueryClientOptions cannot bypass query-only branding via BasicClientOptions overload
createQueryOnlyBrandedAPIClient(declaredUnbrandedOptions);

const rogueQueryOnlyVar = {
  requestFn,
  baseUrl: 'https://query-only.example.com',
  queryClient: rogueQueryClient,
};
// @ts-expect-error non-literal variable with unbranded queryClient cannot bypass branding via BasicClientOptions overload
createQueryOnlyBrandedAPIClient(rogueQueryOnlyVar);

const _badQueryOnlyOverride: CreateQueryOnlyBrandedAPIClientOptionsBrandedQueryClientOptions =
  {
    ...queryOnlyFull,
    // @ts-expect-error replacing branded queryClient with unbranded queryClient fails branding
    queryClient: rogueQueryClient,
  };

// ============================================================================
// 6. Cross-brand isolation across all 3 unique symbols (requestFn, baseUrl, queryClient)
// ============================================================================

// @ts-expect-error partial-branded full options are rejected by full-branded client (missing queryClient brand symbol)
createBrandedAPIClient(partialFull);
// @ts-expect-error partial-branded basic options are rejected by full-branded client
createBrandedAPIClient(partialBase);
// @ts-expect-error query-only full options are rejected by full-branded client (missing requestFn/baseUrl brand symbols)
createBrandedAPIClient(queryOnlyFull);
// @ts-expect-error query-only basicQuery options are rejected by full-branded client
createBrandedAPIClient(queryOnlyBasicQuery);
// @ts-expect-error merging brands from two different helpers does not satisfy full-branded client
createBrandedAPIClient({ ...partialBase, ...queryOnlyBasicQuery });

// @ts-expect-error full-branded options are rejected by partial-branded client
createPartialBrandedAPIClient(brandedFull);
// @ts-expect-error full-branded basic options are rejected by partial-branded client
createPartialBrandedAPIClient(brandedBasic);
// @ts-expect-error query-only full options are rejected by partial-branded client
createPartialBrandedAPIClient(queryOnlyFull);
// @ts-expect-error spreading full-branded basic options cannot satisfy partial-branded client
createPartialBrandedAPIClient({ ...brandedBasic, queryClient });

const spreadOtherBasicForPartial = {
  ...brandedBasic,
  queryClient,
};
// @ts-expect-error non-literal variable spreading another helper's basic options cannot bypass partial branding
createPartialBrandedAPIClient(spreadOtherBasicForPartial);

// @ts-expect-error full-branded options are rejected by query-only client
createQueryOnlyBrandedAPIClient(brandedFull);
// @ts-expect-error full-branded basicQuery options are rejected by query-only client
createQueryOnlyBrandedAPIClient(brandedBasicQuery);
// @ts-expect-error partial-branded full options are rejected by query-only client
createQueryOnlyBrandedAPIClient(partialFull);
// @ts-expect-error spreading full-branded basicQuery options cannot satisfy query-only client
createQueryOnlyBrandedAPIClient({
  requestFn,
  baseUrl: 'https://query-only.example.com',
  ...brandedBasicQuery,
});

const spreadOtherQueryForQueryOnly = {
  requestFn,
  baseUrl: 'https://query-only.example.com',
  ...brandedBasicQuery,
};
// @ts-expect-error non-literal variable spreading another helper's basicQuery options cannot bypass query-only branding
createQueryOnlyBrandedAPIClient(spreadOtherQueryForQueryOnly);

const _badPartialProvider = createElement(
  BrandedReactAPIClientContext.Provider,
  {
    // @ts-expect-error partial-branded options are rejected by BrandedReactAPIClientContext.Provider
    value: partialFull,
  }
);
const _badQueryOnlyProvider = createElement(
  BrandedReactAPIClientContext.Provider,
  {
    // @ts-expect-error query-only options are rejected by BrandedReactAPIClientContext.Provider
    value: queryOnlyFull,
  }
);

// Cross-brand interface assignment checks across all 3 helpers.
// @ts-expect-error partial-branded interface is incompatible with full-branded interface
const _crossAssign1: CreateBrandedAPIClientOptionsBrandedQueryClientOptions =
  partialFull;
// @ts-expect-error query-only interface is incompatible with full-branded interface
const _crossAssign2: CreateBrandedAPIClientOptionsBrandedQueryClientOptions =
  queryOnlyFull;
// @ts-expect-error full-branded interface is incompatible with partial-branded interface
const _crossAssign3: CreatePartialBrandedAPIClientOptionsBrandedQueryClientOptions =
  brandedFull;
// @ts-expect-error full-branded basic interface is incompatible with partial-branded basic interface
const _crossAssign4: CreatePartialBrandedAPIClientOptionsBrandedBasicClientOptions =
  brandedBasic;
// @ts-expect-error full-branded interface is incompatible with query-only interface
const _crossAssign5: CreateQueryOnlyBrandedAPIClientOptionsBrandedQueryClientOptions =
  brandedFull;
// @ts-expect-error full-branded basicQuery interface is incompatible with query-only basicQuery interface
const _crossAssign6: CreateQueryOnlyBrandedAPIClientOptionsBrandedBasicQueryClientOptions =
  brandedBasicQuery;
