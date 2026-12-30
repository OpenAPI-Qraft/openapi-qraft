import '@qraft/test-utils/vitestFsMock';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createFileHeader } from '@qraft/cli-utils';
import { describe, expect, it, test } from 'vitest';
import {
  asyncapiTypesFileNameOptionParser,
  parseBooleanOption,
} from './plugin.js';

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
    ).toMatchFileSnapshot('./__snapshots__/no-extra-options.ts.snapshot.ts');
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
      './__snapshots__/with-asyncapi-types-file-name.ts.snapshot.ts'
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
    ).toMatchFileSnapshot('./__snapshots__/with-enum.ts.snapshot.ts');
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
    ).toMatchFileSnapshot('./__snapshots__/with-enum-values.ts.snapshot.ts');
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
    ).toMatchFileSnapshot('./__snapshots__/with-immutable.ts.snapshot.ts');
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

    const output = fs.readFileSync('/mock-fs/schema.ts', 'utf-8');
    expect(output).not.toContain('$refs');
    expect(output).toContain('channel: channels["lightingMeasured"];');
    expect(output).toContain('servers["events-test"]');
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

    expect(fs.readFileSync('/mock-fs/schema.ts', 'utf-8')).not.toContain(
      '$refs'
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

      expect(fs.readFileSync('/mock-fs/schema.ts', 'utf-8')).toContain(
        'readonly $refs?:'
      );
    }
  });
});

describe('parseBooleanOption (--ref-metadata)', () => {
  it('parses true and false case-insensitively', () => {
    expect(parseBooleanOption('true')).toBe(true);
    expect(parseBooleanOption('TRUE')).toBe(true);
    expect(parseBooleanOption('false')).toBe(false);
    expect(parseBooleanOption('False')).toBe(false);
  });

  it('throws on invalid boolean values', () => {
    expect(() => parseBooleanOption('yes')).toThrowError(
      'Expected "true" or "false", received "yes".'
    );
  });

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
      document: {} as never,
      rawSchema: {},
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
