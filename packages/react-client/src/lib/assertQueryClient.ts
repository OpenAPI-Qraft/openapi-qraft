import type { QueryClient } from '@tanstack/react-query';
import type { CreateAPIClientOptions } from '../qraftAPIClient.js';

/**
 * Ensures `queryClient` is present in `qraftOptions` and returns it.
 * @returns The `QueryClient` instance from `qraftOptions`.
 * @throws {Error} When `queryClient` is missing from `qraftOptions`.
 */
export function assertQueryClient(
  qraftOptions: CreateAPIClientOptions | undefined,
  callbackName: string
): QueryClient {
  if (
    !qraftOptions ||
    !('queryClient' in qraftOptions && qraftOptions.queryClient)
  ) {
    throw new Error(
      `'qraft.<service>.<operation>.${callbackName}()' requires 'queryClient' in 'createAPIClient(...)' options.`
    );
  }

  return qraftOptions.queryClient;
}
