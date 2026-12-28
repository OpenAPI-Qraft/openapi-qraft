import type { APIDefaultQueryClientServices } from '@openapi-qraft/react';
import { requestFn } from '@openapi-qraft/react';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from './isolated-declarations-api/index.js';
import { services } from './isolated-declarations-api/services/index.js';

export type IsolatedDeclarationsServices = typeof services;

export function createIsolatedDeclarationsClient(): APIDefaultQueryClientServices<IsolatedDeclarationsServices> {
  return createAPIClient({
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  });
}

export function getIsolatedDeclarationsServices(): IsolatedDeclarationsServices {
  return services;
}
