import type { UseQueryOptions } from '@tanstack/react-query';
import { QueryClient, skipToken } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useComposeUseQueryOptions } from '../lib/useComposeUseQueryOptions.js';

describe('useComposeUseQueryOptions', () => {
  const schema = {
    url: '/users/{id}',
    method: 'get',
  } as const;

  it('memoizes queryFn independently from queryKey when parameters change', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const queryClient = new QueryClient();
    const baseUrl = 'https://api.example.com';

    const { result, rerender } = renderHook(
      ({
        parameters,
        options,
      }: {
        parameters: unknown;
        options?: Partial<UseQueryOptions>;
      }) =>
        useComposeUseQueryOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [parameters, options as UseQueryOptions | undefined],
          false
        ) as unknown as [
          { queryKey: unknown; queryFn: unknown; staleTime?: number },
          QueryClient,
        ],
      {
        initialProps: {
          parameters: { path: { id: '1' } } as unknown,
          options: { staleTime: 1000 } as Partial<UseQueryOptions> | undefined,
        },
      }
    );

    const [initialOptions, initialQueryClient] = result.current;
    expect(initialQueryClient).toBe(queryClient);
    expect(initialOptions.queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '1' } },
    ]);
    expect(typeof initialOptions.queryFn).toBe('function');

    // Changing parameters and unrelated options updates queryKey without recreating queryFn
    rerender({
      parameters: { path: { id: '2' } },
      options: { staleTime: 2000 },
    });

    const [updatedOptions] = result.current;
    expect(updatedOptions.queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '2' } },
    ]);
    expect(updatedOptions.queryKey).not.toBe(initialOptions.queryKey);
    expect(updatedOptions.queryFn).toBe(initialOptions.queryFn);

    // Switching parameters to skipToken updates queryFn to skipToken and normalizes queryKey
    rerender({
      parameters: skipToken,
      options: { staleTime: 2000 },
    });

    const [skippedOptions] = result.current;
    expect(skippedOptions.queryKey).toEqual([
      { ...schema, infinite: false },
      {},
    ]);
    expect(skippedOptions.queryFn).toBe(skipToken);

    // Switching back from skipToken preserves the memoized bound queryFn reference
    rerender({
      parameters: { path: { id: '3' } },
      options: { staleTime: 2000 },
    });

    const [restoredOptions] = result.current;
    expect(restoredOptions.queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '3' } },
    ]);
    expect(restoredOptions.queryFn).toBe(initialOptions.queryFn);

    // Custom queryFn override replaces bound qraftQueryFn
    const customQueryFn = vi.fn(async () => ({ custom: true }));
    rerender({
      parameters: { path: { id: '3' } },
      options: { queryFn: customQueryFn },
    });

    const [customFnOptions] = result.current;
    expect(customFnOptions.queryFn).toBe(customQueryFn);
    expect('initialPageParam' in customFnOptions).toBe(false);
  });

  it('defaults initialPageParam to empty object in infinite mode unless initialPageParam key is provided', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const queryClient = new QueryClient();
    const baseUrl = 'https://api.example.com';

    const { result, rerender } = renderHook(
      ({ options }: { options?: Record<string, unknown> }) =>
        useComposeUseQueryOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [undefined, options as UseQueryOptions | undefined],
          true
        ) as unknown as [
          Record<string, unknown> & {
            queryKey: unknown;
            queryFn: unknown;
          },
          QueryClient,
        ],
      {
        initialProps: {
          options: { staleTime: 500 } as Record<string, unknown> | undefined,
        },
      }
    );

    const [omittedWithOptions] = result.current;
    expect(omittedWithOptions.initialPageParam).toEqual({});
    expect(omittedWithOptions.staleTime).toBe(500);
    expect(omittedWithOptions.queryKey).toEqual([
      { ...schema, infinite: true },
      {},
    ]);

    rerender({ options: undefined });
    const [omittedWithoutOptions] = result.current;
    expect(omittedWithoutOptions.initialPageParam).toEqual({});

    rerender({ options: { initialPageParam: undefined } });
    const [explicitUndefined] = result.current;
    expect('initialPageParam' in explicitUndefined).toBe(true);
    expect(explicitUndefined.initialPageParam).toBeUndefined();

    rerender({ options: { initialPageParam: { query: { page: '1' } } } });
    const [explicitValue] = result.current;
    expect(explicitValue.initialPageParam).toEqual({ query: { page: '1' } });
  });
});
