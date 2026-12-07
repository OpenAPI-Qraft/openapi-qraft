import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createTempDir,
  dedent,
  runAndVerifyIdempotent,
  runTransform,
} from './testUtils.js';

describe('migrate-to-options-and-filters (Checkpoint 5: cacheMethods)', () => {
  it('migrates getQueryData and getInfiniteQueryData with 0 args or undefined (Rule 1)', () => {
    const source = dedent`
      export function usePetCache(queryClient: QueryClient) {
        const a = api.pet.getPetById.getQueryData();
        const b = api.pet.getPetById.getQueryData(undefined);
        const h = api.posts.getPosts.getInfiniteQueryData();
        return { a, b, h };
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export function usePetCache(queryClient: QueryClient) {
        const a = queryClient.getQueryData(api.pet.getPetById.getQueryKey());
        const b = queryClient.getQueryData(api.pet.getPetById.getQueryKey());
        const h = queryClient.getQueryData(api.posts.getPosts.getInfiniteQueryKey());
        return { a, b, h };
      }"
    `);
  });

  it('migrates getQueryData and getInfiniteQueryData with object literal parameters (Rule 2)', () => {
    const source = dedent`
      export function usePetCache(queryClient: QueryClient, petId: number) {
        const c = api.pet.getPetById.getQueryData({ path: { petId } });
        const i = api.posts.getPosts.getInfiniteQueryData({ query: { limit: 10 } });
        return { c, i };
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export function usePetCache(queryClient: QueryClient, petId: number) {
        const c = queryClient.getQueryData(api.pet.getPetById.getQueryKey({ path: { petId } }));
        const i = queryClient.getQueryData(api.posts.getPosts.getInfiniteQueryKey({ query: { limit: 10 } }));
        return { c, i };
      }"
    `);
  });

  it('passes through explicit query keys without shims (Rule 3)', () => {
    const source = dedent`
      export function usePetCache(queryClient: QueryClient, petId: number) {
        const d = api.pet.getPetById.getQueryData([{ url: '/pets', method: 'get', infinite: false }, { path: { petId } }] as const);
        const e = api.pet.getPetById.getQueryData(api.pet.getPetById.getQueryKey({ path: { petId } }));
        const f = api.pet.getPetById.getQueryData(api.pet.getPetById.queryOptions({ path: { petId } }).queryKey);
        const j = api.posts.getPosts.getInfiniteQueryData(api.posts.getPosts.getInfiniteQueryKey({ query: { limit: 10 } }));
        return { d, e, f, j };
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export function usePetCache(queryClient: QueryClient, petId: number) {
        const d = queryClient.getQueryData(
          [{ url: '/pets', method: 'get', infinite: false }, { path: { petId } }] as const
        );
        const e = queryClient.getQueryData(api.pet.getPetById.getQueryKey({ path: { petId } }));
        const f = queryClient.getQueryData(api.pet.getPetById.queryOptions({ path: { petId } }).queryKey);
        const j = queryClient.getQueryData(api.posts.getPosts.getInfiniteQueryKey({ query: { limit: 10 } }));
        return { d, e, f, j };
      }"
    `);
  });

  it('wraps dynamic first arguments in query and infinite params shims (Rule 4)', () => {
    const source = dedent`
      export function usePetCache(queryClient: QueryClient, existingArg: any, feedKeyOrParams: any) {
        const g = api.pet.getPetById.getQueryData(existingArg);
        const k = api.posts.getPosts.getInfiniteQueryData(feedKeyOrParams);
        return { g, k };
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimQueryParams, qraftShimInfiniteQueryParams } from '../../qraft-migration-shims';
      export function usePetCache(queryClient: QueryClient, existingArg: any, feedKeyOrParams: any) {
        const g = queryClient.getQueryData(api.pet.getPetById.getQueryKey(qraftShimQueryParams(existingArg)));
        const k = queryClient.getQueryData(
          api.posts.getPosts.getInfiniteQueryKey(qraftShimInfiniteQueryParams(feedKeyOrParams))
        );
        return { g, k };
      }"
    `);
  });

  it('migrates setQueryData and setInfiniteQueryData preserving updater, options, and nested calls', () => {
    const source = dedent`
      export function updatePetCache(queryClient: QueryClient, petId: number, feedKeyOrParams: any, existingKey: any) {
        api.pet.getPetById.setQueryData({ path: { petId } }, (prev) => (prev ? { ...prev, name: 'Rex' } : prev), { updatedAt: 100 });
        api.posts.getPosts.setInfiniteQueryData(feedKeyOrParams, (prev) => prev, { updatedAt: 200 });
        api.pet.getPetById.setQueryData(existingKey, api.pet.getPetById.getQueryData({ path: { petId } }));
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimInfiniteQueryParams, qraftShimQueryParams } from '../../qraft-migration-shims';
      export function updatePetCache(queryClient: QueryClient, petId: number, feedKeyOrParams: any, existingKey: any) {
        queryClient.setQueryData(
          api.pet.getPetById.getQueryKey({ path: { petId } }),
          (prev) => (prev ? { ...prev, name: 'Rex' } : prev),
          { updatedAt: 100 }
        );
        queryClient.setQueryData(
          api.posts.getPosts.getInfiniteQueryKey(qraftShimInfiniteQueryParams(feedKeyOrParams)),
          (prev) => prev,
          { updatedAt: 200 }
        );
        queryClient.setQueryData(
          api.pet.getPetById.getQueryKey(qraftShimQueryParams(existingKey)),
          queryClient.getQueryData(api.pet.getPetById.getQueryKey({ path: { petId } }))
        );
      }"
    `);
  });

  it('migrates getQueryState and getInfiniteQueryState', () => {
    const source = dedent`
      export function readPetState(queryClient: QueryClient, petId: number, feedKeyOrParams: any) {
        const state1 = api.pet.getPetById.getQueryState({ path: { petId } });
        const state2 = api.posts.getPosts.getInfiniteQueryState(feedKeyOrParams);
        return { state1, state2 };
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimQueryParams');
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimInfiniteQueryParams } from '../../qraft-migration-shims';
      export function readPetState(queryClient: QueryClient, petId: number, feedKeyOrParams: any) {
        const state1 = queryClient.getQueryState(api.pet.getPetById.getQueryKey({ path: { petId } }));
        const state2 = queryClient.getQueryState(
          api.posts.getPosts.getInfiniteQueryKey(qraftShimInfiniteQueryParams(feedKeyOrParams))
        );
        return { state1, state2 };
      }"
    `);
  });

  it('deduplicates shim imports across multiple dynamic cache calls', () => {
    const source = dedent`
      export function useMultipleDynamicCacheCalls(
        queryClient: QueryClient,
        existingArg: any,
        existingKey: any,
        feedKeyOrParams: any
      ) {
        const a = api.pet.getPetById.getQueryData(existingArg);
        api.pet.getPetById.setQueryData(existingKey, a);
        const s1 = api.pet.getPetById.getQueryState(existingArg);
        const b = api.posts.getPosts.getInfiniteQueryData(feedKeyOrParams);
        api.posts.getPosts.setInfiniteQueryData(feedKeyOrParams, (prev) => prev);
        const s2 = api.posts.getPosts.getInfiniteQueryState(feedKeyOrParams);
        return { a, b, s1, s2 };
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimQueryParams, qraftShimInfiniteQueryParams } from '../../qraft-migration-shims';
      export function useMultipleDynamicCacheCalls(
        queryClient: QueryClient,
        existingArg: any,
        existingKey: any,
        feedKeyOrParams: any
      ) {
        const a = queryClient.getQueryData(api.pet.getPetById.getQueryKey(qraftShimQueryParams(existingArg)));
        queryClient.setQueryData(api.pet.getPetById.getQueryKey(qraftShimQueryParams(existingKey)), a);
        const s1 = queryClient.getQueryState(api.pet.getPetById.getQueryKey(qraftShimQueryParams(existingArg)));
        const b = queryClient.getQueryData(
          api.posts.getPosts.getInfiniteQueryKey(qraftShimInfiniteQueryParams(feedKeyOrParams))
        );
        queryClient.setQueryData(
          api.posts.getPosts.getInfiniteQueryKey(qraftShimInfiniteQueryParams(feedKeyOrParams)),
          (prev) => prev
        );
        const s2 = queryClient.getQueryState(
          api.posts.getPosts.getInfiniteQueryKey(qraftShimInfiniteQueryParams(feedKeyOrParams))
        );
        return { a, b, s1, s2 };
      }"
    `);
  });

  it('emits zero shims when only object literals or explicit query keys are passed', () => {
    const cwd = createTempDir('qraft-codemod-cache-');
    const shimPath = path.join(cwd, 'src', 'qraft-migration-shims.ts');
    const source = dedent`
      export function readCache(queryClient: QueryClient, petId: number) {
        const a = api.pet.getPetById.getQueryData({ path: { petId } });
        const b = api.pet.getPetById.getQueryState(['pets', petId]);
        const c = api.posts.getPosts.getInfiniteQueryData(api.posts.getPosts.getInfiniteQueryKey());
        return [a, b, c];
      }
    `;

    const output = runAndVerifyIdempotent(
      source,
      path.join(cwd, 'src', 'readCache.tsx'),
      {
        cwd,
        dry: false,
        codemodConfig: {
          clients: [{ names: ['api', 'qraft'] }],
          shim: { filePath: shimPath },
        },
      }
    );
    expect(output).not.toContain('qraft-migration-shims');
    expect(fs.existsSync(shimPath)).toBe(false);
    expect(output).toMatchInlineSnapshot(`
      "export function readCache(queryClient: QueryClient, petId: number) {
        const a = queryClient.getQueryData(api.pet.getPetById.getQueryKey({ path: { petId } }));
        const b = queryClient.getQueryState(['pets', petId]);
        const c = queryClient.getQueryData(api.posts.getPosts.getInfiniteQueryKey());
        return [a, b, c];
      }"
    `);
  });

  it('keeps getQueriesData, setQueriesData, and getMutationCache untouched by default and marks idempotent TODOs under markUnmigratedTodo', () => {
    const source = dedent`
      export function unmigratedCalls(petId: number) {
        const list = api.pet.getPetById.getQueriesData({ parameters: { path: { petId } } });
        api.pet.getPetById.setQueriesData({ parameters: { path: { petId } } }, () => undefined);
        const cache = api.pet.updatePet.getMutationCache();
        return [list, cache];
      }
    `;

    expect(runTransform(source)).toBeUndefined();

    const marked = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: {
        clients: [{ names: ['api', 'qraft'] }],
        markUnmigratedTodo: true,
      },
    });
    expect(marked).not.toContain('useQueryClient');
    expect(marked).not.toContain('qraft-migration-shims');
    expect(marked).toMatchInlineSnapshot(`
      "export function unmigratedCalls(petId: number) {
        // TODO(@openapi-qraft/codemod): getQueriesData was kept intentionally to preserve Qraft type inference
        const list = api.pet.getPetById.getQueriesData({ parameters: { path: { petId } } });
        // TODO(@openapi-qraft/codemod): setQueriesData was kept intentionally to preserve Qraft type inference
        api.pet.getPetById.setQueriesData({ parameters: { path: { petId } } }, () => undefined);
        // TODO(@openapi-qraft/codemod): getMutationCache was kept intentionally to preserve Qraft type inference
        const cache = api.pet.updatePet.getMutationCache();
        return [list, cache];
      }"
    `);
  });

  it('annotates spread call args without leaking useQueryClient or shims', () => {
    const source = dedent`
      export function CacheSpread({ args }: { args: any[] }) {
        return api.pet.getPetById.getQueryData(...args);
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('useQueryClient');
    expect(output).not.toContain('qraftShimQueryParams');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export function CacheSpread({ args }: { args: any[] }) {
        // TODO(@openapi-qraft/codemod): could not transform spread arguments passed to getQueryData
        return api.pet.getPetById.getQueryData(...args);
      }"
    `);
  });

  it('preserves cross-method getInfiniteQueryKey calls without shims (E16)', () => {
    const source = dedent`
      export function crossMethodCache(queryClient: QueryClient) {
        return api.posts.getPosts.getQueryData(api.posts.getPosts.getInfiniteQueryKey({ query: { limit: 10 } }));
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export function crossMethodCache(queryClient: QueryClient) {
        return queryClient.getQueryData(api.posts.getPosts.getInfiniteQueryKey({ query: { limit: 10 } }));
      }"
    `);
  });

  it('shims arbitrary .queryKey expressions while passing through queryOptions().queryKey (E17)', () => {
    const source = dedent`
      export function queryKeyCacheVariants(queryClient: QueryClient, opts: { queryKey?: unknown }, petId: number) {
        const arbitrary = api.pet.getPetById.getQueryData(opts.queryKey);
        const fromOptions = api.pet.getPetById.getQueryData(api.pet.getPetById.queryOptions({ path: { petId } }).queryKey);
        return [arbitrary, fromOptions];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimInfiniteQueryParams');
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimQueryParams } from '../../qraft-migration-shims';
      export function queryKeyCacheVariants(queryClient: QueryClient, opts: { queryKey?: unknown }, petId: number) {
        const arbitrary = queryClient.getQueryData(api.pet.getPetById.getQueryKey(qraftShimQueryParams(opts.queryKey)));
        const fromOptions = queryClient.getQueryData(api.pet.getPetById.queryOptions({ path: { petId } }).queryKey);
        return [arbitrary, fromOptions];
      }"
    `);
  });
});
