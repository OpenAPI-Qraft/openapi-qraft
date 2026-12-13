import type {
  MergeShimFileOptions,
  MergeShimFileResult,
  RenderShimFileOptions,
  ResolvedShimDependencies,
  ShimName,
} from '../shims/shimTemplate.js';
import type {
  ResolveShimImportSpecifierOptions,
  WriteShimFileOptions,
  WriteShimFileResult,
} from '../shims/writeShimFile.js';
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SHIM_FILE_HEADER,
  mergeShimFileSource,
  renderShimFileSource,
  resolveShimDependencies,
  SHIM_NAMES,
} from '../shims/shimTemplate.js';
import {
  resolveShimImportSpecifier,
  writeShimFile,
} from '../shims/writeShimFile.js';
import { createTempDir, dedent } from './testUtils.js';

const j = jscodeshiftModule.withParser('tsx');

describe('shims/shimTemplate', () => {
  it('resolves direct and transitive shim and helper-type dependencies in canonical order', () => {
    const empty: ResolvedShimDependencies = resolveShimDependencies([]);
    expect(empty).toEqual({ shims: [], helperTypes: [] });

    const singleWithTransitive = resolveShimDependencies([
      'qraftShimWithInfinitePages',
    ]);
    expect(singleWithTransitive).toEqual({
      shims: ['qraftShimWithInfinitePages'],
      helperTypes: ['ExtractInfinitePagesValue', 'ExtractInfinitePages'],
    });

    const deduplicatedCanonical = resolveShimDependencies([
      'qraftShimQueryFilter',
      'qraftShimSplitQueryOptions',
      'qraftShimQueryFilter',
      'qraftShimQueryParams',
    ]);
    expect(deduplicatedCanonical).toEqual({
      shims: [
        'qraftShimQueryParams',
        'qraftShimSplitQueryOptions',
        'qraftShimQueryFilter',
      ],
      helperTypes: [
        'RegularOperationQueryKeyTuple',
        'DistributiveOmit',
        'SplitOptionsRest',
        'ExtractLegacyQueryOptionsParams',
      ],
    });
  });

  it('renders all six self-contained deprecated shims by default and supports subsets', () => {
    const expectedNames: readonly ShimName[] = [
      'qraftShimQueryParams',
      'qraftShimInfiniteQueryParams',
      'qraftShimSplitQueryOptions',
      'qraftShimSplitInfiniteQueryOptions',
      'qraftShimWithInfinitePages',
      'qraftShimQueryFilter',
    ];

    const fullSource = renderShimFileSource(j);
    expect(SHIM_NAMES).toEqual(expectedNames);
    expect(fullSource.startsWith(`${DEFAULT_SHIM_FILE_HEADER}\n\n`)).toBe(true);
    expect(fullSource).not.toMatch(/eslint-disable|biome-ignore|oxlint|tslint/);
    expect(fullSource.endsWith('\n')).toBe(true);
    expect(fullSource.endsWith('\n\n')).toBe(false);
    expect(fullSource).not.toMatch(/^\s*import\b/m);
    expect(fullSource).not.toContain('AnyDataTag');

    for (const shimName of SHIM_NAMES) {
      expect(fullSource).toMatch(new RegExp(`export function ${shimName}\\b`));
      const exportIndex = fullSource.indexOf(`export function ${shimName}`);
      const precedingChunk = fullSource.slice(
        Math.max(0, exportIndex - 1200),
        exportIndex
      );
      expect(precedingChunk).toContain('@deprecated');
      expect(precedingChunk).toContain('How to remove this shim:');
    }

    const emptySource = renderShimFileSource(j, { shims: [] });
    expect(emptySource).toBe('');

    const subsetOptions: RenderShimFileOptions = {
      shims: ['qraftShimQueryFilter'],
    };
    const subsetSource = renderShimFileSource(j, subsetOptions);
    expect(subsetSource).toContain('type DistributiveOmit');
    expect(subsetSource).toContain('type SplitOptionsRest');
    expect(subsetSource).toContain('export function qraftShimQueryFilter');
    expect(subsetSource).not.toContain('RegularOperationQueryKeyTuple');
    expect(subsetSource).not.toContain('qraftShimQueryParams');
    expect(subsetSource).not.toContain('ExtractInfinitePages');
    expect(() => j(subsetSource)).not.toThrow();
  });

  it('renders configurable file headers, normalizes newlines, and omits header when empty', () => {
    const fullDefault = renderShimFileSource(j);
    expect(renderShimFileSource(j, undefined)).toBe(fullDefault);
    expect(renderShimFileSource(j, { fileHeader: undefined })).toBe(
      fullDefault
    );

    const noHeader = renderShimFileSource(j, { fileHeader: '' });
    expect(noHeader.startsWith('type RegularOperationQueryKeyTuple')).toBe(
      true
    );
    expect(renderShimFileSource(j, { fileHeader: '   \n\n' })).toBe(noHeader);

    const eslintHeader = renderShimFileSource(j, {
      fileHeader: '/* eslint-disable */',
    });
    expect(
      eslintHeader.startsWith(
        '/* eslint-disable */\n\ntype RegularOperationQueryKeyTuple'
      )
    ).toBe(true);

    const biomeHeader = renderShimFileSource(j, {
      fileHeader: '// biome-ignore-all lint: temporary migration shims',
    });
    expect(
      biomeHeader.startsWith(
        '// biome-ignore-all lint: temporary migration shims\n\ntype RegularOperationQueryKeyTuple'
      )
    ).toBe(true);

    expect(
      renderShimFileSource(j, { fileHeader: '/* eslint-disable */\n' })
    ).toBe(eslintHeader);
    expect(
      renderShimFileSource(j, { fileHeader: '/* eslint-disable */\n\n\n' })
    ).toBe(eslintHeader);
    expect(
      renderShimFileSource(j, { fileHeader: '// line 1\r\n// line 2\r\n' })
    ).toBe(`// line 1\n// line 2\n\n${noHeader}`);
  });
});

