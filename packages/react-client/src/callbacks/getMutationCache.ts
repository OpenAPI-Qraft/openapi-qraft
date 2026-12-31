import type { OperationSchema } from '@openapi-qraft/tanstack-query-react-types';
import type { MutationCache } from '@tanstack/react-query';
import type { CreateAPIQueryClientOptions } from '../qraftAPIClient.js';
import { assertQueryClient } from '../lib/assertQueryClient.js';
import { composeMutationFilters } from '../lib/composeMutationFilters.js';

export function getMutationCache(
  qraftOptions: CreateAPIQueryClientOptions,
  schema: OperationSchema
): MutationCache {
  const queryClient = assertQueryClient(qraftOptions, 'getMutationCache');
  const mutationCache = queryClient.getMutationCache();

  return wrapMutationCacheMethods(schema, mutationCache);
}

function wrapMutationCacheMethods<
  T extends Record<'find' | 'findAll', (...args: any[]) => any>,
>(schema: OperationSchema, original: T): T {
  return new Proxy(original, {
    get(target, prop) {
      if (prop === 'find' || prop === 'findAll') {
        return function (...args: any[]) {
          return Reflect.apply(target[prop], target, [
            composeMutationFilters(schema, args[0] as never),
            ...args.slice(1),
          ]);
        };
      }

      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
