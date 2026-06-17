import { requestFn } from '@openapi-qraft/react';
import {
  getMutationCache,
  getMutationKey,
  getQueryData,
  getQueryKey,
  invalidateQueries,
  operationInvokeFn,
  useIsFetching,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
} from '@openapi-qraft/react/callbacks/index';
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import { QueryClient } from '@tanstack/react-query';
import {
  createAllCallbacksReactAPIClient,
  createEmbeddedReactAPIClient,
  createInternalNodeAPIClient,
  createInternalReactAPIClient,
  createMinimalAPIClient,
  createNoCallbacksAPIClient,
  createNoCallbacksReactAPIClient,
  services,
} from './fixtures/files-api/index.js';

const queryClient = new QueryClient();

// Default callbacks from redocly config should expose getMutationCache for mutation operations.
const apiWithDefaultCallbacks = createInternalReactAPIClient(services, {
  queryClient,
});

apiWithDefaultCallbacks.files.deleteFiles.getMutationCache();

// For basic query options, provided callbacks should define the available methods.

const apiWithCustomBasicQueryCallbacksExplicit = createInternalReactAPIClient(
  services,
  { queryClient },
  {
    getMutationCache,
  }
);

apiWithCustomBasicQueryCallbacksExplicit.files.deleteFiles.getMutationCache();

createMinimalAPIClient(
  services,
  { queryClient },
  { getMutationCache }
).files.deleteFiles.getMutationCache();

createNoCallbacksAPIClient(
  { queryClient },
  { getMutationCache }
).files.deleteFiles.getMutationCache();

// getMutationCache should remain unavailable without queryClient.

const generatedRequestOnlyApi = createMinimalAPIClient(
  services,
  { requestFn, baseUrl: 'https://example.com' },
  {
    getQueryKey,
    operationInvokeFn,
    useQuery,
    useIsFetching,
    useMutation,
    useIsMutating,
    useMutationState,
    getQueryData,
    invalidateQueries,
  }
);

generatedRequestOnlyApi.files.getFileList();
generatedRequestOnlyApi.files.getFileList.getQueryKey();
generatedRequestOnlyApi.files.getFileList.useQuery();
generatedRequestOnlyApi.files.getFileList.useIsFetching();
generatedRequestOnlyApi.files.deleteFiles.useMutation();
generatedRequestOnlyApi.files.deleteFiles.useIsMutating();
generatedRequestOnlyApi.files.deleteFiles.useMutationState();

const generatedUtilityApi = createMinimalAPIClient(services, {
  getMutationKey,
  getQueryKey,
  useIsFetching,
  useIsMutating,
  useMutationState,
});

generatedUtilityApi.files.getFileList.getQueryKey();
generatedUtilityApi.files.getFileList.useIsFetching();
generatedUtilityApi.files.deleteFiles.getMutationKey();
generatedUtilityApi.files.deleteFiles.useIsMutating();
generatedUtilityApi.files.deleteFiles.useMutationState();

const generatedQueryClientOnlyApi = createMinimalAPIClient(
  services,
  { queryClient },
  {
    getMutationCache,
    getMutationKey,
    getQueryData,
    getQueryKey,
    invalidateQueries,
    operationInvokeFn,
    useIsFetching,
    useMutation,
    useMutationState,
    useQuery,
  }
);

generatedQueryClientOnlyApi.files.getFileList.getQueryKey();
generatedQueryClientOnlyApi.files.getFileList.getQueryData();
generatedQueryClientOnlyApi.files.getFileList.invalidateQueries();
generatedQueryClientOnlyApi.files.getFileList.useIsFetching();
generatedQueryClientOnlyApi.files.deleteFiles.getMutationKey();
generatedQueryClientOnlyApi.files.deleteFiles.getMutationCache();
generatedQueryClientOnlyApi.files.deleteFiles.useMutationState();

const generatedFullApi = createMinimalAPIClient(
  services,
  {
    queryClient,
    requestFn,
    baseUrl: 'https://example.com',
  },
  {
    getMutationCache,
    getMutationKey,
    getQueryData,
    getQueryKey,
    invalidateQueries,
    operationInvokeFn,
    useIsFetching,
    useMutation,
    useMutationState,
    useQuery,
  }
);

generatedFullApi.files.getFileList();
generatedFullApi.files.getFileList.getQueryKey();
generatedFullApi.files.getFileList.getQueryData();
generatedFullApi.files.getFileList.invalidateQueries();
generatedFullApi.files.getFileList.useQuery();
generatedFullApi.files.getFileList.useIsFetching();
generatedFullApi.files.deleteFiles.useMutation();
generatedFullApi.files.deleteFiles.useMutationState();

