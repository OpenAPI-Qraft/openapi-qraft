import '@qraft/test-utils/vitestFsMock';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFileHeader } from '@qraft/cli-utils';
import { describe, expect, it, test } from 'vitest';
import { asyncapiTypesFileNameOptionParser } from './plugin.js';

const SNAPSHOTS_DIR = fileURLToPath(
  new URL('./__snapshots__/', import.meta.url)
);

/**
 * Resolves a fixture path relative to `src/__snapshots__/`.
 *
 * @returns The absolute path to the fixture file.
 */
function fixturePath(relativePath: string): string {
  return path.join(SNAPSHOTS_DIR, relativePath);
}

describe('asyncapi-typescript types generation', () => {
  const asyncAPIDocumentFixturePath = createRequire(process.cwd()).resolve(
    '@openapi-qraft/test-fixtures/asyncapi.json'
  );

  test('no extra options', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/no-extra-options.ts.snapshot.ts'
    );
  });

  test('with --asyncapi-types-file-name', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--asyncapi-types-file-name',
      'asyncapi.ts',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/asyncapi.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-asyncapi-types-file-name.ts.snapshot.ts'
    );
  });

  test('with --enum', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--enum',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot('./__snapshots__/cli/with-enum.ts.snapshot.ts');
  });

  test('with --enum-values', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--enum-values',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-enum-values.ts.snapshot.ts'
    );
  });

  test('with --immutable', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--immutable',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot('./__snapshots__/cli/with-immutable.ts.snapshot.ts');
  });

  test('with --ref-metadata=false omits $refs on operations and channels', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--ref-metadata=false',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-ref-metadata-false.ts.snapshot.ts'
    );
  });

  test('with --ref-metadata false (space-separated) omits $refs', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--ref-metadata',
      'false',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-ref-metadata-false.ts.snapshot.ts'
    );
  });

  test('with bare --ref-metadata and --ref-metadata=true emits $refs', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');

    for (const extraArgs of [['--ref-metadata'], ['--ref-metadata=true']]) {
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@qraft/cli'),
      });
      plugin.setupCommand(command);

      await command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        asyncAPIDocumentFixturePath,
        '-o',
        '/mock-fs',
        ...extraArgs,
      ]);

      await expect(
        fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
      ).toMatchFileSnapshot(
        './__snapshots__/cli/no-extra-options.ts.snapshot.ts'
      );
    }
  });

  test('with --default-non-nullable false and --default-non-nullable=false makes defaulted properties optional', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const schemaPath = fixturePath('default-non-nullable/asyncapi.yaml');

    const runWithArgs = async (extraArgs: string[]) => {
      const command = new QraftCommand(undefined, {
        defaultFileHeader: createFileHeader('@qraft/cli'),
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

    for (const extraArgs of [
      [],
      ['--default-non-nullable'],
      ['--default-non-nullable=true'],
    ]) {
      await expect(await runWithArgs(extraArgs)).toMatchFileSnapshot(
        './__snapshots__/default-non-nullable/true.ts.snapshot.ts'
      );
    }

    for (const extraArgs of [
      ['--default-non-nullable', 'false'],
      ['--default-non-nullable=false'],
    ]) {
      await expect(await runWithArgs(extraArgs)).toMatchFileSnapshot(
        './__snapshots__/default-non-nullable/false.ts.snapshot.ts'
      );
    }
  });

  test('with --export-type', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--export-type',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-export-type.ts.snapshot.ts'
    );
  });

  test('with --alphabetize', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--alphabetize',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-alphabetize.ts.snapshot.ts'
    );
  });

  test('with --exclude-deprecated', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const schemaPath = fixturePath(
      'exclude-deprecated-full-alignment/asyncapi.yaml'
    );

    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      schemaPath,
      '-o',
      '/mock-fs/out-exclude-deprecated',
      '--exclude-deprecated',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/out-exclude-deprecated/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/exclude-deprecated-full-alignment/cli.ts.snapshot.ts'
    );
  });

  test('with --additional-properties', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--additional-properties',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-additional-properties.ts.snapshot.ts'
    );
  });

  test('with --empty-objects-unknown', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const schemaPath = fixturePath(
      'schema-object-empty-objects-unknown/asyncapi.yaml'
    );

    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      schemaPath,
      '-o',
      '/mock-fs/out-empty-objects-unknown',
      '--empty-objects-unknown',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/out-empty-objects-unknown/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/schema-object-empty-objects-unknown/cli.ts.snapshot.ts'
    );
  });

  test('with --properties-required-by-default', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      asyncAPIDocumentFixturePath,
      '-o',
      '/mock-fs',
      '--properties-required-by-default',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/schema.ts', 'utf-8')
    ).toMatchFileSnapshot(
      './__snapshots__/cli/with-properties-required-by-default.ts.snapshot.ts'
    );
  });

  test('with --dedupe-enums and --enum', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const schemaPath = fixturePath('dedupe-enums/asyncapi.yaml');

    const command = new QraftCommand(undefined, {
      defaultFileHeader: createFileHeader('@qraft/cli'),
    });
    plugin.setupCommand(command);

    await command.parseAsync([
      'dummy-node',
      'dummy-qraft-bin',
      schemaPath,
      '-o',
      '/mock-fs/out-dedupe-enums',
      '--enum',
      '--dedupe-enums',
    ]);

    await expect(
      fs.readFileSync('/mock-fs/out-dedupe-enums/schema.ts', 'utf-8')
    ).toMatchFileSnapshot('./__snapshots__/dedupe-enums/schema.ts.snapshot.ts');
  });
});

