import type { ClientConfig, CodemodUserConfig } from '../config/types.js';
import fs from 'node:fs';
import path from 'node:path';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { renderShimFileSource } from '../shims/shimTemplate.js';
import {
  createTempDir,
  dedent,
  runAndVerifyIdempotent,
  runTransform,
  writeTempConfig,
} from './testUtils.js';

const j = jscodeshiftModule.withParser('tsx');

describe('migrate-to-options-and-filters (Checkpoint 4: hooks & contextClient)', () => {
  describe('direct 1-to-1 React hooks & generics', () => {
    it('transforms all 6 direct hooks with generics, skipToken, and a single merged @tanstack/react-query import', () => {
      const source = dedent`
        import { skipToken } from '@tanstack/react-query';
        export function PetHooks({ petId }: { petId: number }) {
          const a = api.pet.getPetById.useQuery<PetDTO>({ path: { petId } }, { queryFn: petId > 0 ? undefined : skipToken });
          const b = api.pet.getPetById.useSuspenseQuery({ path: { petId } }, { staleTime: 5_000 });
          const c = api.posts.getPosts.useInfiniteQuery<PageParam, PageFnData, PageMapped>({ query: {} }, { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined });
          const d = api.posts.getPosts.useSuspenseInfiniteQuery({ query: {} }, { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined });
          const e = api.pet.updatePet.useMutation<UpdateBody, MyCtx>({ path: { petId } }, { onSuccess: () => {} });
          const f = api.pet.updatePet.useIsMutating<MyCtx>();
          return [a, b, c, d, e, f];
        }
      `;

      const output = runAndVerifyIdempotent(source);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      const importMatch = output.match(
        /^import \{([^}]+)\} from '@tanstack\/react-query';$/m
      );
      expect(importMatch).not.toBeNull();
      const importedSpecifiers = importMatch![1]
        .split(',')
        .map((specifier) => specifier.trim())
        .filter(Boolean);
      expect(importedSpecifiers).toEqual([
        'skipToken',
        'useQuery',
        'useSuspenseQuery',
        'useInfiniteQuery',
        'useSuspenseInfiniteQuery',
        'useMutation',
        'useIsMutating',
      ]);
      expect(output).not.toContain('PageFnData');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).not.toContain('useQueryClient');
      expect(output).toMatchInlineSnapshot(`
        "import {
          skipToken,
          useQuery,
          useSuspenseQuery,
          useInfiniteQuery,
          useSuspenseInfiniteQuery,
          useMutation,
          useIsMutating,
        } from '@tanstack/react-query';
        export function PetHooks({ petId }: { petId: number }) {
          const a = useQuery(
            api.pet.getPetById.queryOptions<PetDTO>({ path: { petId } }, { queryFn: petId > 0 ? undefined : skipToken })
          );
          const b = useSuspenseQuery(api.pet.getPetById.queryOptions({ path: { petId } }, { staleTime: 5_000 }));
          const c = useInfiniteQuery(api.posts.getPosts.infiniteQueryOptions<PageParam, PageMapped>(
            { query: {} },
            { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined }
          ));
          const d = useSuspenseInfiniteQuery(api.posts.getPosts.infiniteQueryOptions(
            { query: {} },
            { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined }
          ));
          const e = useMutation(
            api.pet.updatePet.mutationOptions<UpdateBody, MyCtx>({ path: { petId } }, { onSuccess: () => {} })
          );
          const f = useIsMutating(api.pet.updatePet.mutationFilter<MyCtx>());
          return [a, b, c, d, e, f];
        }"
      `);
    });

    it('narrows 2-type-arg useInfiniteQuery and useSuspenseInfiniteQuery to 1 type arg with a TODO comment (E4)', () => {
      const source = dedent`
        export function InfTyped() {
          const a = api.posts.getPosts.useInfiniteQuery<PageParam, PageFnData>({ query: {} }, { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined });
          const b = api.posts.getPosts.useSuspenseInfiniteQuery<PageParam, PageFnData>({ query: {} }, { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined });
          return [a, b];
        }
      `;

      const output = runAndVerifyIdempotent(source);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).not.toContain('PageFnData');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "import { useInfiniteQuery, useSuspenseInfiniteQuery } from '@tanstack/react-query';
        export function InfTyped() {
          // TODO(@openapi-qraft/codemod): dropped 2nd type argument (TQueryFnData) when migrating useInfiniteQuery to infiniteQueryOptions; infiniteQueryOptions accepts <TPageParam, TData>
          const a = useInfiniteQuery(api.posts.getPosts.infiniteQueryOptions<PageParam>(
            { query: {} },
            { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined }
          ));
          // TODO(@openapi-qraft/codemod): dropped 2nd type argument (TQueryFnData) when migrating useSuspenseInfiniteQuery to infiniteQueryOptions; infiniteQueryOptions accepts <TPageParam, TData>
          const b = useSuspenseInfiniteQuery(api.posts.getPosts.infiniteQueryOptions<PageParam>(
            { query: {} },
            { initialPageParam: { query: { page: 1 } }, getNextPageParam: () => undefined }
          ));
          return [a, b];
        }"
      `);
    });
  });

  describe('useMutationState forms', () => {
    it('migrates 0-arg, undefined, and object literal useMutationState forms', () => {
      const source = dedent`
        export function MutationMonitor() {
          const a = api.pet.updatePet.useMutationState();
          const b = api.pet.updatePet.useMutationState(undefined);
          const c = api.pet.updatePet.useMutationState({ select: (m) => m.state.data });
          const d = api.pet.updatePet.useMutationState({ filters: myFilters, select: (m) => m.state.status });
          const e = api.pet.updatePet.useMutationState({ filters: undefined, select: (m) => m.state.error });
          return [a, b, c, d, e];
        }
      `;

      const output = runAndVerifyIdempotent(source);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).not.toContain('useQueryClient');
      expect(output).toMatchInlineSnapshot(`
        "import { useMutationState } from '@tanstack/react-query';
        export function MutationMonitor() {
          const a = useMutationState({
            filters: api.pet.updatePet.mutationFilter()
          });
          const b = useMutationState({
            filters: api.pet.updatePet.mutationFilter()
          });
          const c = useMutationState({
            filters: api.pet.updatePet.mutationFilter(),
            select: (m) => m.state.data
          });
          const d = useMutationState({
            filters: api.pet.updatePet.mutationFilter(myFilters),
            select: (m) => m.state.status
          });
          const e = useMutationState({
            filters: api.pet.updatePet.mutationFilter(),
            select: (m) => m.state.error
          });
          return [a, b, c, d, e];
        }"
      `);
    });

    it('migrates variable and spread useMutationState options preserving ObjectMethod', () => {
      const source = dedent`
        export function MutationMonitor({ optsVar }: { optsVar?: { select?: (m: any) => any } }) {
          const f = api.pet.updatePet.useMutationState(optsVar);
          const g = api.pet.updatePet.useMutationState({ ...optsVar, select(m) { return m.state.data; } });
          return [f, g];
        }
      `;

      const output = runAndVerifyIdempotent(source);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "import { useMutationState } from '@tanstack/react-query';
        export function MutationMonitor({ optsVar }: { optsVar?: { select?: (m: any) => any } }) {
          const f = useMutationState({
            ...optsVar,
            filters: api.pet.updatePet.mutationFilter(optsVar?.filters)
          });
          const g = useMutationState({
            ...optsVar,
            select(m) { return m.state.data; },
            filters: api.pet.updatePet.mutationFilter(optsVar?.filters)
          });
          return [f, g];
        }"
      `);
    });

    it('migrates generic useMutationState forms and wraps complex call expressions in an IIFE', () => {
      const source = dedent`
        export function MutationMonitor() {
          const h = api.pet.updatePet.useMutationState<MyCtx, MyResult>(getMutationOpts());
          const i = api.pet.updatePet.useMutationState<MyCtx>();
          return [h, i];
        }
      `;

      const output = runAndVerifyIdempotent(source);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).not.toContain('useMutationState<MyCtx>');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "import { useMutationState } from '@tanstack/react-query';
        export function MutationMonitor() {
          const h = useMutationState<MyResult>((options => ({
            ...options,
            filters: api.pet.updatePet.mutationFilter<MyCtx>(options?.filters)
          }))(getMutationOpts()));
          const i = useMutationState({
            filters: api.pet.updatePet.mutationFilter<MyCtx>()
          });
          return [h, i];
        }"
      `);
    });
  });

  describe('useQueries & useSuspenseQueries', () => {
    it('transforms literal useQueries arrays and block-body .map callbacks without shims', () => {
      const source = dedent`
        export function MultiPet({ ids, existingKey }: any) {
          const r1 = api.pet.getPetById.useQueries({
            queries: [
              { parameters: { path: { petId: 1 } } },
              { queryKey: existingKey, staleTime: 5_000 },
              { staleTime: 2_000 },
              {},
            ],
          });
          const r2 = api.pet.getPetById.useQueries({
            queries: ids.map((id: number) => {
              if (id > 0) {
                return { parameters: { path: { petId: id } }, staleTime: 1_000 };
              }
              return { queryKey: existingKey };
            }),
          });
          return [r1, r2];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/MultiPet.tsx',
        { codemodConfig: { clients: [{ names: ['api'] }] } }
      );
      expect(output).not.toContain('qraftShimSplitQueryOptions');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).toMatchInlineSnapshot(`
        "import { useQueries } from '@tanstack/react-query';
        export function MultiPet({ ids, existingKey }: any) {
          const r1 = useQueries({
            queries: [
              api.pet.getPetById.queryOptions({ path: { petId: 1 } }),
              api.pet.getPetById.queryOptions(existingKey, {
                staleTime: 5_000
              }),
              api.pet.getPetById.queryOptions(undefined, {
                staleTime: 2_000
              }),
              api.pet.getPetById.queryOptions()
            ]
          });
          const r2 = useQueries({
            queries: ids.map((id: number) => {
              if (id > 0) {
                return api.pet.getPetById.queryOptions({ path: { petId: id } }, {
                  staleTime: 1_000
                });
              }
              return api.pet.getPetById.queryOptions(existingKey);
            })
          });
          return [r1, r2];
        }"
      `);
    });

    it('emits zero shim imports and skips writing shim file for literal-only useQueries with ObjectMethod options', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const filePath = path.join(cwd, 'src', 'LiteralOnly.tsx');
      const shimPath = path.join(cwd, 'src', 'qraft-migration-shims.ts');
      const source = dedent`
        export function LiteralOnly() {
          return api.pet.getPetById.useQueries({
            queries: [
              { parameters: { path: { petId: 1 } }, enabled: true },
              { parameters: { path: { petId: 2 } }, select(d) { return d; } },
            ],
          });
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

      expect(output).not.toContain('qraftShimSplitQueryOptions');
      expect(output).not.toContain('qraft-migration-shims');
      expect(fs.existsSync(shimPath)).toBe(false);
      expect(output).toMatchInlineSnapshot(`
        "import { useQueries } from '@tanstack/react-query';
        export function LiteralOnly() {
          return useQueries({
            queries: [api.pet.getPetById.queryOptions({ path: { petId: 1 } }, {
              enabled: true
            }), api.pet.getPetById.queryOptions({ path: { petId: 2 } }, {
              select(d) { return d; }
            })]
          });
        }"
      `);
    });

    it('falls back to deduplicated qraftShimSplitQueryOptions outside .map when callback shadows the client root (arrow, named function, and block local)', () => {
      const source = dedent`
        export function ShadowedMap({ ids }: { ids: number[] }) {
          const r3 = api.pet.getPetById.useQueries({
            queries: ids.map((api: number) => ({ parameters: { path: { petId: api } } })),
          });
          const r7 = api.pet.getPetById.useQueries({
            queries: ids.map(function api(id: number) {
              return { parameters: { path: { petId: id } } };
            }),
          });
          const r8 = api.pet.getPetById.useQueries({
            queries: ids.map((id) => {
              const api = id;
              return { parameters: { path: { petId: api } } };
            }),
          });
          return [r3, r7, r8];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/ShadowedMap.tsx',
        { codemodConfig: { clients: [{ names: ['api'] }] } }
      );
      expect(
        output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
      ).toHaveLength(1);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).toMatchInlineSnapshot(`
        "import { useQueries } from '@tanstack/react-query';
        import { qraftShimSplitQueryOptions } from '../../qraft-migration-shims';
        export function ShadowedMap({ ids }: { ids: number[] }) {
          const r3 = useQueries({
            queries: ids.map((api: number) => ({ parameters: { path: { petId: api } } })).map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            )
          });
          const r7 = useQueries({
            queries: ids.map(function api(id: number) {
              return { parameters: { path: { petId: id } } };
            }).map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            )
          });
          const r8 = useQueries({
            queries: ids.map((id) => {
              const api = id;
              return { parameters: { path: { petId: api } } };
            }).map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            )
          });
          return [r3, r7, r8];
        }"
      `);
    });

    it('transforms dynamic lists, spreads, element variables, and options variables with deduplicated shims and collision-free lambda params', () => {
      const source = dedent`
        const item = api.pet.getPetById;
        export function MultiPet({ shared, itemConfig, dynamicList, optsVar }: any) {
          const r4 = item.useSuspenseQueries({
            queries: dynamicList,
          });
          const r5 = api.pet.getPetById.useQueries({
            queries: [...shared, itemConfig],
          });
          const r6 = api.pet.getPetById.useQueries(optsVar);
          return [r4, r5, r6];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/MultiPet.tsx',
        { codemodConfig: { clients: [{ names: ['api'] }] } }
      );
      expect(
        output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
      ).toHaveLength(1);
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).toMatchInlineSnapshot(`
        "import { useSuspenseQueries, useQueries } from '@tanstack/react-query';
        import { qraftShimSplitQueryOptions } from '../../qraft-migration-shims';
        const item = api.pet.getPetById;
        export function MultiPet({ shared, itemConfig, dynamicList, optsVar }: any) {
          const r4 = useSuspenseQueries({
            queries: dynamicList.map(queryItem => item.queryOptions(...qraftShimSplitQueryOptions(queryItem)))
          });
          const r5 = useQueries({
            queries: [...shared.map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            ), api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(itemConfig))]
          });
          const r6 = useQueries({
            ...optsVar,

            queries: optsVar.queries.map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            )
          });
          return [r4, r5, r6];
        }"
      `);
    });
  });

  describe('Context-hooks API clients', () => {
    function createContextConfig(
      overrides?: Partial<ClientConfig>
    ): CodemodUserConfig {
      return {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            importFrom: '@/api',
            ...overrides,
          },
        ],
      };
    }

    it('migrates Context client with contextComment and cleans up unused createAPIClient()', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        createContextConfig({
          contextComment:
            'TODO(qraft-migration): replace with custom API options hook',
        }),
        { dir: cwd }
      );

      const source = dedent`
        import { createAPIClient } from '@/api';

        const api = createAPIClient();

        export function PetEditor({ petId }: { petId: number }) {
          const { data } = api.pet.getPetById.useQuery({ path: { petId } });
          const update = api.pet.updatePet.useMutation({ path: { petId } });
          return [data, update];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'PetEditor.tsx'),
        {
          cwd,
          config: configPath,
        }
      );

      expect(output).not.toContain('const api = createAPIClient();');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).toMatchInlineSnapshot(`
        "import { createAPIClient, APIClientContext } from '@/api';
        import { useContext } from 'react';
        import { useQuery, useMutation } from '@tanstack/react-query';

        export function PetEditor({ petId }: { petId: number }) {
          // TODO(qraft-migration): replace with custom API options hook
          const apiOptions = useContext(APIClientContext);

          const apiClient = createAPIClient(apiOptions!);
          const { data } = useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
          const update = useMutation(apiClient.pet.updatePet.mutationOptions({ path: { petId } }));
          return [data, update];
        }"
      `);
    });

    it('keeps filter-only hooks without creating apiClient under queryClient.source: useQueryClient while precomputing apiClient when useQuery follows', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        createContextConfig({ queryClient: { source: 'useQueryClient' } }),
        { dir: cwd }
      );

      const source = dedent`
        import { createAPIClient } from '@/api';
        const api = createAPIClient();
        export function FilterOnlyComp() {
          return api.pet.updatePet.useIsMutating();
        }
        export function FilterBeforeQueryComp({ petId }: { petId: number }) {
          const count = api.pet.updatePet.useIsMutating();
          const pet = api.pet.getPetById.useQuery({ path: { petId } });
          return [count, pet];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'FilterOrder.tsx'),
        {
          cwd,
          config: configPath,
        }
      );

      // `const api` stays because FilterOnlyComp still uses `api.pet.updatePet.mutationFilter()`
      expect(output).toContain('const api = createAPIClient();');
      expect(output).toMatchInlineSnapshot(`
        "import { createAPIClient, APIClientContext } from '@/api';
        import { useIsMutating, useQuery } from '@tanstack/react-query';
        import { useContext } from 'react';
        const api = createAPIClient();
        export function FilterOnlyComp() {
          return useIsMutating(api.pet.updatePet.mutationFilter());
        }
        export function FilterBeforeQueryComp({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const apiClient = createAPIClient(apiOptions!);
          const count = useIsMutating(apiClient.pet.updatePet.mutationFilter());
          const pet = useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
          return [count, pet];
        }"
      `);
    });

    it('injects useContext without createAPIClient for filter-only arrow component under queryClient.source: context', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        createContextConfig({ queryClient: { source: 'context' } }),
        { dir: cwd }
      );

      const source = dedent`
        import { createAPIClient } from '@/api';
        const api = createAPIClient();
        export const FilterOnlyArrow = () => api.pet.updatePet.useIsMutating();
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'FilterOnly.tsx'),
        {
          cwd,
          config: configPath,
        }
      );

      expect(output).toContain('const api = createAPIClient();');
      expect(output).not.toContain('createAPIClient(apiOptions!)');
      expect(output).toMatchInlineSnapshot(`
        "import { createAPIClient, APIClientContext } from '@/api';
        import { useContext } from 'react';
        import { useIsMutating } from '@tanstack/react-query';
        const api = createAPIClient();
        export const FilterOnlyArrow = () => {
          const apiOptions = useContext(APIClientContext);
          return useIsMutating(api.pet.updatePet.mutationFilter(), apiOptions!.queryClient);
        };"
      `);
    });

    it('reuses existing useContext binding via multi-declarator split and resolves apiOptions/apiClient name collisions', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        createContextConfig({ contextComment: 'TODO(qraft): check context' }),
        { dir: cwd }
      );

      const source = dedent`
        import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        const api = createAPIClient();
        export function ReuseExisting({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext), helper = 1;
          return api.pet.getPetById.useQuery({ path: { petId } });
        }
        export function CollideNames({ apiOptions, apiClient }: any) {
          return api.pet.getPetById.useQuery({ path: { petId: 1 } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'ReuseAndCollide.tsx'),
        {
          cwd,
          config: configPath,
        }
      );

      expect(output).not.toContain('const api = createAPIClient();');
      expect(output).toMatchInlineSnapshot(`
        "import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        import { useQuery } from '@tanstack/react-query';
        export function ReuseExisting({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext);
          const apiClient = createAPIClient(opts!);
          const helper = 1;
          return useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
        }
        export function CollideNames({ apiOptions, apiClient }: any) {
          // TODO(qraft): check context
          const apiOptions2 = useContext(APIClientContext);

          const apiClient2 = createAPIClient(apiOptions2!);
          return useQuery(apiClient2.pet.getPetById.queryOptions({ path: { petId: 1 } }));
        }"
      `);
    });

    it('migrates built-in qraftReactAPIClient(services, callbacks, Context) with destructured service client', () => {
      const source = dedent`
        import { createContext } from 'react';
        import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
        import { services } from './services';
        import * as callbacks from './callbacks';
        const MyApiContext = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
        const api = qraftReactAPIClient(services, callbacks, MyApiContext);
        const { pet } = api;
        export function BuiltinComp({ petId }: { petId: number }) {
          return pet.getPetById.useQuery({ path: { petId } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/BuiltinComp.tsx'
      );

      // `const api` stays because `const { pet } = api;` still references `api`
      expect(output).toContain(
        'const api = qraftReactAPIClient(services, callbacks, MyApiContext);'
      );
      expect(output).toMatchInlineSnapshot(`
        "import { createContext, useContext } from 'react';
        import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
        import { services } from './services';
        import * as callbacks from './callbacks';
        import { useQuery } from '@tanstack/react-query';
        const MyApiContext = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
        const api = qraftReactAPIClient(services, callbacks, MyApiContext);
        const { pet } = api;
        export function BuiltinComp({ petId }: { petId: number }) {
          const apiOptions = useContext(MyApiContext);
          const apiClient = qraftReactAPIClient(services, callbacks, apiOptions!);
          return useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
        }"
      `);
    });

    it('migrates configured factory destructured service client while preserving root binding', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(createContextConfig(), { dir: cwd });

      const source = dedent`
        import { createAPIClient } from '@/api';
        const contextApi = createAPIClient();
        const { pet } = contextApi;
        export function DestructuredContextComp({ petId }: { petId: number }) {
          return pet.getPetById.useQuery({ path: { petId } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'DestructuredContextComp.tsx'),
        { cwd, config: configPath }
      );

      expect(output).toContain('const contextApi = createAPIClient();');
      expect(output).toMatchInlineSnapshot(`
        "import { createAPIClient, APIClientContext } from '@/api';
        import { useContext } from 'react';
        import { useQuery } from '@tanstack/react-query';
        const contextApi = createAPIClient();
        const { pet } = contextApi;
        export function DestructuredContextComp({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const apiClient = createAPIClient(apiOptions!);
          return useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
        }"
      `);
    });

    it('migrates inline qraftReactAPIClient(services, callbacks, Context) calls', () => {
      const source = dedent`
        import { createContext } from 'react';
        import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
        import { services } from './services';
        import * as callbacks from './callbacks';
        const Ctx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
        export function InlineContextComp({ petId }: { petId: number }) {
          return qraftReactAPIClient(services, callbacks, Ctx).pet.getPetById.useQuery({ path: { petId } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/InlineContextComp.tsx'
      );
      expect(output).toMatchInlineSnapshot(`
        "import { createContext, useContext } from 'react';
        import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
        import { services } from './services';
        import * as callbacks from './callbacks';
        import { useQuery } from '@tanstack/react-query';
        const Ctx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
        export function InlineContextComp({ petId }: { petId: number }) {
          const apiOptions = useContext(Ctx);
          const apiClient = qraftReactAPIClient(services, callbacks, apiOptions!);
          return useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
        }"
      `);
    });

    it('preserves exported or shorthand-referenced Context client and marks top-level non-hook call with TODO', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(createContextConfig(), { dir: cwd });

      const source = dedent`
        import { createAPIClient } from '@/api';
        const api = createAPIClient();
        export function Comp() {
          const query = api.pet.getPetById.useQuery({ path: { petId: 1 } });
          return { query, api };
        }
        export const badOutsideHook = api.pet.getPetById.useQuery({ path: { petId: 2 } });
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'KeepApi.tsx'),
        { cwd, config: configPath }
      );

      // Kept due to `{ api }` shorthand and unmigrated top-level call
      expect(output).toContain('const api = createAPIClient();');
      expect(output).toMatchInlineSnapshot(`
        "import { createAPIClient, APIClientContext } from '@/api';
        import { useContext } from 'react';
        import { useQuery } from '@tanstack/react-query';
        const api = createAPIClient();
        export function Comp() {
          const apiOptions = useContext(APIClientContext);
          const apiClient = createAPIClient(apiOptions!);
          const query = useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId: 1 } }));
          return { query, api };
        }
        // TODO(@openapi-qraft/codemod): cannot inject useContext(APIClientContext) for useQuery outside a React component or custom hook
        export const badOutsideHook = api.pet.getPetById.useQuery({ path: { petId: 2 } });"
      `);
    });

    it('migrates pre-created Context SPA clients configured with clients[].modules and factory/context/importFrom', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        {
          clients: [
            {
              factory: 'createAPIClient',
              context: 'APIClientContext',
              importFrom: '@/api',
              modules: [
                {
                  filePath: './src/api/client.ts',
                  export: 'default',
                },
              ],
            },
          ],
        },
        { dir: cwd }
      );

      const source = dedent`
        import petClient from '../../api/client';
        export function PetCard({ petId }: { petId: number }) {
          return petClient.pet.getPetById.useQuery({ path: { petId } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'features', 'pets', 'PetCard.tsx'),
        { cwd, config: configPath }
      );
      expect(output).toMatchInlineSnapshot(`
        "import petClient from '../../api/client';
        import { APIClientContext, createAPIClient } from '@/api';
        import { useContext } from 'react';
        import { useQuery } from '@tanstack/react-query';
        export function PetCard({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const apiClient = createAPIClient(apiOptions!);
          return useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
        }"
      `);
    });

    it('preserves createAPIClient() bindings exported via ExportSpecifier (H-B1)', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(createContextConfig(), { dir: cwd });

      const source = dedent`
        import { createAPIClient } from '@/api';
        const api = createAPIClient();
        const aliasedApi = createAPIClient();
        export { api };
        export { aliasedApi as exportedClient };
        export function PetCard({ petId }: { petId: number }) {
          const a = api.pet.getPetById.useQuery({ path: { petId } });
          const b = aliasedApi.pet.getPetById.useQuery({ path: { petId } });
          return [a, b];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'ExportedContext.tsx'),
        { cwd, config: configPath }
      );
      expect(output).toContain('const api = createAPIClient();');
      expect(output).toContain('const aliasedApi = createAPIClient();');
      expect(output).toMatchInlineSnapshot(`
        "import { createAPIClient, APIClientContext } from '@/api';
        import { useContext } from 'react';
        import { useQuery } from '@tanstack/react-query';
        const api = createAPIClient();
        const aliasedApi = createAPIClient();
        export { api };
        export { aliasedApi as exportedClient };
        export function PetCard({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const apiClient = createAPIClient(apiOptions!);
          const a = useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
          const b = useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
          return [a, b];
        }"
      `);
    });

    it('splits multi-declarator useContext and cleans up unused local createAPIClient() (E2)', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(createContextConfig(), { dir: cwd });

      const source = dedent`
        import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        export function SplitCleanup({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext), api = createAPIClient();
          return api.pet.getPetById.useQuery({ path: { petId } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'SplitCleanup.tsx'),
        { cwd, config: configPath }
      );
      expect(output).not.toContain('api = createAPIClient()');
      expect(output).toMatchInlineSnapshot(`
        "import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        import { useQuery } from '@tanstack/react-query';
        export function SplitCleanup({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext);
          const apiClient = createAPIClient(opts!);
          return useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
        }"
      `);
    });

    it('avoids TDZ when reusing useContext or createAPIClient declared below first call (H-B3)', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(createContextConfig(), { dir: cwd });

      const source = dedent`
        import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        const api = createAPIClient();
        export function BelowUseContext({ petId }: { petId: number }) {
          const res = api.pet.getPetById.useQuery({ path: { petId } });
          const apiOptions = useContext(APIClientContext);
          return [res, apiOptions];
        }
        export function BelowFactoryClient({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const res = api.pet.getPetById.useQuery({ path: { petId } });
          const apiClient = createAPIClient(apiOptions!);
          return [res, apiClient];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'TdzContext.tsx'),
        { cwd, config: configPath }
      );
      expect(output).not.toContain('const api = createAPIClient();');
      expect(output).toMatchInlineSnapshot(`
        "import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        import { useQuery } from '@tanstack/react-query';
        export function BelowUseContext({ petId }: { petId: number }) {
          const apiOptions2 = useContext(APIClientContext);
          const apiClient = createAPIClient(apiOptions2!);
          const res = useQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));
          const apiOptions = useContext(APIClientContext);
          return [res, apiOptions];
        }
        export function BelowFactoryClient({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const apiClient2 = createAPIClient(apiOptions!);
          const res = useQuery(apiClient2.pet.getPetById.queryOptions({ path: { petId } }));
          const apiClient = createAPIClient(apiOptions!);
          return [res, apiClient];
        }"
      `);
    });

    it('does not reuse useContext or createAPIClient declarators when shadowed by an inner scope around the call', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        createContextConfig({ queryClient: { source: 'context' } }),
        { dir: cwd }
      );

      const source = dedent`
        import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        const api = createAPIClient();
        export function ShadowedUseContext({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext);
          const onClick = (opts: any) => {
            void api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });
            return opts;
          };
          return [opts, onClick];
        }
        export function ShadowedFactoryClient({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext);
          const apiClient = createAPIClient(opts!);
          {
            const apiClient = otherClient;
            const res = api.pet.getPetById.useQuery({ path: { petId } });
            return [res, apiClient];
          }
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'ShadowedContext.tsx'),
        { cwd, config: configPath }
      );

      expect(output).toMatchInlineSnapshot(`
        "import { useContext } from 'react';
        import { APIClientContext, createAPIClient } from '@/api';
        import { useQuery } from '@tanstack/react-query';
        const api = createAPIClient();
        export function ShadowedUseContext({ petId }: { petId: number }) {
          const apiOptions = useContext(APIClientContext);
          const opts = useContext(APIClientContext);
          const onClick = (opts: any) => {
            void apiOptions!.queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
              parameters: { path: { petId } }
            }));
            return opts;
          };
          return [opts, onClick];
        }
        export function ShadowedFactoryClient({ petId }: { petId: number }) {
          const opts = useContext(APIClientContext);
          const apiClient2 = createAPIClient(opts!);
          const apiClient = createAPIClient(opts!);
          {
            const apiClient = otherClient;
            const res = useQuery(
              apiClient2.pet.getPetById.queryOptions({ path: { petId } }),
              opts!.queryClient
            );
            return [res, apiClient];
          }
        }"
      `);
    });

    it('annotates spread and empty args on useMutationState and useQueries without leaking imports or useContext (E1)', () => {
      const source = dedent`
        const ctxApi = qraftReactAPIClient(services, callbacks, UnknownCtx);
        export function SpreadNoLeak(args: any[]) {
          const a = api.pet.updatePet.useMutationState(...args);
          const b = ctxApi.pet.getPetById.useQueries(...args);
          const c = api.pet.getPetById.useQueries();
          return [a, b, c];
        }
      `;

      const output = runAndVerifyIdempotent(source, undefined, {
        codemodConfig: {
          clients: [
            {
              names: ['api'],
              queryClient: { passToHooks: true },
            },
          ],
        },
      });
      expect(output).not.toContain("from '@tanstack/react-query'");
      expect(output).not.toContain('useQueryClient');
      expect(output).not.toContain('useContext');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "const ctxApi = qraftReactAPIClient(services, callbacks, UnknownCtx);
        export function SpreadNoLeak(args: any[]) {
          // TODO(@openapi-qraft/codemod): could not transform spread arguments passed to useMutationState
          const a = api.pet.updatePet.useMutationState(...args);
          // TODO(@openapi-qraft/codemod): could not statically transform useQueries arguments
          const b = ctxApi.pet.getPetById.useQueries(...args);
          // TODO(@openapi-qraft/codemod): could not statically transform useQueries arguments
          const c = api.pet.getPetById.useQueries();
          return [a, b, c];
        }"
      `);
    });

    it('emits TODO without leaking imports when qraftReactAPIClient context metadata cannot be extracted (E6)', () => {
      const source = dedent`
        import { createContext } from 'react';
        import { qraftReactAPIClient } from '@openapi-qraft/react';
        const Ctx = createContext(undefined);
        const ctxApi = qraftReactAPIClient(...args, callbacks, Ctx);
        export function MissingMeta() {
          return ctxApi.pet.getPetById.useQuery();
        }
      `;

      const output = runAndVerifyIdempotent(source);
      expect(output).not.toContain('useContext');
      expect(output).not.toContain("from '@tanstack/react-query'");
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "import { createContext } from 'react';
        import { qraftReactAPIClient } from '@openapi-qraft/react';
        const Ctx = createContext(undefined);
        const ctxApi = qraftReactAPIClient(...args, callbacks, Ctx);
        export function MissingMeta() {
          // TODO(@openapi-qraft/codemod): cannot resolve Context client metadata for useQuery; configure clients with factory, context, and importFrom
          return ctxApi.pet.getPetById.useQuery();
        }"
      `);
    });

    it('emits missingContextMetadata TODO without leaking useContext when Context module client omits factory', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        {
          clients: [
            {
              context: 'APIClientContext',
              modules: [
                {
                  filePath: './src/api/client.ts',
                  export: 'default',
                },
              ],
            },
          ],
        },
        { dir: cwd }
      );

      const source = dedent`
        import petClient from '../../api/client';
        export function PetCard({ petId }: { petId: number }) {
          const mutating = petClient.pet.updatePet.useIsMutating();
          const pet = petClient.pet.getPetById.useQuery({ path: { petId } });
          return [mutating, pet];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'features', 'pets', 'PetCard.tsx'),
        { cwd, config: configPath }
      );
      expect(output).not.toContain('useContext');
      expect(output).toMatchInlineSnapshot(`
        "import petClient from '../../api/client';
        import { useIsMutating } from '@tanstack/react-query';
        export function PetCard({ petId }: { petId: number }) {
          const mutating = useIsMutating(petClient.pet.updatePet.mutationFilter());
          // TODO(@openapi-qraft/codemod): cannot resolve Context client metadata for useQuery; configure clients with factory, context, and importFrom
          const pet = petClient.pet.getPetById.useQuery({ path: { petId } });
          return [mutating, pet];
        }"
      `);
    });
  });

  describe('clients[].modules, passToHooks, Proxy depths, shadowing & untouched files', () => {
    it('supports clients[].modules default/named/alias/importSpecifiers with passToHooks and avoids unrelated api', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const configPath = writeTempConfig(
        {
          clients: [
            {
              modules: [
                {
                  filePath: './src/api/client/index.ts',
                  importSpecifiers: ['@/api/client'],
                  export: '*',
                },
              ],
              queryClient: {
                source: 'import',
                passToHooks: true,
                importFrom: '@/lib/queryClient',
                comment: 'TODO(qraft): verify queryClient',
              },
            },
          ],
        },
        { dir: cwd }
      );

      const source = dedent`
        import petClient from '../../api/client.js';
        import { api as namedPetApi } from '@/api/client';
        import { api as thirdPartyApi } from 'third-party-lib';

        export function PetCard({ petId }: { petId: number }) {
          const a = petClient.pet.getPetById.useQuery({ path: { petId } });
          const b = namedPetApi.pet.getPetById.useQuery({ path: { petId } });
          const c = thirdPartyApi.pet.getPetById.useQuery({ path: { petId } });
          return [a, b, c];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        path.join(cwd, 'src', 'features', 'pets', 'PetCard.tsx'),
        { cwd, config: configPath }
      );

      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).not.toContain('useQueryClient');
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "import petClient from '../../api/client.js';
        import { api as namedPetApi } from '@/api/client';
        import { api as thirdPartyApi } from 'third-party-lib';
        import { queryClient } from '@/lib/queryClient';
        import { useQuery } from '@tanstack/react-query';

        export function PetCard({ petId }: { petId: number }) {
          // TODO(qraft): verify queryClient
          const a = useQuery(petClient.pet.getPetById.queryOptions({ path: { petId } }), queryClient);
          // TODO(qraft): verify queryClient
          const b = useQuery(namedPetApi.pet.getPetById.queryOptions({ path: { petId } }), queryClient);
          const c = thirdPartyApi.pet.getPetById.useQuery({ path: { petId } });
          return [a, b, c];
        }"
      `);
    });

    it('passes injected useQueryClient() or in-scope queryClient when passToHooks is true with source useQueryClient', () => {
      const source = dedent`
        export function HookInjected({ petId }: { petId: number }) {
          const pet = api.pet.getPetById.useQuery({ path: { petId } });
          const mut = api.pet.updatePet.useMutation({ path: { petId } });
          const list = api.pet.getPetById.useQueries({ queries: [{ parameters: { path: { petId } } }] });
          const states = api.pet.updatePet.useMutationState();
          const mutating = api.pet.updatePet.useIsMutating();
          return [pet, mut, list, states, mutating];
        }
        export function ScopeReused({ petId, queryClient }: { petId: number; queryClient: QueryClient }) {
          return api.pet.getPetById.useQuery({ path: { petId } });
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/PassToHooks.tsx',
        {
          codemodConfig: {
            clients: [
              {
                names: ['api'],
                queryClient: {
                  source: 'useQueryClient',
                  passToHooks: true,
                },
              },
            ],
          },
        }
      );

      expect(output.match(/from '@tanstack\/react-query'/g)).toHaveLength(1);
      expect(output).not.toContain('qraft-migration-shims');
      expect(output).toMatchInlineSnapshot(`
        "import {
          useQueryClient,
          useQuery,
          useMutation,
          useQueries,
          useMutationState,
          useIsMutating,
        } from '@tanstack/react-query';

        export function HookInjected({ petId }: { petId: number }) {
          const queryClient = useQueryClient();
          const pet = useQuery(api.pet.getPetById.queryOptions({ path: { petId } }), queryClient);
          const mut = useMutation(api.pet.updatePet.mutationOptions({ path: { petId } }), queryClient);
          const list = useQueries({
            queries: [api.pet.getPetById.queryOptions({ path: { petId } })]
          }, queryClient);
          const states = useMutationState({
            filters: api.pet.updatePet.mutationFilter()
          }, queryClient);
          const mutating = useIsMutating(api.pet.updatePet.mutationFilter(), queryClient);
          return [pet, mut, list, states, mutating];
        }
        export function ScopeReused({ petId, queryClient }: { petId: number; queryClient: QueryClient }) {
          return useQuery(api.pet.getPetById.queryOptions({ path: { petId } }), queryClient);
        }"
      `);
    });

    it('handles 3 Proxy depths, destructuring, !/?., shadowing, and preserves quote style', () => {
      const source = dedent`
        "use client";

        import { createAPIClient } from "./api";

        const client = createAPIClient(opts);
        const { pet } = client;
        const getPet = pet.getPetById;

        export function ShadowAndDepths({ api: shadowedApi, useQuery }: any) {
          const a = client!.pet?.getPetById.useQuery({ path: { petId: 1 } });
          const b = pet.getPetById.useQuery({ path: { petId: 2 } });
          const c = getPet.useQuery({ path: { petId: 3 } });
          const d = shadowedApi.pet.getPetById.useQuery({ path: { petId: 4 } });
          const e = useQuery();
          return [a, b, c, d, e];
        }
      `;

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/PetCard.tsx',
        {
          codemodConfig: {
            clients: [{ factory: 'createAPIClient' }, { names: ['api'] }],
          },
        }
      );
      expect(output.startsWith('"use client";\n')).toBe(true);
      expect(output).not.toMatch(/^"use client";;/);
      expect(output).not.toContain('qraft-migration-shims');
      expect(output.match(/from "@tanstack\/react-query"/g)).toHaveLength(1);
      expect(output).toMatchInlineSnapshot(`
        ""use client";

        import { createAPIClient } from "./api";
        import { useQuery as useQuery2 } from "@tanstack/react-query";

        const client = createAPIClient(opts);
        const { pet } = client;
        const getPet = pet.getPetById;

        export function ShadowAndDepths({ api: shadowedApi, useQuery }: any) {
          // TODO(@openapi-qraft/codemod): migrated optional-chained useQuery call; verify whether optional chaining is still needed because the outer call no longer short-circuits
          const a = useQuery2(client!.pet?.getPetById.queryOptions({ path: { petId: 1 } }));
          const b = useQuery2(pet.getPetById.queryOptions({ path: { petId: 2 } }));
          const c = useQuery2(getPet.queryOptions({ path: { petId: 3 } }));
          const d = shadowedApi.pet.getPetById.useQuery({ path: { petId: 4 } });
          const e = useQuery();
          return [a, b, c, d, e];
        }"
      `);
    });

    it('skips the shim file itself and respects --transforms filtering', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const shimPath = path.join(cwd, 'src', 'api', 'qraft-migration-shims.ts');

      expect(
        runTransform(renderShimFileSource(j), shimPath, {
          cwd,
          codemodConfig: {
            clients: [{ names: ['api', 'qraft'] }],
            shim: { filePath: shimPath },
          },
        })
      ).toBeUndefined();

      const nonHookSource = dedent`
        export function NonHookCalls({ petId }: { petId: number }) {
          const fetching = api.pet.getPetById.useIsFetching();
          const onClick = async () => {
            await api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });
            await api.pet.getPetById.invalidateQueries();
            return api.pet.getPetById.getQueryData({ path: { petId } });
          };
          return [fetching, onClick];
        }
      `;
      expect(
        runTransform(nonHookSource, '/repo/src/NonHookCalls.tsx', {
          transforms: 'hooks',
        })
      ).toBeUndefined();

      const hookSource = dedent`
        export function HookOnly() {
          return api.pet.getPetById.useQuery({ path: { petId: 1 } });
        }
      `;
      expect(
        runTransform(hookSource, '/repo/src/HookOnly.tsx', {
          transforms: 'fetch',
        })
      ).toBeUndefined();
    });

    it('writes the shim file lazily only when shims are used and never during dry runs', () => {
      const cwd = createTempDir('qraft-codemod-hooks-');
      const shimPath = path.join(cwd, 'src', 'api', 'qraft-migration-shims.ts');
      const targetFile = path.join(
        cwd,
        'src',
        'features',
        'DynamicQueries.tsx'
      );
      const source = dedent`
        export function DynamicQueries({ configs }: { configs: any[] }) {
          return api.pet.getPetById.useQueries({ queries: configs });
        }
      `;

      // Dry run must NOT write the shim file
      const dryOutput = runTransform(source, targetFile, {
        cwd,
        dry: true,
        codemodConfig: {
          clients: [{ names: ['api', 'qraft'] }],
          shim: { filePath: shimPath },
        },
      });
      expect(dryOutput).toBeDefined();
      expect(fs.existsSync(shimPath)).toBe(false);

      // Non-dry run writes the shim file atomically and computes relative import
      const realOutput = runAndVerifyIdempotent(source, targetFile, {
        cwd,
        dry: false,
        codemodConfig: {
          clients: [{ names: ['api', 'qraft'] }],
          shim: { filePath: shimPath },
        },
      });
      expect(realOutput).toBe(dryOutput);
      expect(fs.existsSync(shimPath)).toBe(true);
      const writtenShimFile = fs.readFileSync(shimPath, 'utf-8');
      expect(writtenShimFile).toBe(
        renderShimFileSource(j, { shims: ['qraftShimSplitQueryOptions'] })
      );
      expect(writtenShimFile).not.toContain('qraftShimQueryParams');
      expect(writtenShimFile).not.toContain('qraftShimQueryFilter');
      expect(realOutput).toMatchInlineSnapshot(`
        "import { useQueries } from '@tanstack/react-query';
        import { qraftShimSplitQueryOptions } from '../api/qraft-migration-shims';
        export function DynamicQueries({ configs }: { configs: any[] }) {
          return useQueries({
            queries: configs.map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            )
          });
        }"
      `);
    });

    it('resolves process.cwd()-relative fileInfo.path correctly when --cwd points elsewhere (E13)', () => {
      const workspaceDir = createTempDir('qraft-codemod-hooks-');
      const shimPath = path.join(
        workspaceDir,
        'src',
        'api',
        'qraft-migration-shims.ts'
      );
      const targetAbs = path.resolve(
        process.cwd(),
        'packages/react-client-codemod/src/__tests__/virtual-e13/Dynamic.tsx'
      );
      const targetRelFromProcessCwd = path.relative(process.cwd(), targetAbs);
      const expectedShimImport = path
        .relative(path.dirname(targetAbs), shimPath)
        .split(path.sep)
        .join('/')
        .replace(/\.ts$/, '');

      const source = dedent`
        export function DynamicQueries({ configs }: { configs: any[] }) {
          return api.pet.getPetById.useQueries({ queries: configs });
        }
      `;

      const configPath = writeTempConfig(
        {
          clients: [{ names: ['api', 'qraft'] }],
          shim: { filePath: './src/api/qraft-migration-shims.ts' },
        },
        { dir: workspaceDir }
      );

      const output = runTransform(source, targetRelFromProcessCwd, {
        cwd: workspaceDir,
        dry: true,
        config: configPath,
      });
      expect(output).toBeDefined();
      expect(output).toContain(
        `import { qraftShimSplitQueryOptions } from '${expectedShimImport}';`
      );
      expect(output!.replace(expectedShimImport, '<SHIM_IMPORT>'))
        .toMatchInlineSnapshot(`
        "import { useQueries } from '@tanstack/react-query';
        import { qraftShimSplitQueryOptions } from '<SHIM_IMPORT>';
        export function DynamicQueries({ configs }: { configs: any[] }) {
          return useQueries({
            queries: configs.map(
              item => api.pet.getPetById.queryOptions(...qraftShimSplitQueryOptions(item))
            )
          });
        }"
      `);

      // Skipping the shim file itself when fileInfo.path is relative to process.cwd()
      const shimRelFromCwd = path.relative(
        process.cwd(),
        path.resolve(workspaceDir, 'src/api/qraft-migration-shims.ts')
      );
      expect(
        runTransform(renderShimFileSource(j), shimRelFromCwd, {
          cwd: workspaceDir,
          dry: true,
          config: configPath,
        })
      ).toBeUndefined();
    });
  });
});
