import type { PluginReporter } from './cliPresenter.js';
import type { GeneratorFile } from './GeneratorFile.js';
import fs from 'node:fs';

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
  reporter.step('Writing files...');
  await setupDirectories(fileItems);
  return await writeFiles(fileItems);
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