const internalNodeUtilityApi = createInternalNodeAPIClient();

internalNodeUtilityApi.files.getFileList.getQueryKey();
internalNodeUtilityApi.files.getFileList.getInfiniteQueryKey();
internalNodeUtilityApi.files.deleteFiles.getMutationKey();
internalNodeUtilityApi.files.getFileList.useIsFetching();
internalNodeUtilityApi.files.deleteFiles.useIsMutating();
internalNodeUtilityApi.files.deleteFiles.useMutationState();

const internalNodeRequestOnlyApi = createInternalNodeAPIClient({
  requestFn,
  baseUrl: 'https://example.com',
});

internalNodeRequestOnlyApi.files.getFileList();
internalNodeRequestOnlyApi.files.getFileList.getQueryKey();
internalNodeRequestOnlyApi.files.getFileList.getInfiniteQueryKey();
internalNodeRequestOnlyApi.files.getFileList.useQuery();
internalNodeRequestOnlyApi.files.getFileList.useQueries({
  queries: [{ parameters: {} }, { parameters: {} }],
});
internalNodeRequestOnlyApi.files.getFileList.useIsFetching();
internalNodeRequestOnlyApi.files.deleteFiles.getMutationKey();
internalNodeRequestOnlyApi.files.deleteFiles.useMutation();
internalNodeRequestOnlyApi.files.deleteFiles.useIsMutating();
internalNodeRequestOnlyApi.files.deleteFiles.useMutationState();

const internalNodeQueryClientOnlyApi = createInternalNodeAPIClient({
  queryClient,
});

internalNodeQueryClientOnlyApi.files.getFileList.getQueryKey();
internalNodeQueryClientOnlyApi.files.getFileList.getInfiniteQueryKey();
internalNodeQueryClientOnlyApi.files.getFileList.getQueryData();
internalNodeQueryClientOnlyApi.files.getFileList.invalidateQueries();
internalNodeQueryClientOnlyApi.files.deleteFiles.getMutationKey();
internalNodeQueryClientOnlyApi.files.deleteFiles.getMutationCache();
internalNodeQueryClientOnlyApi.files.deleteFiles.useIsMutating();
internalNodeQueryClientOnlyApi.files.deleteFiles.useMutationState();

const internalNodeFullApi = createInternalNodeAPIClient({
  queryClient,
  requestFn,
  baseUrl: 'https://example.com',
});

internalNodeFullApi.files.getFileList();
internalNodeFullApi.files.getFileList.getQueryKey();
internalNodeFullApi.files.getFileList.getInfiniteQueryKey();
internalNodeFullApi.files.getFileList.getQueryData();
internalNodeFullApi.files.getFileList.invalidateQueries();
internalNodeFullApi.files.getFileList.useQuery();
internalNodeFullApi.files.getFileList.useQueries({
  queries: [{ parameters: {} }, { parameters: {} }],
});
internalNodeFullApi.files.getFileList.useIsFetching();
internalNodeFullApi.files.deleteFiles.getMutationKey();
internalNodeFullApi.files.deleteFiles.getMutationCache();
internalNodeFullApi.files.deleteFiles.useMutation();
internalNodeFullApi.files.deleteFiles.useIsMutating();
internalNodeFullApi.files.deleteFiles.useMutationState();

const explicitAllCallbacksMinimalFullApi = createMinimalAPIClient(
  services,
  {
    queryClient,
    requestFn,
    baseUrl: 'https://example.com',
  },
  allCallbacks
);

explicitAllCallbacksMinimalFullApi.files.getFileList();
explicitAllCallbacksMinimalFullApi.files.getFileList.getQueryKey();
explicitAllCallbacksMinimalFullApi.files.getFileList.getQueryData();
explicitAllCallbacksMinimalFullApi.files.getFileList.invalidateQueries();
explicitAllCallbacksMinimalFullApi.files.getFileList.useQuery();
explicitAllCallbacksMinimalFullApi.files.getFileList.useQueries({
  queries: [{ parameters: {} }, { parameters: {} }],
});
explicitAllCallbacksMinimalFullApi.files.getFileList.useIsFetching();
explicitAllCallbacksMinimalFullApi.files.deleteFiles.getMutationKey();
explicitAllCallbacksMinimalFullApi.files.deleteFiles.getMutationCache();
explicitAllCallbacksMinimalFullApi.files.deleteFiles.useMutation();
explicitAllCallbacksMinimalFullApi.files.deleteFiles.useIsMutating();
explicitAllCallbacksMinimalFullApi.files.deleteFiles.useMutationState();

