import type {
  OperationSchema,
  ServiceOperationInfiniteQueryKey,
  ServiceOperationUseInfiniteQuery,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeBaseQueryKey } from '../lib/composeBaseQueryKey.js';

export const getInfiniteQueryKey = (
  _qraftOptions: CreateAPIBasicClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationUseInfiniteQuery<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['getInfiniteQueryKey']
  >
): ServiceOperationInfiniteQueryKey<OperationSchema, unknown> => {
  return composeBaseQueryKey(schema, args[0], true);
};
