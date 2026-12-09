'use client';

import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationUseQueries } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type { DefaultError, QueriesResults } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useQueries as useQueriesTanstack } from '@tanstack/react-query';
import { useComposeUseQueriesOptions } from '../lib/useComposeUseQueriesOptions.js';

export function useQueries(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationUseQueries<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['useQueries']
  >
): QueriesResults<never> {
  const [queriesOptions, queryClient] = useComposeUseQueriesOptions(
    qraftOptions,
    schema,
    args
  );

  return useQueriesTanstack(queriesOptions as never, queryClient) as never;
}