const explicitAllCallbacksNoCallbacksFullApi = createNoCallbacksAPIClient(
  {
    queryClient,
    requestFn,
    baseUrl: 'https://example.com',
  },
  allCallbacks
);

explicitAllCallbacksNoCallbacksFullApi.files.getFileList();
explicitAllCallbacksNoCallbacksFullApi.files.getFileList.getQueryKey();
explicitAllCallbacksNoCallbacksFullApi.files.getFileList.getQueryData();
explicitAllCallbacksNoCallbacksFullApi.files.getFileList.invalidateQueries();
explicitAllCallbacksNoCallbacksFullApi.files.getFileList.useQuery();
explicitAllCallbacksNoCallbacksFullApi.files.getFileList.useQueries({
  queries: [{ parameters: {} }, { parameters: {} }],
});
explicitAllCallbacksNoCallbacksFullApi.files.getFileList.useIsFetching();
explicitAllCallbacksNoCallbacksFullApi.files.deleteFiles.getMutationKey();
explicitAllCallbacksNoCallbacksFullApi.files.deleteFiles.getMutationCache();
explicitAllCallbacksNoCallbacksFullApi.files.deleteFiles.useMutation();
explicitAllCallbacksNoCallbacksFullApi.files.deleteFiles.useIsMutating();
explicitAllCallbacksNoCallbacksFullApi.files.deleteFiles.useMutationState();

const generatedContextApi = createInternalReactAPIClient(services, {
  getMutationKey,
  getQueryData,
  getQueryKey,
  invalidateQueries,
  operationInvokeFn,
  useIsFetching,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
});

generatedContextApi.files.getFileList.getQueryKey();
generatedContextApi.files.getFileList.useQuery();
generatedContextApi.files.getFileList.useIsFetching();
generatedContextApi.files.deleteFiles.getMutationKey();
generatedContextApi.files.deleteFiles.useMutation();
generatedContextApi.files.deleteFiles.useIsMutating();
generatedContextApi.files.deleteFiles.useMutationState();

const generatedEmbeddedContextApi = createEmbeddedReactAPIClient();

generatedEmbeddedContextApi.files.getFileList.getQueryKey();
generatedEmbeddedContextApi.files.getFileList.useQuery();
generatedEmbeddedContextApi.files.deleteFiles.useMutation();

const generatedEmbeddedCustomContextApi = createEmbeddedReactAPIClient({
  getQueryKey,
  useIsFetching,
});

generatedEmbeddedCustomContextApi.files.getFileList.getQueryKey();
generatedEmbeddedCustomContextApi.files.getFileList.useIsFetching();

const generatedEmbeddedAllCallbacksObjectApi = createEmbeddedReactAPIClient(
  {
    queryClient,
    requestFn,
    baseUrl: 'https://example.com',
  },
  allCallbacks
);

generatedEmbeddedAllCallbacksObjectApi.files.getFileList();
generatedEmbeddedAllCallbacksObjectApi.files.getFileList.getQueryData();
generatedEmbeddedAllCallbacksObjectApi.files.deleteFiles.getMutationCache();

const generatedNoCallbacksContextApi = createNoCallbacksReactAPIClient(
  services,
  {
    getMutationKey,
    getQueryKey,
    useIsFetching,
    useIsMutating,
    useMutation,
    useMutationState,
    useQuery,
  }
);

generatedNoCallbacksContextApi.files.getFileList.getQueryKey();
generatedNoCallbacksContextApi.files.getFileList.useQuery();
generatedNoCallbacksContextApi.files.getFileList.useIsFetching();
generatedNoCallbacksContextApi.files.deleteFiles.getMutationKey();
generatedNoCallbacksContextApi.files.deleteFiles.useMutation();
generatedNoCallbacksContextApi.files.deleteFiles.useIsMutating();
generatedNoCallbacksContextApi.files.deleteFiles.useMutationState();

const generatedNoCallbacksContextQueryClientOnlyApi =
  createNoCallbacksReactAPIClient(
    services,
    { queryClient },
    {
      getMutationCache,
      getMutationKey,
      getQueryData,
      getQueryKey,
      invalidateQueries,
      useMutationState,
    }
  );

