import '@qraft/test-utils/vitestFsMock';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { QraftCliError } from '@qraft/plugin';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSchema } from './readSchema.js';

function createResponseWithUrl(
  body: string,
  url: string,
  init?: ResponseInit
): Response {
  const response = new Response(body, init);
  Object.defineProperty(response, 'url', { value: url });
  return response;
}

async function startTestHttpServer(
  handler: http.RequestListener
): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

describe('readSchema', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('reads JSON, YAML, indented YAML, and flow-style YAML AsyncAPI 3.x documents', async () => {
    const mockDir = '/mock-asyncapi-formats';
    fs.mkdirSync(mockDir, { recursive: true });
    const jsonPath = path.join(mockDir, 'spec.json');
    const yamlPath = path.join(mockDir, 'spec.yaml');
    const indentedYamlPath = path.join(mockDir, 'indented.yaml');
    const flowYamlPath = path.join(mockDir, 'flow.yaml');

    fs.writeFileSync(
      jsonPath,
      JSON.stringify({
        asyncapi: '3.0.0',
        info: { title: 'JSON Spec', version: '1.0.0' },
      }),
      'utf-8'
    );
    fs.writeFileSync(
      yamlPath,
      [
        'asyncapi: 3.1.0',
        'info:',
        '  title: YAML Spec',
        '  version: 1.0.0',
      ].join('\n'),
      'utf-8'
    );
    fs.writeFileSync(
      indentedYamlPath,
      [
        '  asyncapi: 3.0.0',
        '  info:',
        '    title: Indented YAML',
        '    version: 1.0.0',
      ].join('\n'),
      'utf-8'
    );
    fs.writeFileSync(
      flowYamlPath,
      "{ asyncapi: '3.0.0', info: { title: 'Flow YAML', version: '1.0.0' } }",
      'utf-8'
    );

    expect(await readSchema(jsonPath)).toEqual({
      asyncapi: '3.0.0',
      info: { title: 'JSON Spec', version: '1.0.0' },
    });
    expect(await readSchema(pathToFileURL(yamlPath))).toEqual({
      asyncapi: '3.1.0',
      info: { title: 'YAML Spec', version: '1.0.0' },
    });
    expect(await readSchema(indentedYamlPath)).toEqual({
      asyncapi: '3.0.0',
      info: { title: 'Indented YAML', version: '1.0.0' },
    });
    expect(await readSchema(flowYamlPath)).toEqual({
      asyncapi: '3.0.0',
      info: { title: 'Flow YAML', version: '1.0.0' },
    });
    // Case-insensitive FILE:// string URL is accepted.
    expect(
      await readSchema(pathToFileURL(jsonPath).href.replace(/^file:/, 'FILE:'))
    ).toEqual({
      asyncapi: '3.0.0',
      info: { title: 'JSON Spec', version: '1.0.0' },
    });
  });

  it('throws QraftCliError instead of raw TypeError for malformed URL strings', async () => {
    await expect(readSchema('http://[invalid-url')).rejects.toMatchObject({
      code: 'ERR_INVALID_ASYNCAPI_SCHEMA',
    });
    await expect(
      readSchema('file://invalid-host/spec.yaml')
    ).rejects.toMatchObject({
      code: 'ERR_INVALID_ASYNCAPI_SCHEMA',
    });
  });

  it('reads from a Readable stream (stdin) and rejects relative external $refs without baseUri', async () => {
    const validStream = Readable.from([
      'asyncapi: 3.0.0\ninfo:\n  title: Stream\n  version: 1.0.0\n',
    ]);
    await expect(readSchema(validStream)).resolves.toEqual({
      asyncapi: '3.0.0',
      info: { title: 'Stream', version: '1.0.0' },
    });

    const refStream = Readable.from([
      JSON.stringify({
        asyncapi: '3.0.0',
        info: { title: 'Stream Ref', version: '1.0.0' },
        components: { schemas: { User: { $ref: './user.yaml' } } },
      }),
    ]);
    await expect(readSchema(refStream)).rejects.toMatchObject({
      code: 'ERR_UNRESOLVABLE_REF',
    });
  });

  it('rejects AsyncAPI 2.x documents and documents missing the asyncapi version field', async () => {
    const v2Stream = Readable.from([
      JSON.stringify({
        asyncapi: '2.6.0',
        info: { title: 'Legacy v2', version: '1.0.0' },
      }),
    ]);
    await expect(readSchema(v2Stream)).rejects.toMatchObject({
      code: 'ERR_UNSUPPORTED_ASYNCAPI_VERSION',
      message: expect.stringMatching(
        /Only AsyncAPI 3\.x documents are supported/
      ),
    });

    const missingVersionStream = Readable.from([
      JSON.stringify({
        info: { title: 'No Version', version: '1.0.0' },
      }),
    ]);
    await expect(readSchema(missingVersionStream)).rejects.toMatchObject({
      code: 'ERR_INVALID_ASYNCAPI_SCHEMA',
    });

    const arrayStream = Readable.from(['[1, 2, 3]']);
    await expect(readSchema(arrayStream)).rejects.toBeInstanceOf(QraftCliError);
  });

  it('bundles multi-file relative YAML documents from disk', async () => {
    const mockDir = '/mock-asyncapi-multi-file';
    fs.mkdirSync(path.join(mockDir, 'messages'), { recursive: true });
    fs.mkdirSync(path.join(mockDir, 'schemas'), { recursive: true });

    fs.writeFileSync(
      path.join(mockDir, 'schemas', 'user.yaml'),
      [
        'type: object',
        'required: [id]',
        'properties:',
        '  id:',
        '    type: string',
      ].join('\n'),
      'utf-8'
    );
    fs.writeFileSync(
      path.join(mockDir, 'messages', 'userSignedUp.yaml'),
      ['name: UserSignedUp', 'payload:', '  $ref: ../schemas/user.yaml'].join(
        '\n'
      ),
      'utf-8'
    );
    const rootPath = path.join(mockDir, 'asyncapi.yaml');
    fs.writeFileSync(
      rootPath,
      [
        'asyncapi: 3.0.0',
        'info:',
        '  title: Multi-file',
        '  version: 1.0.0',
        'channels:',
        '  users:',
        '    address: users/signed-up',
        '    messages:',
        '      signedUp:',
        '        $ref: ./messages/userSignedUp.yaml',
        'operations:',
        '  onUserSignedUp:',
        '    action: receive',
        '    channel:',
        '      $ref: "#/channels/users"',
        '    messages:',
        '      - $ref: "#/channels/users/messages/signedUp"',
      ].join('\n'),
      'utf-8'
    );

    const bundled = await readSchema(rootPath);
    expect(bundled.channels).toEqual({
      users: {
        address: 'users/signed-up',
        messages: {
          signedUp: { $ref: '#/components/messages/userSignedUp' },
        },
      },
    });
    expect(bundled.components).toEqual({
      messages: {
        userSignedUp: {
          name: 'UserSignedUp',
          payload: { $ref: '#/components/schemas/user' },
        },
      },
      schemas: {
        user: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string' },
          },
        },
      },
    });
  });

  it('fetches HTTP documents and external HTTP $refs while restricting headers to matching hosts', async () => {
    const receivedHeaders = new Map<
      string,
      Record<string, string> | undefined
    >();
    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        receivedHeaders.set(
          url,
          init?.headers as Record<string, string> | undefined
        );

        if (url === 'https://private.example.com/specs/root.yaml') {
          return new Response(
            [
              'asyncapi: 3.0.0',
              'info:',
              '  title: Remote Spec',
              '  version: 1.0.0',
              'components:',
              '  schemas:',
              '    Internal:',
              '      $ref: ./shared.yaml#/components/schemas/Item',
              '    Public:',
              '      $ref: https://public.other.test/common.json',
            ].join('\n'),
            { status: 200 }
          );
        }

        if (url === 'https://private.example.com/specs/shared.yaml') {
          return new Response(
            'components:\n  schemas:\n    Item:\n      type: string\n',
            { status: 200 }
          );
        }

        if (url === 'https://public.other.test/common.json') {
          return new Response(JSON.stringify({ type: 'number' }), {
            status: 200,
          });
        }

        return new Response('Not Found', {
          status: 404,
          statusText: 'Not Found',
        });
      }
    );

    vi.stubGlobal('fetch', fetchMock);
    const originalToken = process.env.TEST_ASYNCAPI_TOKEN;
    process.env.TEST_ASYNCAPI_TOKEN = 'secret-env-token';

    try {
      const bundled = await readSchema(
        'https://private.example.com/specs/root.yaml',
        {
          httpHeaders: [
            {
              matches: 'https://private.example.com/**',
              name: 'Authorization',
              envVariable: 'TEST_ASYNCAPI_TOKEN',
            },
            {
              matches: 'private.example.com/specs/*',
              name: 'X-Static-Key',
              value: 'static-value',
            },
          ],
        }
      );

      expect(bundled.components).toEqual({
        schemas: {
          Internal: { $ref: '#/components/schemas/Item' },
          Public: { $ref: '#/components/schemas/common' },
          Item: { type: 'string' },
          common: { type: 'number' },
        },
      });

      expect(
        receivedHeaders.get('https://private.example.com/specs/root.yaml')
      ).toEqual({
        Authorization: 'secret-env-token',
        'X-Static-Key': 'static-value',
      });
      expect(
        receivedHeaders.get('https://private.example.com/specs/shared.yaml')
      ).toEqual({
        Authorization: 'secret-env-token',
        'X-Static-Key': 'static-value',
      });
      // Non-matching external host MUST NOT receive restricted credentials.
      expect(
        receivedHeaders.get('https://public.other.test/common.json')
      ).toEqual({});
    } finally {
      if (originalToken === undefined) {
        delete process.env.TEST_ASYNCAPI_TOKEN;
      } else {
        process.env.TEST_ASYNCAPI_TOKEN = originalToken;
      }
    }
  });

  it('follows real HTTP redirects via fetch, strips Authorization across origins, and resolves relative $refs against the redirected finalUrl', async () => {
    const originRequests: Array<{
      path: string;
      headers: http.IncomingHttpHeaders;
    }> = [];
    const destinationRequests: Array<{
      path: string;
      headers: http.IncomingHttpHeaders;
    }> = [];

    const destinationServer = await startTestHttpServer((req, res) => {
      const requestPath = req.url ?? '/';
      destinationRequests.push({ path: requestPath, headers: req.headers });

      if (requestPath === '/v2/spec.yaml') {
        res.writeHead(200, { 'content-type': 'application/yaml' });
        res.end(
          [
            'asyncapi: 3.0.0',
            'info:',
            '  title: Redirected Spec',
            '  version: 1.0.0',
            'components:',
            '  schemas:',
            '    RedirectedItem:',
            '      $ref: ./alias.yaml',
          ].join('\n')
        );
        return;
      }

      if (requestPath === '/v2/alias.yaml') {
        res.writeHead(307, {
          location: `${destinationServer.baseUrl}/v3/models/real.yaml`,
        });
        res.end();
        return;
      }

      if (requestPath === '/v3/models/real.yaml') {
        res.writeHead(200, { 'content-type': 'application/yaml' });
        res.end('type: object\nproperties:\n  leaf:\n    $ref: ./leaf.yaml\n');
        return;
      }

      if (requestPath === '/v3/models/leaf.yaml') {
        res.writeHead(200, { 'content-type': 'application/yaml' });
        res.end('type: string\n');
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    const originServer = await startTestHttpServer((req, res) => {
      const requestPath = req.url ?? '/';
      originRequests.push({ path: requestPath, headers: req.headers });

      if (requestPath === '/entry.yaml') {
        res.writeHead(302, {
          location: `${destinationServer.baseUrl}/v2/spec.yaml`,
        });
        res.end();
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    try {
      const bundled = await readSchema(`${originServer.baseUrl}/entry.yaml`, {
        httpHeaders: [
          {
            matches: `${originServer.baseUrl}/**`,
            name: 'Authorization',
            value: 'Bearer origin-secret',
          },
          {
            matches: `${destinationServer.baseUrl}/v3/**`,
            name: 'X-Models-Token',
            value: 'models-v3-token',
          },
        ],
      });

      expect(bundled.components).toEqual({
        schemas: {
          RedirectedItem: { $ref: '#/components/schemas/real' },
          real: {
            type: 'object',
            properties: {
              leaf: { $ref: '#/components/schemas/leaf' },
            },
          },
          leaf: { type: 'string' },
        },
      });

      expect(originRequests).toHaveLength(1);
      expect(originRequests[0].path).toBe('/entry.yaml');
      expect(originRequests[0].headers.authorization).toBe(
        'Bearer origin-secret'
      );

      expect(destinationRequests.map((entry) => entry.path)).toEqual([
        '/v2/spec.yaml',
        '/v2/alias.yaml',
        '/v3/models/real.yaml',
        '/v3/models/leaf.yaml',
      ]);
      // Cross-origin redirect drops Authorization per Fetch spec; follow-up refs match destination rules.
      expect(destinationRequests[0].headers.authorization).toBeUndefined();
      expect(destinationRequests[0].headers['x-models-token']).toBeUndefined();
      expect(destinationRequests[1].headers.authorization).toBeUndefined();
      expect(destinationRequests[1].headers['x-models-token']).toBeUndefined();
      expect(destinationRequests[2].headers.authorization).toBeUndefined();
      expect(destinationRequests[3].headers.authorization).toBeUndefined();
      expect(destinationRequests[3].headers['x-models-token']).toBe(
        'models-v3-token'
      );
    } finally {
      await Promise.all([originServer.close(), destinationServer.close()]);
    }
  });

  it('rejects HTTP responses whose resolved finalUrl uses a non-HTTP protocol', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        createResponseWithUrl(
          'asyncapi: 3.0.0\ninfo:\n  title: Spoofed\n  version: 1.0.0\n',
          'file:///etc/passwd',
          { status: 200 }
        )
      )
    );

    await expect(
      readSchema('https://untrusted.example.com/redirect.yaml')
    ).rejects.toMatchObject({
      code: 'ERR_FORBIDDEN_REF_SCHEME',
    });
  });

  it('rejects remote HTTP document referencing a local file:// URL', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            asyncapi: '3.0.0',
            info: { title: 'Evil Remote', version: '1.0.0' },
            components: {
              schemas: {
                Leak: { $ref: 'file:///etc/hosts' },
              },
            },
          }),
          { status: 200 }
        );
      })
    );

    await expect(
      readSchema('https://untrusted.example.com/asyncapi.json')
    ).rejects.toMatchObject({
      code: 'ERR_FORBIDDEN_REF_SCHEME',
    });
  });
});
