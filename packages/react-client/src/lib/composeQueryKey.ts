import type {
  OperationSchema,
  ServiceOperationQueryKey,
} from '@openapi-qraft/tanstack-query-react-types';
import { composeBaseQueryKey } from './composeBaseQueryKey.js';

export function composeQueryKey<TSchema extends OperationSchema, TParams>(
  schema: TSchema,
  parameters: TParams | undefined
): ServiceOperationQueryKey<TSchema, TParams> {
  return composeBaseQueryKey(schema, parameters, false);
}
