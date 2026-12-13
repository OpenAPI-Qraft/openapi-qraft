import type { JSCodeshift } from 'jscodeshift';
import type { ShimImportExtension } from '../config/types.js';
import type { ShimName } from './shimTemplate.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  mergeShimFileSource,
  renderShimFileSource,
  resolveShimDependencies,
} from './shimTemplate.js';

/** Options for lazily writing or incrementally updating `qraft-migration-shims.ts`. */
export interface WriteShimFileOptions {
  readonly j: JSCodeshift;
  readonly filePath: string;
  readonly shims: Iterable<ShimName>;
  readonly fileHeader?: string;
  readonly dry?: boolean;
  readonly cwd?: string;
}

/** Outcome of attempting to write or merge the migration shim file. */
export type WriteShimFileResult = 'created' | 'updated' | 'exists' | 'skipped';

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

interface LockMetadata {
  readonly pid: number;
  readonly createdAt: number;
  readonly nonce: string;
}

const WAIT_BUFFER = new Int32Array(new SharedArrayBuffer(4));
const LOCK_TIMEOUT_MS = 15_000;
const STALE_LOCK_MAX_AGE_MS = 10_000;
const STALE_LOCK_DEAD_PID_MIN_AGE_MS = 50;
const LOCK_BACKOFF_SCHEDULE_MS = [5, 10, 20] as const;
const RENAME_MAX_ATTEMPTS = 5;
const RENAME_RETRY_DELAY_MS = 15;
const WINDOWS_RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);

/**
 * Lazily creates or incrementally updates `qraft-migration-shims.ts` with only
 * the requested migration shims and their transitive helper types.
 *
 * Uses a lock-free monotonic fast-path when all requested shims already exist,
 * cross-process lockfiles with stale recovery for concurrent `jscodeshift`
 * workers, and atomic temp-file writes. Skips all filesystem side effects when
 * `dry` is `true` or `shims` is empty.
 *
 * @returns `'created'` if a new file was written, `'updated'` if missing shims were merged, `'exists'` if all requested shims already existed, or `'skipped'` on dry runs or empty shim sets.
 * @throws {Error} Propagates parser errors on malformed existing shim files, lock acquisition timeouts, or filesystem errors.
 */
