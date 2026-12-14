import type {
  CreateAPIBasicClientOptions,
  CreateAPIBasicQueryClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import { requestFn } from '@openapi-qraft/react';
import {
  getQueryKey,
  invalidateQueries,
  useQuery,
} from '@openapi-qraft/react/callbacks/index';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from './fixtures/api/index.js';
import {
  createInternalReactAPIClient,
  createMinimalAPIClient,
  services,
} from './fixtures/files-api/index.js';

const queryClient = new QueryClient();

// ============================================================================
// 1. Valid non-literal variables for all valid option shapes
// ============================================================================

const inferredFullOptions = {
  queryClient,
  requestFn,
  baseUrl: 'https://api.example.com',
};
const typedFullOptions: CreateAPIQueryClientOptions = inferredFullOptions;

const inferredBasicQueryOptions = {
  queryClient,
};
const typedBasicQueryOptions: CreateAPIBasicQueryClientOptions =
  inferredBasicQueryOptions;

const inferredBasicClientOptions = {
  requestFn,
  baseUrl: 'https://api.example.com',
};
const typedBasicClientOptions: CreateAPIBasicClientOptions =
  inferredBasicClientOptions;

const filesParameters = {
  header: { 'x-monite-version': '1.0.0' },
  query: { id__in: ['1'] },
} as const;

const fullFromInferred = createAPIClient(inferredFullOptions);
void fullFromInferred.files.getFiles.fetchQuery({
  parameters: filesParameters,
});
fullFromInferred.files.getFiles.useQuery(filesParameters);

const fullFromTyped = createAPIClient(typedFullOptions);
void fullFromTyped.files.getFiles.fetchQuery({ parameters: filesParameters });

const basicQueryFromInferred = createAPIClient(inferredBasicQueryOptions);
void basicQueryFromInferred.files.getFiles.invalidateQueries();

const basicQueryFromTyped = createAPIClient(typedBasicQueryOptions);
void basicQueryFromTyped.files.getFiles.invalidateQueries();

const basicClientFromInferred = createAPIClient(inferredBasicClientOptions);
basicClientFromInferred.files.getFiles.useQuery(filesParameters);

const basicClientFromTyped = createAPIClient(typedBasicClientOptions);
basicClientFromTyped.files.getFiles.useQuery(filesParameters);

const utilityClient = createAPIClient();
utilityClient.files.getFiles.getQueryKey(filesParameters);

// Non-branded variants with explicit services / callbacks / context
const minimalFull = createMinimalAPIClient(services, inferredFullOptions, {
  useQuery,
  invalidateQueries,
  getQueryKey,
});
minimalFull.files.getFileList.useQuery();
void minimalFull.files.getFileList.invalidateQueries();

const minimalBasicQuery = createMinimalAPIClient(
  services,
  inferredBasicQueryOptions,
  { invalidateQueries }
);
void minimalBasicQuery.files.getFileList.invalidateQueries();

const minimalBasicClient = createMinimalAPIClient(
  services,
  inferredBasicClientOptions,
  { useQuery }
);
minimalBasicClient.files.getFileList.useQuery();

const reactContextBasicQuery = createInternalReactAPIClient(
  services,
  inferredBasicQueryOptions
);
void reactContextBasicQuery.files.getFileList.getQueryData();

// ============================================================================
// 2. Invalid non-literal variables must fail typechecking
// ============================================================================

const invalidRequestFnWithBaseUrl = {
  queryClient,
  requestFn: (_url: string) => Promise.resolve({ data: null }),
  baseUrl: 'https://api.example.com',
};
// @ts-expect-error invalid requestFn alongside queryClient must not fall back to CreateAPIBasicQueryClientOptions
createAPIClient(invalidRequestFnWithBaseUrl);

const invalidRequestFnWithoutBaseUrl = {
  queryClient,
  requestFn: 'not-a-function',
};
// @ts-expect-error invalid requestFn alongside queryClient without baseUrl must not match CreateAPIBasicQueryClientOptions
createAPIClient(invalidRequestFnWithoutBaseUrl);

const queryClientWithRequestFnMissingBaseUrl = {
  queryClient,
  requestFn,
};
// @ts-expect-error queryClient + requestFn without baseUrl must not match CreateAPIBasicQueryClientOptions
createAPIClient(queryClientWithRequestFnMissingBaseUrl);

const queryClientWithBaseUrlMissingRequestFn = {
  queryClient,
  baseUrl: 'https://api.example.com',
};
// @ts-expect-error queryClient + baseUrl without requestFn must not match CreateAPIBasicQueryClientOptions
createAPIClient(queryClientWithBaseUrlMissingRequestFn);

const basicClientWithInvalidQueryClient = {
  requestFn,
  baseUrl: 'https://api.example.com',
  queryClient: 'not-a-query-client',
};
// @ts-expect-error invalid queryClient alongside requestFn + baseUrl must not fall back to CreateAPIBasicClientOptions
createAPIClient(basicClientWithInvalidQueryClient);

// Same non-literal rejection checks on non-branded client with services + callbacks + context
// @ts-expect-error invalid requestFn alongside queryClient must be rejected by createMinimalAPIClient
createMinimalAPIClient(services, invalidRequestFnWithBaseUrl, { useQuery });
// @ts-expect-error queryClient + requestFn without baseUrl must be rejected by createMinimalAPIClient
createMinimalAPIClient(services, queryClientWithRequestFnMissingBaseUrl, {
  invalidateQueries,
});
// @ts-expect-error queryClient + requestFn without baseUrl must be rejected by createInternalReactAPIClient
createInternalReactAPIClient(services, queryClientWithRequestFnMissingBaseUrl);
