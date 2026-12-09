'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { SuspenseQueriesResults } from '@tanstack/react-query';
import type { UseQueriesOptionsInput } from '../lib/useComposeUseQueriesOptions.js';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useSuspenseQueries as useSuspenseQueriesTanstack } from '@tanstack/react-query';
import { useComposeUseQueriesOptions } from '../lib/useComposeUseQueriesOptions.js';

export function useSuspenseQueries(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: [options: UseQueriesOptionsInput]
): SuspenseQueriesResults<never> {
  const [queriesOptions, queryClient] = useComposeUseQueriesOptions(
    qraftOptions,
    schema,
    args
  );

  return useSuspenseQueriesTanstack(
    queriesOptions as never,
    queryClient
  ) as never;
}
