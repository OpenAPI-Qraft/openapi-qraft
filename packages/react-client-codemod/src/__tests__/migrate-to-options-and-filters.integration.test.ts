import type { CodemodUserConfig } from '../config/types.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  renderShimFileSource,
  SHIM_FILE_SOURCE,
} from '../shims/shimTemplate.js';
import {
  createTempDir,
  dedent,
  runAndVerifyIdempotent,
  runTransform,
  writeTempConfig,
} from './testUtils.js';

function compileTransformToCommonJs(outDir: string): string {
  const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
  const entryTs = path.join(
    packageRoot,
    'src/transforms/migrate-to-options-and-filters/index.ts'
  );
  const program = ts.createProgram([entryTs], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
    esModuleInterop: true,
    allowSyntheticDefaultImports: true,
    skipLibCheck: true,
    rootDir: path.join(packageRoot, 'src'),
    outDir,
  });
  const emitResult = program.emit();
  if (emitResult.emitSkipped) {
    throw new Error('Failed to compile codemod transform for Runner test.');
  }
  fs.writeFileSync(
    path.join(outDir, 'package.json'),
    JSON.stringify({ type: 'commonjs' }),
    'utf-8'
  );
  const rootNodeModules = path.resolve(packageRoot, '../../node_modules');
  const symlinkPath = path.join(outDir, 'node_modules');
  if (fs.existsSync(rootNodeModules) && !fs.existsSync(symlinkPath)) {
    fs.symlinkSync(rootNodeModules, symlinkPath, 'dir');
  }
  return path.join(
    outDir,
    'transforms/migrate-to-options-and-filters/index.js'
  );
}

