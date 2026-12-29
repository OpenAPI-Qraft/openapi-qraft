import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { callQueryClientFetchMethod } from '../lib/callQueryClientFetchMethod.js';
import { standardQueryMode } from '../lib/qraftQueryFn.js';

describe('callQueryClientFetchMethod', () => {
  it('should throw and error when parameters and queryKey are both provided', () => {
    const queryClient = new QueryClient();

    expect(() => {
      callQueryClientFetchMethod(
        {
          queryClient,
          requestFn: () => Promise.resolve({} as never),
          baseUrl: 'https://example.com',
        },
        'fetchQuery',
        { url: 'https://example.com', method: 'get' },
        standardQueryMode,
        [
          {
            parameters: { query: { key: 'value' } },
            queryKey: ['key'],
            requestFn: () =>
              Promise.resolve({
                data: {},
                response: new Response(),
              }),
            baseUrl: 'https://example.com',
          },
          queryClient,
        ]
      );
    }).toThrow(
      'callQueryClientFetchMethod: options.queryKey and options.parameters are mutually exclusive'
    );
  });

  it('should throw and error when requestFn and queryFn are both provided', () => {
    const queryClient = new QueryClient();

    expect(() => {
      callQueryClientFetchMethod(
        {
          queryClient,
          requestFn: () => Promise.resolve({} as never),
          baseUrl: 'https://example.com',
        },
        'fetchQuery',
        { url: 'https://example.com', method: 'get' },
        standardQueryMode,
        [
          {
            queryKey: ['key'],
            requestFn: () =>
              Promise.resolve({
                data: {},
                response: new Response(),
              }),
            queryFn: () => Promise.resolve({}),
          },
          queryClient,
        ]
      );
    }).toThrow(
      /options\.queryFn and options\.requestFn are mutually exclusive/
    );
  });

  it('omits parameters, requestFn, and baseUrl from options passed to QueryClient', async () => {
    const queryClient = new QueryClient();
    const fetchQuerySpy = vi.spyOn(queryClient, 'fetchQuery');
    const customRequestFn = vi.fn(async () => ({
      data: { ok: true },
      response: new Response(),
    }));
    const schema = { url: '/items/{id}', method: 'get' } as const;
    const parameters = { path: { id: '42' } };

    const result = await callQueryClientFetchMethod(
      {
        queryClient,
        requestFn: () => Promise.resolve({} as never),
        baseUrl: 'https://default.example.com',
      },
      'fetchQuery',
      schema,
      standardQueryMode,
      [
        {
          parameters,
          requestFn: customRequestFn,
          baseUrl: 'https://custom.example.com',
          staleTime: 1000,
        },
      ]
    );

    expect(result).toEqual({ ok: true });
    expect(fetchQuerySpy).toHaveBeenCalledTimes(1);
    const passedOptions = fetchQuerySpy.mock.calls[0]?.[0];
    expect(passedOptions).toBeDefined();
    expect(passedOptions?.queryKey).toEqual([
      { ...schema, infinite: false },
      parameters,
    ]);
    expect(passedOptions?.staleTime).toBe(1000);
    expect('parameters' in (passedOptions ?? {})).toBe(false);
    expect('requestFn' in (passedOptions ?? {})).toBe(false);
    expect('baseUrl' in (passedOptions ?? {})).toBe(false);
    expect(customRequestFn).toHaveBeenCalledWith(
      { ...schema, infinite: false },
      expect.objectContaining({
        baseUrl: 'https://custom.example.com',
        parameters,
      })
    );
  });
});
