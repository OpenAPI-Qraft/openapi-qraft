import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SHIM_NAMES } from '../shims/shimTemplate.js';
import { writeShimFile } from '../shims/writeShimFile.js';

interface LoadedShimsModule {
  readonly qraftShimQueryParams: (input: unknown) => unknown;
  readonly qraftShimInfiniteQueryParams: (input: unknown) => unknown;
  readonly qraftShimSplitQueryOptions: (
    legacyOptions?: Record<string, unknown>
  ) => [unknown, Record<string, unknown>];
  readonly qraftShimSplitInfiniteQueryOptions: (
    legacyOptions?: Record<string, unknown>
  ) => [unknown, Record<string, unknown>];
  readonly qraftShimWithInfinitePages: (
    options: Record<string, unknown>,
    legacyOptions?: Record<string, unknown>
  ) => Record<string, unknown>;
  readonly qraftShimQueryFilter: (
    schema: { readonly url: string; readonly method: string },
    filters?: Record<string, unknown>
  ) => Record<string, unknown>;
}

const require = createRequire(import.meta.url);
const tscBinaryPath = require.resolve('typescript/bin/tsc');

let tempDir = '';
let shims: LoadedShimsModule;

beforeAll(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qraft-shims-runtime-'));
  fs.writeFileSync(
    path.join(tempDir, 'package.json'),
    JSON.stringify({ type: 'module' }),
    'utf-8'
  );

  const shimTsPath = path.join(tempDir, 'qraft-migration-shims.ts');
  const writeResult = writeShimFile({ filePath: shimTsPath });
  expect(writeResult).toBe('created');

  execFileSync(
    process.execPath,
    [
      tscBinaryPath,
      '--target',
      'ES2022',
      '--module',
      'ESNext',
      '--moduleResolution',
      'Bundler',
      '--strict',
      '--skipLibCheck',
      '--rootDir',
      tempDir,
      '--outDir',
      tempDir,
      shimTsPath,
    ],
    { encoding: 'utf-8', stdio: 'pipe' }
  );

  const shimJsPath = path.join(tempDir, 'qraft-migration-shims.js');
  shims = (await import(pathToFileURL(shimJsPath).href)) as LoadedShimsModule;
});

