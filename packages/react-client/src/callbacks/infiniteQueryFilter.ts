import type {
  OperationSchema,
  ServiceOperationQueryFilterResult,
} from '@openapi-qraft/tanstack-query-react-types';
import type { ServiceOperationInfiniteQueryFilter } from '@openapi-qraft/tanstack-query-react-types/service-operation';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';
import { composeQueryFilters } from '../lib/composeQueryFilters.js';

export function infiniteQueryFilter(
  _qraftOptions: CreateAPIClientOptions | undefined,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationInfiniteQueryFilter<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['infiniteQueryFilter']
  >
): ServiceOperationQueryFilterResult<OperationSchema, true, unknown> {
  const filters = args[0];

  return composeQueryFilters(
    schema,
    (filters?.queryKey !== undefined
      ? filters
      : { ...filters, infinite: true }) as never
  ) as never;
}