describe('--default-non-nullable validation', () => {
  it('rejects invalid CLI values via QraftCommand', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand();
    plugin.setupCommand(command);

    await expect(
      command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        './asyncapi.json',
        '-o',
        '/mock-fs',
        '--default-non-nullable=invalid',
      ])
    ).rejects.toMatchObject({
      code: 'commander.invalidArgument',
    });
  });
});

describe('--ref-metadata validation', () => {
  it('rejects invalid CLI values via QraftCommand', async () => {
    const { QraftCommand } = await import('@qraft/asyncapi-plugin');
    const { plugin } = await import('./plugin.js');
    const command = new QraftCommand();
    plugin.setupCommand(command);

    await expect(
      command.parseAsync([
        'dummy-node',
        'dummy-qraft-bin',
        './asyncapi.json',
        '-o',
        '/mock-fs',
        '--ref-metadata=invalid',
      ])
    ).rejects.toMatchObject({
      code: 'commander.invalidArgument',
    });
  });
});

describe('asyncapiTypesFileNameOptionParser', () => {
  it('should return the input value if valid', () => {
    expect(asyncapiTypesFileNameOptionParser('asyncapi.ts')).toBe(
      'asyncapi.ts'
    );
    expect(asyncapiTypesFileNameOptionParser('asyncapi.d.ts')).toBe(
      'asyncapi.d.ts'
    );
  });

  it('should throw an error if the input value is invalid', () => {
    expect(() => asyncapiTypesFileNameOptionParser('asyncapi.js')).toThrowError(
      'AsyncAPI Schema types file name must end with ".ts" or ".d.ts"'
    );
  });

  it('should throw an error if the input value includes path', () => {
    expect(() =>
      asyncapiTypesFileNameOptionParser('path/asyncapi.ts')
    ).toThrowError('AsyncAPI Schema types file name must not include path');

    expect(() =>
      asyncapiTypesFileNameOptionParser('path\\asyncapi.ts')
    ).toThrowError('AsyncAPI Schema types file name must not include path');
  });

  it('should throw an error if the input value starts with "."', () => {
    expect(() =>
      asyncapiTypesFileNameOptionParser('.asyncapi.ts')
    ).toThrowError('AsyncAPI Schema types file name must not start with "."');
  });

  it('should throw an error if the input value contains null bytes', () => {
    expect(() =>
      asyncapiTypesFileNameOptionParser('asyncapi\0.ts')
    ).toThrowError(
      'AsyncAPI Schema types file name must not contain null bytes'
    );
  });
});

describe('AsyncAPI error classification', () => {
  it('throws QraftCliError for invalid schema objects in transformSchemaObject', async () => {
    const { QraftCliError } = await import('@qraft/plugin');
    const { default: transformSchemaObject } =
      await import('./transform/schema-object.js');

    const ctx = {
      additionalProperties: false,
      alphabetize: false,
      defaultNonNullable: false,
      emptyObjectsUnknown: false,
      enum: false,
      enumValues: false,
      dedupeEnums: false,
      excludeDeprecated: false,
      exportType: false,
      immutable: false,
      injectFooter: [],
      propertiesRequiredByDefault: false,
      refMetadata: true,
      silent: true,
      transform: undefined,
      postTransform: undefined,
      schema: {},
      resolve: () => undefined,
    };

    expect(() =>
      transformSchemaObject('invalid-schema' as never, {
        path: '#/components/schemas/Bad',
        ctx,
      })
    ).toThrow(QraftCliError);

    expect(() =>
      transformSchemaObject(
        {
          type: 'object',
          properties: {
            badProp: 'not-a-schema' as never,
          },
        },
        {
          path: '#/components/schemas/BadProps',
          ctx,
        }
      )
    ).toThrow(QraftCliError);
  });

  it('throws QraftCliError when AsyncAPI document cannot be read or parsed', async () => {
    const { QraftCliError } = await import('@qraft/plugin');
    const { readSchema } =
      await import('@qraft/asyncapi-plugin/lib/readSchema');

    await expect(readSchema('')).rejects.toBeInstanceOf(QraftCliError);
    await expect(
      readSchema('/nonexistent/asyncapi-missing.yaml')
    ).rejects.toBeInstanceOf(QraftCliError);
  });
});
