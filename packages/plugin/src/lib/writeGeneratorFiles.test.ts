import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeGeneratorFiles } from './writeGeneratorFiles.js';

describe('writeGeneratorFiles', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes directories and files and returns the count of written files', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-write-'));
    tempDirs.push(tempDir);

    const outDirUrl = pathToFileURL(`${tempDir}${path.sep}`);
    const reporter = {
      start: vi.fn(),
      update: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      succeed: vi.fn(),
      fail: vi.fn(),
      stop: vi.fn(),
    };

    const count = await writeGeneratorFiles({
      reporter,
      fileItems: [
        { directory: outDirUrl, clean: false },
        { file: new URL('a.ts', outDirUrl), code: 'export const a = 1;\n' },
        { file: new URL('b.ts', outDirUrl), code: 'export const b = 2;\n' },
      ],
    });

    expect(count).toBe(2);
    expect(reporter.start).toHaveBeenCalledWith('Writing files...');
    expect(reporter.fail).not.toHaveBeenCalled();
    expect(fs.readFileSync(path.join(tempDir, 'a.ts'), 'utf-8')).toBe(
      'export const a = 1;\n'
    );
    expect(fs.readFileSync(path.join(tempDir, 'b.ts'), 'utf-8')).toBe(
      'export const b = 2;\n'
    );
  });

  it('wraps write failures with cause without calling reporter.fail', async () => {
    const rootCause = Object.assign(new Error('EACCES: denied'), {
      code: 'EACCES',
    });
    vi.spyOn(fs.promises, 'writeFile').mockRejectedValue(rootCause);

    const reporter = {
      start: vi.fn(),
      update: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      succeed: vi.fn(),
      fail: vi.fn(),
      stop: vi.fn(),
    };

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
    expect(reporter.fail).not.toHaveBeenCalled();
  });
});