generatedNoCallbacksContextQueryClientOnlyApi.files.getFileList.getQueryKey();
generatedNoCallbacksContextQueryClientOnlyApi.files.getFileList.getQueryData();
generatedNoCallbacksContextQueryClientOnlyApi.files.getFileList.invalidateQueries();
generatedNoCallbacksContextQueryClientOnlyApi.files.deleteFiles.getMutationKey();
generatedNoCallbacksContextQueryClientOnlyApi.files.deleteFiles.getMutationCache();

const generatedNoCallbacksAllCallbacksObjectApi =
  createNoCallbacksReactAPIClient(
    services,
    {
      queryClient,
      requestFn,
      baseUrl: 'https://example.com',
    },
    allCallbacks
  );

generatedNoCallbacksAllCallbacksObjectApi.files.getFileList();
generatedNoCallbacksAllCallbacksObjectApi.files.getFileList.getQueryData();
generatedNoCallbacksAllCallbacksObjectApi.files.deleteFiles.getMutationCache();

const generatedAllCallbacksContextApi = createAllCallbacksReactAPIClient();

generatedAllCallbacksContextApi.files.getFileList.getQueryKey();
generatedAllCallbacksContextApi.files.getFileList.useQuery();
generatedAllCallbacksContextApi.files.getFileList.useIsFetching();
generatedAllCallbacksContextApi.files.deleteFiles.getMutationKey();
generatedAllCallbacksContextApi.files.deleteFiles.useMutation();
generatedAllCallbacksContextApi.files.deleteFiles.useIsMutating();
generatedAllCallbacksContextApi.files.deleteFiles.useMutationState();

const generatedAllCallbacksContextFullObjectApi =
  createAllCallbacksReactAPIClient({
    queryClient,
    requestFn,
    baseUrl: 'https://example.com',
  });

generatedAllCallbacksContextFullObjectApi.files.getFileList();
generatedAllCallbacksContextFullObjectApi.files.getFileList.getQueryKey();
generatedAllCallbacksContextFullObjectApi.files.getFileList.getQueryData();
generatedAllCallbacksContextFullObjectApi.files.getFileList.invalidateQueries();
generatedAllCallbacksContextFullObjectApi.files.deleteFiles.getMutationKey();
generatedAllCallbacksContextFullObjectApi.files.deleteFiles.getMutationCache();

const generatedContextRequestOnlyApi = createInternalReactAPIClient(
  services,
  { requestFn, baseUrl: 'https://example.com' },
  {
    getQueryData,
    getQueryKey,
    operationInvokeFn,
    useIsFetching,
    useIsMutating,
    useMutation,
    useMutationState,
    useQuery,
  }
);

generatedContextRequestOnlyApi.files.getFileList();
generatedContextRequestOnlyApi.files.getFileList.getQueryKey();

const generatedContextQueryClientOnlyApi = createInternalReactAPIClient(
  services,
  { queryClient },
  {
    getMutationCache,
    getMutationKey,
    getQueryData,
    getQueryKey,
    invalidateQueries,
    operationInvokeFn,
    useIsFetching,
    useIsMutating,
    useMutation,
    useMutationState,
    useQuery,
  }
);

generatedContextQueryClientOnlyApi.files.getFileList.getQueryKey();
generatedContextQueryClientOnlyApi.files.getFileList.getQueryData();
generatedContextQueryClientOnlyApi.files.getFileList.invalidateQueries();
generatedContextQueryClientOnlyApi.files.deleteFiles.getMutationKey();
generatedContextQueryClientOnlyApi.files.deleteFiles.getMutationCache();

const generatedContextFullObjectApi = createInternalReactAPIClient(
  services,
  {
    queryClient,
    requestFn,
    baseUrl: 'https://example.com',
  },
  {
    getMutationCache,
    getMutationKey,
    getQueryData,
    getQueryKey,
    invalidateQueries,
    operationInvokeFn,
    useIsFetching,
    useIsMutating,
    useMutation,
    useMutationState,
    useQuery,
  }
);

generatedContextFullObjectApi.files.getFileList();
generatedContextFullObjectApi.files.getFileList.getQueryKey();
generatedContextFullObjectApi.files.getFileList.getQueryData();
generatedContextFullObjectApi.files.getFileList.invalidateQueries();
generatedContextFullObjectApi.files.deleteFiles.getMutationKey();
generatedContextFullObjectApi.files.deleteFiles.getMutationCache();
