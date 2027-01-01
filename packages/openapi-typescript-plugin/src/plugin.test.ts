import '@qraft/test-utils/vitestFsMock';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createFileHeader } from '@qraft/cli-utils';
import { describe, expect, it, test } from 'vitest';
import { openapiTypesFileNameOptionParser } from './plugin.js';

describe('openapi-typescript types generation', () => {
  const openAPIDocumentFixturePath = createRequire(process.cwd()).resolve(
    '@openapi-qraft/test-fixtures/openapi.json'
  );

  test('no extra options', async () => {
    const { QraftCommand } =
      await import('@openapi-qraft/plugin/lib/QraftCommand');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      openAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot('./__snapshots__/no-extra-options.ts.snapshot.ts');
  });

  test('with extra options', async () => {
    const { QraftCommand } =
      await import('@openapi-qraft/plugin/lib/QraftCommand');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      openAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--openapi-types-file-name',
      'openapi.ts',
      '--no-blob-from-binary',
      '--filter-services',
      '/files/**',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/openapi.ts', 'utf-8')
    ).toMatchFileSnapshot('./__snapshots__/with-extra-options.ts.snapshot.ts');
  });

  test('with --explicit-component-exports', async () => {
    const { QraftCommand } =
      await import('@openapi-qraft/plugin/lib/QraftCommand');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      openAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--openapi-types-file-name',
      'openapi.ts',
      '--filter-services',
      '/files',
      '--explicit-component-exports',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/openapi.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/with-explicit-component-exports.ts.snapshot.ts'
    );
  });

  test('with --explicit-component-exports and --enum', async () => {
    const { QraftCommand } =
      await import('@openapi-qraft/plugin/lib/QraftCommand');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      openAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--openapi-types-file-name',
      'openapi.ts',
      '--filter-services',
      '/files',
      '--enum',
      '--explicit-component-exports',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/openapi.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/with-explicit-component-enum-exports.ts.snapshot.ts'
    );
  });

  test('with --default-non-nullable false and --default-non-nullable=false makes defaulted properties optional', async () => {
    const { QraftCommand } =
      await import('@openapi-qraft/plugin/lib/QraftCommand');
    const { plugin } = await import('./plugin.js');

    // `@redocly/openapi-core` reads schemas via real CommonJS `node:fs`, bypassing the in-memory filesystem.
    const realFs = createRequire(import.meta.url)('node:fs') as typeof fs;
    const tempDir = realFs.mkdtempSync(
      path.join(os.tmpdir(), 'qraft-openapi-default-non-nullable-')
    );
    const schemaPath = path.join(tempDir, 'openapi.json');

    try {
      realFs.writeFileSync(
        schemaPath,
        JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'Default Non-Nullable', version: '1.0.0' },
          paths: {},
          components: {
            schemas: {
              Settings: {
                type: 'object',
                properties: {
                  mode: { type: 'string', default: 'standard' },
                },
              },
            },
          },
        }),
        'utf-8'
      );

      const runWithArgs = async (extraArgs: string[]) => {
        const command = new QraftCommand(undefined, {
          defaultFileHeader: createFileHeader('@openapi-qraft/cli'),
        });
        plugin.setupCommand(command);

        await command.parseAsync([
          'dummy-node',
          'dummy-qraft-bin',
          schemaPath,
          '-o',
          '/mock-fs/out',
          ...extraArgs,
        ]);

        return fs.readFileSync('/mock-fs/out/schema.ts', 'utf-8');
      };

      expect(await runWithArgs([])).toContain('mode: string;');
      expect(await runWithArgs(['--default-non-nullable'])).toContain(
        'mode: string;'
      );
      expect(await runWithArgs(['--default-non-nullable=true'])).toContain(
        'mode: string;'
      );
      expect(await runWithArgs(['--default-non-nullable', 'false'])).toContain(
        'mode?: string;'
      );
      expect(await runWithArgs(['--default-non-nullable=false'])).toContain(
        'mode?: string;'
      );
    } finally {
      realFs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe('--default-non-nullable validation', () => {
  it('rejects invalid CLI values via QraftCommand', async () => {
    const { QraftCommand } =
      await import('@openapi-qraft/plugin/lib/QraftCommand');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand();
    plugin.setupCommand(command);

    await expect(
      command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        './openapi.json',
        '-o',
        '/mock-fs',
        '--default-non-nullable=invalid',
      ])
    ).rejects.toMatchObject({
      code: 'commander.invalidArgument',
    });
  });
});

describe('openapiTypesFileNameOptionParser', () => {
  it('should return the input value if valid', () => {
    expect(openapiTypesFileNameOptionParser('schema.ts')).toBe('schema.ts');
    expect(openapiTypesFileNameOptionParser('schema.d.ts')).toBe('schema.d.ts');
  });

  it('should throw an error if the input value is invalid', () => {
    expect(() => openapiTypesFileNameOptionParser('schema.js')).toThrowError(
      'OpenAPI Schema types file name must end with ".ts" or ".d.ts"'
    );
  });

  it('should throw an error if the input value includes path', () => {
    expect(() =>
      openapiTypesFileNameOptionParser('path/schema.ts')
    ).toThrowError('OpenAPI Schema types file name must not include path');

    expect(() =>
      openapiTypesFileNameOptionParser('path\\schema.ts')
    ).toThrowError('OpenAPI Schema types file name must not include path');
  });

  it('should throw an error if the input value starts with "."', () => {
    expect(() => openapiTypesFileNameOptionParser('.schema.ts')).toThrowError(
      'OpenAPI Schema types file name must not start with "."'
    );
  });

  it('should throw an error if the input value contains null bytes', () => {
    expect(() => openapiTypesFileNameOptionParser('schema\0.ts')).toThrowError(
      'OpenAPI Schema types file name must not contain null bytes'
    );
  });
});
