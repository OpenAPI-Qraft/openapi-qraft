import { requestFn } from '@openapi-qraft/react';
import { createAPIClient } from '../../../generated/api';
import { queryClient } from '../lib/queryClient';

const spaClient = createAPIClient({
  requestFn,
  baseUrl: 'https://api.sandbox.monite.com/v1',
  queryClient,
});

export default spaClient;