afterAll(() => {
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('shims runtime behavior (compiled from SHIM_FILE_SOURCE)', () => {
  it('exports the exact set of SHIM_NAMES and nothing extra', () => {
    expect(Object.keys(shims).sort()).toEqual([...SHIM_NAMES].sort());
  });

  describe('qraftShimQueryParams', () => {
    it('unwraps index 1 from query key tuples and passes non-arrays through unchanged', () => {
      const params = { path: { petId: 42 }, query: { verbose: true } };
      const regularTuple = [
        { url: '/pets/{petId}', method: 'get', infinite: false },
        params,
      ] as const;

      expect(shims.qraftShimQueryParams(regularTuple)).toBe(params);
      expect(shims.qraftShimQueryParams(params)).toBe(params);
      expect(shims.qraftShimQueryParams(undefined)).toBeUndefined();

      const emptyParams = {};
      expect(shims.qraftShimQueryParams(emptyParams)).toBe(emptyParams);
    });
  });

  describe('qraftShimInfiniteQueryParams', () => {
    it('unwraps index 1 from infinite query key tuples and passes non-arrays through unchanged', () => {
      const params = { query: { limit: 20 } };
      const infiniteTuple = [
        { url: '/pets', method: 'get', infinite: true },
        params,
      ] as const;

      expect(shims.qraftShimInfiniteQueryParams(infiniteTuple)).toBe(params);
      expect(shims.qraftShimInfiniteQueryParams(params)).toBe(params);
      expect(shims.qraftShimInfiniteQueryParams(undefined)).toBeUndefined();
    });
  });

  describe('qraftShimSplitQueryOptions', () => {
    it('splits parameters or queryKey from rest options and handles undefined', () => {
      expect(shims.qraftShimSplitQueryOptions()).toEqual([undefined, {}]);
      expect(shims.qraftShimSplitQueryOptions(undefined)).toEqual([
        undefined,
        {},
      ]);

      const params = { path: { petId: 1 } };
      const [extractedParams, restFromParams] =
        shims.qraftShimSplitQueryOptions({
          parameters: params,
          staleTime: 30_000,
          enabled: false,
        });
      expect(extractedParams).toBe(params);
      expect(restFromParams).toEqual({ staleTime: 30_000, enabled: false });
      expect('parameters' in restFromParams).toBe(false);
      expect('queryKey' in restFromParams).toBe(false);

      const queryKey = [
        { url: '/pets/{petId}', method: 'get', infinite: false },
        params,
      ];
      const select = (value: unknown) => value;
      const [extractedKey, restFromKey] = shims.qraftShimSplitQueryOptions({
        queryKey,
        select,
      });
      expect(extractedKey).toBe(queryKey);
      expect(restFromKey).toEqual({ select });
      expect('queryKey' in restFromKey).toBe(false);

      const [preferKey, restBoth] = shims.qraftShimSplitQueryOptions({
        queryKey,
        parameters: params,
        retry: 2,
      });
      expect(preferKey).toBe(queryKey);
      expect(restBoth).toEqual({ retry: 2 });
      expect('parameters' in restBoth).toBe(false);
      expect('queryKey' in restBoth).toBe(false);

      expect(shims.qraftShimSplitQueryOptions({ staleTime: 5_000 })).toEqual([
        undefined,
        { staleTime: 5_000 },
      ]);
      expect(shims.qraftShimSplitQueryOptions({ parameters: params })).toEqual([
        params,
        {},
      ]);
      expect(
        shims.qraftShimSplitQueryOptions({
          queryKey: undefined,
          parameters: params,
        })
      ).toEqual([params, {}]);
    });
  });

  describe('qraftShimSplitInfiniteQueryOptions', () => {
    it('splits parameters or queryKey and strips pages from rest options', () => {
      expect(shims.qraftShimSplitInfiniteQueryOptions()).toEqual([
        undefined,
        {},
      ]);
      expect(shims.qraftShimSplitInfiniteQueryOptions(undefined)).toEqual([
        undefined,
        {},
      ]);

      const params = { query: { limit: 10 } };
      const getNextPageParam = () => undefined;
      const [extractedParams, rest] = shims.qraftShimSplitInfiniteQueryOptions({
        parameters: params,
        initialPageParam: { query: { page: 1 } },
        getNextPageParam,
        pages: 3,
        staleTime: 10_000,
      });
      expect(extractedParams).toBe(params);
      expect(rest).toEqual({
        initialPageParam: { query: { page: 1 } },
        getNextPageParam,
        staleTime: 10_000,
      });
      expect('pages' in rest).toBe(false);
      expect('parameters' in rest).toBe(false);
      expect('queryKey' in rest).toBe(false);

      const queryKey = [
        { url: '/pets', method: 'get', infinite: true },
        params,
      ];
      const [extractedKey, restFromKey] =
        shims.qraftShimSplitInfiniteQueryOptions({
          queryKey,
          pages: 2,
          initialPageParam: { query: { page: 1 } },
        });
      expect(extractedKey).toBe(queryKey);
      expect(restFromKey).toEqual({ initialPageParam: { query: { page: 1 } } });
      expect('pages' in restFromKey).toBe(false);

      const [, restUndefinedPages] = shims.qraftShimSplitInfiniteQueryOptions({
        parameters: params,
        pages: undefined,
      });
      expect('pages' in restUndefinedPages).toBe(false);
    });
  });

  describe('qraftShimWithInfinitePages', () => {
    it('returns options unchanged unless legacyOptions defines pages', () => {
      const baseOptions = {
        queryKey: [{ url: '/pets', method: 'get', infinite: true }, {}],
        initialPageParam: { query: { page: 1 } },
      };

      expect(shims.qraftShimWithInfinitePages(baseOptions)).toBe(baseOptions);
      expect(shims.qraftShimWithInfinitePages(baseOptions, undefined)).toBe(
        baseOptions
      );

      const withoutPages = shims.qraftShimWithInfinitePages(baseOptions, {
        staleTime: 1000,
      });
      expect(withoutPages).toBe(baseOptions);
      expect('pages' in withoutPages).toBe(false);

      expect(
        shims.qraftShimWithInfinitePages(baseOptions, { pages: undefined })
      ).toBe(baseOptions);

      const withPages = shims.qraftShimWithInfinitePages(baseOptions, {
        pages: 3,
      });
      expect(withPages).not.toBe(baseOptions);
      expect(withPages).toEqual({ ...baseOptions, pages: 3 });
      expect('pages' in baseOptions).toBe(false);

      const withZeroPages = shims.qraftShimWithInfinitePages(baseOptions, {
        pages: 0,
      });
      expect(withZeroPages).toEqual({ ...baseOptions, pages: 0 });
    });
  });

  describe('qraftShimQueryFilter', () => {
    const schema = {
      url: '/pets/{petId}',
      method: 'get',
    } as const;

    it('builds base schema queryKey when filters are omitted or undefined', () => {
      expect(shims.qraftShimQueryFilter(schema)).toEqual({
        queryKey: [schema, {}],
      });
      expect(shims.qraftShimQueryFilter(schema, undefined)).toEqual({
        queryKey: [schema, {}],
      });
    });

    it('normalizes infinite and parameters into queryKey without mutating schema', () => {
      const schemaSnapshot = { ...schema };

      expect(shims.qraftShimQueryFilter(schema, {})).toEqual({
        queryKey: [{ ...schema, infinite: false }, {}],
      });

      const params = { path: { petId: 7 } };
      expect(
        shims.qraftShimQueryFilter(schema, {
          parameters: params,
          type: 'active',
        })
      ).toEqual({
        type: 'active',
        queryKey: [{ ...schema, infinite: false }, params],
      });

      const falseRes = shims.qraftShimQueryFilter(schema, {
        infinite: false,
        parameters: params,
        exact: true,
      });
      expect(falseRes).toEqual({
        exact: true,
        queryKey: [{ ...schema, infinite: false }, params],
      });
      expect('infinite' in falseRes).toBe(false);
      expect('parameters' in falseRes).toBe(false);

      const trueRes = shims.qraftShimQueryFilter(schema, {
        infinite: true,
        parameters: params,
        refetchType: 'active',
      });
      expect(trueRes).toEqual({
        refetchType: 'active',
        queryKey: [{ ...schema, infinite: true }, params],
      });
      expect('infinite' in trueRes).toBe(false);
      expect('parameters' in trueRes).toBe(false);

      expect(
        shims.qraftShimQueryFilter(schema, {
          infinite: true,
          stale: true,
        })
      ).toEqual({
        stale: true,
        queryKey: [{ ...schema, infinite: true }, {}],
      });

      expect(schema).toEqual(schemaSnapshot);
    });

    it('preserves explicit queryKey and strips infinite and parameters', () => {
      const queryKey = [{ ...schema, infinite: true }, { path: { petId: 9 } }];
      const predicate = () => true;

      const withKey = shims.qraftShimQueryFilter(schema, {
        queryKey,
        infinite: false,
        parameters: { path: { petId: 999 } },
        exact: true,
        predicate,
      });
      expect(withKey).toEqual({
        exact: true,
        predicate,
        queryKey,
      });
      expect('infinite' in withKey).toBe(false);
      expect('parameters' in withKey).toBe(false);

      const fallbackParams = { path: { petId: 12 } };
      expect(
        shims.qraftShimQueryFilter(schema, {
          queryKey: undefined,
          parameters: fallbackParams,
        })
      ).toEqual({
        queryKey: [{ ...schema, infinite: false }, fallbackParams],
      });
    });
  });
});
