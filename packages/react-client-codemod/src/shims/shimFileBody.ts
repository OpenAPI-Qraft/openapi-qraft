import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Raw TypeScript source body of `qraft-migration-shims.ts` (without file header),
 * read from `qraftMigrationShims.ts` in Node/Vitest and inlined at build time by
 * Rollup for the standalone CJS codemod bundle.
 */
export const SHIM_FILE_BODY: string = readShimFileBody();

/**
 * Loads the raw TypeScript source of `qraftMigrationShims.ts` with normalized LF line endings.
 *
 * @remarks
 * Supports running directly from `src/` (Vitest), compiled ESM `dist/` (`react-client-codemod-tests`),
 * and ad-hoc CommonJS compilations in temporary directories that symlink workspace `node_modules`.
 *
 * @returns Raw TypeScript source text of `qraftMigrationShims.ts`.
 * @throws {Error} When `qraftMigrationShims.ts` cannot be located.
 */
function readShimFileBody(): string {
  const shimSourcePath = findShimSourcePath(getCurrentModuleDir());
  if (!shimSourcePath) {
    throw new Error(
      'Unable to locate qraftMigrationShims.ts relative to shimFileBody module.'
    );
  }

  return fs.readFileSync(shimSourcePath, 'utf-8').replace(/\r\n?/g, '\n');
}

function findShimSourcePath(currentDir: string): string | undefined {
  const directCandidates = [
    path.join(currentDir, 'qraftMigrationShims.ts'),
    path.resolve(currentDir, '../../src/shims/qraftMigrationShims.ts'),
  ];

  for (const candidate of directCandidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  let dir = currentDir;
  while (true) {
    const workspaceCandidate = path.join(
      dir,
      'node_modules',
      '@openapi-qraft',
      'react-client-codemod',
      'src',
      'shims',
      'qraftMigrationShims.ts'
    );
    if (fs.existsSync(workspaceCandidate)) {
      return workspaceCandidate;
    }

    const parentDir = path.dirname(dir);
    if (parentDir === dir) {
      return undefined;
    }
    dir = parentDir;
  }
}

function getCurrentModuleDir(): string {
  if (typeof __dirname === 'string') {
    return __dirname;
  }

  let fileName: string | undefined;
  const originalPrepareStackTrace = Error.prepareStackTrace;
  try {
    Error.prepareStackTrace = (_err, stackTraces) => {
      fileName = stackTraces[0]?.getFileName() ?? undefined;
      return '';
    };
    void new Error().stack;
  } finally {
    Error.prepareStackTrace = originalPrepareStackTrace;
  }

  if (!fileName) {
    throw new Error('Unable to determine shimFileBody module directory.');
  }

  const filePath = fileName.startsWith('file://')
    ? fileURLToPath(fileName)
    : fileName;
  return path.dirname(filePath);
}
