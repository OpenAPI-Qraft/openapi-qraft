import type { PluginReporter } from './cliPresenter.js';
import type { GeneratorFile } from './GeneratorFile.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QraftCliError } from './cliErrors.js';
import {
  isTypeScriptFileName,
  stripTypeScriptExtension,
} from './generatedFilename.js';

const DUPLICATE_FILE_HINT =
  'Rename one of the conflicting outputs (for example via `filename:`, `--openapi-types-file-name`, or `--service-name-base`).';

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
  fileItems: readonly GeneratorFile[];
}): Promise<number> {
  validateUniqueGeneratorFilePaths(fileItems);
  reporter.step('Writing files...');
  await setupGeneratorDirectories(fileItems);
  return await writeGeneratorFileItems(fileItems);
}

/**
 * Validates that all generated file items resolve to unique output paths,
 * using case-insensitive comparison so collisions on case-insensitive
 * filesystems (such as macOS and Windows) are always caught, and also rejects
 * `.ts` / `.d.ts` TypeScript module stem collisions in the same directory.
 *
 * @throws {QraftCliError} With code `ERR_DUPLICATE_GENERATED_FILE` when two or more files resolve to the same path or colliding TypeScript module stem.
 */
export function validateUniqueGeneratorFilePaths(
  fileItems: readonly GeneratorFile[]
): void {
  const seenPaths = new Map<string, string>();
  const seenTypeScriptModuleStems = new Map<string, string>();

  for (const fileItem of fileItems) {
    if ('directory' in fileItem) continue;

    const resolvedPath = path.resolve(fileURLToPath(fileItem.file));
    const pathKey = resolvedPath.toLowerCase();
    const existingPath = seenPaths.get(pathKey);

    if (existingPath !== undefined) {
      const message =
        existingPath === resolvedPath
          ? `Duplicate generated file path '${resolvedPath}'. Multiple generated files resolve to the same output location. ${DUPLICATE_FILE_HINT}`
          : `Duplicate generated file path '${resolvedPath}' collides with '${existingPath}' because casing-only differences collide on case-insensitive filesystems. ${DUPLICATE_FILE_HINT}`;

      throw new QraftCliError(message, {
        code: 'ERR_DUPLICATE_GENERATED_FILE',
      });
    }

    seenPaths.set(pathKey, resolvedPath);

    const lowerBasename = path.basename(pathKey);
    if (isTypeScriptFileName(lowerBasename)) {
      const moduleStemKey = `${path.dirname(pathKey)}\0${stripTypeScriptExtension(lowerBasename)}`;
      const existingModulePath = seenTypeScriptModuleStems.get(moduleStemKey);

      if (existingModulePath !== undefined) {
        throw new QraftCliError(
          `Duplicate generated TypeScript module '${resolvedPath}' collides with '${existingModulePath}' because '.ts' and '.d.ts' files with the same basename collide as TypeScript modules in the same directory. ${DUPLICATE_FILE_HINT}`,
          {
            code: 'ERR_DUPLICATE_GENERATED_FILE',
          }
        );
      }

      seenTypeScriptModuleStems.set(moduleStemKey, resolvedPath);
    }
  }
}

/**
 * Prepares output directories for all generated items in two passes:
 * cleans all directories marked with `clean: true` first, then creates all
 * required directories.
 *
 * @remarks
 * Running clean operations before directory creation ensures that a parent
 * directory with `clean: true` cannot delete a nested subdirectory listed
 * earlier by another plugin. Duplicate directory paths are deduplicated by
 * their resolved filesystem path in each pass.
 *
 * @throws {Error} When cleaning or creating a directory fails, with the original error as `cause`.
 */
export async function setupGeneratorDirectories(
  fileItems: readonly GeneratorFile[]
): Promise<void> {
  const cleanedPaths = new Set<string>();

  for (const fileItem of fileItems) {
    if (!('directory' in fileItem) || !fileItem.clean) continue;

    const resolvedPath = path.resolve(fileURLToPath(fileItem.directory));
    if (cleanedPaths.has(resolvedPath)) continue;
    cleanedPaths.add(resolvedPath);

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

  const createdPaths = new Set<string>();

  for (const fileItem of fileItems) {
    if (!('directory' in fileItem)) continue;

    const resolvedPath = path.resolve(fileURLToPath(fileItem.directory));
    if (createdPaths.has(resolvedPath)) continue;
    createdPaths.add(resolvedPath);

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

/**
 * Writes all generated file items to disk, skipping directory entries.
 *
 * @returns The number of files written.
 * @throws {Error} When writing a file fails, with the original error as `cause`.
 */
export async function writeGeneratorFileItems(
  fileItems: readonly GeneratorFile[]
): Promise<number> {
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
