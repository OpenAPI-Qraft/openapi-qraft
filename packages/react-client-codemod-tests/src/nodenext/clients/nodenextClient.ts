import { requestFn } from '@openapi-qraft/react';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from '../generated/api/index.js';

const nodenextQueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});

export const api = createAPIClient({
  requestFn,
  baseUrl: 'https://api.sandbox.monite.com/v1',
  queryClient: nodenextQueryClient,
});
