import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { writeGeneratorFiles } from './writeGeneratorFiles.js';

const spinner = { text: '' } as Parameters<
  typeof writeGeneratorFiles
>[0]['spinner'];

describe('writeGeneratorFiles', () => {
  const temporaryDirectories: string[] = [];

  const createTemporaryDirectory = async () => {
    const directory = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'qraft-write-generator-files-')
    );
    temporaryDirectories.push(directory);
    return directory;
  };

  afterEach(async () => {
    await Promise.all(
      temporaryDirectories
        .splice(0)
        .map((directory) =>
          fs.promises.rm(directory, { recursive: true, force: true })
        )
    );
  });

  test('rejects duplicate generated file paths before writing or creating directories', async () => {
    const directory = await createTemporaryDirectory();
    const outputDirectory = new URL(
      'output/',
      pathToFileURL(directory + path.sep)
    );

    await expect(
      writeGeneratorFiles({
        spinner,
        fileItems: [
          { directory: outputDirectory, clean: true },
          { file: new URL('schema.ts', outputDirectory), code: 'first' },
          {
            file: pathToFileURL(path.join(directory, 'output', 'schema.ts')),
            code: 'second',
          },
        ],
      })
    ).rejects.toThrow('Duplicate generated file path');

    await expect(fs.promises.stat(outputDirectory)).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  test('writes distinct generated files', async () => {
    const directory = await createTemporaryDirectory();
    const outputDirectory = new URL(
      'output/',
      pathToFileURL(directory + path.sep)
    );
    const firstFile = new URL('first.ts', outputDirectory);
    const secondFile = new URL('second.ts', outputDirectory);

    await writeGeneratorFiles({
      spinner,
      fileItems: [
        { directory: outputDirectory, clean: true },
        { file: firstFile, code: 'first' },
        { file: secondFile, code: 'second' },
      ],
    });

    await expect(fs.promises.readFile(firstFile, 'utf8')).resolves.toBe(
      'first'
    );
    await expect(fs.promises.readFile(secondFile, 'utf8')).resolves.toBe(
      'second'
    );
  });
});
