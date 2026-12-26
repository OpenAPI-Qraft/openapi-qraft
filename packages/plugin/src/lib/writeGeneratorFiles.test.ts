import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QraftCliError } from './cliErrors.js';
import { writeGeneratorFiles } from './writeGeneratorFiles.js';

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
