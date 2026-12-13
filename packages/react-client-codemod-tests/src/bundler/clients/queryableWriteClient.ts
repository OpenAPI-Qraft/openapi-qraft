import { requestFn } from '@openapi-qraft/react';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from '../generated/queryable-write-api';

const queryableWriteQueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});

export const api = createAPIClient({
  requestFn,
  baseUrl: 'https://api.sandbox.monite.com/v1',
  queryClient: queryableWriteQueryClient,
});
