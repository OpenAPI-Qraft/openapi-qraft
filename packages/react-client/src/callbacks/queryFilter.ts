import type {
  OperationSchema,
  ServiceOperationQueryFilter,
  ServiceOperationQueryFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';
import { composeQueryFilters } from '../lib/composeQueryFilters.js';

export function queryFilter(
  _qraftOptions: CreateAPIClientOptions | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationQueryFilter<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['queryFilter']
  >
): ServiceOperationQueryFilterResult<OperationSchema, false, unknown> {
  const filters = args[0];

  return composeQueryFilters(
    schema,
    (filters && 'queryKey' in filters
      ? filters
      : { ...filters, infinite: false }) as never
  ) as never;
}
