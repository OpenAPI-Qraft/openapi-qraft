'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationUseSuspenseQueries } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type {
  DefaultError,
  SuspenseQueriesResults,
} from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useSuspenseQueries as useSuspenseQueriesTanstack } from '@tanstack/react-query';
import { useComposeUseQueriesOptions } from '../lib/useComposeUseQueriesOptions.js';

export function useSuspenseQueries(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationUseSuspenseQueries<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['useSuspenseQueries']
  >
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
