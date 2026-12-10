import type { OpenAPISchemaType } from './open-api/OpenAPISchemaType.js';
import type { QraftCommandActionCallback } from './QraftCommand.js';
import { parseConfigToArgs } from '@qraft/plugin/lib/parseConfigToArgs';
import { writeGeneratorFiles } from '@qraft/plugin/lib/writeGeneratorFiles';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSchema } from './open-api/readSchema.js';
import { QraftCommand, splitOptionFlags } from './QraftCommand.js';

vi.mock('./open-api/readSchema.js');
vi.mock('@qraft/plugin/lib/writeGeneratorFiles');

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
    const exitError = new Error('Process exited');

    beforeEach(() => {
      vi.clearAllMocks();
      vi.spyOn(QraftCommand.spinner, 'start').mockReturnThis();
      vi.spyOn(QraftCommand.spinner, 'succeed').mockReturnThis();
      vi.spyOn(QraftCommand.spinner, 'fail').mockReturnThis();
      vi.spyOn(process, 'exit').mockImplementation(() => {
        throw exitError;
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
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
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.actionCallback('schema.json', {
          outputDir: '/generated',
          clean: true,
        })
      ).rejects.toBe(exitError);

      expect(QraftCommand.spinner.fail).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(
          'Operation name collision in service "items" for normalized name "getItems": GET /items, POST /items/search.'
        )
      );
      expect(process.exit).toHaveBeenCalledExactlyOnceWith(1);

      expect(pluginAction).not.toHaveBeenCalled();
      expect(writeGeneratorFiles).not.toHaveBeenCalled();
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
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.actionCallback('schema.json', {
          outputDir: '/generated',
          operationNameModifier: '/items/search:searchItems ==> get_items',
        })
      ).rejects.toBe(exitError);

      expect(QraftCommand.spinner.fail).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(
          'Operation name collision in service "items" for normalized name "getItems": GET /items, POST /items/search.'
        )
      );
      expect(process.exit).toHaveBeenCalledExactlyOnceWith(1);

      expect(pluginAction).not.toHaveBeenCalled();
      expect(writeGeneratorFiles).not.toHaveBeenCalled();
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
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await command.actionCallback('schema.json', {
        outputDir: '/generated',
        operationNameModifier: '/items/search:getItems ==> searchItems',
      });

      expect(
        pluginAction.mock.calls[0][0].services[0].operations.map(
          ({ name }) => name
        )
      ).toEqual(['getItems', 'searchItems']);
      expect(writeGeneratorFiles).toHaveBeenCalledOnce();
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
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await command.actionCallback('schema.json', {
        outputDir: '/generated',
      });

      expect(
        pluginAction.mock.calls[0][0].services.flatMap(({ operations }) =>
          operations.map(({ name }) => name)
        )
      ).toEqual(['getItems', 'getItems']);
      expect(writeGeneratorFiles).toHaveBeenCalledOnce();
    });

    it('rejects operationIds that normalize to an empty name', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/items': { get: { operationId: '123', responses: { default: {} } } },
        })
      );
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.actionCallback('schema.json', { outputDir: '/generated' })
      ).rejects.toBe(exitError);

      expect(QraftCommand.spinner.fail).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(
          'Empty normalized operation name in service "items": GET /items.'
        )
      );
      expect(process.exit).toHaveBeenCalledExactlyOnceWith(1);

      expect(pluginAction).not.toHaveBeenCalled();
      expect(writeGeneratorFiles).not.toHaveBeenCalled();
    });

    it('preserves unexpected schema errors without logging them as naming errors', async () => {
      const error = new Error('Unexpected schema failure');
      vi.mocked(readSchema).mockRejectedValue(error);
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await expect(
        command.actionCallback('schema.json', { outputDir: '/generated' })
      ).rejects.toBe(error);

      expect(QraftCommand.spinner.fail).not.toHaveBeenCalled();
      expect(process.exit).not.toHaveBeenCalled();
      expect(pluginAction).not.toHaveBeenCalled();
      expect(writeGeneratorFiles).not.toHaveBeenCalled();
    });

    it('supports => syntax in --operation-name-modifier for colon paths', async () => {
      vi.mocked(readSchema).mockResolvedValue(
        createSchema({
          '/v1/items:query': {
            post: { operationId: 'getItems', responses: { default: {} } },
          },
        })
      );
      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
      const command = new QraftCommand().action(pluginAction);

      await command.actionCallback('schema.json', {
        outputDir: '/generated',
        operationNameModifier: '/v1/items:query => ^getItems$ => findItems',
      });

      expect(
        pluginAction.mock.calls[0][0].services[0].operations.map(
          ({ name }) => name
        )
      ).toEqual(['findItems']);
      expect(writeGeneratorFiles).toHaveBeenCalledOnce();
    });

    it('integrates Redocly YAML mappings for operation-predefined-parameters and operation-name-modifier on colon paths without warnings', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.spyOn(QraftCommand.spinner, 'info').mockReturnThis();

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

      const pluginAction = vi.fn<QraftCommandActionCallback>(
        async (_options, resolve) => resolve([])
      );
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

      await command.parseAsync([
        'node',
        'qraft',
        'schema.json',
        '-o',
        '/generated',
        ...yamlArgs,
      ]);

      expect(warnSpy).not.toHaveBeenCalled();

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
      expect(writeGeneratorFiles).toHaveBeenCalledOnce();
    });
  });

  describe('CLI option parsers for path-based options', () => {
    it('parses --operation-predefined-parameters with => syntax, colon paths, and 2-token merging without merging complete rules', () => {
      const command = new QraftCommand();

      command.parse(
        [
          '--operation-predefined-parameters',
          '/v1/items:query => header.x-entity-id',
          '/users/{id}:archive',
          'header.x-user-id',
          '/files/** => header.x-a',
          '/other/**',
        ],
        { from: 'user' }
      );

      expect(command.opts().operationPredefinedParameters).toEqual([
        '/v1/items:query => header.x-entity-id',
        '/users/{id}:archive => header.x-user-id',
        '/files/** => header.x-a',
        '/other/**',
      ]);

      const queryPathCommand = new QraftCommand();
      queryPathCommand.parse(
        [
          '--operation-predefined-parameters',
          '/v1/items:query',
          'query.x-api-key',
          '/files/**:header.x-a',
          '/more/**:header.x-b',
        ],
        { from: 'user' }
      );

      expect(queryPathCommand.opts().operationPredefinedParameters).toEqual([
        '/v1/items:query => query.x-api-key',
        '/files/**:header.x-a',
        '/more/**:header.x-b',
      ]);
    });

    it('parses --operation-name-modifier with => syntax, colon paths, and 2-token merging without merging complete rules', () => {
      const command = new QraftCommand();

      command.parse(
        [
          '--operation-name-modifier',
          'post /v1/items:query => ^get$ => find',
          '/users/{id}:archive',
          '^archive$ => archiveUser',
          '/items/list',
          '^get$ ==> listItems',
          '/files/**',
          '/other/** => ^list$ => findAll',
        ],
        { from: 'user' }
      );

      expect(command.opts().operationNameModifier).toEqual([
        'post /v1/items:query => ^get$ => find',
        '/users/{id}:archive => ^archive$ => archiveUser',
        '/items/list => ^get$ ==> listItems',
        '/files/**',
        '/other/** => ^list$ => findAll',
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
