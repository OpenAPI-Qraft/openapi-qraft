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
  getMergedRedoclyConfig,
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

describe('getMergedRedoclyConfig', () => {
  it('merges root and per-API resolve.http.headers without mutating the source config', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-merged-'));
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
          '    root: https://specs.example.com/events.yaml',
          '    resolve:',
          '      http:',
          '        headers:',
          '          - matches: https://specs.example.com/**',
          '            name: X-Token',
          '            value: api-token',
          '          - matches: https://specs.example.com/**',
          '            name: X-Api-Key',
          '            envVariable: EVENTS_KEY',
          '  other:',
          '    root: https://specs.example.com/other.yaml',
        ].join('\n'),
        'utf-8'
      );

      const loaded = await loadRedoclyConfig(
        configPath,
        pathToFileURL(`${tempDir}${path.sep}`)
      );
      const customFetch = async () => new Response('ok');
      loaded.resolve.http.customFetch = customFetch;

      const mergedEvents = getMergedRedoclyConfig(loaded, 'events');
      const mergedOther = getMergedRedoclyConfig(loaded, 'other');

      const expectedEventsHeaders = [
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
          name: 'X-Api-Key',
          envVariable: 'EVENTS_KEY',
        },
      ];

      expect(mergedEvents.resolve.http.headers).toEqual(expectedEventsHeaders);
      expect(mergedEvents.rawConfig.resolve?.http?.headers).toEqual(
        expectedEventsHeaders
      );
      expect(mergedEvents.resolve.http.customFetch).toBe(customFetch);

      // Source config remains untouched, so sibling APIs do not inherit events headers.
      expect(mergedOther.resolve.http.headers).toEqual([
        {
          matches: 'https://specs.example.com/**',
          name: 'X-Token',
          value: 'root-token',
        },
      ]);
      expect(mergedOther.resolve.http.customFetch).toBe(customFetch);
      expect(loaded.resolve.http.headers).toEqual([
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

  it('returns the original config when apiName is omitted', async () => {
    const config = await createConfig({
      resolve: {
        http: {
          headers: [
            {
              matches: 'https://api.example.com/**',
              name: 'X-Key',
              value: 'root',
            },
          ],
        },
      },
    });

    expect(getMergedRedoclyConfig(config)).toBe(config);
  });

  it('clones headers for APIs without per-API overrides and filters malformed header entries', async () => {
    const config = await createConfig({
      resolve: {
        http: {
          headers: [
            {
              matches: 'https://api.example.com/**',
              name: 'X-Root',
              value: 'root-value',
            },
          ],
        },
      },
      apis: {
        plain: {
          root: 'https://api.example.com/plain.yaml',
        },
        malformed: {
          root: 'https://api.example.com/malformed.yaml',
          resolve: {
            http: {
              headers: [
                null,
                { matches: 'https://api.example.com/**', name: 'MissingValue' },
                {
                  matches: 'https://api.example.com/**',
                  name: 'X-Valid',
                  value: 'ok',
                },
              ],
            },
          },
        } as never,
      },
    });

    const mergedPlain = getMergedRedoclyConfig(config, 'plain');
    expect(mergedPlain.resolve.http.headers).not.toBe(
      config.resolve.http.headers
    );
    expect(mergedPlain.rawConfig.resolve?.http?.headers).not.toBe(
      mergedPlain.resolve.http.headers
    );
    mergedPlain.resolve.http.headers.push({
      matches: 'https://mutated.example.com/**',
      name: 'X-Mutated',
      value: 'mutated',
    });
    expect(config.resolve.http.headers).toHaveLength(1);
    expect(mergedPlain.rawConfig.resolve?.http?.headers).toHaveLength(1);

    const mergedMalformed = getMergedRedoclyConfig(config, 'malformed');
    expect(mergedMalformed.resolve.http.headers).toEqual([
      {
        matches: 'https://api.example.com/**',
        name: 'X-Root',
        value: 'root-value',
      },
      {
        matches: 'https://api.example.com/**',
        name: 'X-Valid',
        value: 'ok',
      },
    ]);

    const mergedUnknown = getMergedRedoclyConfig(config, 'unknownApi');
    expect(mergedUnknown.resolve.http.headers).toEqual([
      {
        matches: 'https://api.example.com/**',
        name: 'X-Root',
        value: 'root-value',
      },
    ]);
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
