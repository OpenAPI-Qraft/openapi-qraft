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
 * Supports running directly from `src/` (Vitest) and from compiled ESM `dist/`
 * (`react-client-codemod-tests`).
 *
 * @returns Raw TypeScript source text of `qraftMigrationShims.ts`.
 * @throws {Error} When `qraftMigrationShims.ts` cannot be located.
 */
function readShimFileBody(): string {
  const shimSourcePath = findShimSourcePath(
    path.dirname(fileURLToPath(import.meta.url))
  );
  if (!shimSourcePath) {
    throw new Error(
      'Unable to locate qraftMigrationShims.ts relative to shimFileBody module.'
    );
  }

  return fs.readFileSync(shimSourcePath, 'utf-8').replace(/\r\n?/g, '\n');
}

function findShimSourcePath(currentDir: string): string | undefined {
  const candidates = [
    path.join(currentDir, 'qraftMigrationShims.ts'),
    path.resolve(currentDir, '../../src/shims/qraftMigrationShims.ts'),
  ];

  return candidates.find((candidate) => fs.existsSync(candidate));
}
