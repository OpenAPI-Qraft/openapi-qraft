import type { AsyncAPIQraftCommandActionOptions } from './QraftCommand.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QraftCommand } from './QraftCommand.js';

describe('AsyncAPI QraftCommand', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('discovers redocly.yaml in cwd when --redocly is passed without a path (redocly: true)', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-cmd-'));
    try {
      fs.writeFileSync(
        path.join(tempDir, 'asyncapi.yaml'),
        [
          'asyncapi: 3.0.0',
          'info:',
          '  title: Discovered API',
          '  version: 1.0.0',
        ].join('\n'),
        'utf-8'
      );
      fs.writeFileSync(
        path.join(tempDir, 'redocly.yaml'),
        [
          'apis:',
          '  events:',
          '    root: ./asyncapi.yaml',
          '    x-asyncapi-qraft:',
          '      output-dir: ./out',
        ].join('\n'),
        'utf-8'
      );

      vi.spyOn(process, 'cwd').mockReturnValue(tempDir);

      let capturedOptions: AsyncAPIQraftCommandActionOptions | undefined;
      const command = new QraftCommand();
      command.action('capture', async (options) => {
        capturedOptions = options;
        return [];
      });

      await command.parseAsync([
        'dummy-node',
        'dummy-bin',
        'events',
        '--redocly',
        '-o',
        path.join(tempDir, 'out'),
      ]);

      expect(capturedOptions).toBeDefined();
      expect(capturedOptions?.schema).toEqual({
        asyncapi: '3.0.0',
        info: { title: 'Discovered API', version: '1.0.0' },
      });
      expect('document' in (capturedOptions ?? {})).toBe(false);
      expect('rawSchema' in (capturedOptions ?? {})).toBe(false);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('forwards Redocly resolve.http.headers when fetching remote AsyncAPI documents', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-cmd-http-'));
    const capturedHeaders: Array<Record<string, string> | undefined> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
        capturedHeaders.push(
          init?.headers as Record<string, string> | undefined
        );
        return new Response(
          JSON.stringify({
            asyncapi: '3.0.0',
            info: { title: 'Remote Redocly API', version: '1.0.0' },
          }),
          { status: 200 }
        );
      })
    );

    try {
      const configPath = path.join(tempDir, 'redocly.yaml');
      fs.writeFileSync(
        configPath,
        [
          'resolve:',
          '  http:',
          '    headers:',
          '      - matches: https://specs.example.com/**',
          '        name: X-Api-Key',
          '        value: redocly-secret',
          'apis:',
          '  remoteEvents:',
          '    root: https://specs.example.com/events/asyncapi.json',
          '    resolve:',
          '      http:',
          '        headers:',
          '          - matches: https://specs.example.com/**',
          '            name: X-Api-Key',
          '            value: api-override-secret',
          '          - matches: https://specs.example.com/**',
          '            name: X-Api-Scope',
          '            value: events',
          '    x-asyncapi-qraft:',
          '      output-dir: ./out',
        ].join('\n'),
        'utf-8'
      );

      vi.spyOn(process, 'cwd').mockReturnValue(tempDir);

      let capturedSchema: Record<string, unknown> | undefined;
      const command = new QraftCommand();
      command.action('capture', async ({ schema }) => {
        capturedSchema = schema;
        return [];
      });

      await command.parseAsync([
        'dummy-node',
        'dummy-bin',
        'remoteEvents',
        '--redocly',
        configPath,
        '-o',
        path.join(tempDir, 'out'),
      ]);

      expect(capturedSchema).toEqual({
        asyncapi: '3.0.0',
        info: { title: 'Remote Redocly API', version: '1.0.0' },
      });
      expect(capturedHeaders).toEqual([
        { 'X-Api-Key': 'api-override-secret', 'X-Api-Scope': 'events' },
      ]);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('throws a clear error message when the requested API is missing from Redocly config', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-cmd-err-'));
    try {
      const configPath = path.join(tempDir, 'redocly.yaml');
      fs.writeFileSync(
        configPath,
        [
          'apis:',
          '  events:',
          '    root: ./asyncapi.yaml',
          '    x-asyncapi-qraft:',
          '      output-dir: ./out',
        ].join('\n'),
        'utf-8'
      );

      vi.spyOn(process, 'cwd').mockReturnValue(tempDir);

      const command = new QraftCommand();
      command.action('capture', async () => []);

      await expect(
        command.parseAsync([
          'dummy-node',
          'dummy-bin',
          'unknownApi',
          '--redocly',
          configPath,
          '-o',
          path.join(tempDir, 'out'),
        ])
      ).rejects.toMatchObject({
        code: 'ERR_MISSING_API',
        message:
          'API "unknownApi" was not found in the Redocly configuration. Please specify the correct API.',
      });
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
