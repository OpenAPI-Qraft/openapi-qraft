import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Option } from 'commander';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QraftCliError } from './cliErrors.js';
import {
  normalizeOutputDirPath,
  QraftCommand,
  splitOptionFlags,
} from './QraftCommand.js';

describe('QraftCommand', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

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

  describe('normalizeBooleanFalseArgs', () => {
    const createCommand = () =>
      new QraftCommand()
        .option(
          '--service-object-exports [bool]',
          'Export service objects',
          (arg) => arg?.toLowerCase() !== 'false',
          true
        )
        .addOption(
          new Option(
            '--explicit-import-extensions [extension]',
            'Explicit import extensions'
          )
            .preset('.js')
            .choices(['.js', '.ts'])
        )
        .addOption(
          new Option(
            '--create-api-client-options-fn [functionName] [options...]',
            'Configure API client options function'
          ).preset('createAPIClientOptions filename:create-api-client-options')
        )
        .option('--no-blob-from-binary', 'Disable Blob conversion');

    it('keeps optional [bool] =false while stripping plain boolean toggles, optional variadic options, and choice options via parse({ from: "user" })', () => {
      const command = createCommand();

      command.parse(
        [
          '--service-object-exports=false',
          '--clean=false',
          '--explicit-import-extensions=false',
          '--create-api-client-options-fn=false',
          '--no-blob-from-binary=false',
        ],
        { from: 'user' }
      );

      expect(command.opts()).toEqual({
        fileHeader: '',
        serviceObjectExports: false,
        blobFromBinary: true,
      });
    });

    it('normalizes =false args via parseAsync with default node argv layout', async () => {
      const command = createCommand();

      await command.parseAsync([
        'node',
        'qraft',
        '--service-object-exports=false',
        '--clean=false',
        '--explicit-import-extensions=false',
      ]);

      expect(command.opts()).toEqual({
        fileHeader: '',
        serviceObjectExports: false,
        blobFromBinary: true,
      });
    });

    it('preserves =false values passed to required options or after -- terminator', () => {
      const command = createCommand().allowExcessArguments();

      command.parse(['--file-header', '--clean=false', '--', '--clean=false'], {
        from: 'user',
      });

      expect(command.opts()).toEqual({
        fileHeader: '--clean=false',
        serviceObjectExports: true,
        blobFromBinary: true,
      });
      expect(command.args).toEqual(['--clean=false']);

      const equalsCommand = createCommand();
      equalsCommand.parse(['--file-header=false'], { from: 'user' });
      expect(equalsCommand.opts()).toEqual({
        fileHeader: 'false',
        serviceObjectExports: true,
        blobFromBinary: true,
      });
    });

    it('preserves --service-object-exports=false for choice options that include "false"', () => {
      const createModeCommand = () =>
        new QraftCommand().addOption(
          new Option(
            '--service-object-exports [mode]',
            'Export service objects'
          )
            .choices(['deprecated', 'true', 'false'])
            .preset('true')
            .default('deprecated')
        );

      const falseCommand = createModeCommand();
      falseCommand.parse(['--service-object-exports=false'], { from: 'user' });
      expect(falseCommand.opts().serviceObjectExports).toBe('false');

      const bareCommand = createModeCommand();
      bareCommand.parse(['--service-object-exports'], { from: 'user' });
      expect(bareCommand.opts().serviceObjectExports).toBe('true');

      const defaultCommand = createModeCommand();
      defaultCommand.parse([], { from: 'user' });
      expect(defaultCommand.opts().serviceObjectExports).toBe('deprecated');
    });

    it('does not strip unknown --flag=false options', () => {
      const command = createCommand().exitOverride();
      command.configureOutput({
        writeErr: () => {},
      });

      expect(() =>
        command.parse(['--unknown-flag=false'], { from: 'user' })
      ).toThrow(/unknown option '--unknown-flag=false'/i);
    });
  });

  describe('execute(...) and TaskReporter lifecycle', () => {
    it('supports --debug flag', () => {
      const command = new QraftCommand();

      command.parse(['--debug'], { from: 'user' });
      expect(command.opts().debug).toBe(true);
    });

    it('calls task.begin, writes returned GeneratorFiles, and reports pluginDone AFTER files are written', async () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-cmd-exec-'));
      tempDirs.push(tempDir);

      const events: string[] = [];
      const task = {
        begin: vi.fn((title: string) => events.push(`begin:${title}`)),
        step: vi.fn((msg: string) => events.push(`step:${msg}`)),
        info: vi.fn((msg: string) => events.push(`info:${msg}`)),
        warn: vi.fn((msg: string) => events.push(`warn:${msg}`)),
        pluginDone: vi.fn(
          ({ name, filesCount }: { name: string; filesCount: number }) => {
            const existsOnDisk = fs.existsSync(
              path.join(tempDir, `${name}.ts`)
            );
            events.push(`done:${name}:${filesCount}:written=${existsOnDisk}`);
          }
        ),
      };

      const command = new QraftCommand()
        .action('first-plugin', async ({ output, reporter }) => {
          reporter.info('First plugin info');
          return [
            {
              file: new URL('first-plugin.ts', output.dir),
              code: 'export const first = 1;\n',
            },
          ];
        })
        .action('second-plugin', ({ output }) => [
          {
            file: new URL('second-plugin.ts', output.dir),
            code: 'export const second = 2;\n',
          },
        ]);

      const result = await command.execute(
        ['-o', tempDir],
        { from: 'user' },
        task
      );

      expect(result).toMatchObject({
        filesWritten: 2,
      });
      expect(task.begin).toHaveBeenCalledWith('Qraft');
      expect(task.pluginDone).toHaveBeenCalledTimes(2);
      expect(events).toEqual([
        'begin:Qraft',
        'step:Generating code...',
        'info:First plugin info',
        'step:Generating code...',
        'step:Writing files...',
        'done:first-plugin:1:written=true',
        'step:Writing files...',
        'done:second-plugin:1:written=true',
      ]);
    });

    it('cleans output directory globally before writing files so a later clean:true plugin does not erase earlier plugin outputs', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-cmd-global-clean-')
      );
      tempDirs.push(tempDir);

      const staleFilePath = path.join(tempDir, 'stale.ts');
      fs.writeFileSync(staleFilePath, 'export const stale = true;\n', 'utf-8');

      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand()
        .action('first-plugin', ({ output }) => [
          {
            file: new URL('first.ts', output.dir),
            code: 'export const first = 1;\n',
          },
        ])
        .action('second-plugin', ({ output }) => [
          { directory: output.dir, clean: true },
          {
            file: new URL('second.ts', output.dir),
            code: 'export const second = 2;\n',
          },
        ]);

      const result = await command.execute(
        ['-o', tempDir],
        { from: 'user' },
        task
      );

      expect(result).toMatchObject({ filesWritten: 2 });
      expect(fs.existsSync(staleFilePath)).toBe(false);
      expect(fs.readFileSync(path.join(tempDir, 'first.ts'), 'utf-8')).toBe(
        'export const first = 1;\n'
      );
      expect(fs.readFileSync(path.join(tempDir, 'second.ts'), 'utf-8')).toBe(
        'export const second = 2;\n'
      );
    });

    it('creates nested subdirectories after cleaning parent clean:true directory across plugins', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-cmd-nested-clean-')
      );
      tempDirs.push(tempDir);

      const servicesDir = path.join(tempDir, 'services');
      fs.mkdirSync(servicesDir, { recursive: true });
      fs.writeFileSync(path.join(tempDir, 'old.ts'), 'old', 'utf-8');
      fs.writeFileSync(
        path.join(servicesDir, 'old-service.ts'),
        'old',
        'utf-8'
      );

      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand()
        .action('services-plugin', ({ output }) => {
          const servicesUrl = new URL('services/', output.dir);
          return [
            { directory: servicesUrl, clean: false },
            {
              file: new URL('a.ts', servicesUrl),
              code: 'export const a = 1;\n',
            },
          ];
        })
        .action('root-plugin', ({ output }) => [
          { directory: output.dir, clean: true },
          {
            file: new URL('b.ts', output.dir),
            code: 'export const b = 2;\n',
          },
        ]);

      const result = await command.execute(
        ['-o', tempDir],
        { from: 'user' },
        task
      );

      expect(result).toMatchObject({ filesWritten: 2 });
      expect(fs.existsSync(path.join(tempDir, 'old.ts'))).toBe(false);
      expect(fs.existsSync(path.join(servicesDir, 'old-service.ts'))).toBe(
        false
      );
      expect(fs.readFileSync(path.join(servicesDir, 'a.ts'), 'utf-8')).toBe(
        'export const a = 1;\n'
      );
      expect(fs.readFileSync(path.join(tempDir, 'b.ts'), 'utf-8')).toBe(
        'export const b = 2;\n'
      );
    });

    it('rejects cross-plugin exact file path collisions before cleaning directories or writing files', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-cmd-collision-')
      );
      tempDirs.push(tempDir);

      const sentinelPath = path.join(tempDir, 'existing.txt');
      fs.writeFileSync(sentinelPath, 'keep-me', 'utf-8');

      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand()
        .action('first-plugin', ({ output }) => [
          { directory: output.dir, clean: true },
          { file: new URL('schema.ts', output.dir), code: 'first' },
          { file: new URL('only-first.ts', output.dir), code: 'only-first' },
        ])
        .action('second-plugin', ({ output }) => [
          { file: new URL('schema.ts', output.dir), code: 'second' },
        ]);

      let caught: unknown;
      try {
        await command.execute(['-o', tempDir], { from: 'user' }, task);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(QraftCliError);
      expect(caught).toMatchObject({
        code: 'ERR_DUPLICATE_GENERATED_FILE',
        exitCode: 1,
        message: expect.stringContaining('schema.ts'),
      });
      expect(task.pluginDone).not.toHaveBeenCalled();
      expect(fs.readFileSync(sentinelPath, 'utf-8')).toBe('keep-me');
      expect(fs.existsSync(path.join(tempDir, 'schema.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tempDir, 'only-first.ts'))).toBe(false);
    });

    it('rejects cross-plugin case-only file path collisions before cleaning directories or writing files', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-cmd-case-collision-')
      );
      tempDirs.push(tempDir);

      const sentinelPath = path.join(tempDir, 'existing.txt');
      fs.writeFileSync(sentinelPath, 'keep-me', 'utf-8');

      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand()
        .action('first-plugin', ({ output }) => [
          { directory: output.dir, clean: true },
          { file: new URL('Client.ts', output.dir), code: 'first' },
        ])
        .action('second-plugin', ({ output }) => [
          { file: new URL('client.ts', output.dir), code: 'second' },
        ]);

      let caught: unknown;
      try {
        await command.execute(['-o', tempDir], { from: 'user' }, task);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(QraftCliError);
      expect(caught).toMatchObject({
        code: 'ERR_DUPLICATE_GENERATED_FILE',
        exitCode: 1,
        message: expect.stringContaining('Client.ts'),
      });
      expect(caught).toMatchObject({
        message: expect.stringContaining('client.ts'),
      });
      expect(task.pluginDone).not.toHaveBeenCalled();
      expect(fs.readFileSync(sentinelPath, 'utf-8')).toBe('keep-me');
      expect(fs.existsSync(path.join(tempDir, 'Client.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tempDir, 'client.ts'))).toBe(false);
    });

    it('rejects cross-plugin .d.ts and .ts TypeScript module stem collisions before cleaning directories or writing files', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-cmd-ts-stem-collision-')
      );
      tempDirs.push(tempDir);

      const sentinelPath = path.join(tempDir, 'existing.txt');
      fs.writeFileSync(sentinelPath, 'keep-me', 'utf-8');

      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand()
        .action('types-plugin', ({ output }) => [
          { directory: output.dir, clean: true },
          {
            file: new URL('schema.d.ts', output.dir),
            code: 'export type S = {};',
          },
        ])
        .action('client-plugin', ({ output }) => [
          {
            file: new URL('schema.ts', output.dir),
            code: 'export const s = 1;',
          },
        ]);

      let caught: unknown;
      try {
        await command.execute(['-o', tempDir], { from: 'user' }, task);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(QraftCliError);
      expect(caught).toMatchObject({
        code: 'ERR_DUPLICATE_GENERATED_FILE',
        exitCode: 1,
        message: expect.stringContaining('schema.d.ts'),
      });
      expect(caught).toMatchObject({
        message: expect.stringContaining('schema.ts'),
      });
      expect(task.pluginDone).not.toHaveBeenCalled();
      expect(fs.readFileSync(sentinelPath, 'utf-8')).toBe('keep-me');
      expect(fs.existsSync(path.join(tempDir, 'schema.d.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tempDir, 'schema.ts'))).toBe(false);
    });

    it('does not call task.begin when --help is passed', async () => {
      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand();
      command.configureOutput({ writeOut: () => {}, writeErr: () => {} });

      await expect(
        command.execute(['--help'], { from: 'user' }, task)
      ).rejects.toMatchObject({
        code: 'commander.helpDisplayed',
        exitCode: 0,
      });

      expect(task.begin).not.toHaveBeenCalled();
    });

    it('returns undefined without calling task.begin when no plugins are registered', async () => {
      const task = {
        begin: vi.fn(),
        step: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        pluginDone: vi.fn(),
      };

      const command = new QraftCommand();
      const result = await command.execute(
        ['-o', './out'],
        { from: 'user' },
        task
      );

      expect(result).toBeUndefined();
      expect(task.begin).not.toHaveBeenCalled();
      expect(task.pluginDone).not.toHaveBeenCalled();
    });

    it('invokes registered plugin callbacks via parse()', async () => {
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), 'qraft-cmd-parse-')
      );
      tempDirs.push(tempDir);

      let resolveCallback!: () => void;
      const callbackInvoked = new Promise<void>((resolve) => {
        resolveCallback = resolve;
      });
      const callback = vi.fn(({ output }) => {
        resolveCallback();
        return [
          {
            file: new URL('parsed.ts', output.dir),
            code: 'export const parsed = true;\n',
          },
        ];
      });

      const command = new QraftCommand().action(callback);
      command.parse(['-o', tempDir], { from: 'user' });

      await callbackInvoked;
      expect(callback).toHaveBeenCalledTimes(1);
      await vi.waitFor(() => {
        expect(fs.existsSync(path.join(tempDir, 'parsed.ts'))).toBe(true);
      });
    });
  });

  describe('normalizeOutputDirPath', () => {
    it('resolves "." and empty string to cwd rather than filesystem root', () => {
      const expectedCwdUrl = pathToFileURL(`${process.cwd()}${path.sep}`).href;

      expect(normalizeOutputDirPath('.').href).toBe(expectedCwdUrl);
      expect(normalizeOutputDirPath('').href).toBe(expectedCwdUrl);
      expect(normalizeOutputDirPath('').href).not.toBe('file:///');
    });
  });
});