describe('shims/mergeShimFileSource', () => {
  it('handles empty, whitespace, comment-only files, empty shim requests, and syntax errors', () => {
    const emptyMerge = mergeShimFileSource(j, '   \n\t\n', {
      shims: ['qraftShimQueryParams'],
      fileHeader: '// header',
    });
    expect(emptyMerge).toEqual({
      source: renderShimFileSource(j, {
        shims: ['qraftShimQueryParams'],
        fileHeader: '// header',
      }),
      changed: true,
      addedShims: ['qraftShimQueryParams'],
    });

    const commentOnly = '// preserved file banner\n/* keep me */\n';
    const commentMerge = mergeShimFileSource(j, commentOnly, {
      shims: ['qraftShimQueryParams'],
      fileHeader: '// ignored when existing comments present',
    });
    expect(commentMerge.changed).toBe(true);
    expect(commentMerge.addedShims).toEqual(['qraftShimQueryParams']);
    expect(commentMerge.source).toBe(
      renderShimFileSource(j, {
        shims: ['qraftShimQueryParams'],
        fileHeader: commentOnly,
      })
    );

    const noopEmptyShims = mergeShimFileSource(j, commentOnly, { shims: [] });
    expect(noopEmptyShims).toEqual({
      source: commentOnly,
      changed: false,
      addedShims: [],
    });

    expect(() =>
      mergeShimFileSource(j, 'export function broken( {', {
        shims: ['qraftShimQueryParams'],
      })
    ).toThrow();
  });

  it('merges missing shims incrementally, places helper types after existing type aliases, and preserves idempotency', () => {
    const initial = renderShimFileSource(j, {
      shims: ['qraftShimQueryParams'],
      fileHeader: '// custom header',
    });

    const mergeOptions: MergeShimFileOptions = {
      shims: ['qraftShimQueryParams', 'qraftShimQueryFilter'],
    };
    const merged: MergeShimFileResult = mergeShimFileSource(
      j,
      initial,
      mergeOptions
    );

    expect(merged.changed).toBe(true);
    expect(merged.addedShims).toEqual(['qraftShimQueryFilter']);
    expect(merged.source.startsWith('// custom header\n\n')).toBe(true);
    expect(merged.source.endsWith('\n')).toBe(true);
    expect(merged.source.endsWith('\n\n')).toBe(false);

    const parsedBody = j(merged.source).find(j.Program).nodes()[0]?.body ?? [];
    expect(parsedBody[0]?.type).toBe('TSTypeAliasDeclaration');
    expect(parsedBody[1]?.type).toBe('TSTypeAliasDeclaration');
    expect(parsedBody[2]?.type).toBe('TSTypeAliasDeclaration');
    expect(merged.source.indexOf('type SplitOptionsRest')).toBeLessThan(
      merged.source.indexOf('export function qraftShimQueryParams')
    );
    expect(
      merged.source.indexOf('export function qraftShimQueryParams')
    ).toBeLessThan(
      merged.source.indexOf('export function qraftShimQueryFilter')
    );

    const secondMerge = mergeShimFileSource(j, merged.source, mergeOptions);
    expect(secondMerge).toEqual({
      source: merged.source,
      changed: false,
      addedShims: [],
    });
  });

  it('never prepends before body[0] when no type alias exists, preserving leading comments', () => {
    const existing = dedent`
      // Leading header attached to first statement
      export function qraftShimQueryParams<T>(input: T): T {
        return input;
      }
    `;

    const merged = mergeShimFileSource(j, existing, {
      shims: ['qraftShimQueryParams', 'qraftShimWithInfinitePages'],
    });

    expect(merged.changed).toBe(true);
    expect(merged.addedShims).toEqual(['qraftShimWithInfinitePages']);
    expect(
      merged.source.startsWith(
        '// Leading header attached to first statement\n'
      )
    ).toBe(true);
    expect(
      merged.source.indexOf('export function qraftShimQueryParams')
    ).toBeLessThan(merged.source.indexOf('type ExtractInfinitePagesValue'));
    expect(merged.source.indexOf('type ExtractInfinitePages')).toBeLessThan(
      merged.source.indexOf('export function qraftShimWithInfinitePages')
    );
  });

  it('preserves user-narrowed shims without re-adding deleted helper types', () => {
    const narrowedShim = dedent`
      // Narrowed by team
      export function qraftShimQueryParams(input: { readonly id: string }) {
        return input;
      }
    `;

    const sameShimMerge = mergeShimFileSource(j, narrowedShim, {
      shims: ['qraftShimQueryParams'],
    });
    expect(sameShimMerge).toEqual({
      source: narrowedShim,
      changed: false,
      addedShims: [],
    });

    const addOtherShimMerge = mergeShimFileSource(j, narrowedShim, {
      shims: ['qraftShimQueryParams', 'qraftShimQueryFilter'],
    });
    expect(addOtherShimMerge.changed).toBe(true);
    expect(addOtherShimMerge.addedShims).toEqual(['qraftShimQueryFilter']);
    expect(addOtherShimMerge.source).not.toContain(
      'RegularOperationQueryKeyTuple'
    );
    expect(addOtherShimMerge.source).toContain('type DistributiveOmit');
    expect(addOtherShimMerge.source).toContain('type SplitOptionsRest');
    expect(addOtherShimMerge.source).toContain(
      'export function qraftShimQueryFilter'
    );
  });

  it('detects runtime and type declarations accurately across export, import, and alias forms', () => {
    // export type { shim } and export { type shim } must NOT satisfy runtime shims
    const typeOnlyExportSource = dedent`
      type qraftShimQueryParams = unknown;
      export type { qraftShimQueryParams };
      export { type qraftShimInfiniteQueryParams } from './other';
    `;
    const fromTypeOnlyExport = mergeShimFileSource(j, typeOnlyExportSource, {
      shims: ['qraftShimQueryParams', 'qraftShimInfiniteQueryParams'],
    });
    expect(fromTypeOnlyExport.changed).toBe(true);
    expect(fromTypeOnlyExport.addedShims).toEqual([
      'qraftShimQueryParams',
      'qraftShimInfiniteQueryParams',
    ]);

    // import type must NOT satisfy runtime shims, while value import DOES;
    // import type / aliased import DOES satisfy helper type declarations.
    const importsSource = dedent`
      import type { qraftShimQueryParams } from './other';
      import { type qraftShimInfiniteQueryParams, helperImpl as qraftShimSplitQueryOptions } from './other';
      import type { RegularOperationQueryKeyTuple, ExtractLegacyQueryOptionsParams } from './types';
      import { type AliasHelper as SplitOptionsRest, type DistributiveOmit } from './types';
    `;
    const fromImports = mergeShimFileSource(j, importsSource, {
      shims: [
        'qraftShimQueryParams',
        'qraftShimInfiniteQueryParams',
        'qraftShimSplitQueryOptions',
      ],
    });
    expect(fromImports.changed).toBe(true);
    expect(fromImports.addedShims).toEqual([
      'qraftShimQueryParams',
      'qraftShimInfiniteQueryParams',
    ]);
    expect(fromImports.source).toContain('type InfiniteOperationQueryKeyTuple');
    // Already imported via import type / aliased type import
    expect(fromImports.source).not.toMatch(
      /type RegularOperationQueryKeyTuple =/
    );
    expect(fromImports.source).not.toMatch(/type DistributiveOmit =/);

    // Re-export aliases, bare declarations, and destructured variables
    const declarationsAndReexports = dedent`
      export { impl as qraftShimQueryParams } from './other';
      export { qraftShimInfiniteQueryParams as renamedOut } from './other';
      export const qraftShimSplitQueryOptions = () => [undefined, {}];
      export const { qraftShimSplitInfiniteQueryOptions } = helpers;
      export class qraftShimWithInfinitePages {}
      export declare function qraftShimQueryFilter(): void;
      export type CustomExportedType = string;
      export interface RegularOperationQueryKeyTuple {}
      export enum DistributiveOmit { A }
    `;
    const fromDecls = mergeShimFileSource(j, declarationsAndReexports, {
      shims: SHIM_NAMES,
    });
    expect(fromDecls.changed).toBe(true);
    // qraftShimInfiniteQueryParams was aliased away to renamedOut -> still missing
    expect(fromDecls.addedShims).toEqual(['qraftShimInfiniteQueryParams']);
  });

  it('preserves CRLF line endings and guarantees a single trailing newline', () => {
    const crlfExisting =
      '// Header\r\nexport function qraftShimQueryParams(x: unknown) {\r\n  return x;\r\n}';
    const merged = mergeShimFileSource(j, crlfExisting, {
      shims: ['qraftShimQueryParams', 'qraftShimInfiniteQueryParams'],
    });
    expect(merged.changed).toBe(true);
    expect(merged.source.includes('\r\n')).toBe(true);
    expect(/(?<!\r)\n/.test(merged.source)).toBe(false);
    expect(merged.source.endsWith('\r\n')).toBe(true);
    expect(merged.source.endsWith('\r\n\r\n')).toBe(false);

    const crlfCommentOnly = '/* eslint-disable */\r\n';
    const mergedCommentOnly = mergeShimFileSource(j, crlfCommentOnly, {
      shims: ['qraftShimQueryParams'],
    });
    expect(/(?<!\r)\n/.test(mergedCommentOnly.source)).toBe(false);
    expect(mergedCommentOnly.source.endsWith('\r\n')).toBe(true);
  });
});

