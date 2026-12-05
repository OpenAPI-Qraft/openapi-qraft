import type { ShimName } from '../shims/shimTemplate.js';
import type {
  ResolveShimImportSpecifierOptions,
  WriteShimFileOptions,
  WriteShimFileResult,
} from '../shims/writeShimFile.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SHIM_FILE_HEADER,
  renderShimFileSource,
  SHIM_FILE_SOURCE,
  SHIM_NAMES,
} from '../shims/shimTemplate.js';
import {
  resolveShimImportSpecifier,
  writeShimFile,
} from '../shims/writeShimFile.js';
import { createTempDir } from './testUtils.js';

describe('shims/shimTemplate', () => {
  it('defines all six self-contained deprecated shim exports with zero external imports', () => {
    const expectedNames: readonly ShimName[] = [
      'qraftShimQueryParams',
      'qraftShimInfiniteQueryParams',
      'qraftShimSplitQueryOptions',
      'qraftShimSplitInfiniteQueryOptions',
      'qraftShimWithInfinitePages',
      'qraftShimQueryFilter',
    ];

    expect(SHIM_NAMES).toEqual(expectedNames);
    expect(SHIM_FILE_SOURCE.startsWith(`${DEFAULT_SHIM_FILE_HEADER}\n\n`)).toBe(
      true
    );
    expect(SHIM_FILE_SOURCE).not.toMatch(
      /eslint-disable|biome-ignore|oxlint|tslint/
    );
    expect(SHIM_FILE_SOURCE.endsWith('\n')).toBe(true);
    expect(SHIM_FILE_SOURCE).not.toMatch(/^\s*import\b/m);
    expect(SHIM_FILE_SOURCE).not.toContain('AnyDataTag');

    for (const shimName of SHIM_NAMES) {
      expect(SHIM_FILE_SOURCE).toMatch(
        new RegExp(`export function ${shimName}\\b`)
      );
      const exportIndex = SHIM_FILE_SOURCE.indexOf(
        `export function ${shimName}`
      );
      const precedingChunk = SHIM_FILE_SOURCE.slice(
        Math.max(0, exportIndex - 1200),
        exportIndex
      );
      expect(precedingChunk).toContain('@deprecated');
      expect(precedingChunk).toContain('How to remove this shim:');
    }
  });

  it('renders configurable file headers, normalizes newlines, and omits header when empty', () => {
    expect(renderShimFileSource()).toBe(SHIM_FILE_SOURCE);
    expect(renderShimFileSource(undefined)).toBe(SHIM_FILE_SOURCE);

    const noHeader = renderShimFileSource('');
    expect(noHeader.startsWith('type RegularOperationQueryKeyTuple')).toBe(
      true
    );
    expect(renderShimFileSource('   \n\n')).toBe(noHeader);

    const eslintHeader = renderShimFileSource('/* eslint-disable */');
    expect(
      eslintHeader.startsWith(
        '/* eslint-disable */\n\ntype RegularOperationQueryKeyTuple'
      )
    ).toBe(true);

    const biomeHeader = renderShimFileSource(
      '// biome-ignore-all lint: temporary migration shims'
    );
    expect(
      biomeHeader.startsWith(
        '// biome-ignore-all lint: temporary migration shims\n\ntype RegularOperationQueryKeyTuple'
      )
    ).toBe(true);

    expect(renderShimFileSource('/* eslint-disable */\n')).toBe(eslintHeader);
    expect(renderShimFileSource('/* eslint-disable */\n\n\n')).toBe(
      eslintHeader
    );
    expect(renderShimFileSource('// line 1\r\n// line 2\r\n')).toBe(
      `// line 1\n// line 2\n\n${noHeader}`
    );
  });
});

