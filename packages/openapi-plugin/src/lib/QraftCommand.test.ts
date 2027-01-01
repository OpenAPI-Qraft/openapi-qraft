import type { OpenAPISchemaType } from './open-api/OpenAPISchemaType.js';
import type { QraftCommandActionCallback } from './QraftCommand.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createNoopTaskReporter, QraftCliError } from '@qraft/plugin';
import { parseConfigToArgs } from '@qraft/plugin/lib/parseConfigToArgs';
import { CommanderError } from 'commander';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSchema } from './open-api/readSchema.js';
import { QraftCommand, splitOptionFlags } from './QraftCommand.js';

vi.mock('./open-api/readSchema.js');

describe('QraftCommand', () => {
  it('merges options with similar flags and input', () => {
    const command = new QraftCommand();

    command.option('-m,--mixed <value>', 'A mixed option');
    command.option('-m,--mixed <value>', 'A mixed option');
    expect(
      command.options.filter((option) => option.flags === '-m,--mixed <value>')
    ).toHaveLength(1);
  });

  it('throws if similar option flags have different long names', () => {
    const command = new QraftCommand();

    command.option('-m,--dummy <value>', 'A mixed option');
    expect(() =>
      command.option('-m,--mixed <value>', 'A mixed option')
    ).toThrow(
      'Long flag -m,--mixed <value> already exists in the option list with flags: "-m,--dummy <value>" and description: "A mixed option"'
    );
  });

  it('throws if similar option flags have different short names', () => {
    const command = new QraftCommand();

    command.option('-d,--mixed <value>', 'A mixed option');
    expect(() =>
      command.option('-m,--mixed <value>', 'A mixed option')
    ).toThrow(
      'Short flag -m,--mixed <value> already exists in the option list with flags: "-d,--mixed <value>" and description: "A mixed option"'
    );
  });

  it('throws if similar option flags have partial inputs', () => {
    const command = new QraftCommand();

    command.option('-m,--mixed', 'A mixed option');

    expect(() =>
      command.option('-m,--mixed <value>', 'A mixed option')
    ).toThrow(
      'Flag -m,--mixed <value> already exists in the option list with flags: "-m,--mixed" and description: "A mixed option" but with different required status'
    );
  });

  it('throws if similar option flags have different inputs', () => {
    const command = new QraftCommand();

    command.option('-m,--mixed <value>', 'A mixed option');
    expect(() =>
      command.option('-m,--mixed [value]', 'A mixed option')
    ).toThrow(
      'Flag -m,--mixed [value] already exists in the option list with flags: "-m,--mixed <value>" and description: "A mixed option" but with different required status'
    );
  });

  it('throws if similar option flags have different mandatory', () => {
    const command = new QraftCommand();

    command.requiredOption('-m,--mixed <value>', 'A mixed option');
    expect(() =>
      command.option('-m,--mixed <value>', 'A mixed option')
    ).toThrow(
      'Flag -m,--mixed <value> already exists in the option list with flags: "-m,--mixed <value>" and description: "A mixed option" but with different mandatory status'
    );
  });

  it('throws if similar option flags have different variadic', () => {
    const command = new QraftCommand();

    command.option('-m,--mixed <value>', 'A mixed option');
    expect(() =>
      command.option('-m,--mixed <value...>', 'A mixed option')
    ).toThrow(
      'Flag -m,--mixed <value...> already exists in the option list with flags: "-m,--mixed <value>" and description: "A mixed option" but with different variadic status'
    );
  });

  describe('splitOptionFlags(...)', () => {
    it('should split short and long flags with input', () => {
      expect(splitOptionFlags('-m,--mixed <value>')).toEqual({
        shortFlag: '-m',
        longFlag: '--mixed',
      });
    });

    it('should split short and long flags without input', () => {
      expect(splitOptionFlags('-m,--mixed')).toEqual({
        shortFlag: '-m',
        longFlag: '--mixed',
      });
    });

    it('should remove extra flags', () => {
      expect(splitOptionFlags('-m,--mixed,-a,--all')).toEqual({
        shortFlag: '-m',
        longFlag: '--mixed',
      });
    });
  });

  describe('final operation name validation', () => {
    const tempDirs: string[] = [];

    const createOutputDir = () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-openapi-cmd-')
      );
      tempDirs.push(tempDir);
      return path.join(tempDir, 'generated');
    };

    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.restoreAllMocks();
      for (const dir of tempDirs.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('rejects normalized operationId collisions before generation or writes', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
          '/items/search': {
            post: { operationId: 'get_items', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      fs.mkdirSync(outputDir, { recursive: true });
      const sentinelFile = path.join(outputDir, 'keep.txt');
      fs.writeFileSync(sentinelFile, 'untouched', 'utf-8');

      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          ['schema.json', '-o', outputDir, '--clean'],
          { from: 'user' },
          createNoopTaskReporter()
        )
      ).rejects.toMatchObject({
        code: 'ERR_INVALID_OPERATION_NAME',
        exitCode: 1,
        message: expect.stringContaining(
          'Operation name collision in service "items" for normalized name "getItems": GET /items, POST /items/search.'
        ),
      });

      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.readFileSync(sentinelFile, 'utf-8')).toBe('untouched');
    });

    it('rejects a modifier collision with an unchanged operation name', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
          '/items/search': {
            post: { operationId: 'searchItems', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          [
            'schema.json',
            '-o',
            outputDir,
            '--operation-name-modifier',
            '/items/search:searchItems ==> get_items',
          ],
          { from: 'user' },
          createNoopTaskReporter()
        )
      ).rejects.toMatchObject({
        code: 'ERR_INVALID_OPERATION_NAME',
        exitCode: 1,
        message: expect.stringContaining(
          'Operation name collision in service "items" for normalized name "getItems": GET /items, POST /items/search.'
        ),
      });

      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.existsSync(outputDir)).toBe(false);
    });

    it('allows modifiers to repair an original normalized name collision', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
          '/items/search': {
            post: { operationId: 'get_items', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      const result = await command.execute(
        [
          'schema.json',
          '-o',
          outputDir,
          '--operation-name-modifier',
          '/items/search:getItems ==> searchItems',
        ],
        { from: 'user' },
        createNoopTaskReporter()
      );

      expect(
        pluginAction.mock.calls[0][0].services[0].operations.map(
          ({ name }) => name
        )
      ).toEqual(['getItems', 'searchItems']);
      expect(result).toMatchObject({ filesWritten: 0 });
      expect(fs.existsSync(outputDir)).toBe(true);
    });

    it('allows the same normalized operation name in different services', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
          '/users': {
            get: { operationId: 'get_items', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      const result = await command.execute(
        ['schema.json', '-o', outputDir],
        { from: 'user' },
        createNoopTaskReporter()
      );

      expect(
        pluginAction.mock.calls[0][0].services.flatMap(({ operations }) =>
          operations.map(({ name }) => name)
        )
      ).toEqual(['getItems', 'getItems']);
      expect(result).toMatchObject({ filesWritten: 0 });
      expect(fs.existsSync(outputDir)).toBe(true);
    });

    it('rejects operationIds that normalize to an empty name', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': { get: { operationId: '123', responses: { default: {} } } },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          ['schema.json', '-o', outputDir],
          { from: 'user' },
          createNoopTaskReporter()
        )
      ).rejects.toMatchObject({
        code: 'ERR_INVALID_OPERATION_NAME',
        exitCode: 1,
        message: expect.stringContaining(
          'Empty normalized operation name in service "items": GET /items.'
        ),
      });

      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.existsSync(outputDir)).toBe(false);
    });

    it('rejects invalid --operation-predefined-parameters without calling process.exit', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          [
            'schema.json',
            '-o',
            outputDir,
            '--operation-predefined-parameters',
            '/nonexistent/** => header.x-key',
          ],
          { from: 'user' },
          createNoopTaskReporter()
        )
      ).rejects.toBeInstanceOf(CommanderError);

      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.existsSync(outputDir)).toBe(false);
    });

    it('rejects unused --operation-name-modifier without calling process.exit', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          [
            'schema.json',
            '-o',
            outputDir,
            '--operation-name-modifier',
            '/nonexistent/** => ^get$ => list',
          ],
          { from: 'user' },
          createNoopTaskReporter()
        )
      ).rejects.toMatchObject({
        code: 'ERR_INVALID_OPERATION_NAME_MODIFIER',
        exitCode: 1,
      });

      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.existsSync(outputDir)).toBe(false);
    });

    it('preserves unexpected schema errors without logging them as naming errors', async () => {
      const error = new Error('Unexpected schema failure');
      vi.mocked(readSchema).mockRejectedValue(error);
      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          ['schema.json', '-o', outputDir],
          { from: 'user' },
          task
        )
      ).rejects.toBe(error);

      expect(task.pluginDone).not.toHaveBeenCalled();
      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.existsSync(outputDir)).toBe(false);
    });

    it('rejects invalid regex in --operation-name-modifier as QraftCliError', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.execute(
          [
            'schema.json',
            '-o',
            outputDir,
            '--operation-name-modifier',
            '/items => [unclosed => list',
          ],
          { from: 'user' },
          createNoopTaskReporter()
        )
      ).rejects.toBeInstanceOf(QraftCliError);

      expect(pluginAction).not.toHaveBeenCalled();
      expect(fs.existsSync(outputDir)).toBe(false);
    });

    it('routes unsupported HTTP method warnings through injected task reporter', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': {
            get: { operationId: 'getItems', responses: { default: {} } },
            query: { operationId: 'queryItems', responses: { default: {} } },
          },
        })
      );
      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      await command.execute(
        ['schema.json', '-o', outputDir],
        { from: 'user' },
        task
      );

      expect(task.warn).toHaveBeenCalledWith(
        'The path "/items" HTTP method "query" is not supported'
      );
    });

    it('supports => syntax in --operation-name-modifier for colon paths', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/v1/items:query': {
            post: { operationId: 'getItems', responses: { default: {} } },
          },
        })
      );
      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      const result = await command.execute(
        [
          'schema.json',
          '-o',
          outputDir,
          '--operation-name-modifier',
          '/v1/items:query => ^getItems$ => findItems',
        ],
        { from: 'user' },
        createNoopTaskReporter()
      );

      expect(
        pluginAction.mock.calls[0][0].services[0].operations.map(
          ({ name }) => name
        )
      ).toEqual(['findItems']);
      expect(result).toMatchObject({ filesWritten: 0 });
      expect(fs.existsSync(outputDir)).toBe(true);
    });

    it('integrates Redocly YAML mappings for operation-predefined-parameters and operation-name-modifier on colon paths without warnings', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/v1/items:query': {
            get: {
              operationId: 'getItems',
              parameters: [
                {
                  in: 'header',
                  name: 'x-entity-id',
                  required: true,
                  schema: { type: 'string' },
                },
              ],
              responses: { default: {} },
            },
          },
          '/v1/items:archive': {
            post: {
              operationId: 'archiveItems',
              responses: { default: {} },
            },
          },
          '/v1/items:search': {
            post: {
              operationId: 'searchItems',
              responses: { default: {} },
            },
          },
        })
      );

      const outputDir = createOutputDir();
      const pluginAction = vi.fn<QraftCommandActionCallback>(() => []);
      const command = new QraftCommand().action(pluginAction);

      const yamlArgs = parseConfigToArgs({
        'operation-predefined-parameters': {
          '/v1/items:query': 'header.x-entity-id',
        },
        'operation-name-modifier': {
          '/v1/items:query': {
            '^getItems$': 'findItems',
          },
          '/v1/items:archive': '^archiveItems$ => archiveAll',
          '/v1/items:search': ['^searchItems$ ==> findByFilter'],
        },
      });

      const result = await command.execute(
        ['node', 'qraft', 'schema.json', '-o', outputDir, ...yamlArgs],
        undefined,
        task
      );

      expect(warnSpy).not.toHaveBeenCalled();
      expect(task.warn).not.toHaveBeenCalled();

      const actionOptions = pluginAction.mock.calls[0][0];
      expect(actionOptions.operationPredefinedParameters).toEqual([
        expect.objectContaining({
          methods: ['get'],
          pathGlobs: '/v1/items:query',
          paths: ['/v1/items:query'],
          parameters: [
            expect.objectContaining({
              in: 'header',
              name: 'x-entity-id',
            }),
          ],
        }),
      ]);
      expect(actionOptions.schema.paths?.['/v1/items:query']).toMatchObject({
        get: {
          parameters: [
            {
              in: 'header',
              name: 'x-entity-id',
              required: false,
            },
          ],
        },
      });
      expect(
        actionOptions.services[0].operations.map(({ name }) => name)
      ).toEqual(['findItems', 'archiveAll', 'findByFilter']);
      expect(result).toMatchObject({ filesWritten: 0 });
      expect(fs.existsSync(outputDir)).toBe(true);
    });
  });

  describe('CLI option parsers for path-based options', () => {
    it('collects --operation-predefined-parameters entries verbatim for => and legacy : syntax', () => {
      const command = new QraftCommand();

      command.parse(
        [
          '--operation-predefined-parameters',
          '/v1/items:query => header.x-entity-id',
          '/files/** => header.x-a',
          '/more/**:header.x-b',
        ],
        { from: 'user' }
      );

      expect(command.opts().operationPredefinedParameters).toEqual([
        '/v1/items:query => header.x-entity-id',
        '/files/** => header.x-a',
        '/more/**:header.x-b',
      ]);
    });

    it('collects --operation-name-modifier entries verbatim for => and legacy ==> syntax', () => {
      const command = new QraftCommand();

      command.parse(
        [
          '--operation-name-modifier',
          'post /v1/items:query => ^get$ => find',
          '/items/list:^get$ ==> listItems',
          '/other/** => ^list$ => findAll',
        ],
        { from: 'user' }
      );

      expect(command.opts().operationNameModifier).toEqual([
        'post /v1/items:query => ^get$ => find',
        '/items/list:^get$ ==> listItems',
        '/other/** => ^list$ => findAll',
      ]);
    });
  });

  describe('Redocly resolve.http.headers merging', () => {
    const tempDirs: string[] = [];

    beforeEach(() => {
      vi.clearAllMocks();
    });

    afterEach(() => {
      vi.restoreAllMocks();
      for (const dir of tempDirs.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('merges root and per-API resolve.http.headers into the Redocly config passed to readSchema', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-openapi-redocly-')
      );
      tempDirs.push(tempDir);
      const outputDir = path.join(tempDir, 'out');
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
          '  privateApi:',
          '    root: https://specs.example.com/private/openapi.yaml',
          '    resolve:',
          '      http:',
          '        headers:',
          '          - matches: https://specs.example.com/**',
          '            name: X-Token',
          '            value: api-token',
          '          - matches: https://specs.example.com/**',
          '            name: X-Scope',
          '            value: private',
          '    x-openapi-qraft:',
          '      output-dir: ./out',
          '  publicApi:',
          '    root: https://specs.example.com/public/openapi.yaml',
          '    x-openapi-qraft:',
          '      output-dir: ./out',
        ].join('\n'),
        'utf-8'
      );

      vi.spyOn(process, 'cwd').mockReturnValue(tempDir);
      vi.mocked(readSchema).mockResolvedValue(createSchema({}));

      const privateCommand = new QraftCommand();
      privateCommand.action('capture', async () => []);
      await privateCommand.execute(
        [
          'node',
          'qraft',
          'privateApi',
          '--redocly',
          configPath,
          '-o',
          outputDir,
        ],
        undefined,
        createNoopTaskReporter()
      );

      const publicCommand = new QraftCommand();
      publicCommand.action('capture', async () => []);
      await publicCommand.execute(
        [
          'node',
          'qraft',
          'publicApi',
          '--redocly',
          configPath,
          '-o',
          outputDir,
        ],
        undefined,
        createNoopTaskReporter()
      );

      expect(vi.mocked(readSchema)).toHaveBeenCalledTimes(2);
      const [, privateRedoc] = vi.mocked(readSchema).mock.calls[0];
      const [, publicRedoc] = vi.mocked(readSchema).mock.calls[1];

      expect(privateRedoc.resolve.http.headers).toEqual([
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
          name: 'X-Scope',
          value: 'private',
        },
      ]);
      expect(publicRedoc.resolve.http.headers).toEqual([
        {
          matches: 'https://specs.example.com/**',
          name: 'X-Token',
          value: 'root-token',
        },
      ]);
    });
  });
});

function createSchema(paths: OpenAPISchemaType['paths']): OpenAPISchemaType {
  return {
    openapi: '3.0.0',
    info: { title: 'Operation names', version: '1.0.0' },
    paths,
    components: { parameters: undefined },
  };
}