describe('shims/writeShimFile', () => {
  it('lazily creates nested directories and writes only requested shims atomically', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const shimPath = path.join(
      rootDir,
      'src',
      'api',
      'generated',
      'qraft-migration-shims.ts'
    );

    const options: WriteShimFileOptions = {
      j,
      filePath: shimPath,
      shims: ['qraftShimQueryParams'],
    };
    const result: WriteShimFileResult = writeShimFile(options);

    expect(result).toBe('created');
    expect(fs.existsSync(shimPath)).toBe(true);
    expect(fs.readFileSync(shimPath, 'utf-8')).toBe(
      renderShimFileSource(j, { shims: ['qraftShimQueryParams'] })
    );
    expect(fs.readdirSync(path.dirname(shimPath))).toEqual([
      'qraft-migration-shims.ts',
    ]);
  });

  it('resolves relative filePath against cwd', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');

    const result = writeShimFile({
      j,
      filePath: './src/api/qraft-migration-shims.ts',
      shims: ['qraftShimQueryFilter'],
      cwd: rootDir,
    });

    const expectedPath = path.join(
      rootDir,
      'src',
      'api',
      'qraft-migration-shims.ts'
    );
    expect(result).toBe('created');
    expect(fs.readFileSync(expectedPath, 'utf-8')).toBe(
      renderShimFileSource(j, { shims: ['qraftShimQueryFilter'] })
    );
  });

  it('uses lock-free monotonic fast-path on repeated identical calls and preserves user-narrowed shims', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const shimPath = path.join(rootDir, 'src', 'qraft-migration-shims.ts');
    fs.mkdirSync(path.dirname(shimPath), { recursive: true });

    const narrowedContent =
      '// Custom user-narrowed shim\nexport function qraftShimQueryParams() {}\n';
    fs.writeFileSync(shimPath, narrowedContent, 'utf-8');

    const writeFileSpy = vi.spyOn(fs, 'writeFileSync');
    const mkdirSpy = vi.spyOn(fs, 'mkdirSync');
    try {
      const result = writeShimFile({
        j,
        filePath: shimPath,
        shims: ['qraftShimQueryParams'],
      });
      expect(result).toBe('exists');
      expect(writeFileSpy).not.toHaveBeenCalled();
      expect(mkdirSpy).not.toHaveBeenCalled();
      expect(fs.readFileSync(shimPath, 'utf-8')).toBe(narrowedContent);
    } finally {
      writeFileSpy.mockRestore();
      mkdirSpy.mockRestore();
    }
  });

  it('incrementally updates an existing shim file without leaving lock or temp files', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const shimPath = path.join(rootDir, 'qraft-migration-shims.ts');

    expect(
      writeShimFile({
        j,
        filePath: shimPath,
        shims: ['qraftShimQueryParams'],
      })
    ).toBe('created');
    expect(
      writeShimFile({
        j,
        filePath: shimPath,
        shims: ['qraftShimQueryParams'],
      })
    ).toBe('exists');
    expect(
      writeShimFile({
        j,
        filePath: shimPath,
        shims: ['qraftShimQueryFilter'],
      })
    ).toBe('updated');

    const updatedContent = fs.readFileSync(shimPath, 'utf-8');
    expect(updatedContent).toContain('export function qraftShimQueryParams');
    expect(updatedContent).toContain('export function qraftShimQueryFilter');
    expect(updatedContent).not.toContain('qraftShimSplitQueryOptions');
    expect(fs.readdirSync(rootDir)).toEqual(['qraft-migration-shims.ts']);
  });

  it('performs zero filesystem operations when dry is true or shims is empty', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const nestedDir = path.join(rootDir, 'src', 'api');
    const shimPath = path.join(nestedDir, 'qraft-migration-shims.ts');

    const readSpy = vi.spyOn(fs, 'readFileSync');
    const writeSpy = vi.spyOn(fs, 'writeFileSync');
    const mkdirSpy = vi.spyOn(fs, 'mkdirSync');

    try {
      expect(
        writeShimFile({
          j,
          filePath: shimPath,
          shims: ['qraftShimQueryParams'],
          dry: true,
        })
      ).toBe('skipped');
      expect(
        writeShimFile({
          j,
          filePath: shimPath,
          shims: [],
          dry: false,
        })
      ).toBe('skipped');

      expect(readSpy).not.toHaveBeenCalled();
      expect(writeSpy).not.toHaveBeenCalled();
      expect(mkdirSpy).not.toHaveBeenCalled();
      expect(fs.existsSync(shimPath)).toBe(false);
      expect(fs.existsSync(nestedDir)).toBe(false);
    } finally {
      readSpy.mockRestore();
      writeSpy.mockRestore();
      mkdirSpy.mockRestore();
    }
  });

  it('rethrows non-ENOENT filesystem errors and syntax errors on malformed shim files', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const blockingFile = path.join(rootDir, 'not-a-directory');
    fs.writeFileSync(blockingFile, 'occupied', 'utf-8');

    expect(() =>
      writeShimFile({
        j,
        filePath: path.join(blockingFile, 'qraft-migration-shims.ts'),
        shims: ['qraftShimQueryParams'],
      })
    ).toThrow();

    const malformedPath = path.join(rootDir, 'malformed-shims.ts');
    const malformedSource = 'export function broken( {';
    fs.writeFileSync(malformedPath, malformedSource, 'utf-8');
    expect(() =>
      writeShimFile({
        j,
        filePath: malformedPath,
        shims: ['qraftShimQueryParams'],
      })
    ).toThrow();
    expect(fs.readFileSync(malformedPath, 'utf-8')).toBe(malformedSource);
    expect(fs.readdirSync(rootDir).sort()).toEqual([
      'malformed-shims.ts',
      'not-a-directory',
    ]);
  });

  it('writes custom fileHeader and omits header completely when fileHeader is empty', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const customShimPath = path.join(rootDir, 'custom-shims.ts');
    const customHeader = '// biome-ignore-all lint: temporary migration shims';

    expect(
      writeShimFile({
        j,
        filePath: customShimPath,
        shims: ['qraftShimQueryParams'],
        fileHeader: customHeader,
      })
    ).toBe('created');
    expect(fs.readFileSync(customShimPath, 'utf-8')).toBe(
      renderShimFileSource(j, {
        shims: ['qraftShimQueryParams'],
        fileHeader: customHeader,
      })
    );

    const noHeaderShimPath = path.join(rootDir, 'no-header-shims.ts');
    expect(
      writeShimFile({
        j,
        filePath: noHeaderShimPath,
        shims: ['qraftShimQueryParams'],
        fileHeader: '',
      })
    ).toBe('created');
    const noHeaderContent = fs.readFileSync(noHeaderShimPath, 'utf-8');
    expect(noHeaderContent).toBe(
      renderShimFileSource(j, {
        shims: ['qraftShimQueryParams'],
        fileHeader: '',
      })
    );
    expect(
      noHeaderContent.startsWith('type RegularOperationQueryKeyTuple')
    ).toBe(true);
  });

  it('recovers stale lockfiles left by aged holders or dead processes', () => {
    const rootDir = createTempDir('qraft-codemod-stale-');

    const agedShimPath = path.join(rootDir, 'aged-shims.ts');
    const agedLockPath = path.join(rootDir, '.aged-shims.ts.lock');
    fs.writeFileSync(
      agedLockPath,
      JSON.stringify({
        pid: process.pid,
        createdAt: Date.now() - 12_000,
        nonce: 'old-live-pid',
      }),
      'utf-8'
    );
    expect(
      writeShimFile({
        j,
        filePath: agedShimPath,
        shims: ['qraftShimQueryParams'],
      })
    ).toBe('created');
    expect(fs.existsSync(agedLockPath)).toBe(false);

    const deadPidShimPath = path.join(rootDir, 'dead-pid-shims.ts');
    const deadPidLockPath = path.join(rootDir, '.dead-pid-shims.ts.lock');
    fs.writeFileSync(
      deadPidLockPath,
      JSON.stringify({
        pid: 999_999_999,
        createdAt: Date.now() - 100,
        nonce: 'dead-pid',
      }),
      'utf-8'
    );
    expect(
      writeShimFile({
        j,
        filePath: deadPidShimPath,
        shims: ['qraftShimQueryParams'],
      })
    ).toBe('created');
    expect(fs.existsSync(deadPidLockPath)).toBe(false);
    expect(fs.readdirSync(rootDir).sort()).toEqual([
      'aged-shims.ts',
      'dead-pid-shims.ts',
    ]);
  });

  it('waits on a fresh lockfile containing incomplete JSON until the writer finishes', async () => {
    const rootDir = createTempDir('qraft-codemod-fresh-lock-');
    const shimPath = path.join(rootDir, 'qraft-migration-shims.ts');
    const lockPath = path.join(rootDir, '.qraft-migration-shims.ts.lock');
    const signalBuffer = new SharedArrayBuffer(4);
    const signalArray = new Int32Array(signalBuffer);

    const workerScript = `
      const fs = require('node:fs');
      const { workerData } = require('node:worker_threads');
      const ready = new Int32Array(workerData.signalBuffer);
      const pause = new Int32Array(new SharedArrayBuffer(4));
      fs.writeFileSync(workerData.lockPath, '{"pid":', { encoding: 'utf-8', flag: 'wx' });
      Atomics.store(ready, 0, 1);
      Atomics.notify(ready, 0);
      Atomics.wait(pause, 0, 0, 50);
      fs.unlinkSync(workerData.lockPath);
    `;

    const worker = new Worker(workerScript, {
      eval: true,
      workerData: { lockPath, signalBuffer },
    });
    const workerExited = new Promise<void>((resolve, reject) => {
      worker.once('error', reject);
      worker.once('exit', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Worker exited with code ${code}`));
        }
      });
    });

    if (Atomics.load(signalArray, 0) === 0) {
      Atomics.wait(signalArray, 0, 0, 5_000);
    }

    const result = writeShimFile({
      j,
      filePath: shimPath,
      shims: ['qraftShimQueryParams'],
    });
    await workerExited;

    expect(result).toBe('created');
    expect(fs.readFileSync(shimPath, 'utf-8')).toBe(
      renderShimFileSource(j, { shims: ['qraftShimQueryParams'] })
    );
    expect(fs.readdirSync(rootDir)).toEqual(['qraft-migration-shims.ts']);
  });

  it('retries transient Windows renameSync errors and cleans up temp/lock files on failure', () => {
    const rootDir = createTempDir('qraft-codemod-rename-');
    const shimPath = path.join(rootDir, 'qraft-migration-shims.ts');
    const realRenameSync = fs.renameSync.bind(fs);

    let failedAttempts = 0;
    const renameSpy = vi
      .spyOn(fs, 'renameSync')
      .mockImplementation((oldPath, newPath) => {
        if (failedAttempts < 2) {
          failedAttempts += 1;
          const err = new Error('EBUSY: resource busy or locked');
          Object.assign(err, { code: 'EBUSY' });
          throw err;
        }
        return realRenameSync(oldPath, newPath);
      });

    try {
      expect(
        writeShimFile({
          j,
          filePath: shimPath,
          shims: ['qraftShimQueryParams'],
        })
      ).toBe('created');
      expect(failedAttempts).toBe(2);
      expect(fs.readdirSync(rootDir)).toEqual(['qraft-migration-shims.ts']);
    } finally {
      renameSpy.mockRestore();
    }

    const failingShimPath = path.join(rootDir, 'failing-shims.ts');
    const persistentRenameErrorSpy = vi
      .spyOn(fs, 'renameSync')
      .mockImplementation(() => {
        const err = new Error('EPERM: operation not permitted');
        Object.assign(err, { code: 'EPERM' });
        throw err;
      });

    try {
      expect(() =>
        writeShimFile({
          j,
          filePath: failingShimPath,
          shims: ['qraftShimQueryParams'],
        })
      ).toThrow(/EPERM/);
      expect(fs.readdirSync(rootDir)).toEqual(['qraft-migration-shims.ts']);
    } finally {
      persistentRenameErrorSpy.mockRestore();
    }
  });
});

describe('shims/resolveShimImportSpecifier', () => {
  it('returns configured shim.importFrom alias verbatim regardless of extension or source path', () => {
    const options: ResolveShimImportSpecifierOptions = {
      sourceFilePath: '/repo/src/features/pets/PetCard.tsx',
      shim: {
        filePath: '/repo/src/api/qraft-migration-shims.ts',
        importFrom: '  @/api/qraft-migration-shims  ',
        importExtension: '.js',
      },
    };

    expect(resolveShimImportSpecifier(options)).toBe(
      '@/api/qraft-migration-shims'
    );
  });

  it('falls back to relative path when shim.importFrom is whitespace-only', () => {
    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/PetCard.tsx',
        shim: {
          filePath: '/repo/src/qraft-migration-shims.ts',
          importFrom: '   ',
          importExtension: '',
        },
      })
    ).toBe('./qraft-migration-shims');
  });

  it('resolves same-directory relative specifiers with all shim.importExtension modes', () => {
    const sourceFilePath = '/repo/src/api/PetCard.tsx';
    const filePath = '/repo/src/api/qraft-migration-shims.ts';

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath, importExtension: '' },
      })
    ).toBe('./qraft-migration-shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath, importExtension: '.js' },
      })
    ).toBe('./qraft-migration-shims.js');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath, importExtension: '.ts' },
      })
    ).toBe('./qraft-migration-shims.ts');
  });

  it('resolves subdirectory, sibling directory, and deeply nested parent relative specifiers', () => {
    const filePath = '/repo/src/api/qraft-migration-shims.ts';

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/App.tsx',
        shim: { filePath, importExtension: '.js' },
      })
    ).toBe('./api/qraft-migration-shims.js');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/shared/hooks/usePet.ts',
        shim: { filePath, importExtension: '' },
      })
    ).toBe('../../api/qraft-migration-shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/features/pets/components/PetCard.tsx',
        shim: { filePath, importExtension: '.ts' },
      })
    ).toBe('../../../api/qraft-migration-shims.ts');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/features/pets/PetCard.tsx',
        shim: {
          filePath: '/repo/src/shared/qraft-migration-shims.ts',
          importExtension: '.js',
        },
      })
    ).toBe('../../shared/qraft-migration-shims.js');
  });

  it('resolves relative sourceFilePath and shim.filePath against cwd', () => {
    const cwd = createTempDir('qraft-codemod-shims-');

    const specifier = resolveShimImportSpecifier({
      cwd,
      sourceFilePath: './src/features/pets/PetCard.tsx',
      shim: {
        filePath: './src/api/qraft-migration-shims.ts',
        importExtension: '.js',
      },
    });

    expect(specifier).toBe('../../api/qraft-migration-shims.js');
    expect(specifier).not.toContain('\\');
  });

  it('handles .mts, .cts, .tsx, and extensionless shim paths', () => {
    const sourceFilePath = '/repo/src/PetCard.tsx';

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.mts', importExtension: '.js' },
      })
    ).toBe('./shims.mjs');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.mts', importExtension: '.ts' },
      })
    ).toBe('./shims.mts');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.mts', importExtension: '' },
      })
    ).toBe('./shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.cts', importExtension: '.js' },
      })
    ).toBe('./shims.cjs');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.cts', importExtension: '.ts' },
      })
    ).toBe('./shims.cts');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.cts', importExtension: '' },
      })
    ).toBe('./shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.tsx', importExtension: '.js' },
      })
    ).toBe('./shims.js');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.tsx', importExtension: '.ts' },
      })
    ).toBe('./shims.tsx');

    // Cross-drive Windows relative paths return an absolute path and must not get `./` prefixed (E20)
    const relativeSpy = vi
      .spyOn(path, 'relative')
      .mockReturnValueOnce('D:\\shared\\qraft-migration-shims.ts');
    try {
      expect(
        resolveShimImportSpecifier({
          sourceFilePath: 'C:\\app\\src\\PetCard.tsx',
          shim: {
            filePath: 'D:\\shared\\qraft-migration-shims.ts',
            importExtension: '',
          },
        })
      ).toBe('D:/shared/qraft-migration-shims');
    } finally {
      relativeSpy.mockRestore();
    }

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims', importExtension: '.js' },
      })
    ).toBe('./shims.js');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims', importExtension: '' },
      })
    ).toBe('./shims');
  });
});
