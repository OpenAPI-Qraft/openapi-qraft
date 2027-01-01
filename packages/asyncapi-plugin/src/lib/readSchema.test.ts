import '@qraft/test-utils/vitestFsMock';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { QraftCliError } from '@qraft/plugin';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  matchHttpHeaderUrl,
  readSchema,
  resolveHttpHeadersForUrl,
} from './readSchema.js';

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
      ).toBeUndefined();
    } finally {
      if (originalToken === undefined) {
        delete process.env.TEST_ASYNCAPI_TOKEN;
      } else {
        process.env.TEST_ASYNCAPI_TOKEN = originalToken;
      }
    }
  });

  it('re-evaluates headers per HTTP redirect hop and resolves relative $refs against finalUrl', async () => {
    const receivedHeaders = new Map<
      string,
      Record<string, string> | undefined
    >();
    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        expect(init?.redirect).toBe('manual');
        receivedHeaders.set(
          url,
          init?.headers as Record<string, string> | undefined
        );

        if (url === 'https://origin.example.com/entry.yaml') {
          return new Response(null, {
            status: 302,
            headers: { location: 'https://cdn.other.test/v2/spec.yaml' },
          });
        }

        if (url === 'https://cdn.other.test/v2/spec.yaml') {
          return new Response(
            [
              'asyncapi: 3.0.0',
              'info:',
              '  title: Redirected Spec',
              '  version: 1.0.0',
              'components:',
              '  schemas:',
              '    LocalToCdn:',
              '      $ref: ./alias.yaml',
            ].join('\n'),
            { status: 200 }
          );
        }

        if (url === 'https://cdn.other.test/v2/alias.yaml') {
          return new Response(null, {
            status: 307,
            headers: { location: 'https://cdn.other.test/v3/models/real.yaml' },
          });
        }

        if (url === 'https://cdn.other.test/v3/models/real.yaml') {
          return new Response(
            'type: object\nproperties:\n  leaf:\n    $ref: ./leaf.yaml\n',
            { status: 200 }
          );
        }

        if (url === 'https://cdn.other.test/v3/models/leaf.yaml') {
          return new Response('type: string\n', { status: 200 });
        }

        return new Response('Not Found', {
          status: 404,
          statusText: 'Not Found',
        });
      }
    );

    vi.stubGlobal('fetch', fetchMock);

    const bundled = await readSchema('https://origin.example.com/entry.yaml', {
      httpHeaders: [
        {
          matches: 'https://origin.example.com/**',
          name: 'X-Api-Key',
          value: 'origin-secret',
        },
        {
          matches: 'https://cdn.other.test/v3/**',
          name: 'X-Cdn-Token',
          value: 'cdn-v3-token',
        },
      ],
    });

    expect(bundled.components).toEqual({
      schemas: {
        LocalToCdn: { $ref: '#/components/schemas/real' },
        real: {
          type: 'object',
          properties: {
            leaf: { $ref: '#/components/schemas/leaf' },
          },
        },
        leaf: { type: 'string' },
      },
    });

    // Origin receives origin-only header; redirected CDN host NEVER receives origin's X-Api-Key.
    expect(
      receivedHeaders.get('https://origin.example.com/entry.yaml')
    ).toEqual({
      'X-Api-Key': 'origin-secret',
    });
    expect(
      receivedHeaders.get('https://cdn.other.test/v2/spec.yaml')
    ).toBeUndefined();
    expect(
      receivedHeaders.get('https://cdn.other.test/v3/models/real.yaml')
    ).toEqual({
      'X-Cdn-Token': 'cdn-v3-token',
    });
  });

  it('rejects HTTP redirects to non-HTTP protocols such as file://', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response(null, {
          status: 302,
          headers: { location: 'file:///etc/passwd' },
        });
      })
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

describe('HTTP header URL matching', () => {
  it('matches globs with protocol, brace wildcards, and segment-bounded **/', () => {
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/v1/spec.yaml',
        'https://api.example.com/**'
      )
    ).toBe(true);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/v1/spec.yaml',
        'HTTPS://api.example.com/**'
      )
    ).toBe(true);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com.evil.com/v1/spec.yaml',
        'https://api.example.com/**'
      )
    ).toBe(false);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/v1/spec.yaml',
        'api.example.com/v1/*.{yaml,yml}'
      )
    ).toBe(true);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/v1/nested/spec.yaml',
        'https://api.example.com/{v1/**,v2/*}'
      )
    ).toBe(true);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/v2/nested/spec.yaml',
        'https://api.example.com/{v1/**,v2/*}'
      )
    ).toBe(false);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/version-spec.yaml',
        'https://api.example.com/version-**/spec.yaml'
      )
    ).toBe(false);
    expect(
      matchHttpHeaderUrl(
        'https://api.example.com/v1/sub/spec.yaml',
        'https://api.example.com/v1/*'
      )
    ).toBe(false);

    expect(
      resolveHttpHeadersForUrl(
        'https://api.example.com/v1/spec.yaml',
        [
          {
            matches: 'https://api.example.com/**',
            name: 'Authorization',
            value: 'Bearer root-token',
          },
          {
            matches: 'https://api.example.com/**',
            name: 'authorization',
            envVariable: 'API_KEY',
          },
          {
            matches: 'https://api.example.com/**',
            name: 'X-Static',
            value: 'abc',
          },
          {
            matches: 'https://other.example.com/**',
            name: 'X-Other',
            value: 'nope',
          },
        ],
        { API_KEY: 'Bearer api-override' }
      )
    ).toEqual({
      authorization: 'Bearer api-override',
      'X-Static': 'abc',
    });
  });
});