describe('migrate-to-options-and-filters (Checkpoint 5: end-to-end integration)', () => {
  it('handles QueryClient resolution across React and non-React scopes (import, scope reuse, and missing TODO)', () => {
    const sharedSource = dedent`
      export async function refreshPet(petId: number) {
        await api.pet.getPetById.invalidateQueries({
          parameters: { path: { petId } },
        });
      }

      export function PetActions({ petId }: { petId: number }) {
        const onClick = () => {
          void api.pet.getPetById.invalidateQueries({
            parameters: { path: { petId } },
          });
        };
        return <button onClick={onClick}>Refresh</button>;
      }
    `;

    // QueryClient source: import + comment
    const importedOutput = runAndVerifyIdempotent(sharedSource, undefined, {
      codemodConfig: {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/queryClient',
              importName: 'queryClient',
              comment: 'TODO(qraft): check queryClient',
            },
          },
        ],
      },
    });
    expect(importedOutput).toContain(
      "import { queryClient } from '@/lib/queryClient';"
    );
    expect(importedOutput).not.toContain('useQueryClient');
    const commentMatches = importedOutput.match(
      /\/\/ TODO\(qraft\): check queryClient/g
    );
    expect(commentMatches).toHaveLength(2);

    // Default import outside React + hook inside React when source: useQueryClient
    const mixedOutput = runAndVerifyIdempotent(sharedSource, undefined, {
      codemodConfig: {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'useQueryClient',
              importFrom: '@/lib/queryClient',
              importName: 'sharedClient',
              isDefault: true,
              comment: 'TODO(qraft): verify QueryClient',
            },
          },
        ],
      },
    });
    expect(mixedOutput).toContain(
      "import sharedClient from '@/lib/queryClient';"
    );
    expect(mixedOutput).toContain('const queryClient = useQueryClient();');
    expect(mixedOutput).toContain(
      'await sharedClient.invalidateQueries(api.pet.getPetById.queryFilter({\n    parameters: { path: { petId } }\n  }));'
    );

    // Scope reuse in non-React loader avoids import & comment
    const scopeSource = dedent`
      export async function loader({ queryClient }: { queryClient: QueryClient }, petId: number) {
        return api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });
      }
    `;
    const scopeOut = runAndVerifyIdempotent(scopeSource, undefined, {
      codemodConfig: {
        clients: [
          {
            names: ['api'],
            queryClient: {
              importFrom: '@/lib/queryClient',
              comment: 'TODO(qraft): should not appear',
            },
          },
        ],
      },
    });
    expect(scopeOut).not.toContain('@/lib/queryClient');
    expect(scopeOut).not.toContain('should not appear');
    expect(scopeOut).toMatchInlineSnapshot(`
      "export async function loader({ queryClient }: { queryClient: QueryClient }, petId: number) {
        return queryClient.fetchQuery(api.pet.getPetById.queryOptions({ path: { petId } }));
      }"
    `);

    // Missing QueryClient outside React leaves calls untouched with idempotent TODOs and zero leaked shims
    const missingOutsideSource = dedent`
      export async function orphanService(petId: number, opts: any, arg: any) {
        await api.pet.getPetById.fetchQuery(opts);
        await api.pet.getPetById.invalidateQueries();
        return api.pet.getPetById.getQueryData(arg);
      }
    `;
    const missingOut = runAndVerifyIdempotent(missingOutsideSource);
    expect(missingOut).toContain(
      '// TODO(@openapi-qraft/codemod): configure clients[].queryClient.importFrom to migrate fetchQuery'
    );
    expect(missingOut).toContain(
      '// TODO(@openapi-qraft/codemod): configure clients[].queryClient.importFrom to migrate invalidateQueries'
    );
    expect(missingOut).toContain(
      '// TODO(@openapi-qraft/codemod): configure clients[].queryClient.importFrom to migrate getQueryData'
    );
    expect(missingOut).not.toContain('qraft-migration-shims');
    expect(missingOut).not.toContain('useQueryClient');
  });

  it('combines hooks and imperative calls for Context clients under useQueryClient and context QueryClient strategies', () => {
    const cwd = createTempDir('qraft-codemod-int-');
    const createContextConfigPath = (
      queryClient: NonNullable<
        CodemodUserConfig['clients'][number]['queryClient']
      >,
      contextComment?: string
    ) =>
      writeTempConfig(
        {
          clients: [
            {
              factory: 'createAPIClient',
              context: 'APIClientContext',
              ...(contextComment !== undefined ? { contextComment } : {}),
              importFrom: '@/api',
              queryClient,
            },
          ],
        },
        { dir: cwd }
      );

    const combinedSource = dedent`
      import { createAPIClient } from '@/api';

      const api = createAPIClient();

      export function PetEditor({ petId }: { petId: number }) {
        const { data } = api.pet.getPetById.useQuery({ path: { petId } });
        const fetching = api.pet.getPetById.useIsFetching({ parameters: { path: { petId } } });
        const update = api.pet.updatePet.useMutation(
          { path: { petId } },
          {
            onSuccess() {
              void api.pet.findPetsByStatus.invalidateQueries();
            },
          }
        );
        const prefetch = async () => {
          const cached = api.pet.getPetById.getQueryData({ path: { petId } });
          if (!cached) {
            await api.pet.getPetById.prefetchQuery({ parameters: { path: { petId } } });
          }
        };
        return { data, fetching, update, prefetch };
      }
    `;

    const providerOut = runAndVerifyIdempotent(
      combinedSource,
      path.join(cwd, 'src', 'PetEditor.tsx'),
      {
        cwd,
        config: createContextConfigPath(
          { source: 'useQueryClient' },
          'TODO(qraft-migration): replace with custom API options hook'
        ),
      }
    );
    expect(providerOut).not.toContain('const api = createAPIClient();');
    expect(providerOut).toContain('const queryClient = useQueryClient();');
    expect(providerOut).toContain(
      'const apiOptions = useContext(APIClientContext);'
    );
    expect(providerOut).toContain(
      'const apiClient = createAPIClient(apiOptions!);'
    );
    expect(providerOut).toContain(
      'useIsFetching(apiClient.pet.getPetById.queryFilter({\n    parameters: { path: { petId } }\n  }))'
    );
    expect(providerOut).toContain(
      'void queryClient.invalidateQueries({\n        queryKey: [apiClient.pet.findPetsByStatus.schema]\n      });'
    );
    expect(providerOut).toContain(
      'queryClient.getQueryData(apiClient.pet.getPetById.getQueryKey({ path: { petId } }))'
    );
    expect(providerOut).toContain(
      'await queryClient.prefetchQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));'
    );

    const apiOptionsOut = runAndVerifyIdempotent(
      combinedSource,
      path.join(cwd, 'src', 'PetEditor.tsx'),
      {
        cwd,
        config: createContextConfigPath(
          { source: 'context' },
          'TODO(qraft-migration): replace with custom API options hook'
        ),
      }
    );
    expect(apiOptionsOut).not.toContain('useQueryClient');
    expect(apiOptionsOut).not.toContain('const api = createAPIClient();');
    expect(apiOptionsOut).toContain(
      'useIsFetching(apiClient.pet.getPetById.queryFilter({\n    parameters: { path: { petId } }\n  }), apiOptions!.queryClient)'
    );
    expect(apiOptionsOut).toContain(
      'void apiOptions!.queryClient.invalidateQueries({\n        queryKey: [apiClient.pet.findPetsByStatus.schema]\n      });'
    );
    expect(apiOptionsOut).toContain(
      'apiOptions!.queryClient.getQueryData(apiClient.pet.getPetById.getQueryKey({ path: { petId } }))'
    );
    expect(apiOptionsOut).toContain(
      'await apiOptions!.queryClient.prefetchQuery(apiClient.pet.getPetById.queryOptions({ path: { petId } }));'
    );

    // Filter/cache-only Context component keeps `api` without injecting `apiClient`,
    // and non-React Context `fetchQuery` attaches TODO without leaking imports.
    const filterAndOutsideSource = dedent`
      import { createAPIClient } from '@/api';
      const api = createAPIClient();
      export function CacheReader({ petId }: { petId: number }) {
        return api.pet.getPetById.getQueryData({ path: { petId } });
      }
      export function outsideFetch(petId: number) {
        return api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });
      }
    `;

    const filterAndOutsideOut = runAndVerifyIdempotent(
      filterAndOutsideSource,
      path.join(cwd, 'src', 'FilterAndOutside.tsx'),
      {
        cwd,
        config: createContextConfigPath({ source: 'context' }),
      }
    );
    expect(filterAndOutsideOut).toContain('const api = createAPIClient();');
    expect(filterAndOutsideOut).not.toContain('createAPIClient(apiOptions!)');
    expect(filterAndOutsideOut).toContain(
      'const apiOptions = useContext(APIClientContext);'
    );
    expect(filterAndOutsideOut).toContain(
      'return apiOptions!.queryClient.getQueryData(api.pet.getPetById.getQueryKey({ path: { petId } }));'
    );
    expect(filterAndOutsideOut).toContain(
      '// TODO(@openapi-qraft/codemod): cannot inject useContext(APIClientContext) for fetchQuery outside a React component or custom hook'
    );
    expect(filterAndOutsideOut).not.toContain('useQueryClient');
  });

  it('expands concise arrow hook safely for imperative calls and enforces selective --transforms', () => {
    const conciseArrow = dedent`
      export const useRefresh = () => api.pet.getPetById.invalidateQueries();
    `;
    const conciseOut = runAndVerifyIdempotent(conciseArrow);
    expect(conciseOut).toMatchInlineSnapshot(`
      "import { useQueryClient } from '@tanstack/react-query';
      export const useRefresh = () => {
        const queryClient = useQueryClient();

        return queryClient.invalidateQueries({
          queryKey: [api.pet.getPetById.schema]
        });
      };"
    `);

    const mixedSource = dedent`
      export function Mixed(queryClient: QueryClient, petId: number) {
        const q = api.pet.getPetById.useQuery({ path: { petId } });
        const f = () => api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });
        const inv = () => api.pet.getPetById.invalidateQueries();
        const c = api.pet.getPetById.getQueryData({ path: { petId } });
        const u = api.pet.getPetById.getQueriesData();
        return { q, f, inv, c, u };
      }
    `;

    const onlyFetch = runAndVerifyIdempotent(mixedSource, undefined, {
      transforms: 'fetch',
      codemodConfig: {
        clients: [{ names: ['api'] }],
        markUnmigratedTodo: true,
      },
    });
    expect(onlyFetch).toContain('api.pet.getPetById.useQuery');
    expect(onlyFetch).toContain('queryClient.fetchQuery(');
    expect(onlyFetch).toContain('api.pet.getPetById.invalidateQueries()');
    expect(onlyFetch).toContain('api.pet.getPetById.getQueryData(');
    expect(onlyFetch).not.toContain('was kept intentionally');

    const onlyCache = runAndVerifyIdempotent(mixedSource, undefined, {
      transforms: 'cache',
      codemodConfig: {
        clients: [{ names: ['api'] }],
        markUnmigratedTodo: true,
      },
    });
    expect(onlyCache).toContain('api.pet.getPetById.useQuery');
    expect(onlyCache).toContain('api.pet.getPetById.fetchQuery(');
    expect(onlyCache).toContain('api.pet.getPetById.invalidateQueries()');
    expect(onlyCache).toContain('queryClient.getQueryData(');
    expect(onlyCache).toContain(
      '// TODO(@openapi-qraft/codemod): getQueriesData was kept intentionally to preserve Qraft type inference'
    );
  });

  it(
    'runs Checkpoint 5 end-to-end via jscodeshift Runner and creates qraft-migration-shims.ts lazily',
    { timeout: 15_000 },
    async () => {
      // @ts-expect-error - no types for jscodeshift Runner
      const run = await import('jscodeshift/src/Runner').then((m) => m.run);
      const buildDir = createTempDir('qraft-codemod-int-');
      const compiledTransformPath = compileTransformToCommonJs(buildDir);

      const workspaceDir = createTempDir('qraft-codemod-int-');
      const fixtureCopyPath = path.join(
        workspaceDir,
        'src/features/pets/PetRunnerSample.tsx'
      );
      const shimPath = path.join(
        workspaceDir,
        'src/api/qraft-migration-shims.ts'
      );
      fs.mkdirSync(path.dirname(fixtureCopyPath), { recursive: true });
      fs.writeFileSync(
        fixtureCopyPath,
        dedent`
          import { api } from './api';

          export function PetRunnerSample({
            dynamicConfigs,
            customFetchOpts,
          }: {
            dynamicConfigs: Array<{ parameters: { path: { petId: number } } }>;
            customFetchOpts: Record<string, unknown>;
          }) {
            const queries = api.pet.getPetById.useQueries({ queries: dynamicConfigs });
            const load = () => api.pet.getPetById.fetchQuery(customFetchOpts);
            const unmigratedList = api.pet.getPetById.getQueriesData();
            return { queries, load, unmigratedList };
          }
        `,
        'utf-8'
      );

      const configPath = writeTempConfig(
        {
          clients: [
            {
              modules: [
                {
                  filePath: './src/features/pets/api.ts',
                  export: 'api',
                },
              ],
            },
          ],
          shim: {
            filePath: './src/api/qraft-migration-shims.ts',
            importFrom: '@/api/qraft-migration-shims',
          },
          markUnmigratedTodo: true,
        },
        { dir: workspaceDir }
      );

      const dryRes = await run(compiledTransformPath, [fixtureCopyPath], {
        dry: true,
        print: false,
        verbose: 0,
        babel: false,
        cwd: workspaceDir,
        config: configPath,
      });
      expect(dryRes).toMatchObject({ error: 0, nochange: 0, ok: 1, skip: 0 });
      expect(fs.existsSync(shimPath)).toBe(false);

      const writeRes = await run(compiledTransformPath, [fixtureCopyPath], {
        dry: false,
        print: false,
        verbose: 0,
        babel: false,
        cwd: workspaceDir,
        config: configPath,
      });
      expect(writeRes).toMatchObject({ error: 0, nochange: 0, ok: 1, skip: 0 });
      expect(fs.existsSync(shimPath)).toBe(true);
      expect(fs.readFileSync(shimPath, 'utf-8')).toBe(SHIM_FILE_SOURCE);

      const afterFirstPass = fs.readFileSync(fixtureCopyPath, 'utf-8');
      expect(afterFirstPass).toContain("from '@/api/qraft-migration-shims';");
      expect(afterFirstPass).toContain('qraftShimSplitQueryOptions');
      expect(afterFirstPass).toContain(
        'TODO(@openapi-qraft/codemod): getQueriesData was kept intentionally'
      );

      const secondRes = await run(compiledTransformPath, [fixtureCopyPath], {
        dry: false,
        print: false,
        verbose: 0,
        babel: false,
        cwd: workspaceDir,
        config: configPath,
      });
      expect(secondRes).toMatchObject({
        error: 0,
        nochange: 0,
        ok: 0,
        skip: 1,
      });
      expect(fs.readFileSync(fixtureCopyPath, 'utf-8')).toBe(afterFirstPass);
    }
  );

  it('transforms nested legacy calls innermost-first and preserves idempotency', () => {
    const source = dedent`
      export function syncPetCache(queryClient: QueryClient, p: any, p2: any) {
        api.pet.getPetById.setQueryData(p, api.pet.getPetById.getQueryData(p2));
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('api.pet.getPetById.setQueryData(');
    expect(output).not.toContain('api.pet.getPetById.getQueryData(');
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimQueryParams } from '../../qraft-migration-shims';
      export function syncPetCache(queryClient: QueryClient, p: any, p2: any) {
        queryClient.setQueryData(
          api.pet.getPetById.getQueryKey(qraftShimQueryParams(p)),
          queryClient.getQueryData(api.pet.getPetById.getQueryKey(qraftShimQueryParams(p2)))
        );
      }"
    `);
  });

  it('emits .js shim imports when shim.importExtension is ".js"', () => {
    const cwd = createTempDir('qraft-codemod-int-');
    const configPath = writeTempConfig(
      {
        clients: [{ names: ['api'] }],
        shim: {
          filePath: './src/api/qraft-migration-shims.ts',
          importExtension: '.js',
        },
      },
      { dir: cwd }
    );

    const source = dedent`
      export function PetQueries({ dynamicConfigs }: { dynamicConfigs: Array<{ parameters: { path: { petId: number } } }> }) {
        return api.pet.getPetById.useQueries({ queries: dynamicConfigs });
      }
    `;

    const output = runAndVerifyIdempotent(
      source,
      path.join(cwd, 'src', 'api', 'PetQueries.tsx'),
      { cwd, config: configPath }
    );
    expect(output).toContain(
      "import { qraftShimSplitQueryOptions } from './qraft-migration-shims.js';"
    );
  });

  it('forwards JSON shim.fileHeader when creating qraft-migration-shims.ts', () => {
    const cwd = createTempDir('qraft-codemod-int-');
    const source = dedent`
      import { api } from './api';
      export function ReadCached({ target }: { target: unknown }) {
        return api.files.getFiles.getQueryData(target);
      }
    `;
    const filePath = path.join(cwd, 'src', 'ReadCached.tsx');

    const eslintShimPath = path.join(cwd, 'src', 'json-shims.ts');
    const eslintOut = runTransform(source, filePath, {
      cwd,
      dry: false,
      codemodConfig: {
        clients: [{ names: ['api'] }],
        shim: {
          filePath: eslintShimPath,
          fileHeader: '/* eslint-disable */',
        },
      },
    });
    expect(eslintOut).toBeDefined();
    expect(fs.readFileSync(eslintShimPath, 'utf-8')).toBe(
      renderShimFileSource('/* eslint-disable */')
    );

    const biomeShimPath = path.join(cwd, 'src', 'biome-shims.ts');
    const biomeOut = runTransform(source, filePath, {
      cwd,
      dry: false,
      codemodConfig: {
        clients: [{ names: ['api'] }],
        shim: {
          filePath: biomeShimPath,
          fileHeader: '// biome-ignore-all lint: temporary migration shims',
        },
      },
    });
    expect(biomeOut).toBeDefined();
    expect(fs.readFileSync(biomeShimPath, 'utf-8')).toBe(
      renderShimFileSource(
        '// biome-ignore-all lint: temporary migration shims'
      )
    );

    const emptyShimPath = path.join(cwd, 'src', 'empty-shims.ts');
    const emptyOut = runTransform(source, filePath, {
      cwd,
      dry: false,
      codemodConfig: {
        clients: [{ names: ['api'] }],
        shim: {
          filePath: emptyShimPath,
          fileHeader: '',
        },
      },
    });
    expect(emptyOut).toBeDefined();
    const emptyContent = fs.readFileSync(emptyShimPath, 'utf-8');
    expect(emptyContent).toBe(renderShimFileSource(''));
    expect(emptyContent.startsWith('type RegularOperationQueryKeyTuple')).toBe(
      true
    );
  });

  it('migrates multiple clients in one file with independent queryClient strategies and contextComment values', () => {
    const cwd = createTempDir('qraft-codemod-int-');
    const configPath = writeTempConfig(
      {
        clients: [
          {
            modules: [
              {
                filePath: './src/api/pets-client.ts',
                importSpecifiers: ['@/api/pets-client'],
                export: 'default',
              },
            ],
            queryClient: {
              source: 'useQueryClient',
            },
          },
          {
            names: ['storeApi'],
            queryClient: {
              source: 'import',
              passToHooks: true,
              importFrom: '@/lib/storeQueryClient',
              importName: 'queryClient',
              comment: 'TODO(qraft): verify store QueryClient',
            },
          },
          {
            factory: 'createBillingClient',
            context: 'BillingContext',
            contextComment: 'TODO(qraft): replace with useBillingApiOptions()',
            importFrom: '@/api/billing',
            queryClient: {
              source: 'context',
            },
          },
        ],
      },
      { dir: cwd }
    );

    const source = dedent`
      import petsClient from '@/api/pets-client';
      import { storeApi } from '@/api/store';
      import { createBillingClient } from '@/api/billing';

      const billingApi = createBillingClient();

      export function MultiDashboard({ petId }: { petId: number }) {
        const storeRes = storeApi.store.getInventory.useQuery();
        const storeCached = storeApi.store.getInventory.getQueryData();
        const petCached = petsClient.pet.getPetById.getQueryData({ path: { petId } });
        const billingRes = billingApi.billing.getInvoice.useQuery();
        const billingCached = billingApi.billing.getInvoice.getQueryData();
        return { storeRes, storeCached, petCached, billingRes, billingCached };
      }
    `;

    const output = runAndVerifyIdempotent(
      source,
      path.join(cwd, 'src', 'features', 'MultiDashboard.tsx'),
      { cwd, config: configPath }
    );

    expect(output).not.toContain('const billingApi = createBillingClient();');
    expect(output).toMatchInlineSnapshot(`
      "import petsClient from '@/api/pets-client';
      import { storeApi } from '@/api/store';
      import { createBillingClient, BillingContext } from '@/api/billing';
      import { queryClient } from '@/lib/storeQueryClient';
      import { useQuery, useQueryClient } from '@tanstack/react-query';
      import { useContext } from 'react';

      export function MultiDashboard({ petId }: { petId: number }) {
        // TODO(qraft): replace with useBillingApiOptions()
        const apiOptions = useContext(BillingContext);

        const apiClient = createBillingClient(apiOptions!);
        const queryClient2 = useQueryClient();
        // TODO(qraft): verify store QueryClient
        const storeRes = useQuery(storeApi.store.getInventory.queryOptions(), queryClient);
        // TODO(qraft): verify store QueryClient
        const storeCached = queryClient.getQueryData(storeApi.store.getInventory.getQueryKey());
        const petCached = queryClient2.getQueryData(petsClient.pet.getPetById.getQueryKey({ path: { petId } }));
        const billingRes = useQuery(apiClient.billing.getInvoice.queryOptions(), apiOptions!.queryClient);
        const billingCached = apiOptions!.queryClient.getQueryData(apiClient.billing.getInvoice.getQueryKey());
        return { storeRes, storeCached, petCached, billingRes, billingCached };
      }"
    `);

    const reverseOrderSource = dedent`
      import petsClient from '@/api/pets-client';
      import { storeApi } from '@/api/store';

      export function ReverseMultiDashboard({ petId }: { petId: number }) {
        const petCached = petsClient.pet.getPetById.getQueryData({ path: { petId } });
        const storeRes = storeApi.store.getInventory.useQuery();
        const storeCached = storeApi.store.getInventory.getQueryData();
        return { petCached, storeRes, storeCached };
      }
    `;

    const reverseOutput = runAndVerifyIdempotent(
      reverseOrderSource,
      path.join(cwd, 'src', 'features', 'ReverseMultiDashboard.tsx'),
      { cwd, config: configPath }
    );
    expect(reverseOutput).toMatchInlineSnapshot(`
      "import petsClient from '@/api/pets-client';
      import { storeApi } from '@/api/store';
      import { useQueryClient, useQuery } from '@tanstack/react-query';
      import { queryClient as queryClient2 } from '@/lib/storeQueryClient';

      export function ReverseMultiDashboard({ petId }: { petId: number }) {
        const queryClient = useQueryClient();
        const petCached = queryClient.getQueryData(petsClient.pet.getPetById.getQueryKey({ path: { petId } }));
        // TODO(qraft): verify store QueryClient
        const storeRes = useQuery(storeApi.store.getInventory.queryOptions(), queryClient2);
        // TODO(qraft): verify store QueryClient
        const storeCached = queryClient2.getQueryData(storeApi.store.getInventory.getQueryKey());
        return { petCached, storeRes, storeCached };
      }"
    `);
  });

  it('disambiguates multiple clients sharing createAPIClient via outputDir and importFrom', () => {
    const cwd = createTempDir('qraft-codemod-int-');
    const configPath = writeTempConfig(
      {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importFrom: '@/api/pets',
            outputDir: './src/api/pets',
          },
          {
            factory: 'createAPIClient',
            context: 'StoreClientContext',
            importFrom: '@/api/store',
          },
        ],
      },
      { dir: cwd }
    );

    const petsSource = dedent`
      import { createAPIClient } from '../../api/pets';

      const petsClient = createAPIClient();

      export function PetsWidget() {
        const { data } = petsClient.pet.findPetsByStatus.useQuery();
        return <div>{data?.length}</div>;
      }
    `;

    const petsOut = runAndVerifyIdempotent(
      petsSource,
      path.join(cwd, 'src', 'features', 'pets', 'PetsWidget.tsx'),
      { cwd, config: configPath }
    );
    expect(petsOut).not.toContain('const petsClient = createAPIClient();');
    expect(petsOut).toContain(
      "import { PetsClientContext } from '@/api/pets';"
    );
    expect(petsOut).toContain(
      'const apiOptions = useContext(PetsClientContext);'
    );
    expect(petsOut).toContain(
      'const apiClient = createAPIClient(apiOptions!);'
    );

    const storeSource = dedent`
      import { createAPIClient } from '@/api/store';

      const storeClient = createAPIClient();

      export function StoreWidget() {
        const { data } = storeClient.store.getInventory.useQuery();
        return <div>{data?.available}</div>;
      }
    `;

    const storeOut = runAndVerifyIdempotent(
      storeSource,
      path.join(cwd, 'src', 'features', 'store', 'StoreWidget.tsx'),
      { cwd, config: configPath }
    );
    expect(storeOut).not.toContain('const storeClient = createAPIClient();');
    expect(storeOut).toContain(
      "import { createAPIClient, StoreClientContext } from '@/api/store';"
    );
    expect(storeOut).toContain(
      'const apiOptions = useContext(StoreClientContext);'
    );
  });

  it('fails fast when --config is omitted in runTransform', () => {
    expect(() =>
      runTransform(
        'export function A() { return api.pet.getPetById.useQuery(); }',
        undefined,
        { config: undefined }
      )
    ).toThrow(/--config is required/);
  });
});
