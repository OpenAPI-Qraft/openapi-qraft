import { requestFn } from '@openapi-qraft/react';
import { QueryClient } from '@tanstack/react-query';
import { createAPIClient } from './generated/index.js';

const queryClient = new QueryClient();

const petClient = createAPIClient({
  requestFn,
  baseUrl: 'https://api.example.com',
  queryClient,
});

// Intentionally uses a default export to exercise clients[].modules[].export = "default".
export default petClient;
