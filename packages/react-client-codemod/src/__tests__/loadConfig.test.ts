import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadCodemodConfig } from '../config/loadConfig.js';
import {
  ALL_TRANSFORM_GROUPS,
  DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
} from '../config/types.js';
import { createTempDir, writeTempConfig } from './testUtils.js';

describe('config/loadConfig', () => {
  it('fails fast when --config is omitted, empty, or invalid', () => {
    const cwd = createTempDir('qraft-codemod-config-');

    expect(() => loadCodemodConfig({}, { cwd })).toThrow(
      /--config is required/
    );
    expect(() => loadCodemodConfig({ config: '' }, { cwd })).toThrow(
      /--config is required/
    );
    expect(() => loadCodemodConfig({ config: '   ' }, { cwd })).toThrow(
      /--config is required/
    );
    expect(() => loadCodemodConfig({ config: true }, { cwd })).toThrow(
      /--config is required/
    );
    expect(() =>
      loadCodemodConfig({ config: './missing.json' }, { cwd })
    ).toThrow(/Configuration file not found/);
  });

  it('loads minimal valid config with documented defaults and ignores $schema', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configPath = writeTempConfig(
      {
        $schema:
          './node_modules/@openapi-qraft/react/dist/codemods/migrate-to-options-and-filters.schema.json',
        clients: [{ names: ['api'] }],
      },
      { dir: cwd }
    );

    const config = loadCodemodConfig(
      { config: './qraft-codemod.json' },
      { cwd }
    );

    expect(configPath).toBe(path.join(cwd, 'qraft-codemod.json'));
    expect(config.cwd).toBe(cwd);
    expect(config.configDir).toBe(cwd);
    expect(config.dry).toBe(false);
    expect(Array.from(config.transforms)).toEqual([...ALL_TRANSFORM_GROUPS]);
    expect(config.clients).toEqual([
      {
        importSpecifiers: [],
        modules: [],
        names: ['api'],
        queryClient: DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
      },
    ]);
    expect(config.unscopedFilterMode).toBe('schema');
    expect(config.shim).toEqual({
      filePath: path.resolve(cwd, './src/qraft-migration-shims.ts'),
      importExtension: '',
    });
    expect(config.markUnmigratedTodo).toBe(false);
  });

  it('resolves --cwd and resolves config-relative paths against config directory', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configDir = path.join(cwd, 'nested', 'config');
    const configPath = writeTempConfig(
      {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importFrom: '@/api/pets',
            outputDir: '../../src/api/pets',
            modules: [
              {
                filePath: '../../src/api/client.ts',
                importSpecifiers: ['@/api/client'],
              },
            ],
          },
        ],
        shim: {
          filePath: '../../src/api/qraft-migration-shims.ts',
          importExtension: '.js',
        },
      },
      { dir: configDir }
    );

    const resolvedViaCliCwd = loadCodemodConfig({
      cwd,
      config: './nested/config/qraft-codemod.json',
    });

    expect(resolvedViaCliCwd.cwd).toBe(cwd);
    expect(resolvedViaCliCwd.configDir).toBe(configDir);
    expect(resolvedViaCliCwd.clients[0].outputDir).toBe(
      path.resolve(cwd, 'src/api/pets')
    );
    expect(resolvedViaCliCwd.clients[0].modules).toEqual([
      {
        filePath: path.resolve(cwd, 'src/api/client.ts'),
        importSpecifiers: ['@/api/client'],
        export: '*',
      },
    ]);
    expect(resolvedViaCliCwd.shim).toEqual({
      filePath: path.resolve(cwd, 'src/api/qraft-migration-shims.ts'),
      importExtension: '.js',
    });

    // When shim.filePath is omitted, default resolves relative to cwd (even when config is nested)
    const defaultShimPath = writeTempConfig(
      { clients: [{ names: ['api'] }] },
      { dir: configDir, fileName: 'minimal.json' }
    );
    const resolvedDefaultShim = loadCodemodConfig({
      cwd,
      config: defaultShimPath,
    });
    expect(resolvedDefaultShim.shim.filePath).toBe(
      path.resolve(cwd, './src/qraft-migration-shims.ts')
    );
    expect(configPath).toContain('qraft-codemod.json');
  });

  it('resolves all three client.queryClient discriminated union variants and multi-client configs', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configPath = writeTempConfig(
      {
        transforms: ['hooks', 'fetch'],
        clients: [
          {
            modules: [
              {
                filePath: './src/api/client.ts',
                importSpecifiers: ['@/api/client'],
                export: 'default',
              },
            ],
            queryClient: {
              source: 'useQueryClient',
              passToHooks: true,
              importFrom: '@/lib/queryClient',
              importName: 'fallbackQC',
              isDefault: true,
              comment: '  useQueryClient comment  ',
            },
          },
          {
            names: ['storeApi'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/storeQueryClient',
              importName: 'storeQueryClient',
              isDefault: false,
              passToHooks: true,
              comment: '',
            },
          },
          {
            factory: 'createBillingClient',
            context: 'BillingContext',
            contextComment: '  TODO(qraft): check billing context  ',
            importFrom: '@/api/billing',
            queryClient: {
              source: 'context',
              importFrom: '@/lib/billingQC',
              importName: 'billingQC',
              isDefault: true,
              comment: 'billing fallback comment',
            },
          },
          {
            factory: 'createPlainClient',
            context: 'PlainContext',
            contextComment: '',
          },
        ],
        unscopedFilterMode: 'queryFilter-todo',
        shim: {
          filePath: './src/shims/custom.ts',
          importFrom: '@/shims/custom',
          importExtension: '.ts',
          fileHeader: '/* eslint-disable */\n// line 2\n',
        },
        markUnmigratedTodo: true,
      },
      { dir: cwd }
    );

    const config = loadCodemodConfig({ config: configPath }, { cwd });

    expect(Array.from(config.transforms)).toEqual(['hooks', 'fetch']);
    expect(config.unscopedFilterMode).toBe('queryFilter-todo');
    expect(config.markUnmigratedTodo).toBe(true);
    expect(config.shim).toEqual({
      filePath: path.resolve(cwd, './src/shims/custom.ts'),
      importFrom: '@/shims/custom',
      importExtension: '.ts',
      fileHeader: '/* eslint-disable */\n// line 2\n',
    });

    expect(config.clients[0]).toEqual({
      importSpecifiers: [],
      modules: [
        {
          filePath: path.resolve(cwd, './src/api/client.ts'),
          importSpecifiers: ['@/api/client'],
          export: 'default',
        },
      ],
      names: [],
      queryClient: {
        source: 'useQueryClient',
        passToHooks: true,
        importFrom: '@/lib/queryClient',
        importName: 'fallbackQC',
        isDefault: true,
        comment: 'useQueryClient comment',
      },
    });

    expect(config.clients[1]).toEqual({
      importSpecifiers: [],
      modules: [],
      names: ['storeApi'],
      queryClient: {
        source: 'import',
        importFrom: '@/lib/storeQueryClient',
        importName: 'storeQueryClient',
        isDefault: false,
        passToHooks: true,
      },
    });

    expect(config.clients[2]).toEqual({
      factory: 'createBillingClient',
      context: 'BillingContext',
      contextComment: 'TODO(qraft): check billing context',
      importFrom: '@/api/billing',
      importSpecifiers: [],
      modules: [],
      names: [],
      queryClient: {
        source: 'context',
        importFrom: '@/lib/billingQC',
        importName: 'billingQC',
        isDefault: true,
        comment: 'billing fallback comment',
      },
    });

    // Empty string contextComment is accepted and normalized to undefined
    expect(config.clients[3].contextComment).toBeUndefined();
  });

  it('preserves empty string shim.fileHeader verbatim', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configPath = writeTempConfig(
      {
        clients: [{ names: ['api'] }],
        shim: { fileHeader: '' },
      },
      { dir: cwd }
    );

    const config = loadCodemodConfig({ config: configPath }, { cwd });
    expect(config.shim.fileHeader).toBe('');
  });

  it('resolves valid clients[].importSpecifiers alongside factory', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configPath = writeTempConfig(
      {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importFrom: '@/api/pets',
            importSpecifiers: ['@/api/pets/create-api-client', '@acme/pets'],
          },
        ],
      },
      { dir: cwd }
    );

    const config = loadCodemodConfig({ config: configPath }, { cwd });
    expect(config.clients[0]).toEqual({
      factory: 'createAPIClient',
      context: 'PetsClientContext',
      importFrom: '@/api/pets',
      importSpecifiers: ['@/api/pets/create-api-client', '@acme/pets'],
      modules: [],
      names: [],
      queryClient: DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
    });
  });

  it('supports --transforms override and --dry CLI flags only', () => {
    const cwd = createTempDir('qraft-codemod-config-');
    const configPath = writeTempConfig(
      {
        transforms: ['hooks'],
        clients: [{ names: ['api'] }],
      },
      { dir: cwd }
    );

    const config = loadCodemodConfig(
      {
        config: configPath,
        transforms: 'filters, cache',
        dry: 1,
      },
      { cwd }
    );
    expect(Array.from(config.transforms)).toEqual(['filters', 'cache']);
    expect(config.dry).toBe(true);

    const numericFalse = loadCodemodConfig(
      {
        config: configPath,
        dry: '0',
      },
      { cwd }
    );
    expect(numericFalse.dry).toBe(false);
  });

  describe('strict schema validation & error messages', () => {
    it('rejects malformed JSON, non-object JSON, and invalid CLI flags', () => {
      const cwd = createTempDir('qraft-codemod-config-');
      const validConfigPath = writeTempConfig(
        { clients: [{ names: ['api'] }] },
        { dir: cwd }
      );

      const brokenPath = path.join(cwd, 'broken.json');
      fs.writeFileSync(brokenPath, '{ invalid json', 'utf-8');
      expect(() => loadCodemodConfig({ config: brokenPath }, { cwd })).toThrow(
        new RegExp(brokenPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      );

      const arrayJsonPath = path.join(cwd, 'array.json');
      fs.writeFileSync(arrayJsonPath, '[]', 'utf-8');
      expect(() =>
        loadCodemodConfig({ config: arrayJsonPath }, { cwd })
      ).toThrow(/expected a JSON object/);

      expect(() =>
        loadCodemodConfig({ config: validConfigPath, cwd: '' })
      ).toThrow(/--cwd/);
      expect(() =>
        loadCodemodConfig({ config: validConfigPath, cwd: true })
      ).toThrow(/--cwd/);

      expect(() =>
        loadCodemodConfig({ config: validConfigPath, transforms: '' }, { cwd })
      ).toThrow(/--transforms/);
      expect(() =>
        loadCodemodConfig(
          { config: validConfigPath, transforms: 'hooks,invalidGroup' },
          { cwd }
        )
      ).toThrow(/Invalid transform group/);
      expect(() =>
        loadCodemodConfig(
          { config: validConfigPath, transforms: true },
          { cwd }
        )
      ).toThrow(/--transforms.*expected a string/);

      expect(() =>
        loadCodemodConfig({ config: validConfigPath, dry: 'maybe' }, { cwd })
      ).toThrow(/--dry/);
    });

    it('rejects missing/empty/shorthand clients and clients lacking detectors', () => {
      const cwd = createTempDir('qraft-codemod-config-');

      const load = (payload: unknown) =>
        loadCodemodConfig(
          {
            config: writeTempConfig(payload as Record<string, unknown>, {
              dir: cwd,
            }),
          },
          { cwd }
        );

      expect(() => load({})).toThrow(/"clients" is required/);
      expect(() => load({ clients: [] })).toThrow(/"clients" is required/);
      expect(() => load({ clients: ['api'] })).toThrow(/expected an object/);
      expect(() => load({ clients: [{}] })).toThrow(
        /at least one of "modules", "factory", or "names"/
      );
      expect(() =>
        load({ clients: [{ context: 'APIClientContext' }] })
      ).toThrow(/at least one of "modules", "factory", or "names"/);
    });

    it('rejects unknown properties at every schema level (additionalProperties: false)', () => {
      const cwd = createTempDir('qraft-codemod-config-');

      const load = (payload: Record<string, unknown>) =>
        loadCodemodConfig(
          { config: writeTempConfig(payload, { dir: cwd }) },
          { cwd }
        );

      // Root unknown keys (including legacy keys)
      expect(() =>
        load({ clients: [{ names: ['api'] }], clientNames: ['api'] })
      ).toThrow(/unknown property "clientNames"/);
      expect(() =>
        load({
          clients: [{ names: ['api'] }],
          queryClient: { source: 'useQueryClient' },
        })
      ).toThrow(/unknown property "queryClient"/);
      expect(() =>
        load({ clients: [{ names: ['api'] }], redocly: './redocly.yaml' })
      ).toThrow(/unknown property "redocly"/);

      // clients[] unknown keys
      expect(() =>
        load({ clients: [{ names: ['api'], unknownKey: true }] })
      ).toThrow(/unknown property "unknownKey"/);

      // clients[].modules[] unknown keys (including legacy exportKind/exportName)
      expect(() =>
        load({
          clients: [
            {
              modules: [{ filePath: './src/api.ts', exportKind: 'default' }],
            },
          ],
        })
      ).toThrow(/unknown property "exportKind"/);

      // clients[].queryClient unknown keys (including legacy inReact)
      expect(() =>
        load({
          clients: [{ names: ['api'], queryClient: { inReact: 'hook' } }],
        })
      ).toThrow(/unknown property "inReact"/);

      // shim unknown keys
      expect(() =>
        load({
          clients: [{ names: ['api'] }],
          shim: { extraOption: 'x' },
        })
      ).toThrow(/unknown property "extraOption"/);
    });

    it('enforces minLength: 1, minItems: 1, uniqueItems, enum, and cross-field rules', () => {
      const cwd = createTempDir('qraft-codemod-config-');

      const load = (payload: Record<string, unknown>) =>
        loadCodemodConfig(
          { config: writeTempConfig(payload, { dir: cwd }) },
          { cwd }
        );

      // $schema non-string
      expect(() =>
        load({ $schema: 123, clients: [{ names: ['api'] }] })
      ).toThrow(/\$schema.*string/);

      // transforms minItems, uniqueItems, enum
      expect(() =>
        load({ clients: [{ names: ['api'] }], transforms: [] })
      ).toThrow(/transforms.*non-empty array/);
      expect(() =>
        load({ clients: [{ names: ['api'] }], transforms: ['hooks', 'hooks'] })
      ).toThrow(/duplicate transform group "hooks"/);
      expect(() =>
        load({ clients: [{ names: ['api'] }], transforms: ['bad'] })
      ).toThrow(/Invalid transform group/);

      // minLength / minItems on client and module fields
      expect(() => load({ clients: [{ names: [] }] })).toThrow(
        /"names" must be a non-empty array/
      );
      expect(() => load({ clients: [{ names: [''] }] })).toThrow(
        /"names" must be a non-empty array of non-empty strings/
      );
      expect(() => load({ clients: [{ factory: '' }] })).toThrow(
        /"factory" must be a non-empty string/
      );
      expect(() =>
        load({ clients: [{ names: ['api'], context: '   ' }] })
      ).toThrow(/"context" must be a non-empty string/);
      expect(() => load({ clients: [{ modules: [] }] })).toThrow(
        /"modules" must be a non-empty array/
      );
      expect(() => load({ clients: [{ modules: [{}] }] })).toThrow(
        /at least one of "filePath" or "importSpecifiers"/
      );
      expect(() =>
        load({ clients: [{ modules: [{ filePath: '' }] }] })
      ).toThrow(/"filePath" must be a non-empty string/);
      expect(() =>
        load({ clients: [{ modules: [{ importSpecifiers: [] }] }] })
      ).toThrow(/"importSpecifiers" must be a non-empty array/);
      expect(() =>
        load({
          clients: [{ modules: [{ filePath: './src/api.ts', export: '' }] }],
        })
      ).toThrow(/"export" must be a non-empty string/);

      // Cross-field rules: importSpecifiers requires factory
      expect(() =>
        load({
          clients: [
            {
              names: ['api'],
              importSpecifiers: ['@/api/pets/create-api-client'],
            },
          ],
        })
      ).toThrow(/"importSpecifiers" requires "factory" to be set/);
      expect(() =>
        load({
          clients: [
            {
              modules: [{ filePath: './src/api.ts' }],
              importSpecifiers: ['@/api/pets/create-api-client'],
            },
          ],
        })
      ).toThrow(/"importSpecifiers" requires "factory" to be set/);
      expect(() =>
        load({
          clients: [{ factory: 'createAPIClient', importSpecifiers: [] }],
        })
      ).toThrow(
        /"importSpecifiers" must be a non-empty array of non-empty strings/
      );
      expect(() =>
        load({
          clients: [{ factory: 'createAPIClient', importSpecifiers: [''] }],
        })
      ).toThrow(
        /"importSpecifiers" must be a non-empty array of non-empty strings/
      );
      expect(() =>
        load({
          clients: [{ factory: 'createAPIClient', importSpecifiers: ['   '] }],
        })
      ).toThrow(
        /"importSpecifiers" must be a non-empty array of non-empty strings/
      );

      // Cross-field rules: contextComment requires context (even empty string)
      expect(() =>
        load({
          clients: [{ names: ['api'], contextComment: '' }],
        })
      ).toThrow(/"contextComment" requires "context"/);

      // queryClient discriminated union rules
      expect(() =>
        load({
          clients: [
            {
              names: ['api'],
              queryClient: { source: 'context' },
            },
          ],
        })
      ).toThrow(/requires "context"/);

      expect(() =>
        load({
          clients: [
            {
              factory: 'createAPIClient',
              context: 'APIClientContext',
              queryClient: { source: 'context', passToHooks: true },
            },
          ],
        })
      ).toThrow(/"passToHooks" is not allowed when "source" is "context"/);

      expect(() =>
        load({
          clients: [
            {
              factory: 'createAPIClient',
              context: 'APIClientContext',
              queryClient: { source: 'context', passToHooks: false },
            },
          ],
        })
      ).toThrow(/"passToHooks" is not allowed when "source" is "context"/);

      expect(() =>
        load({
          clients: [
            {
              names: ['api'],
              queryClient: { source: 'import' },
            },
          ],
        })
      ).toThrow(/"importFrom" must be a non-empty string/);

      expect(() =>
        load({
          clients: [
            {
              names: ['api'],
              queryClient: { source: 'import', importFrom: '' },
            },
          ],
        })
      ).toThrow(/"importFrom" must be a non-empty string/);

      expect(() =>
        load({
          clients: [
            {
              names: ['api'],
              queryClient: { importName: '' },
            },
          ],
        })
      ).toThrow(/"importName" must be a non-empty string/);

      expect(() =>
        load({
          clients: [
            {
              names: ['api'],
              queryClient: { isDefault: 'yes' },
            },
          ],
        })
      ).toThrow(/"isDefault" must be a boolean/);

      // shim rules
      expect(() =>
        load({
          clients: [{ names: ['api'] }],
          shim: { importExtension: '.mjs' },
        })
      ).toThrow(/"importExtension" must be one of/);

      for (const invalidHeader of [false, 123, null]) {
        expect(() =>
          load({
            clients: [{ names: ['api'] }],
            shim: { fileHeader: invalidHeader },
          })
        ).toThrow(/fileHeader.*string/);
      }

      // unscopedFilterMode & markUnmigratedTodo
      expect(() =>
        load({
          clients: [{ names: ['api'] }],
          unscopedFilterMode: 'invalid',
        })
      ).toThrow(/unscopedFilterMode/);
      expect(() =>
        load({
          clients: [{ names: ['api'] }],
          markUnmigratedTodo: 'true',
        })
      ).toThrow(/markUnmigratedTodo.*boolean/);
    });
  });
});
