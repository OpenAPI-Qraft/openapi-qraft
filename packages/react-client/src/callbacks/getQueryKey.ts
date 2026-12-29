import type {
  OperationSchema,
  ServiceOperationQueryKey,
  ServiceOperationUseQuery,
} from '@openapi-qraft/tanstack-query-react-types';
import type { DefaultError } from '@tanstack/react-query';
import type { CreateAPIBasicClientOptions } from '../qraftAPIClient.js';
import { composeBaseQueryKey } from '../lib/composeBaseQueryKey.js';

export const getQueryKey = (
  _qraftOptions: CreateAPIBasicClientOptions,
  schema: OperationSchema,
  args: Parameters<
    ServiceOperationUseQuery<
      OperationSchema,
      unknown,
      unknown,
      DefaultError
    >['getQueryKey']
  >
): ServiceOperationQueryKey<OperationSchema, unknown> => {
  return composeBaseQueryKey(schema, args[0], false);
};
