import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { createTerminalPresenter, runQraftCli } from '@qraft/plugin';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './bin.js';

const binPath = fileURLToPath(new URL('../bin.mjs', import.meta.url));

function createFixture(directory: string, operationIds: string[]) {
  const schemaPath = path.join(directory, 'schema.json');
  const outputDir = path.join(directory, 'out');
  const servicesDir = path.join(outputDir, 'services');
  const existingService = path.join(servicesDir, 'existing.ts');
  fs.mkdirSync(servicesDir, { recursive: true });
  fs.writeFileSync(existingService, 'export const existing = true;');
  fs.writeFileSync(
    schemaPath,
    JSON.stringify({
      openapi: '3.1.0',
      info: { title: 'Naming errors', version: '1.0.0' },
      paths: {
        '/items': Object.fromEntries(
          operationIds.map((operationId, index) => [
            index === 0 ? 'get' : 'post',
            { operationId, responses: { 200: { description: 'OK' } } },
          ])
        ),
      },
    })
  );

  const configPath = path.join(directory, 'redocly.yaml');
  fs.writeFileSync(
    configPath,
    `
x-openapi-qraft:
  plugin:
    tanstack-query-react: true
    openapi-typescript: true
apis:
  main:
    root: ./schema.json
    x-openapi-qraft:
      output-dir: ./out
      clean: true
`
  );

  return { schemaPath, outputDir, servicesDir, existingService, configPath };
}

describe.each(['direct', 'redocly'])('%s operation naming errors', (mode) => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-naming-errors-'));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it.each([
    {
      operationIds: ['getItems', 'get_items'],
      message: 'Operation name collision in service "items"',
      endpoints: ['GET /items', 'POST /items'],
    },
    {
      operationIds: ['123'],
      message: 'Empty normalized operation name in service "items"',
      endpoints: ['GET /items'],
    },
  ])(
    'prints $message once without a stack trace',
    async ({ operationIds, message, endpoints }) => {
      const {
        schemaPath,
        outputDir,
        servicesDir,
        existingService,
        configPath,
      } = createFixture(directory, operationIds);

      const args =
        mode === 'redocly'
          ? ['main', '--redocly', configPath]
          : [
              schemaPath,
              '--plugin',
              'tanstack-query-react',
              '--plugin',
              'openapi-typescript',
              '-o',
              outputDir,
              '--clean',
            ];

      const chunks: string[] = [];
      const stream = {
        isTTY: false,
        write: vi.fn((chunk: string) => {
          chunks.push(stripVTControlCharacters(chunk));
          return true;
        }),
      } as unknown as NodeJS.WriteStream;
      const presenter = createTerminalPresenter({ stream, debug: false });
      const errorSpy = vi.spyOn(presenter, 'error');
      let exitCode: number | undefined;

      await runQraftCli((context) => main(args, { from: 'user' }, context), {
        presenter,
        argv: args,
        env: {},
        onExitCode: (code) => {
          exitCode = code;
        },
      });

      const output = chunks.join('');

      expect(exitCode).toBe(1);
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(output.split(message), output).toHaveLength(2);
      for (const endpoint of endpoints) expect(output).toContain(endpoint);
      if (mode === 'redocly') {
        expect(output).toContain('"main"');
      }
      expect(output).not.toContain('CommanderError:');
      expect(output).not.toContain('The following errors occurred');
      expect(output).not.toContain('Node.js v');
      expect(output).not.toMatch(/\n\s+at /);
      expect(fs.readFileSync(existingService, 'utf8')).toBe(
        'export const existing = true;'
      );
      expect(fs.readdirSync(servicesDir)).toEqual(['existing.ts']);
    },
    15_000
  );
});

describe('bin.mjs smoke tests for operation naming errors', () => {
  let directory: string;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-naming-smoke-'));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it.each(['direct', 'redocly'] as const)(
    'exits with code 1 and clean stderr/stdout in %s mode at the Node process level',
    (mode) => {
      const {
        schemaPath,
        outputDir,
        configPath,
        servicesDir,
        existingService,
      } = createFixture(directory, ['getItems', 'get_items']);

      const args =
        mode === 'redocly'
          ? ['main', '--redocly', configPath]
          : [
              schemaPath,
              '--plugin',
              'tanstack-query-react',
              '--plugin',
              'openapi-typescript',
              '-o',
              outputDir,
              '--clean',
            ];

      const { QRAFT_DEBUG: _qraftDebug, ...cleanEnv } = process.env;
      const result = spawnSync(process.execPath, [binPath, ...args], {
        cwd: directory,
        encoding: 'utf8',
        timeout: 15_000,
        env: { ...cleanEnv, FORCE_COLOR: '0', NO_COLOR: '1' },
      });
      const output = result.stdout + result.stderr;
      const message = 'Operation name collision in service "items"';

      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(output.split(message), output).toHaveLength(2);
      if (mode === 'redocly') {
        expect(output).toContain('"main"');
      }
      expect(output).toContain('GET /items');
      expect(output).toContain('POST /items');
      expect(output).not.toContain('CommanderError:');
      expect(output).not.toContain('The following errors occurred');
      expect(output).not.toContain('Node.js v');
      expect(output).not.toMatch(/\n\s+at /);
      expect(fs.readFileSync(existingService, 'utf8')).toBe(
        'export const existing = true;'
      );
      expect(fs.readdirSync(servicesDir)).toEqual(['existing.ts']);
    },
    20_000
  );
});
