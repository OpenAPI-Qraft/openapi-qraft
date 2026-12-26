import type { PluginReporter } from './cliPresenter.js';
import type { GeneratorFile } from './GeneratorFile.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QraftCliError } from './cliErrors.js';

/**
 * Prepares output directories and writes all generated files to disk.
 *
 * @returns The number of files written.
 * @throws {QraftCliError} With code `ERR_DUPLICATE_GENERATED_FILE` when multiple generated files resolve to the same output path.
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

/**
 * Validates that all generated file items resolve to unique output paths,
 * using case-insensitive comparison so collisions on case-insensitive
 * filesystems (such as macOS and Windows) are always caught.
 *
 * @throws {QraftCliError} With code `ERR_DUPLICATE_GENERATED_FILE` when two or more files resolve to the same path.
 */
export function validateUniqueGeneratorFilePaths(
  fileItems: readonly GeneratorFile[]
): void {
  const seenPaths = new Map<string, string>();

  for (const fileItem of fileItems) {
    if ('directory' in fileItem) continue;

    const resolvedPath = path.resolve(fileURLToPath(fileItem.file));
    const pathKey = resolvedPath.toLowerCase();
    const existingPath = seenPaths.get(pathKey);

    if (existingPath !== undefined) {
      const hint =
        'Rename one of the conflicting outputs (for example via `filename:`, `--openapi-types-file-name`, or `--service-name-base`).';
      const message =
        existingPath === resolvedPath
          ? `Duplicate generated file path '${resolvedPath}'. Multiple generated files resolve to the same output location. ${hint}`
          : `Duplicate generated file path '${resolvedPath}' collides with '${existingPath}' because casing-only differences collide on case-insensitive filesystems. ${hint}`;

      throw new QraftCliError(message, {
        code: 'ERR_DUPLICATE_GENERATED_FILE',
      });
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
