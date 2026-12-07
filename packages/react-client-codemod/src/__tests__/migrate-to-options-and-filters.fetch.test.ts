import fs from 'node:fs';
import path from 'node:path';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { renderShimFileSource } from '../shims/shimTemplate.js';
import { createTempDir, dedent, runAndVerifyIdempotent } from './testUtils.js';

const j = jscodeshiftModule.withParser('tsx');

describe('migrate-to-options-and-filters (Checkpoint 5: fetchMethods)', () => {
  it('migrates regular fetch methods with 0 args, undefined, or empty object literal', () => {
    const source = dedent`
      export async function fetchRegularEmpty(queryClient: QueryClient) {
        const a = await api.pet.getPetById.query();
        const b = await api.pet.getPetById.fetchQuery(undefined);
        const g = await api.pet.getPetById.prefetchQuery({});
        return [a, b, g];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function fetchRegularEmpty(queryClient: QueryClient) {
        const a = await queryClient.query(api.pet.getPetById.queryOptions());
        const b = await queryClient.fetchQuery(api.pet.getPetById.queryOptions());
        const g = await queryClient.prefetchQuery(api.pet.getPetById.queryOptions());
        return [a, b, g];
      }"
    `);
  });

  it('migrates regular fetch methods by statically splitting parameters, queryKey, and options', () => {
    const source = dedent`
      export async function fetchRegularStatic(queryClient: QueryClient, petId: number, existingKey: any) {
        const c = await api.pet.getPetById.prefetchQuery({ parameters: { path: { petId } } });
        const d = await api.pet.getPetById.ensureQueryData({ parameters: { path: { petId } }, staleTime: 60_000 });
        const e = await api.pet.getPetById.query({ queryKey: existingKey, retry: 1 });
        const f = await api.pet.getPetById.fetchQuery({ staleTime: 5_000 });
        return [c, d, e, f];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function fetchRegularStatic(queryClient: QueryClient, petId: number, existingKey: any) {
        const c = await queryClient.prefetchQuery(api.pet.getPetById.queryOptions({ path: { petId } }));
        const d = await queryClient.ensureQueryData(api.pet.getPetById.queryOptions({ path: { petId } }, {
          staleTime: 60_000
        }));
        const e = await queryClient.query(api.pet.getPetById.queryOptions(existingKey, {
          retry: 1
        }));
        const f = await queryClient.fetchQuery(api.pet.getPetById.queryOptions(undefined, {
          staleTime: 5_000
        }));
        return [c, d, e, f];
      }"
    `);
  });

  it('wraps dynamic and spread regular fetch options in a single deduplicated qraftShimSplitQueryOptions import', () => {
    const source = dedent`
      export async function fetchRegularDynamic(queryClient: QueryClient, petId: number, customOpts: any, shared: any) {
        const h = await api.pet.getPetById.fetchQuery(customOpts);
        const i = await api.pet.getPetById.ensureQueryData({ ...shared, parameters: { path: { petId } } });
        return [h, i];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimSplitInfiniteQueryOptions');
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitQueryOptions } from '../../qraft-migration-shims';
      export async function fetchRegularDynamic(queryClient: QueryClient, petId: number, customOpts: any, shared: any) {
        const h = await queryClient.fetchQuery(api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(customOpts)));
        const i = await queryClient.ensureQueryData(api.pet.getPetById.queryOptions(
          ...qraftShimSplitQueryOptions({ ...shared, parameters: { path: { petId } } })
        ));
        return [h, i];
      }"
    `);
  });

  it('migrates infinite fetch methods with 0 args or undefined without shims', () => {
    const source = dedent`
      export async function fetchInfiniteEmpty(queryClient: QueryClient) {
        await api.posts.getPosts.infiniteQuery();
        await api.posts.getPosts.fetchInfiniteQuery(undefined);
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function fetchInfiniteEmpty(queryClient: QueryClient) {
        await queryClient.infiniteQuery(api.posts.getPosts.infiniteQueryOptions());
        await queryClient.fetchInfiniteQuery(api.posts.getPosts.infiniteQueryOptions());
      }"
    `);
  });

  it('migrates infinite fetch methods with static options without pages', () => {
    const source = dedent`
      export async function fetchInfiniteStatic(queryClient: QueryClient) {
        await api.posts.getPosts.prefetchInfiniteQuery({
          parameters: { query: { limit: 10 } },
          initialPageParam: { query: { page: 1 } },
          getNextPageParam: () => undefined,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function fetchInfiniteStatic(queryClient: QueryClient) {
        await queryClient.prefetchInfiniteQuery(api.posts.getPosts.infiniteQueryOptions({ query: { limit: 10 } }, {
          initialPageParam: { query: { page: 1 } },
          getNextPageParam: () => undefined
        }));
      }"
    `);
  });

  it('extracts static literal, shorthand, and undefined pages from infinite fetch options', () => {
    const source = dedent`
      export async function fetchInfiniteStaticPages(queryClient: QueryClient, pages: number) {
        await api.posts.getPosts.ensureInfiniteQueryData({
          parameters: { query: { limit: 10 } },
          initialPageParam: { query: { page: 1 } },
          getNextPageParam: () => undefined,
          pages: 3,
        });
        await api.posts.getPosts.infiniteQuery({
          parameters: { query: { limit: 5 } },
          pages,
        });
        await api.posts.getPosts.fetchInfiniteQuery({
          parameters: { query: { limit: 5 } },
          pages: undefined,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function fetchInfiniteStaticPages(queryClient: QueryClient, pages: number) {
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions({ query: { limit: 10 } }, {
            initialPageParam: { query: { page: 1 } },
            getNextPageParam: () => undefined
          }),

          pages: 3
        });
        await queryClient.infiniteQuery({
          ...api.posts.getPosts.infiniteQueryOptions({ query: { limit: 5 } }),
          pages
        });
        await queryClient.fetchInfiniteQuery(api.posts.getPosts.infiniteQueryOptions({ query: { limit: 5 } }));
      }"
    `);
  });

  it('extracts explicit trailing pages from spread infinite fetch options without qraftShimWithInfinitePages', () => {
    const source = dedent`
      export async function fetchInfiniteSpreadTrailingPages(queryClient: QueryClient, base: any) {
        await api.posts.getPosts.infiniteQuery({
          ...base,
          pages: 2,
        });
        await api.posts.getPosts.prefetchInfiniteQuery({
          ...base,
          pages: undefined,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(output).not.toContain('qraftShimSplitQueryOptions');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions } from '../../qraft-migration-shims';
      export async function fetchInfiniteSpreadTrailingPages(queryClient: QueryClient, base: any) {
        await queryClient.infiniteQuery({
          ...api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base
          })),

          pages: 2
        });
        await queryClient.prefetchInfiniteQuery(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base
          }))
        );
      }"
    `);
  });

  it('wraps spread without trailing pages and dynamic infinite fetch options with deduplicated infinite shims', () => {
    const source = dedent`
      export async function fetchInfiniteDynamic(queryClient: QueryClient, base: any, dynOpts: any) {
        await api.posts.getPosts.fetchInfiniteQuery({
          ...base,
          staleTime: 1_000,
        });
        await api.posts.getPosts.ensureInfiniteQueryData(dynOpts);
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimSplitQueryOptions');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions, qraftShimWithInfinitePages } from '../../qraft-migration-shims';
      export async function fetchInfiniteDynamic(queryClient: QueryClient, base: any, dynOpts: any) {
        await queryClient.fetchInfiniteQuery(qraftShimWithInfinitePages(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base,
            staleTime: 1_000,
          })),
          base
        ));
        await queryClient.ensureInfiniteQueryData(qraftShimWithInfinitePages(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(dynOpts)),
          dynOpts
        ));
      }"
    `);
  });

  it('uses an IIFE without double evaluation for complex infinite fetch expressions and deduplicates shim imports', () => {
    const source = dedent`
      export async function fetchComplexInfinite(queryClient: QueryClient, options: any, partA: any, partB: any) {
        const apiRef = api.posts.getPosts;
        await api.posts.getPosts.fetchInfiniteQuery(getFetchOpts(options));
        await api.posts.getPosts.infiniteQuery({ ...partA, ...partB, staleTime: 500 });
        await api.posts.getPosts.prefetchInfiniteQuery({ pages: 2, ...partA });
        await apiRef.fetchInfiniteQuery(getFetchOpts());
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions, qraftShimWithInfinitePages } from '../../qraft-migration-shims';
      export async function fetchComplexInfinite(queryClient: QueryClient, options: any, partA: any, partB: any) {
        const apiRef = api.posts.getPosts;
        await queryClient.fetchInfiniteQuery((options => qraftShimWithInfinitePages(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
          options
        ))(getFetchOpts(options)));
        await queryClient.infiniteQuery((options => qraftShimWithInfinitePages(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
          options
        ))({ ...partA, ...partB, staleTime: 500 }));
        await queryClient.prefetchInfiniteQuery((options => qraftShimWithInfinitePages(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
          options
        ))({ pages: 2, ...partA }));
        await queryClient.fetchInfiniteQuery((options => qraftShimWithInfinitePages(
          apiRef.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
          options
        ))(getFetchOpts()));
      }"
    `);
  });

  it('avoids parameter name collisions in generated infinite fetch IIFE', () => {
    const source = dedent`
      export async function collide(queryClient: QueryClient, getFetchOpts: () => any) {
        const options = api.posts.getPosts;
        await options.fetchInfiniteQuery(getFetchOpts());
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions, qraftShimWithInfinitePages } from '../../qraft-migration-shims';
      export async function collide(queryClient: QueryClient, getFetchOpts: () => any) {
        const options = api.posts.getPosts;
        await queryClient.fetchInfiniteQuery((fetchOptions => qraftShimWithInfinitePages(
          options.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(fetchOptions)),
          fetchOptions
        ))(getFetchOpts()));
      }"
    `);
  });

  it('preserves optional chaining and generics and lazily skips writing shim file for static literals', () => {
    const cwd = createTempDir('qraft-codemod-fetch-');
    const shimPath = path.join(cwd, 'src', 'qraft-migration-shims.ts');
    const filePath = path.join(cwd, 'src', 'features', 'StaticOnly.tsx');
    const source = dedent`
      export async function staticFetch(queryClient: QueryClient, petId: number) {
        const a = await api.pet.getPetById?.fetchQuery({ parameters: { path: { petId } } });
        const b = await api.posts.getPosts.fetchInfiniteQuery<MyPageParam>({ parameters: { query: {} }, pages: 2 });
        return [a, b];
      }
    `;

    const output = runAndVerifyIdempotent(source, filePath, {
      cwd,
      dry: false,
      codemodConfig: {
        clients: [{ names: ['api', 'qraft'] }],
        shim: { filePath: shimPath },
      },
    });
    expect(output).not.toContain('qraft-migration-shims');
    expect(fs.existsSync(shimPath)).toBe(false);
    expect(output).toMatchInlineSnapshot(`
      "export async function staticFetch(queryClient: QueryClient, petId: number) {
        // TODO(@openapi-qraft/codemod): migrated optional-chained fetchQuery call; verify whether optional chaining is still needed because the outer call no longer short-circuits
        const a = await queryClient.fetchQuery(api.pet.getPetById?.queryOptions({ path: { petId } }));
        const b = await queryClient.fetchInfiniteQuery({
          ...api.posts.getPosts.infiniteQueryOptions<MyPageParam>({ query: {} }),
          pages: 2
        });
        return [a, b];
      }"
    `);
  });

  it('annotates spread call args with a TODO without modifying the call or importing shims', () => {
    const source = dedent`
      export async function withSpread(queryClient: QueryClient, ...args: any[]) {
        return api.pet.getPetById.fetchQuery(...args);
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).not.toContain('useQueryClient');
    expect(output).toMatchInlineSnapshot(`
      "export async function withSpread(queryClient: QueryClient, ...args: any[]) {
        // TODO(@openapi-qraft/codemod): could not transform spread arguments passed to fetchQuery
        return api.pet.getPetById.fetchQuery(...args);
      }"
    `);
  });

  it('lazily writes only used shims to disk when a fetch transform requires a shim', () => {
    const cwd = createTempDir('qraft-codemod-fetch-');
    const shimPath = path.join(cwd, 'src', 'qraft-migration-shims.ts');
    const filePath = path.join(cwd, 'src', 'features', 'StaticOnly.tsx');
    const source = dedent`
      export async function withPagesOnly(queryClient: QueryClient, base: any) {
        return api.posts.getPosts.infiniteQuery({ ...base, pages: 2 });
      }
    `;

    const output = runAndVerifyIdempotent(source, filePath, {
      cwd,
      dry: false,
      codemodConfig: {
        clients: [{ names: ['api', 'qraft'] }],
        shim: { filePath: shimPath },
      },
    });
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(fs.existsSync(shimPath)).toBe(true);
    const writtenShimFile = fs.readFileSync(shimPath, 'utf-8');
    expect(writtenShimFile).toBe(
      renderShimFileSource(j, {
        shims: ['qraftShimSplitInfiniteQueryOptions'],
      })
    );
    expect(writtenShimFile).not.toContain(
      'export function qraftShimQueryParams'
    );
    expect(writtenShimFile).not.toContain(
      'export function qraftShimWithInfinitePages'
    );
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions } from '../qraft-migration-shims';
      export async function withPagesOnly(queryClient: QueryClient, base: any) {
        return queryClient.infiniteQuery({
          ...api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base
          })),

          pages: 2
        });
      }"
    `);
  });

  it('routes objects specifying both queryKey and parameters through split shims without dropping parameters (E18)', () => {
    const source = dedent`
      export async function fetchBothKeys(queryClient: QueryClient, maybeKey: any, petId: number) {
        await api.pet.getPetById.fetchQuery({ queryKey: maybeKey, parameters: { path: { petId } }, staleTime: 5_000 });
        await api.posts.getPosts.fetchInfiniteQuery({ queryKey: maybeKey, parameters: { query: { limit: 10 } } });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitQueryOptions, qraftShimSplitInfiniteQueryOptions } from '../../qraft-migration-shims';
      export async function fetchBothKeys(queryClient: QueryClient, maybeKey: any, petId: number) {
        await queryClient.fetchQuery(api.pet.getPetById.queryOptions(
          ...qraftShimSplitQueryOptions({ queryKey: maybeKey, parameters: { path: { petId } }, staleTime: 5_000 })
        ));
        await queryClient.fetchInfiniteQuery(api.posts.getPosts.infiniteQueryOptions(
          ...qraftShimSplitInfiniteQueryOptions({ queryKey: maybeKey, parameters: { query: { limit: 10 } } })
        ));
      }"
    `);
  });

  it('hoists static, shorthand, duplicate, and undefined revalidateIfStale from ensureQueryData', () => {
    const source = dedent`
      export async function ensureRegularRevalidate(queryClient: QueryClient, petId: number, revalidateIfStale: boolean) {
        const a = await api.pet.getPetById.ensureQueryData({ revalidateIfStale: true });
        const b = await api.pet.getPetById.ensureQueryData({ parameters: { path: { petId } }, revalidateIfStale });
        const c = await api.pet.getPetById.ensureQueryData({
          parameters: { path: { petId } },
          staleTime: 60_000,
          revalidateIfStale: false,
          revalidateIfStale: true,
        });
        const d = await api.pet.getPetById.ensureQueryData({ parameters: { path: { petId } }, revalidateIfStale: undefined });
        const e = await api.pet.getPetById.ensureQueryData({ revalidateIfStale: undefined });
        return [a, b, c, d, e];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function ensureRegularRevalidate(queryClient: QueryClient, petId: number, revalidateIfStale: boolean) {
        const a = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions(),
          revalidateIfStale: true
        });
        const b = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions({ path: { petId } }),
          revalidateIfStale
        });
        const c = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions({ path: { petId } }, {
            staleTime: 60_000
          }),

          revalidateIfStale: true
        });
        const d = await queryClient.ensureQueryData(api.pet.getPetById.queryOptions({ path: { petId } }));
        const e = await queryClient.ensureQueryData(api.pet.getPetById.queryOptions());
        return [a, b, c, d, e];
      }"
    `);
  });

  it('hoists static revalidateIfStale alongside pages from ensureInfiniteQueryData', () => {
    const source = dedent`
      export async function ensureInfiniteRevalidate(queryClient: QueryClient, revalidateIfStale: boolean) {
        await api.posts.getPosts.ensureInfiniteQueryData({
          parameters: { query: { limit: 10 } },
          initialPageParam: { query: { page: 1 } },
          getNextPageParam: () => undefined,
          pages: 3,
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          parameters: { query: { limit: 5 } },
          revalidateIfStale,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          parameters: { query: { limit: 5 } },
          pages: 2,
          revalidateIfStale: undefined,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          parameters: { query: { limit: 5 } },
          pages: undefined,
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          revalidateIfStale: false,
          pages: 2,
          revalidateIfStale: true,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function ensureInfiniteRevalidate(queryClient: QueryClient, revalidateIfStale: boolean) {
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions({ query: { limit: 10 } }, {
            initialPageParam: { query: { page: 1 } },
            getNextPageParam: () => undefined
          }),

          pages: 3,
          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions({ query: { limit: 5 } }),
          revalidateIfStale
        });
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions({ query: { limit: 5 } }),
          pages: 2
        });
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions({ query: { limit: 5 } }),
          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions(),
          pages: 2,
          revalidateIfStale: true
        });
      }"
    `);
  });

  it('hoists explicit trailing revalidateIfStale after spreads, computed keys, and dual-key objects on ensureQueryData', () => {
    const source = dedent`
      export async function ensureRegularSpreadRevalidate(
        queryClient: QueryClient,
        petId: number,
        maybeKey: any,
        shared: any,
        dynamicKey: string
      ) {
        const a = await api.pet.getPetById.ensureQueryData({ ...shared, revalidateIfStale: true });
        const b = await api.pet.getPetById.ensureQueryData({ ...shared, revalidateIfStale: undefined });
        const c = await api.pet.getPetById.ensureQueryData({ revalidateIfStale: true, ...shared });
        const d = await api.pet.getPetById.ensureQueryData({
          queryKey: maybeKey,
          parameters: { path: { petId } },
          revalidateIfStale: true,
        });
        const e = await api.pet.getPetById.ensureQueryData({
          queryKey: maybeKey,
          parameters: { path: { petId } },
          revalidateIfStale: undefined,
        });
        const f = await api.pet.getPetById.ensureQueryData({
          [dynamicKey]: true,
          revalidateIfStale: undefined,
        });
        return [a, b, c, d, e, f];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimSplitInfiniteQueryOptions');
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitQueryOptions } from '../../qraft-migration-shims';
      export async function ensureRegularSpreadRevalidate(
        queryClient: QueryClient,
        petId: number,
        maybeKey: any,
        shared: any,
        dynamicKey: string
      ) {
        const a = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions({
            ...shared
          })),

          revalidateIfStale: true
        });
        const b = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions({
            ...shared
          })),

          revalidateIfStale: undefined
        });
        const c = await queryClient.ensureQueryData(
          api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions({ revalidateIfStale: true, ...shared }))
        );
        const d = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions({
            queryKey: maybeKey,
            parameters: { path: { petId } }
          })),

          revalidateIfStale: true
        });
        const e = await queryClient.ensureQueryData(api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions({
          queryKey: maybeKey,
          parameters: { path: { petId } }
        })));
        const f = await queryClient.ensureQueryData({
          ...api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions({
            [dynamicKey]: true
          })),

          revalidateIfStale: undefined
        });
        return [a, b, c, d, e, f];
      }"
    `);
  });

  it('hoists explicit trailing revalidateIfStale and pages on spread ensureInfiniteQueryData without qraftShimWithInfinitePages', () => {
    const source = dedent`
      export async function ensureInfiniteSpreadTrailingPages(queryClient: QueryClient, base: any) {
        await api.posts.getPosts.ensureInfiniteQueryData({
          ...base,
          pages: 2,
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          ...base,
          pages: undefined,
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          ...base,
          pages: 2,
          revalidateIfStale: undefined,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(output).not.toContain('qraftShimSplitQueryOptions');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions } from '../../qraft-migration-shims';
      export async function ensureInfiniteSpreadTrailingPages(queryClient: QueryClient, base: any) {
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base
          })),

          pages: 2,
          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base
          })),

          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            ...base
          })),

          pages: 2,
          revalidateIfStale: undefined
        });
      }"
    `);
  });

  it('hoists explicit trailing revalidateIfStale on spread ensureInfiniteQueryData while preserving qraftShimWithInfinitePages', () => {
    const source = dedent`
      export async function ensureInfiniteSpreadRevalidate(
        queryClient: QueryClient,
        base: any,
        partA: any,
        partB: any
      ) {
        await api.posts.getPosts.ensureInfiniteQueryData({
          ...base,
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          ...base,
          revalidateIfStale: undefined,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          ...partA,
          ...partB,
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          pages: 2,
          ...partA,
          revalidateIfStale: true,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimSplitQueryOptions');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions, qraftShimWithInfinitePages } from '../../qraft-migration-shims';
      export async function ensureInfiniteSpreadRevalidate(
        queryClient: QueryClient,
        base: any,
        partA: any,
        partB: any
      ) {
        await queryClient.ensureInfiniteQueryData({
          ...qraftShimWithInfinitePages(
            api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
              ...base
            })),
            base
          ),

          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData({
          ...qraftShimWithInfinitePages(
            api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
              ...base
            })),
            base
          ),

          revalidateIfStale: undefined
        });
        await queryClient.ensureInfiniteQueryData({
          ...(options => qraftShimWithInfinitePages(
            api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
            options
          ))({
            ...partA,
            ...partB
          }),

          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData({
          ...(options => qraftShimWithInfinitePages(
            api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions(options)),
            options
          ))({
            pages: 2,
            ...partA
          }),

          revalidateIfStale: true
        });
      }"
    `);
  });

  it('hoists revalidateIfStale on dual-key ensureInfiniteQueryData without qraftShimWithInfinitePages', () => {
    const source = dedent`
      export async function ensureInfiniteDualKeyRevalidate(
        queryClient: QueryClient,
        maybeKey: any
      ) {
        await api.posts.getPosts.ensureInfiniteQueryData({
          queryKey: maybeKey,
          parameters: { query: { limit: 10 } },
          revalidateIfStale: true,
        });
        await api.posts.getPosts.ensureInfiniteQueryData({
          queryKey: maybeKey,
          parameters: { query: { limit: 10 } },
          revalidateIfStale: undefined,
        });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimWithInfinitePages');
    expect(output).not.toContain('qraftShimSplitQueryOptions');
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimSplitInfiniteQueryOptions } from '../../qraft-migration-shims';
      export async function ensureInfiniteDualKeyRevalidate(
        queryClient: QueryClient,
        maybeKey: any
      ) {
        await queryClient.ensureInfiniteQueryData({
          ...api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            queryKey: maybeKey,
            parameters: { query: { limit: 10 } }
          })),

          revalidateIfStale: true
        });
        await queryClient.ensureInfiniteQueryData(
          api.posts.getPosts.infiniteQueryOptions(...qraftShimSplitInfiniteQueryOptions({
            queryKey: maybeKey,
            parameters: { query: { limit: 10 } }
          }))
        );
      }"
    `);
  });
});
