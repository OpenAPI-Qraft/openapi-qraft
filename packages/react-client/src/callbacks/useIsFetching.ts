'use client';

import type {
  OperationSchema,
  ServiceOperationRegularQueryFilterInput,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { useIsFetching as useIsFetchingTanstack } from '@tanstack/react-query';
import { composeQueryFilters } from '../lib/composeQueryFilters.js';

export const useIsFetching: <TVariables = unknown>(
  qraftOptions: CreateAPIQueryClientOptions | undefined,
  schema: OperationSchema,
  args: [
    filters?: ServiceOperationRegularQueryFilterInput<
      OperationSchema,
      object | undefined,
      TVariables,
      DefaultError
    >,
  ]
) => number = (qraftOptions, schema, args) => {
  const [filters] = args;

  return useIsFetchingTanstack(
    composeQueryFilters(schema, filters as never) as never,
    qraftOptions?.queryClient
  ) as never;
};
