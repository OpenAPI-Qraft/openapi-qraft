import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QraftCliError } from './cliErrors.js';
import {
  setupGeneratorDirectories,
  writeGeneratorFileItems,
  writeGeneratorFiles,
} from './writeGeneratorFiles.js';

function createReporter() {
  return {
    step: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  };
}

describe('writeGeneratorFiles', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects exact duplicate generated file paths with QraftCliError before writing or creating directories', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
    tempDirs.push(tempDir);

    const outputDirectory = new URL(
      'output/',
      pathToFileURL(`${tempDir}${path.sep}`)
    );
    const reporter = createReporter();

    let caught: unknown;
    try {
      await writeGeneratorFiles({
        reporter,
        fileItems: [
          { directory: outputDirectory, clean: true },
          { file: new URL('schema.ts', outputDirectory), code: 'first' },
          {
            file: pathToFileURL(path.join(tempDir, 'output', 'schema.ts')),
            code: 'second',
          },
        ],
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(QraftCliError);
    expect(caught).toMatchObject({
      code: 'ERR_DUPLICATE_GENERATED_FILE',
      exitCode: 1,
      message: expect.stringContaining('Duplicate generated file path'),
    });
    expect(caught).toMatchObject({
      message: expect.stringContaining('Rename one of the conflicting outputs'),
    });
    expect(reporter.step).not.toHaveBeenCalled();
    await expect(fs.promises.stat(outputDirectory)).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('rejects case-only duplicate generated file paths with QraftCliError before any filesystem changes', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
    tempDirs.push(tempDir);

    const existingDir = path.join(tempDir, 'existing');
    fs.mkdirSync(existingDir, { recursive: true });
    const sentinelFile = path.join(existingDir, 'keep.txt');
    fs.writeFileSync(sentinelFile, 'untouched', 'utf-8');

    const outputDirectory = pathToFileURL(`${existingDir}${path.sep}`);
    const reporter = createReporter();

    let caught: unknown;
    try {
      await writeGeneratorFiles({
        reporter,
        fileItems: [
          { directory: outputDirectory, clean: true },
          { file: new URL('Client.ts', outputDirectory), code: 'first' },
          { file: new URL('client.ts', outputDirectory), code: 'second' },
        ],
      });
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
    expect(caught).toMatchObject({
      message: expect.stringContaining('case-insensitive filesystems'),
    });
    expect(caught).toMatchObject({
      message: expect.stringContaining('Rename one of the conflicting outputs'),
    });
    expect(reporter.step).not.toHaveBeenCalled();
    expect(fs.readFileSync(sentinelFile, 'utf-8')).toBe('untouched');
    expect(fs.existsSync(path.join(existingDir, 'Client.ts'))).toBe(false);
    expect(fs.existsSync(path.join(existingDir, 'client.ts'))).toBe(false);
  });

  it.each([
    ['schema.d.ts', 'schema.ts'],
    ['Schema.d.ts', 'schema.ts'],
    ['Schema.D.TS', 'schema.ts'],
  ])(
    'rejects TypeScript module stem collisions (%s and %s) before any filesystem changes',
    async (firstFile, secondFile) => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
      tempDirs.push(tempDir);

      const existingDir = path.join(tempDir, 'existing');
      fs.mkdirSync(existingDir, { recursive: true });
      const sentinelFile = path.join(existingDir, 'keep.txt');
      fs.writeFileSync(sentinelFile, 'untouched', 'utf-8');

      const outputDirectory = pathToFileURL(`${existingDir}${path.sep}`);
      const reporter = createReporter();

      let caught: unknown;
      try {
        await writeGeneratorFiles({
          reporter,
          fileItems: [
            { directory: outputDirectory, clean: true },
            { file: new URL(firstFile, outputDirectory), code: 'first' },
            { file: new URL(secondFile, outputDirectory), code: 'second' },
          ],
        });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(QraftCliError);
      expect(caught).toMatchObject({
        code: 'ERR_DUPLICATE_GENERATED_FILE',
        exitCode: 1,
        message: expect.stringContaining(firstFile),
      });
      expect(caught).toMatchObject({
        message: expect.stringContaining(secondFile),
      });
      expect(caught).toMatchObject({
        message: expect.stringContaining('TypeScript modules'),
      });
      expect(caught).toMatchObject({
        message: expect.stringContaining(
          'Rename one of the conflicting outputs'
        ),
      });
      expect(reporter.step).not.toHaveBeenCalled();
      expect(fs.readFileSync(sentinelFile, 'utf-8')).toBe('untouched');
      expect(fs.existsSync(path.join(existingDir, firstFile))).toBe(false);
      expect(fs.existsSync(path.join(existingDir, secondFile))).toBe(false);
    }
  );

  it('allows services.ts alongside services/index.ts and non-TS sibling files with the same stem', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
    tempDirs.push(tempDir);

    const outDirUrl = pathToFileURL(`${tempDir}${path.sep}`);
    const servicesDirUrl = new URL('services/', outDirUrl);
    const reporter = createReporter();

    const count = await writeGeneratorFiles({
      reporter,
      fileItems: [
        { directory: outDirUrl, clean: false },
        { directory: servicesDirUrl, clean: false },
        {
          file: new URL('services.ts', outDirUrl),
          code: 'export type Paths = {};\n',
        },
        {
          file: new URL('index.ts', servicesDirUrl),
          code: 'export const services = {};\n',
        },
        { file: new URL('foo.json', outDirUrl), code: '{"ok":true}\n' },
        { file: new URL('foo.ts', outDirUrl), code: 'export const foo = 1;\n' },
      ],
    });

    expect(count).toBe(4);
    expect(fs.readFileSync(path.join(tempDir, 'services.ts'), 'utf-8')).toBe(
      'export type Paths = {};\n'
    );
    expect(
      fs.readFileSync(path.join(tempDir, 'services', 'index.ts'), 'utf-8')
    ).toBe('export const services = {};\n');
    expect(fs.readFileSync(path.join(tempDir, 'foo.json'), 'utf-8')).toBe(
      '{"ok":true}\n'
    );
    expect(fs.readFileSync(path.join(tempDir, 'foo.ts'), 'utf-8')).toBe(
      'export const foo = 1;\n'
    );
  });

  it('does not collide bare sub/.ts with parent sub.ts, while colliding sub/.ts with sub/.d.ts', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
    tempDirs.push(tempDir);

    const outDirUrl = pathToFileURL(`${tempDir}${path.sep}`);
    const subDirUrl = new URL('sub/', outDirUrl);
    const reporter = createReporter();

    const count = await writeGeneratorFiles({
      reporter,
      fileItems: [
        { directory: outDirUrl, clean: false },
        { directory: subDirUrl, clean: false },
        {
          file: new URL('sub.ts', outDirUrl),
          code: 'export const parent = 1;\n',
        },
        { file: new URL('.ts', subDirUrl), code: 'export const bare = 2;\n' },
      ],
    });

    expect(count).toBe(2);
    expect(fs.readFileSync(path.join(tempDir, 'sub.ts'), 'utf-8')).toBe(
      'export const parent = 1;\n'
    );
    expect(fs.readFileSync(path.join(tempDir, 'sub', '.ts'), 'utf-8')).toBe(
      'export const bare = 2;\n'
    );

    await expect(
      writeGeneratorFiles({
        reporter: createReporter(),
        fileItems: [
          { directory: subDirUrl, clean: false },
          { file: new URL('.ts', subDirUrl), code: 'first' },
          { file: new URL('.d.ts', subDirUrl), code: 'second' },
        ],
      })
    ).rejects.toMatchObject({
      code: 'ERR_DUPLICATE_GENERATED_FILE',
    });
  });

  it('writes directories and files and returns the count of written files', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
    tempDirs.push(tempDir);

    const outDirUrl = pathToFileURL(`${tempDir}${path.sep}`);
    const reporter = createReporter();

    const count = await writeGeneratorFiles({
      reporter,
      fileItems: [
        { directory: outDirUrl, clean: false },
        { file: new URL('a.ts', outDirUrl), code: 'export const a = 1;\n' },
        { file: new URL('b.ts', outDirUrl), code: 'export const b = 2;\n' },
      ],
    });

    expect(count).toBe(2);
    expect(reporter.step).toHaveBeenCalledWith('Writing files...');
    expect(fs.readFileSync(path.join(tempDir, 'a.ts'), 'utf-8')).toBe(
      'export const a = 1;\n'
    );
    expect(fs.readFileSync(path.join(tempDir, 'b.ts'), 'utf-8')).toBe(
      'export const b = 2;\n'
    );
  });

  it('wraps write failures with cause', async () => {
    const rootCause = Object.assign(new Error('EACCES: denied'), {
      code: 'EACCES',
    });
    vi.spyOn(fs.promises, 'writeFile').mockRejectedValue(rootCause);

    const reporter = createReporter();

    let caught: unknown;
    try {
      await writeGeneratorFiles({
        reporter,
        fileItems: [
          {
            file: pathToFileURL('/tmp/qraft-fail-write.ts'),
            code: 'export {};',
          },
        ],
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toContain('file writing');
    expect((caught as Error).cause).toBe(rootCause);
  });
});

describe('setupGeneratorDirectories', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('cleans parent clean:true directories before creating nested subdirectories listed earlier', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-setup-dirs-'));
    tempDirs.push(tempDir);

    const outputDir = path.join(tempDir, 'output');
    const servicesDir = path.join(outputDir, 'services');
    fs.mkdirSync(servicesDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, 'stale.ts'), 'stale', 'utf-8');
    fs.writeFileSync(
      path.join(servicesDir, 'stale-service.ts'),
      'stale-service',
      'utf-8'
    );

    const outputDirUrl = pathToFileURL(`${outputDir}${path.sep}`);
    const servicesDirUrl = pathToFileURL(`${servicesDir}${path.sep}`);

    await setupGeneratorDirectories([
      { directory: servicesDirUrl, clean: false },
      { directory: outputDirUrl, clean: true },
    ]);

    expect(fs.existsSync(outputDir)).toBe(true);
    expect(fs.existsSync(servicesDir)).toBe(true);
    expect(fs.existsSync(path.join(outputDir, 'stale.ts'))).toBe(false);
    expect(fs.existsSync(path.join(servicesDir, 'stale-service.ts'))).toBe(
      false
    );
  });

  it('deduplicates normalized directory paths during clean and mkdir passes', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-setup-dirs-'));
    tempDirs.push(tempDir);

    const outputDir = path.join(tempDir, 'output');
    const rmSpy = vi.spyOn(fs.promises, 'rm');
    const mkdirSpy = vi.spyOn(fs.promises, 'mkdir');

    await setupGeneratorDirectories([
      { directory: pathToFileURL(`${outputDir}${path.sep}`), clean: true },
      { directory: pathToFileURL(outputDir), clean: true },
      {
        directory: pathToFileURL(path.join(outputDir, '.', '')),
        clean: false,
      },
    ]);

    expect(rmSpy).toHaveBeenCalledTimes(1);
    expect(mkdirSpy).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(outputDir)).toBe(true);
  });

  it('wraps directory cleaning and creation failures with cause', async () => {
    const cleanCause = Object.assign(new Error('EPERM: clean'), {
      code: 'EPERM',
    });
    vi.spyOn(fs.promises, 'rm').mockRejectedValueOnce(cleanCause);

    const dirUrl = pathToFileURL('/tmp/qraft-fail-dir/');

    let cleanCaught: unknown;
    try {
      await setupGeneratorDirectories([{ directory: dirUrl, clean: true }]);
    } catch (error) {
      cleanCaught = error;
    }

    expect(cleanCaught).toBeInstanceOf(Error);
    expect((cleanCaught as Error).message).toContain('directory cleaning');
    expect((cleanCaught as Error).cause).toBe(cleanCause);

    const mkdirCause = Object.assign(new Error('EACCES: mkdir'), {
      code: 'EACCES',
    });
    vi.spyOn(fs.promises, 'mkdir').mockRejectedValueOnce(mkdirCause);

    let mkdirCaught: unknown;
    try {
      await setupGeneratorDirectories([{ directory: dirUrl, clean: false }]);
    } catch (error) {
      mkdirCaught = error;
    }

    expect(mkdirCaught).toBeInstanceOf(Error);
    expect((mkdirCaught as Error).message).toContain('directory creation');
    expect((mkdirCaught as Error).cause).toBe(mkdirCause);
  });
});

describe('writeGeneratorFileItems', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes file items while skipping directory entries and returns written count', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-only-'));
    tempDirs.push(tempDir);

    const outDirUrl = pathToFileURL(`${tempDir}${path.sep}`);

    const count = await writeGeneratorFileItems([
      { directory: outDirUrl, clean: true },
      { file: new URL('first.ts', outDirUrl), code: 'export const first = 1;' },
      {
        file: new URL('second.ts', outDirUrl),
        code: 'export const second = 2;',
      },
    ]);

    expect(count).toBe(2);
    expect(fs.readFileSync(path.join(tempDir, 'first.ts'), 'utf-8')).toBe(
      'export const first = 1;'
    );
    expect(fs.readFileSync(path.join(tempDir, 'second.ts'), 'utf-8')).toBe(
      'export const second = 2;'
    );
  });
});
