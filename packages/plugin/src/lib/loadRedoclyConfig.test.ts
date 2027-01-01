import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createConfig } from '@redocly/openapi-core';
import { describe, expect, it } from 'vitest';
import {
  ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
  getRedocAPIsToQraft,
} from './getRedocAPIsToQraft.js';
import {
  getRedoclyResolveHttpHeaders,
  loadRedoclyConfig,
} from './loadRedoclyConfig.js';

describe('getRedoclyResolveHttpHeaders', () => {
  it('extracts static and envVariable resolve.http.headers from Redocly config', async () => {
    const config = await createConfig({
      resolve: {
        http: {
          headers: [
            {
              matches: 'https://api.example.com/**',
              name: 'X-Api-Key',
              value: 'static-secret',
            },
            {
              matches: 'https://auth.example.com/*',
              name: 'Authorization',
              envVariable: 'ASYNCAPI_AUTH_TOKEN',
            },
          ],
        },
      },
      apis: {
        events: {
          root: 'https://api.example.com/asyncapi.yaml',
        },
      },
    });

    expect(getRedoclyResolveHttpHeaders(config, 'events')).toEqual([
      {
        matches: 'https://api.example.com/**',
        name: 'X-Api-Key',
        value: 'static-secret',
      },
      {
        matches: 'https://auth.example.com/*',
        name: 'Authorization',
        envVariable: 'ASYNCAPI_AUTH_TOKEN',
      },
    ]);
  });

  it('returns an empty array when resolve.http.headers is not configured', async () => {
    const config = await createConfig({});

    expect(getRedoclyResolveHttpHeaders(config)).toEqual([]);
  });

  it('loads redocly.yaml from cwd when configPath is true and merges root and API-level resolve.http.headers', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-redocly-'));
    try {
      const configPath = path.join(tempDir, 'redocly.yaml');
      fs.writeFileSync(
        configPath,
        [
          'resolve:',
          '  http:',
          '    headers:',
          '      - matches: https://specs.example.com/**',
          '        name: X-Token',
          '        value: root-token',
          'apis:',
          '  events:',
          '    root: https://specs.example.com/asyncapi.yaml',
          '    resolve:',
          '      http:',
          '        headers:',
          '          - matches: https://specs.example.com/**',
          '            name: X-Token',
          '            value: api-token',
          '          - matches: https://specs.example.com/**',
          '            name: X-Api-Only',
          '            envVariable: EVENTS_API_KEY',
          '  other:',
          '    root: https://specs.example.com/other.yaml',
        ].join('\n'),
        'utf-8'
      );

      const loaded = await loadRedoclyConfig(
        true,
        pathToFileURL(`${tempDir}${path.sep}`)
      );

      expect(getRedoclyResolveHttpHeaders(loaded, 'events')).toEqual([
        {
          matches: 'https://specs.example.com/**',
          name: 'X-Token',
          value: 'root-token',
        },
        {
          matches: 'https://specs.example.com/**',
          name: 'X-Token',
          value: 'api-token',
        },
        {
          matches: 'https://specs.example.com/**',
          name: 'X-Api-Only',
          envVariable: 'EVENTS_API_KEY',
        },
      ]);

      expect(getRedoclyResolveHttpHeaders(loaded, 'other')).toEqual([
        {
          matches: 'https://specs.example.com/**',
          name: 'X-Token',
          value: 'root-token',
        },
      ]);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe('getRedocAPIsToQraft docs URL', () => {
  it('uses lowercase /docs/codegen/cli/redocly-config URL in error messages', async () => {
    const config = await createConfig({
      apis: {
        missingKey: {
          root: './asyncapi.yaml',
        },
        invalidKey: {
          root: './asyncapi.yaml',
          [ASYNCAPI_QRAFT_REDOC_CONFIG_KEY]: 'not-an-object',
        } as never,
        missingOutput: {
          root: './asyncapi.yaml',
          [ASYNCAPI_QRAFT_REDOC_CONFIG_KEY]: {},
        } as never,
      },
    });
    config.configFile = path.join(process.cwd(), 'redocly.yaml');
    const cwd = pathToFileURL(`${process.cwd()}${path.sep}`);

    expect(() =>
      getRedocAPIsToQraft(
        config,
        cwd,
        ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
        'missingKey'
      )
    ).toThrow(
      'https://openapi-qraft.github.io/openapi-qraft/docs/codegen/cli/redocly-config'
    );

    expect(() =>
      getRedocAPIsToQraft(
        config,
        cwd,
        ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
        'invalidKey'
      )
    ).toThrow(
      'https://openapi-qraft.github.io/openapi-qraft/docs/codegen/cli/redocly-config'
    );

    expect(() =>
      getRedocAPIsToQraft(
        config,
        cwd,
        ASYNCAPI_QRAFT_REDOC_CONFIG_KEY,
        'missingOutput'
      )
    ).toThrow(
      'https://openapi-qraft.github.io/openapi-qraft/docs/codegen/cli/redocly-config'
    );
  });
});
