import type { UseQueryOptions } from '@tanstack/react-query';
import type { QueryParametersInput } from '../lib/composeQueryOptions.js';
import { QueryClient, skipToken } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { infiniteQueryMode } from '../lib/qraftInfiniteQueryFn.js';
import { standardQueryMode } from '../lib/qraftQueryFn.js';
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

    const initialProps: {
      parameters: QueryParametersInput;
      options?: Partial<UseQueryOptions>;
    } = {
      parameters: { path: { id: '1' } },
      options: { staleTime: 1000 },
    };

    const { result, rerender } = renderHook(
      ({ parameters, options }) =>
        useComposeUseQueryOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [parameters, options],
          standardQueryMode
        ),
      { initialProps }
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

    // Switching options.queryFn to skipToken updates queryFn to skipToken while preserving queryKey parameters
    rerender({
      parameters: { path: { id: '2' } },
      options: { staleTime: 2000, queryFn: skipToken },
    });

    const [skippedOptions] = result.current;
    expect(skippedOptions.queryKey).toEqual([
      { ...schema, infinite: false },
      { path: { id: '2' } },
    ]);
    expect(skippedOptions.queryFn).toBe(skipToken);

    // Switching options.queryFn back to undefined (e.g. `cond ? undefined : skipToken`) preserves the memoized bound queryFn reference
    rerender({
      parameters: { path: { id: '3' } },
      options: { staleTime: 2000, queryFn: undefined },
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

    const initialProps: { options?: Record<string, unknown> } = {
      options: { staleTime: 500 },
    };

    const { result, rerender } = renderHook(
      ({ options }) =>
        useComposeUseQueryOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [undefined, options],
          infiniteQueryMode
        ),
      { initialProps }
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

  it('toggles conditional options.queryFn (undefined vs skipToken) in infinite mode while preserving memoized queryFn', () => {
    const requestFn = vi.fn(async () => ({
      data: {},
      response: new Response(),
    }));
    const queryClient = new QueryClient();
    const baseUrl = 'https://api.example.com';
    const parameters = { query: { cursor: 'p1' } };

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useComposeUseQueryOptions(
          { requestFn, baseUrl, queryClient },
          schema,
          [
            parameters,
            {
              initialPageParam: { query: { cursor: 'p1' } },
              queryFn: enabled ? undefined : skipToken,
            },
          ],
          infiniteQueryMode
        ),
      { initialProps: { enabled: true } }
    );

    const [enabledOptions] = result.current;
    expect(enabledOptions.queryKey).toEqual([
      { ...schema, infinite: true },
      parameters,
    ]);
    expect(enabledOptions.initialPageParam).toEqual({
      query: { cursor: 'p1' },
    });
    expect(typeof enabledOptions.queryFn).toBe('function');

    rerender({ enabled: false });
    const [skippedOptions] = result.current;
    expect(skippedOptions.queryKey).toEqual([
      { ...schema, infinite: true },
      parameters,
    ]);
    expect(skippedOptions.initialPageParam).toEqual({
      query: { cursor: 'p1' },
    });
    expect(skippedOptions.queryFn).toBe(skipToken);

    rerender({ enabled: true });
    const [restoredOptions] = result.current;
    expect(restoredOptions.queryKey).toEqual([
      { ...schema, infinite: true },
      parameters,
    ]);
    expect(restoredOptions.initialPageParam).toEqual({
      query: { cursor: 'p1' },
    });
    expect(restoredOptions.queryFn).toBe(enabledOptions.queryFn);
  });
});