describe('shims/writeShimFile', () => {
  it('lazily creates nested directories and writes SHIM_FILE_SOURCE atomically', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const shimPath = path.join(
      rootDir,
      'src',
      'api',
      'generated',
      'qraft-migration-shims.ts'
    );

    const options: WriteShimFileOptions = { filePath: shimPath };
    const result: WriteShimFileResult = writeShimFile(options);

    expect(result).toBe('created');
    expect(fs.existsSync(shimPath)).toBe(true);
    expect(fs.readFileSync(shimPath, 'utf-8')).toBe(SHIM_FILE_SOURCE);
  });

  it('resolves relative filePath against cwd', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');

    const result = writeShimFile({
      filePath: './src/api/qraft-migration-shims.ts',
      cwd: rootDir,
    });

    const expectedPath = path.join(
      rootDir,
      'src',
      'api',
      'qraft-migration-shims.ts'
    );
    expect(result).toBe('created');
    expect(fs.readFileSync(expectedPath, 'utf-8')).toBe(SHIM_FILE_SOURCE);
  });

  it('returns "exists" on EEXIST without overwriting an existing or user-narrowed shim file', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const shimPath = path.join(rootDir, 'src', 'qraft-migration-shims.ts');
    fs.mkdirSync(path.dirname(shimPath), { recursive: true });

    const narrowedContent =
      '// Custom user-narrowed shim\nexport function qraftShimQueryParams() {}\n';
    fs.writeFileSync(shimPath, narrowedContent, 'utf-8');

    const result = writeShimFile({ filePath: shimPath });

    expect(result).toBe('exists');
    expect(fs.readFileSync(shimPath, 'utf-8')).toBe(narrowedContent);
  });

  it('returns "exists" on repeated writeShimFile calls', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const shimPath = path.join(rootDir, 'qraft-migration-shims.ts');

    expect(writeShimFile({ filePath: shimPath })).toBe('created');
    expect(writeShimFile({ filePath: shimPath })).toBe('exists');
  });

  it('skips creating directories and writing file when dry is true', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const nestedDir = path.join(rootDir, 'src', 'api');
    const shimPath = path.join(nestedDir, 'qraft-migration-shims.ts');

    const result = writeShimFile({
      filePath: shimPath,
      dry: true,
    });

    expect(result).toBe('skipped');
    expect(fs.existsSync(shimPath)).toBe(false);
    expect(fs.existsSync(nestedDir)).toBe(false);
  });

  it('rethrows non-EEXIST filesystem errors', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const blockingFile = path.join(rootDir, 'not-a-directory');
    fs.writeFileSync(blockingFile, 'occupied', 'utf-8');

    expect(() =>
      writeShimFile({
        filePath: path.join(blockingFile, 'qraft-migration-shims.ts'),
      })
    ).toThrow();
  });

  it('writes custom fileHeader and omits header completely when fileHeader is empty', () => {
    const rootDir = createTempDir('qraft-codemod-shims-');
    const customShimPath = path.join(rootDir, 'custom-shims.ts');
    const customHeader = '// biome-ignore-all lint: temporary migration shims';

    expect(
      writeShimFile({
        filePath: customShimPath,
        fileHeader: customHeader,
      })
    ).toBe('created');
    expect(fs.readFileSync(customShimPath, 'utf-8')).toBe(
      renderShimFileSource(customHeader)
    );

    const noHeaderShimPath = path.join(rootDir, 'no-header-shims.ts');
    expect(
      writeShimFile({
        filePath: noHeaderShimPath,
        fileHeader: '',
      })
    ).toBe('created');
    const noHeaderContent = fs.readFileSync(noHeaderShimPath, 'utf-8');
    expect(noHeaderContent).toBe(renderShimFileSource(''));
    expect(
      noHeaderContent.startsWith('type RegularOperationQueryKeyTuple')
    ).toBe(true);
  });
});