export function writeShimFile(
  options: WriteShimFileOptions
): WriteShimFileResult {
  if (options.dry === true) {
    return 'skipped';
  }

  const { shims: requestedShims } = resolveShimDependencies(options.shims);
  if (requestedShims.length === 0) {
    return 'skipped';
  }

  const resolvedPath = options.cwd
    ? path.resolve(options.cwd, options.filePath)
    : path.resolve(options.filePath);

  const fastPathContent = tryReadFileUtf8(resolvedPath);
  if (fastPathContent !== null) {
    const fastPathMerge = mergeShimFileSource(options.j, fastPathContent, {
      shims: requestedShims,
      fileHeader: options.fileHeader,
    });
    if (!fastPathMerge.changed) {
      return 'exists';
    }
  }

  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const lockPath = path.join(
    path.dirname(resolvedPath),
    `.${path.basename(resolvedPath)}.lock`
  );
  const lockOwner = acquireFileLock(lockPath);

  try {
    const existingContent = tryReadFileUtf8(resolvedPath);
    if (existingContent === null) {
      const rendered = renderShimFileSource(options.j, {
        shims: requestedShims,
        fileHeader: options.fileHeader,
      });
      writeFileAtomically(resolvedPath, rendered);
      return 'created';
    }

    const merged = mergeShimFileSource(options.j, existingContent, {
      shims: requestedShims,
      fileHeader: options.fileHeader,
    });
    if (!merged.changed) {
      return 'exists';
    }

    writeFileAtomically(resolvedPath, merged.source);
    return 'updated';
  } finally {
    releaseFileLock(lockPath, lockOwner);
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

function tryReadFileUtf8(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function acquireFileLock(lockPath: string): LockMetadata {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let attempt = 0;

  while (true) {
    const metadata: LockMetadata = {
      pid: process.pid,
      createdAt: Date.now(),
      nonce: crypto.randomUUID(),
    };

    try {
      fs.writeFileSync(lockPath, JSON.stringify(metadata), {
        encoding: 'utf-8',
        flag: 'wx',
      });
      return metadata;
    } catch (error) {
      if (!isNodeError(error) || error.code !== 'EEXIST') {
        throw error;
      }

      if (tryRecoverStaleLock(lockPath)) {
        if (Date.now() < deadline) {
          continue;
        }
      }

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        throw new Error(
          `Timed out after ${LOCK_TIMEOUT_MS}ms waiting for shim lockfile "${lockPath}".`,
          { cause: error }
        );
      }

      const scheduleDelay =
        LOCK_BACKOFF_SCHEDULE_MS[
          Math.min(attempt, LOCK_BACKOFF_SCHEDULE_MS.length - 1)
        ] ?? 20;
      attempt += 1;
      sleepSync(Math.min(scheduleDelay, remainingMs));
    }
  }
}

function tryRecoverStaleLock(lockPath: string): boolean {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(lockPath);
  } catch (error) {
    return isNodeError(error) && error.code === 'ENOENT';
  }

  const mtimeAgeMs = Math.max(0, Date.now() - stat.mtimeMs);

  let raw: string;
  try {
    raw = fs.readFileSync(lockPath, 'utf-8');
  } catch (error) {
    return isNodeError(error) && error.code === 'ENOENT';
  }

  const parsed = parseLockMetadata(raw);
  if (!isLockMetadataStale(parsed, mtimeAgeMs)) {
    return false;
  }

  const stalePath = `${lockPath}.stale.${process.pid}.${crypto.randomUUID()}`;
  try {
    fs.renameSync(lockPath, stalePath);
  } catch (error) {
    return isNodeError(error) && error.code === 'ENOENT';
  }

  safeUnlink(stalePath);
  return true;
}

function isLockMetadataStale(
  parsed: LockMetadata | null,
  mtimeAgeMs: number
): boolean {
  if (parsed === null) {
    return mtimeAgeMs > STALE_LOCK_MAX_AGE_MS;
  }

  const ageMs = Math.max(
    mtimeAgeMs,
    Math.max(0, Date.now() - parsed.createdAt)
  );
  return (
    ageMs > STALE_LOCK_MAX_AGE_MS ||
    (ageMs >= STALE_LOCK_DEAD_PID_MIN_AGE_MS && !isProcessAlive(parsed.pid))
  );
}

function parseLockMetadata(raw: string): LockMetadata | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const pid =
    'pid' in value &&
    typeof value.pid === 'number' &&
    Number.isInteger(value.pid) &&
    value.pid > 0
      ? value.pid
      : null;
  const createdAt =
    'createdAt' in value &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt)
      ? value.createdAt
      : null;

  if (pid === null || createdAt === null) {
    return null;
  }

  const nonce =
    'nonce' in value && typeof value.nonce === 'string' ? value.nonce : '';

  return { pid, createdAt, nonce };
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (isNodeError(error) && error.code === 'ESRCH') {
      return false;
    }
    return true;
  }
}

function releaseFileLock(lockPath: string, owner: LockMetadata): void {
  try {
    const raw = fs.readFileSync(lockPath, 'utf-8');
    const parsed = parseLockMetadata(raw);
    if (parsed === null || parsed.nonce !== owner.nonce) {
      return;
    }
    safeUnlink(lockPath);
  } catch {
    // Ignore cleanup errors when lockfile is already absent or unrecoverable.
  }
}

function writeFileAtomically(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  const baseName = path.basename(targetPath);
  const tempPath = path.join(
    dir,
    `.${baseName}.tmp.${process.pid}.${crypto.randomUUID()}`
  );
  let renamed = false;

  try {
    fs.writeFileSync(tempPath, content, {
      encoding: 'utf-8',
      flag: 'wx',
    });
    renameWithWindowsRetry(tempPath, targetPath);
    renamed = true;
  } finally {
    if (!renamed) {
      safeUnlink(tempPath);
    }
  }
}

function renameWithWindowsRetry(sourcePath: string, targetPath: string): void {
  for (let attempt = 0; attempt < RENAME_MAX_ATTEMPTS; attempt += 1) {
    try {
      fs.renameSync(sourcePath, targetPath);
      return;
    } catch (error) {
      const isLastAttempt = attempt === RENAME_MAX_ATTEMPTS - 1;
      if (
        isLastAttempt ||
        !isNodeError(error) ||
        error.code === undefined ||
        !WINDOWS_RETRYABLE_RENAME_CODES.has(error.code)
      ) {
        throw error;
      }
      sleepSync(RENAME_RETRY_DELAY_MS);
    }
  }
}

function safeUnlink(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Best-effort cleanup of temporary or lock files.
  }
}

function sleepSync(ms: number): void {
  if (ms <= 0) {
    return;
  }
  Atomics.wait(WAIT_BUFFER, 0, 0, ms);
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
