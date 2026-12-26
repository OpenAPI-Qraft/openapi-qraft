import type { PluginReporter } from './cliPresenter.js';
import type { GeneratorFile } from './GeneratorFile.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Prepares output directories and writes all generated files to disk.
 *
 * @returns The number of files written.
 * @throws {Error} When cleaning/creating a directory or writing a file fails, with the original error as `cause`.
 */
export async function writeGeneratorFiles({
  reporter,
  fileItems,
}: {
  reporter: PluginReporter;
  fileItems: GeneratorFile[];
}): Promise<number> {
  validateUniqueGeneratorFilePaths(fileItems);
  reporter.step('Writing files...');
  await setupDirectories(fileItems);
  return await writeFiles(fileItems);
}

function validateUniqueGeneratorFilePaths(fileItems: GeneratorFile[]): void {
  const seenPaths = new Map<string, string>();

  for (const fileItem of fileItems) {
    if ('directory' in fileItem) continue;

    const resolvedPath = path.resolve(fileURLToPath(fileItem.file));
    const pathKey =
      process.platform === 'win32' ? resolvedPath.toLowerCase() : resolvedPath;
    const existingPath = seenPaths.get(pathKey);

    if (existingPath !== undefined) {
      throw new Error(
        `Duplicate generated file path '${resolvedPath}'. Multiple generated files resolve to the same output location.`
      );
    }

    seenPaths.set(pathKey, resolvedPath);
  }
}

async function setupDirectories(fileItems: GeneratorFile[]): Promise<void> {
  for (const fileItem of fileItems) {
    if (!('directory' in fileItem)) continue;

    if (fileItem.clean) {
      try {
        await fs.promises.rm(fileItem.directory, {
          recursive: true,
          force: true,
        });
      } catch (error) {
        throw new Error(
          `Error occurred during "${fileItem.directory.pathname}" directory cleaning`,
          { cause: error }
        );
      }
    }

    try {
      await fs.promises.mkdir(fileItem.directory, { recursive: true });
    } catch (error) {
      throw new Error(
        `Error occurred during "${fileItem.directory.pathname}" directory creation`,
        { cause: error }
      );
    }
  }
}

async function writeFiles(fileItems: GeneratorFile[]): Promise<number> {
  let writtenCount = 0;

  for (const fileItem of fileItems) {
    if ('directory' in fileItem) continue;

    const { file, code } = fileItem;

    try {
      await fs.promises.writeFile(file, code, {
        encoding: 'utf-8',
      });
      writtenCount += 1;
    } catch (error) {
      throw new Error(`Error occurred during "${file.pathname}" file writing`, {
        cause: error,
      });
    }
  }

  return writtenCount;
}