describe('shims/resolveShimImportSpecifier', () => {
  it('returns configured shim.importFrom alias verbatim regardless of extension or source path', () => {
    const options: ResolveShimImportSpecifierOptions = {
      sourceFilePath: '/repo/src/features/pets/PetCard.tsx',
      shim: {
        filePath: '/repo/src/api/qraft-migration-shims.ts',
        importFrom: '  @/api/qraft-migration-shims  ',
      },
      explicitImportExtensions: '.js',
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
        },
        explicitImportExtensions: '',
      })
    ).toBe('./qraft-migration-shims');
  });

  it('resolves same-directory relative specifiers with all explicitImportExtensions modes', () => {
    const shim = { filePath: '/repo/src/api/qraft-migration-shims.ts' };
    const sourceFilePath = '/repo/src/api/PetCard.tsx';

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim,
        explicitImportExtensions: '',
      })
    ).toBe('./qraft-migration-shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim,
        explicitImportExtensions: '.js',
      })
    ).toBe('./qraft-migration-shims.js');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim,
        explicitImportExtensions: '.ts',
      })
    ).toBe('./qraft-migration-shims.ts');
  });

  it('resolves subdirectory, sibling directory, and deeply nested parent relative specifiers', () => {
    const shim = { filePath: '/repo/src/api/qraft-migration-shims.ts' };

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/App.tsx',
        shim,
        explicitImportExtensions: '.js',
      })
    ).toBe('./api/qraft-migration-shims.js');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/shared/hooks/usePet.ts',
        shim,
        explicitImportExtensions: '',
      })
    ).toBe('../../api/qraft-migration-shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/features/pets/components/PetCard.tsx',
        shim,
        explicitImportExtensions: '.ts',
      })
    ).toBe('../../../api/qraft-migration-shims.ts');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath: '/repo/src/features/pets/PetCard.tsx',
        shim: { filePath: '/repo/src/shared/qraft-migration-shims.ts' },
        explicitImportExtensions: '.js',
      })
    ).toBe('../../shared/qraft-migration-shims.js');
  });

  it('resolves relative sourceFilePath and shim.filePath against cwd', () => {
    const cwd = createTempDir('qraft-codemod-shims-');

    const specifier = resolveShimImportSpecifier({
      cwd,
      sourceFilePath: './src/features/pets/PetCard.tsx',
      shim: { filePath: './src/api/qraft-migration-shims.ts' },
      explicitImportExtensions: '.js',
    });

    expect(specifier).toBe('../../api/qraft-migration-shims.js');
    expect(specifier).not.toContain('\\');
  });

  it('handles .mts, .cts, .tsx, and extensionless shim paths', () => {
    const sourceFilePath = '/repo/src/PetCard.tsx';

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.mts' },
        explicitImportExtensions: '.js',
      })
    ).toBe('./shims.mjs');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.mts' },
        explicitImportExtensions: '.ts',
      })
    ).toBe('./shims.mts');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.mts' },
        explicitImportExtensions: '',
      })
    ).toBe('./shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.cts' },
        explicitImportExtensions: '.js',
      })
    ).toBe('./shims.cjs');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.cts' },
        explicitImportExtensions: '.ts',
      })
    ).toBe('./shims.cts');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.cts' },
        explicitImportExtensions: '',
      })
    ).toBe('./shims');

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.tsx' },
        explicitImportExtensions: '.js',
      })
    ).toBe('./shims.js');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims.tsx' },
        explicitImportExtensions: '.ts',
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
          shim: { filePath: 'D:\\shared\\qraft-migration-shims.ts' },
          explicitImportExtensions: '',
        })
      ).toBe('D:/shared/qraft-migration-shims');
    } finally {
      relativeSpy.mockRestore();
    }

    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims' },
        explicitImportExtensions: '.js',
      })
    ).toBe('./shims.js');
    expect(
      resolveShimImportSpecifier({
        sourceFilePath,
        shim: { filePath: '/repo/src/shims' },
        explicitImportExtensions: '',
      })
    ).toBe('./shims');
  });
});
