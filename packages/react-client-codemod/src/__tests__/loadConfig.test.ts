import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  loadCodemodConfig,
  parseClientModuleOption,
  parseQueryClientImportOption,
  parseRedoclyConfig,
} from '../config/loadConfig.js';
import { ALL_TRANSFORM_GROUPS } from '../config/types.js';
import { createTempDir } from './testUtils.js';

describe('config/loadConfig', () => {
  it('returns documented defaults when called with empty options', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const config = loadCodemodConfig({}, { cwd });

    expect(config.cwd).toBe(cwd);
    expect(config.dry).toBe(false);
    expect(Array.from(config.transforms)).toEqual([...ALL_TRANSFORM_GROUPS]);
    expect(config.clientNames).toEqual(['api', 'qraft']);
    expect(config.clientFactories).toEqual([{ name: 'createAPIClient' }]);
    expect(config.contextClients).toEqual([]);
    expect(config.clientModules).toEqual([]);
    expect(config.contextComment).toBeUndefined();
    expect(config.contextQueryClient).toBe('provider');
    expect(config.queryClient).toEqual({
      inReact: 'hook',
      passToHooks: false,
      importName: 'queryClient',
      isDefault: false,
    });
    expect(config.unscopedFilterMode).toBe('schema');
    expect(config.shim).toEqual({
      filePath: path.resolve(cwd, './src/qraft-migration-shims.ts'),
    });
    expect(config.markUnmigratedTodo).toBe(false);
    expect(config.explicitImportExtensions).toBe('');
    expect(config.redocly).toBeUndefined();
  });

  it('parses global and per-API x-openapi-qraft sections in redocly.yaml', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const redoclyPath = path.join(cwd, 'redocly.yaml');
    fs.writeFileSync(
      redoclyPath,
      [
        'x-openapi-qraft:',
        '  explicit-import-extensions: .ts',
        '  create-api-client-fn:',
        '    createGlobalClient:',
        '      context: GlobalClientContext',
        'apis:',
        '  pets:',
        '    root: ./pets.json',
        '    x-openapi-qraft:',
        '      o: ./src/api/pets',
        '      explicit-import-extensions: true',
        '      create-api-client-fn:',
        '        createPetClient:',
        '          context: PetClientContext',
        '        createNodePetClient: true',
        '        createDisabled: false',
        '  store:',
        '    root: ./store.json',
        '    x-openapi-qraft:',
        '      output-dir: ./src/api/store',
        '      create-api-client-fn: "createStoreClient context:StoreContext"',
        '  asyncApi:',
        '    root: ./ws.yaml',
        '    x-asyncapi-qraft:',
        '      output-dir: ./src/ws',
      ].join('\n'),
      'utf-8'
    );

    const config = loadCodemodConfig({ redocly: true }, { cwd });
    expect(config.explicitImportExtensions).toBe('.js');
    expect(config.shim.filePath).toBe(
      path.resolve(cwd, 'src/api/pets/qraft-migration-shims.ts')
    );
    expect(config.redocly?.outputDirs).toEqual([
      path.resolve(cwd, 'src/api/pets'),
      path.resolve(cwd, 'src/api/store'),
    ]);
    expect(config.clientFactories).toEqual([
      {
        name: 'createPetClient',
        contextName: 'PetClientContext',
        outputDir: path.resolve(cwd, 'src/api/pets'),
      },
      {
        name: 'createNodePetClient',
        outputDir: path.resolve(cwd, 'src/api/pets'),
      },
      {
        name: 'createStoreClient',
        contextName: 'StoreContext',
        outputDir: path.resolve(cwd, 'src/api/store'),
      },
      { name: 'createAPIClient' },
    ]);
  });

  it('parses the repository packages/react-client/redocly.yaml fixture config', () => {
    const repoRedocly = fileURLToPath(
      new URL('../../../react-client/redocly.yaml', import.meta.url)
    );
    const metadata = parseRedoclyConfig(repoRedocly);

    expect(metadata.explicitImportExtensions).toBe('.js');
    expect(metadata.outputDirs.length).toBe(3);
    expect(metadata.clientFactories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'createInternalReactAPIClient',
          contextName: 'InternalReactAPIClientContext',
        }),
        expect.objectContaining({
          name: 'createBrandedReactAPIClient',
          contextName: 'BrandedReactAPIClientContext',
        }),
      ])
    );
  });

  it('parses array-form create-api-client-fn and global-only redocly.yaml', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const redoclyPath = path.join(cwd, 'custom-redocly.yaml');
    fs.writeFileSync(
      redoclyPath,
      [
        'x-openapi-qraft:',
        '  output-dir: ./generated/api',
        '  explicit-import-extensions: false',
        '  create-api-client-fn:',
        '    - createCustomClient',
        '    - context:CustomContext',
      ].join('\n'),
      'utf-8'
    );

    const metadata = parseRedoclyConfig(redoclyPath);
    expect(metadata.outputDirs).toEqual([path.resolve(cwd, 'generated/api')]);
    expect(metadata.explicitImportExtensions).toBe('');
    expect(metadata.clientFactories).toEqual([
      {
        name: 'createCustomClient',
        contextName: 'CustomContext',
        outputDir: path.resolve(cwd, 'generated/api'),
      },
    ]);
  });

  it('auto-discovers .redocly.yaml / redocly.yaml with --redocly: true and disables JSON redocly with --redocly: false', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    fs.writeFileSync(
      path.join(cwd, '.redocly.yaml'),
      [
        'apis:',
        '  pets:',
        '    root: ./pets.json',
        '    x-openapi-qraft:',
        '      output-dir: ./src/gen-dot',
        "      explicit-import-extensions: '.js'",
      ].join('\n'),
      'utf-8'
    );

    const dotRedoclyConfig = loadCodemodConfig({ redocly: true }, { cwd });
    expect(dotRedoclyConfig.redocly?.configPath).toBe(
      path.resolve(cwd, '.redocly.yaml')
    );
    expect(dotRedoclyConfig.explicitImportExtensions).toBe('.js');
    expect(dotRedoclyConfig.shim.filePath).toBe(
      path.resolve(cwd, 'src/gen-dot/qraft-migration-shims.ts')
    );

    // redocly.yaml takes precedence over .redocly.yaml in DEFAULT_REDOCLY_FILENAMES order
    fs.writeFileSync(
      path.join(cwd, 'redocly.yaml'),
      [
        'apis:',
        '  pets:',
        '    root: ./pets.json',
        '    x-openapi-qraft:',
        '      output-dir: ./src/gen-main',
        "      explicit-import-extensions: '.ts'",
      ].join('\n'),
      'utf-8'
    );
    const mainRedoclyConfig = loadCodemodConfig({ redocly: true }, { cwd });
    expect(mainRedoclyConfig.redocly?.configPath).toBe(
      path.resolve(cwd, 'redocly.yaml')
    );
    expect(mainRedoclyConfig.explicitImportExtensions).toBe('.ts');

    const jsonPath = path.join(cwd, 'codemod.json');
    fs.writeFileSync(
      jsonPath,
      JSON.stringify({ redocly: './redocly.yaml' }),
      'utf-8'
    );

    for (const disabledFlag of [false, 'false'] as const) {
      const disabledConfig = loadCodemodConfig(
        { config: './codemod.json', redocly: disabledFlag },
        { cwd }
      );
      expect(disabledConfig.redocly).toBeUndefined();
      expect(disabledConfig.explicitImportExtensions).toBe('');
      expect(disabledConfig.shim.filePath).toBe(
        path.resolve(cwd, './src/qraft-migration-shims.ts')
      );
    }
  });

  it('merges configuration with precedence CLI > --config JSON > --redocly > defaults', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configDir = path.join(cwd, 'config');
    fs.mkdirSync(configDir, { recursive: true });

    fs.writeFileSync(
      path.join(cwd, 'redocly.yaml'),
      [
        'apis:',
        '  main:',
        '    root: ./openapi.json',
        '    x-openapi-qraft:',
        '      output-dir: ./src/generated',
        '      explicit-import-extensions: .ts',
        '      create-api-client-fn:',
        '        createAPIClient:',
        '          context: APIClientContext',
      ].join('\n'),
      'utf-8'
    );

    const jsonConfigPath = path.join(configDir, 'qraft-codemod.json');
    fs.writeFileSync(
      jsonConfigPath,
      JSON.stringify({
        redocly: '../redocly.yaml',
        transforms: ['hooks', 'fetch'],
        clientFactories: [
          {
            name: 'createAPIClient',
            contextName: 'OverriddenContext',
            importFrom: '@/api',
          },
        ],
        contextClients: [
          {
            clientName: 'ctxApi',
            factoryName: 'createAPIClient',
            contextName: 'OverriddenContext',
            importFrom: '@/api',
          },
        ],
        clientModules: [
          {
            filePath: '../src/api/client.ts',
            importSpecifiers: ['@/api/client'],
            exportKind: 'default',
          },
        ],
        contextComment: 'JSON context comment',
        contextQueryClient: 'apiOptions',
        queryClient: {
          inReact: 'import',
          passToHooks: false,
          importFrom: '@/lib/queryClient',
          importName: 'jsonQueryClient',
          isDefault: false,
          comment: 'JSON QC comment',
        },
        unscopedFilterMode: 'queryFilter-todo',
        shim: {
          filePath: '../src/shims/custom.ts',
          importFrom: '@/shims/custom',
          fileHeader: '/* eslint-disable */',
        },
        markUnmigratedTodo: false,
      }),
      'utf-8'
    );

    // First verify JSON > redocly > defaults (and suppressed default clientNames with clientModules)
    const fromJson = loadCodemodConfig(
      { config: './config/qraft-codemod.json' },
      { cwd }
    );

    expect(Array.from(fromJson.transforms)).toEqual(['hooks', 'fetch']);
    expect(fromJson.clientNames).toEqual([]);
    expect(fromJson.explicitImportExtensions).toBe('.ts');
    expect(fromJson.clientFactories).toEqual([
      {
        name: 'createAPIClient',
        contextName: 'OverriddenContext',
        importFrom: '@/api',
        outputDir: path.resolve(cwd, 'src/generated'),
      },
    ]);
    expect(fromJson.clientModules).toEqual([
      {
        filePath: path.resolve(cwd, 'src/api/client.ts'),
        importSpecifiers: ['@/api/client'],
        exportKind: 'default',
      },
    ]);
    expect(fromJson.contextComment).toBe('JSON context comment');
    expect(fromJson.contextQueryClient).toBe('apiOptions');
    expect(fromJson.queryClient).toEqual({
      inReact: 'import',
      passToHooks: false,
      importFrom: '@/lib/queryClient',
      importName: 'jsonQueryClient',
      isDefault: false,
      comment: 'JSON QC comment',
    });
    expect(fromJson.unscopedFilterMode).toBe('queryFilter-todo');
    expect(fromJson.shim).toEqual({
      filePath: path.resolve(cwd, 'src/shims/custom.ts'),
      importFrom: '@/shims/custom',
      fileHeader: '/* eslint-disable */',
    });

    // Now verify CLI overrides JSON across all flags
    const fromCli = loadCodemodConfig(
      {
        config: './config/qraft-codemod.json',
        transforms: 'filters,cache',
        'client-names': 'petApi, storeApi',
        'client-modules': './src/api/pet.ts:@/api/pet#petClient',
        'context-comment': 'CLI context comment',
        'context-query-client': 'provider',
        'react-query-client': 'hook',
        'pass-query-client-to-hooks': true,
        'query-client-import': 'default:@/lib/qc:appQueryClient',
        'query-client-comment': 'CLI QC comment',
        'unscoped-filter-mode': 'schema-todo',
        'shim-path': './src/cli-shims.ts',
        'shim-import': '@/cli-shims',
        'shim-file-header':
          '// biome-ignore-all lint: temporary migration shims',
        'mark-unmigrated-todo': 'true',
        dry: true,
      },
      { cwd }
    );

    expect(fromCli.dry).toBe(true);
    expect(Array.from(fromCli.transforms)).toEqual(['filters', 'cache']);
    expect(fromCli.clientNames).toEqual(['petApi', 'storeApi']);
    expect(fromCli.clientModules).toEqual([
      {
        filePath: path.resolve(cwd, 'src/api/pet.ts'),
        importSpecifiers: ['@/api/pet'],
        exportKind: 'named',
        exportName: 'petClient',
      },
    ]);
    expect(fromCli.contextComment).toBe('CLI context comment');
    expect(fromCli.contextQueryClient).toBe('provider');
    expect(fromCli.queryClient).toEqual({
      inReact: 'hook',
      passToHooks: true,
      importFrom: '@/lib/qc',
      importName: 'appQueryClient',
      isDefault: true,
      comment: 'CLI QC comment',
    });
    expect(fromCli.unscopedFilterMode).toBe('schema-todo');
    expect(fromCli.shim).toEqual({
      filePath: path.resolve(cwd, 'src/cli-shims.ts'),
      importFrom: '@/cli-shims',
      fileHeader: '// biome-ignore-all lint: temporary migration shims',
    });
    expect(fromCli.markUnmigratedTodo).toBe(true);
  });

  it('preserves empty string and multi-line shim.fileHeader across JSON config and CLI flags', () => {
    const cwd = createTempDir('qraft-codemod-config-');

    const emptyJsonConfigPath = path.join(cwd, 'empty-header.json');
    fs.writeFileSync(
      emptyJsonConfigPath,
      JSON.stringify({
        shim: { fileHeader: '' },
      }),
      'utf-8'
    );
    const fromEmptyJson = loadCodemodConfig(
      { config: './empty-header.json' },
      { cwd }
    );
    expect(fromEmptyJson.shim.fileHeader).toBe('');

    const nonEmptyJsonConfigPath = path.join(cwd, 'non-empty-header.json');
    fs.writeFileSync(
      nonEmptyJsonConfigPath,
      JSON.stringify({
        shim: { fileHeader: '/* eslint-disable */\n// line 2\n' },
      }),
      'utf-8'
    );
    const fromMultiLineJson = loadCodemodConfig(
      { config: './non-empty-header.json' },
      { cwd }
    );
    expect(fromMultiLineJson.shim.fileHeader).toBe(
      '/* eslint-disable */\n// line 2\n'
    );

    const cliEmptyOverride = loadCodemodConfig(
      {
        config: './non-empty-header.json',
        'shim-file-header': '',
      },
      { cwd }
    );
    expect(cliEmptyOverride.shim.fileHeader).toBe('');

    const cliMultiLineOverride = loadCodemodConfig(
      {
        config: './non-empty-header.json',
        'shim-file-header': '/* eslint-disable */\n/* oxlint-disable */\n',
      },
      { cwd }
    );
    expect(cliMultiLineOverride.shim.fileHeader).toBe(
      '/* eslint-disable */\n/* oxlint-disable */\n'
    );
  });

  describe('parseClientModuleOption', () => {
    it('parses file paths, aliases, export selectors, and Windows drive paths', () => {
      const cwd = '/repo/app';

      expect(
        parseClientModuleOption('./src/api/client.ts#default', cwd)
      ).toEqual({
        filePath: path.resolve(cwd, './src/api/client.ts'),
        importSpecifiers: [],
        exportKind: 'default',
      });

      expect(
        parseClientModuleOption('./src/api/client.ts:@/api/client', cwd)
      ).toEqual({
        filePath: path.resolve(cwd, './src/api/client.ts'),
        importSpecifiers: ['@/api/client'],
        exportKind: 'both',
      });

      expect(
        parseClientModuleOption(
          './src/api/client.ts:@/api/client:@api#petApi',
          cwd
        )
      ).toEqual({
        filePath: path.resolve(cwd, './src/api/client.ts'),
        importSpecifiers: ['@/api/client', '@api'],
        exportKind: 'named',
        exportName: 'petApi',
      });

      expect(parseClientModuleOption('@/api/client#default', cwd)).toEqual({
        importSpecifiers: ['@/api/client'],
        exportKind: 'default',
      });

      expect(
        parseClientModuleOption('C:\\proj\\src\\client.ts:@/client#api', cwd)
      ).toEqual({
        filePath: path.resolve(cwd, 'C:\\proj\\src\\client.ts'),
        importSpecifiers: ['@/client'],
        exportKind: 'named',
        exportName: 'api',
      });

      // Subpath imports starting with `#` alongside file paths and export selectors (E10)
      expect(
        parseClientModuleOption('./src/api/client.ts:#api/client', cwd)
      ).toEqual({
        filePath: path.resolve(cwd, './src/api/client.ts'),
        importSpecifiers: ['#api/client'],
        exportKind: 'both',
      });

      expect(
        parseClientModuleOption('./src/api/client.ts:#api/client#petApi', cwd)
      ).toEqual({
        filePath: path.resolve(cwd, './src/api/client.ts'),
        importSpecifiers: ['#api/client'],
        exportKind: 'named',
        exportName: 'petApi',
      });

      expect(parseClientModuleOption('#api/client#default', cwd)).toEqual({
        importSpecifiers: ['#api/client'],
        exportKind: 'default',
      });
    });
  });

  describe('parseQueryClientImportOption', () => {
    it('parses named, default, colon, and hash formats', () => {
      expect(parseQueryClientImportOption('@/lib/queryClient')).toEqual({
        importFrom: '@/lib/queryClient',
        importName: 'queryClient',
        isDefault: false,
      });

      expect(
        parseQueryClientImportOption('@/lib/queryClient:sharedQC')
      ).toEqual({
        importFrom: '@/lib/queryClient',
        importName: 'sharedQC',
        isDefault: false,
      });

      expect(
        parseQueryClientImportOption('@/lib/queryClient#sharedQC')
      ).toEqual({
        importFrom: '@/lib/queryClient',
        importName: 'sharedQC',
        isDefault: false,
      });

      expect(parseQueryClientImportOption('default:@/lib/queryClient')).toEqual(
        {
          importFrom: '@/lib/queryClient',
          importName: 'queryClient',
          isDefault: true,
        }
      );

      expect(
        parseQueryClientImportOption('default:@/lib/queryClient:appQC')
      ).toEqual({
        importFrom: '@/lib/queryClient',
        importName: 'appQC',
        isDefault: true,
      });

      expect(parseQueryClientImportOption('@/lib/queryClient:default')).toEqual(
        {
          importFrom: '@/lib/queryClient',
          importName: 'queryClient',
          isDefault: true,
        }
      );

      expect(parseQueryClientImportOption('@/lib/queryClient#default')).toEqual(
        {
          importFrom: '@/lib/queryClient',
          importName: 'queryClient',
          isDefault: true,
        }
      );
    });
  });

  describe('validation errors', () => {
    it('throws clear errors on missing files and invalid option values', () => {
      const cwd = createTempDir('qraft-codemod-config-');

      expect(() =>
        loadCodemodConfig({ config: './missing.json' }, { cwd })
      ).toThrow(/Configuration file not found/);

      expect(() =>
        loadCodemodConfig({ redocly: './missing.yaml' }, { cwd })
      ).toThrow(/Redocly configuration file not found/);

      expect(() => loadCodemodConfig({ redocly: true }, { cwd })).toThrow(
        /--redocly was passed without a path/
      );

      expect(() =>
        loadCodemodConfig({ transforms: 'hooks,invalidGroup' }, { cwd })
      ).toThrow(/Invalid transform group/);

      expect(() =>
        loadCodemodConfig({ 'unscoped-filter-mode': 'bad-mode' }, { cwd })
      ).toThrow(/--unscoped-filter-mode/);

      expect(() =>
        loadCodemodConfig({ 'context-query-client': 'bad' }, { cwd })
      ).toThrow(/--context-query-client/);

      expect(() =>
        loadCodemodConfig({ 'react-query-client': 'bad' }, { cwd })
      ).toThrow(/--react-query-client/);

      expect(() => parseClientModuleOption('  ', cwd)).toThrow(
        /--client-modules value cannot be empty/
      );

      expect(() => parseQueryClientImportOption('  ')).toThrow(
        /--query-client-import value cannot be empty/
      );
    });

    it('includes configPath on JSON parse failure and validates user config schema (C-B1)', () => {
      const cwd = createTempDir('qraft-codemod-config-');

      const brokenPath = path.join(cwd, 'broken.json');
      fs.writeFileSync(brokenPath, '{ invalid json', 'utf-8');
      expect(() => loadCodemodConfig({ config: brokenPath }, { cwd })).toThrow(
        new RegExp(brokenPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      );

      const writeInvalidConfig = (name: string, payload: unknown) => {
        const filePath = path.join(cwd, name);
        fs.writeFileSync(filePath, JSON.stringify(payload), 'utf-8');
        return filePath;
      };

      expect(() =>
        loadCodemodConfig(
          {
            config: writeInvalidConfig('bad-clients.json', {
              clientNames: 'api',
            }),
          },
          { cwd }
        )
      ).toThrow(/clientNames.*array of strings/);

      expect(() =>
        loadCodemodConfig(
          {
            config: writeInvalidConfig('bad-transforms.json', {
              transforms: 'hooks',
            }),
          },
          { cwd }
        )
      ).toThrow(/transforms.*array/);

      expect(() =>
        loadCodemodConfig(
          {
            config: writeInvalidConfig('bad-qc.json', {
              queryClient: { isDefault: 'yes' },
            }),
          },
          { cwd }
        )
      ).toThrow(/isDefault.*boolean/);

      expect(() =>
        loadCodemodConfig(
          {
            config: writeInvalidConfig('bad-ctx.json', {
              contextClients: [{}],
            }),
          },
          { cwd }
        )
      ).toThrow(/contextClients\[0\].*clientName/);

      expect(() =>
        loadCodemodConfig(
          {
            config: writeInvalidConfig('bad-pre.json', {
              clientModules: [{ exportKind: 'invalid' }],
            }),
          },
          { cwd }
        )
      ).toThrow(/exportKind/);

      expect(() =>
        loadCodemodConfig(
          {
            config: writeInvalidConfig('bad-todo.json', {
              markUnmigratedTodo: 'true',
            }),
          },
          { cwd }
        )
      ).toThrow(/markUnmigratedTodo.*boolean/);

      for (const invalidJsonHeader of [false, 123, null]) {
        expect(() =>
          loadCodemodConfig(
            {
              config: writeInvalidConfig(
                `bad-shim-header-${String(invalidJsonHeader)}.json`,
                {
                  shim: { fileHeader: invalidJsonHeader },
                }
              ),
            },
            { cwd }
          )
        ).toThrow(/fileHeader.*string/);
      }

      const withSchemaPath = writeInvalidConfig('with-schema.json', {
        $schema: './schema.json',
        clientNames: ['myApi'],
      });
      expect(
        loadCodemodConfig({ config: withSchemaPath }, { cwd }).clientNames
      ).toEqual(['myApi']);
    });

    it('accepts numeric 1/0 for boolean CLI flags and rejects non-string CLI list/path values (C-B2)', () => {
      const cwd = createTempDir('qraft-codemod-config-');

      const numericTrue = loadCodemodConfig(
        {
          dry: 1,
          'mark-unmigrated-todo': 0,
          'pass-query-client-to-hooks': 1,
        },
        { cwd }
      );
      expect(numericTrue.dry).toBe(true);
      expect(numericTrue.markUnmigratedTodo).toBe(false);
      expect(numericTrue.queryClient.passToHooks).toBe(true);

      expect(() =>
        loadCodemodConfig({ 'client-names': 123 }, { cwd })
      ).toThrow(/--client-names.*expected a string/);

      expect(() =>
        loadCodemodConfig({ 'client-modules': true }, { cwd })
      ).toThrow(/--client-modules.*expected a string/);

      expect(() => loadCodemodConfig({ transforms: true }, { cwd })).toThrow(
        /--transforms.*expected a string/
      );

      expect(() =>
        loadCodemodConfig({ 'query-client-import': 123 }, { cwd })
      ).toThrow(/--query-client-import/);

      expect(() => loadCodemodConfig({ 'shim-path': true }, { cwd })).toThrow(
        /--shim-path/
      );

      for (const invalidCliHeader of [true, false, 123, ['a', 'b']]) {
        expect(() =>
          loadCodemodConfig({ 'shim-file-header': invalidCliHeader }, { cwd })
        ).toThrow(/--shim-file-header.*expected a string/);
      }
    });
  });
});
