import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileFromUrl } from './readFileFromUrl.js';

function createResponseWithUrl(
  body: string,
  url: string,
  init?: ResponseInit
): Response {
  const response = new Response(body, init);
  Object.defineProperty(response, 'url', { value: url });
  return response;
}

describe('readFileFromUrl', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('applies matching static and envVariable Redocly headers and omits headers for non-matching hosts', async () => {
    const receivedHeaders = new Map<
      string,
      Record<string, string> | undefined
    >();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        receivedHeaders.set(
          url,
          init?.headers as Record<string, string> | undefined
        );
        return new Response('content: ok', {
          status: 200,
          headers: { 'content-type': 'application/yaml' },
        });
      })
    );

    const originalToken = process.env.TEST_REDOCLY_FETCH_TOKEN;
    process.env.TEST_REDOCLY_FETCH_TOKEN = 'env-secret';

    try {
      const headers = [
        {
          matches: 'https://private.example.com/**',
          name: 'Authorization',
          envVariable: 'TEST_REDOCLY_FETCH_TOKEN',
        },
        {
          matches: 'private.example.com/specs/*',
          name: 'X-Api-Key',
          value: 'root-key',
        },
        {
          matches: 'https://private.example.com/specs/*',
          name: 'X-Api-Key',
          value: 'override-key',
        },
      ] as const;

      const privateResult = await readFileFromUrl(
        'https://private.example.com/specs/root.yaml',
        headers
      );
      const publicResult = await readFileFromUrl(
        'https://public.other.test/common.json',
        headers
      );

      expect(privateResult).toEqual({
        body: 'content: ok',
        finalUrl: 'https://private.example.com/specs/root.yaml',
        mimeType: 'application/yaml',
      });
      expect(publicResult).toEqual({
        body: 'content: ok',
        finalUrl: 'https://public.other.test/common.json',
        mimeType: 'application/yaml',
      });

      expect(
        receivedHeaders.get('https://private.example.com/specs/root.yaml')
      ).toEqual({
        Authorization: 'env-secret',
        'X-Api-Key': 'override-key',
      });
      expect(
        receivedHeaders.get('https://public.other.test/common.json')
      ).toEqual({});
    } finally {
      if (originalToken === undefined) {
        delete process.env.TEST_REDOCLY_FETCH_TOKEN;
      } else {
        process.env.TEST_REDOCLY_FETCH_TOKEN = originalToken;
      }
    }
  });

  it('captures redirected response.url as finalUrl and strips fragments', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createResponseWithUrl(
          '{"ok":true}',
          'https://cdn.example.com/v2/schema.json#section',
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
    );

    const result = await readFileFromUrl(
      'https://origin.example.com/latest.json'
    );

    expect(result).toEqual({
      body: '{"ok":true}',
      finalUrl: 'https://cdn.example.com/v2/schema.json',
      mimeType: 'application/json',
    });
  });

  it('strips fragments from requested url when response.url is empty and returns null mimeType when absent', async () => {
    const capturedHeaders: Array<Record<string, string> | undefined> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
        capturedHeaders.push(
          init?.headers as Record<string, string> | undefined
        );
        return new Response(new TextEncoder().encode('asyncapi: 3.0.0'), {
          status: 200,
        });
      })
    );

    const unsetEnvVariable = 'TEST_REDOCLY_UNSET_TOKEN';
    delete process.env[unsetEnvVariable];

    const result = await readFileFromUrl(
      'https://origin.example.com/spec.yaml#fragment',
      [
        {
          matches: 'https://origin.example.com/**',
          name: 'Authorization',
          envVariable: unsetEnvVariable,
        },
      ]
    );

    expect(result).toEqual({
      body: 'asyncapi: 3.0.0',
      finalUrl: 'https://origin.example.com/spec.yaml',
      mimeType: null,
    });
    expect(capturedHeaders).toEqual([{ Authorization: '' }]);
  });

  it('throws when the remote server responds with a non-OK status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('Not Found', { status: 404, statusText: 'Not Found' })
      )
    );

    await expect(
      readFileFromUrl('https://private.example.com/missing.yaml')
    ).rejects.toThrow(/404 Not Found/);
  });
});
