import type { ShimImportExtension } from '../config/types.js';
import fs from 'node:fs';
import path from 'node:path';
import { renderShimFileSource } from './shimTemplate.js';

/** Options for lazily writing the generated `qraft-migration-shims.ts` file. */
export interface WriteShimFileOptions {
  readonly filePath: string;
  readonly fileHeader?: string;
  readonly dry?: boolean;
  readonly cwd?: string;
}

/** Outcome of attempting to write the migration shim file. */
export type WriteShimFileResult = 'created' | 'exists' | 'skipped';

/** Options for computing the import specifier pointing to the migration shim file. */
export interface ResolveShimImportSpecifierOptions {
  readonly sourceFilePath: string;
  readonly shim: {
    readonly filePath: string;
    readonly importFrom?: string;
    readonly importExtension?: ShimImportExtension;
  };
  readonly cwd?: string;
}

/**
 * Lazily and atomically creates `qraft-migration-shims.ts` if it does not already exist.
 *
 * Uses `flag: 'wx'` so concurrent `jscodeshift` worker processes never overwrite an
 * existing (potentially user-narrowed) shim file, and skips all filesystem side effects
 * when `dry` is `true`.
 *
 * @returns `'created'` if the file was written, `'exists'` if it already existed, or `'skipped'` on dry runs.
 * @throws {Error} Re-throws any filesystem error other than `EEXIST`.
 */
export function writeShimFile(
  options: WriteShimFileOptions
): WriteShimFileResult {
  if (options.dry === true) {
    return 'skipped';
  }

  const resolvedPath = options.cwd
    ? path.resolve(options.cwd, options.filePath)
    : path.resolve(options.filePath);

  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  try {
    fs.writeFileSync(resolvedPath, renderShimFileSource(options.fileHeader), {
      encoding: 'utf-8',
      flag: 'wx',
    });
    return 'created';
  } catch (error) {
    if (isNodeError(error) && error.code === 'EEXIST') {
      return 'exists';
    }
    throw error;
  }
}

/**
 * Computes the module import specifier for `qraft-migration-shims` from a transformed source file.
 *
 * Returns `shim.importFrom` verbatim when configured; otherwise computes a POSIX relative path
 * from `dirname(sourceFilePath)` to `shim.filePath` with the configured `shim.importExtension`.
 *
 * @returns Module specifier suitable for an ES `import` declaration.
 */
export function resolveShimImportSpecifier(
  options: ResolveShimImportSpecifierOptions
): string {
  const configuredAlias = options.shim.importFrom?.trim();
  if (configuredAlias) {
    return configuredAlias;
  }

  const sourceFilePath = options.cwd
    ? path.resolve(options.cwd, options.sourceFilePath)
    : path.resolve(options.sourceFilePath);
  const shimFilePath = options.cwd
    ? path.resolve(options.cwd, options.shim.filePath)
    : path.resolve(options.shim.filePath);

  const rawRelative = path.relative(path.dirname(sourceFilePath), shimFilePath);
  const posixRelative = rawRelative
    .split(path.sep)
    .join('/')
    .replaceAll('\\', '/');

  const withExtension = applyImportExtension(
    posixRelative,
    options.shim.importExtension ?? ''
  );

  if (
    path.isAbsolute(rawRelative) ||
    withExtension.startsWith('./') ||
    withExtension.startsWith('../') ||
    withExtension.startsWith('/') ||
    /^[A-Za-z]:\//.test(withExtension)
  ) {
    return withExtension;
  }

  return `./${withExtension}`;
}

function applyImportExtension(
  posixPath: string,
  extension: ShimImportExtension
): string {
  if (posixPath.endsWith('.mts')) {
    if (extension === '.js') {
      return `${posixPath.slice(0, -4)}.mjs`;
    }
    if (extension === '.ts') {
      return posixPath;
    }
    return posixPath.slice(0, -4);
  }

  if (posixPath.endsWith('.cts')) {
    if (extension === '.js') {
      return `${posixPath.slice(0, -4)}.cjs`;
    }
    if (extension === '.ts') {
      return posixPath;
    }
    return posixPath.slice(0, -4);
  }

  if (posixPath.endsWith('.tsx')) {
    if (extension === '.ts') {
      return posixPath;
    }
    return `${posixPath.slice(0, -4)}${extension}`;
  }

  if (posixPath.endsWith('.ts')) {
    return `${posixPath.slice(0, -3)}${extension}`;
  }

  return `${posixPath}${extension}`;
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}
