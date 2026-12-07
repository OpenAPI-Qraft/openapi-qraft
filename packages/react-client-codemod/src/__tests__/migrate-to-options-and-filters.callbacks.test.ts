import { describe, expect, it } from 'vitest';
import { dedent, runAndVerifyIdempotent, runTransform } from './testUtils.js';

const NO_NAME_MATCH_CONFIG = {
  clients: [{ names: ['unrelatedClient'] }],
} as const;

describe('migrate-to-options-and-filters (Checkpoint 2: callbacksMigration)', () => {
  it('updates inline ObjectExpression with subpath imports and removes migrated old callback & import', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).toMatchInlineSnapshot(`
      "import { qraftAPIClient } from '@openapi-qraft/react';
      import { services } from './services';
      import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';

      const client = qraftAPIClient(services, { queryOptions });

      export function fetchPet(queryClient: QueryClient) {
        return queryClient.fetchQuery(client.pet.getPetById.queryOptions({ path: { petId: 1 } }));
      }"
    `);
  });

  it('preserves @openapi-qraft/react-client package prefix and .js extension on subpath imports', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react-client';
      import { fetchInfiniteQuery } from '@openapi-qraft/react-client/callbacks/fetchInfiniteQuery.js';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchInfiniteQuery });

      export function fetchPets(queryClient: QueryClient) {
        return client.pet.listPets.fetchInfiniteQuery({ parameters: { query: { page: 1 } } });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).toContain(
      "import { infiniteQueryOptions } from '@openapi-qraft/react-client/callbacks/infiniteQueryOptions.js';"
    );
    expect(output).not.toContain('fetchInfiniteQuery.js');
    expect(output).toContain(
      'const client = qraftAPIClient(services, { infiniteQueryOptions });'
    );
  });

  it('updates barrel imports in-place, keeps remaining specifiers, and removes barrel if emptied', () => {
    const barrelWithRemaining = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react-client';
      import { fetchQuery, getQueryKey } from '@openapi-qraft/react-client/callbacks';
      import { services } from './services';

      const callbacks = { fetchQuery, getQueryKey };
      const client = qraftAPIClient(services, callbacks);

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const outputWithRemaining = runAndVerifyIdempotent(
      barrelWithRemaining,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(outputWithRemaining).toContain(
      "import { getQueryKey, queryOptions } from '@openapi-qraft/react-client/callbacks';"
    );
    expect(outputWithRemaining).toContain(
      'const callbacks = { getQueryKey, queryOptions };'
    );

    const barrelEmptied = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { getQueryData } from '@openapi-qraft/react/callbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, { getQueryData });

      export function readPet(queryClient: QueryClient) {
        return client.pet.getPetById.getQueryData([client.pet.getPetById.schema]);
      }
    `;

    const outputEmptied = runAndVerifyIdempotent(barrelEmptied, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(outputEmptied).not.toContain('@openapi-qraft/react/callbacks');
    expect(outputEmptied).toContain(
      'const client = qraftAPIClient(services, {});'
    );
  });

  it('derives fallback subpath package prefix from factory import source when no callback imports exist', () => {
    const reactClientSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react-client';
      import { services } from './services';

      const client = qraftAPIClient(services, {});

      export function PetView() {
        return client.pet.getPetById.useQuery({ path: { petId: 1 } });
      }
    `;

    const reactClientOutput = runAndVerifyIdempotent(
      reactClientSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(reactClientOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react-client/callbacks/queryOptions';"
    );
    expect(reactClientOutput).toContain(
      'const client = qraftAPIClient(services, {\n  queryOptions\n});'
    );

    const reactSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { services } from './services';

      const client = qraftAPIClient(services, {});

      export function PetMutation() {
        return client.pet.updatePet.useMutation();
      }
    `;

    const reactOutput = runAndVerifyIdempotent(reactSource, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });
    expect(reactOutput).toContain(
      "import { mutationOptions } from '@openapi-qraft/react/callbacks/mutationOptions';"
    );
    expect(reactOutput).toContain(
      'const client = qraftAPIClient(services, {\n  mutationOptions\n});'
    );
  });

  it('aliases new callback imports on collisions with @tanstack/react-query or local bindings, and reuses existing aliased callback imports', () => {
    const collisionSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { queryOptions } from '@tanstack/react-query';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return [
          queryOptions({ queryKey: ['other'], queryFn: async () => null }),
          client.pet.getPetById.fetchQuery(),
        ];
      }
    `;

    const collisionOutput = runAndVerifyIdempotent(collisionSource, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(collisionOutput).toContain(
      "import { queryOptions as queryOptions2 } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(collisionOutput).toContain('queryOptions: queryOptions2');

    const reuseAliasSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import {
        fetchQuery,
        queryOptions as qraftQueryOptions,
      } from '@openapi-qraft/react/callbacks';
      import { queryOptions } from '@tanstack/react-query';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        const external = queryOptions({ queryKey: ['other'], queryFn: async () => null });
        const data = client.pet.getPetById.fetchQuery();
        return { external, data };
      }
    `;

    const reuseAliasOutput = runAndVerifyIdempotent(
      reuseAliasSource,
      undefined,
      {
        codemodConfig: NO_NAME_MATCH_CONFIG,
      }
    );

    expect(reuseAliasOutput).toContain(
      "import { queryOptions as qraftQueryOptions } from '@openapi-qraft/react/callbacks';"
    );
    expect(reuseAliasOutput).not.toContain('queryOptions2');
    expect(reuseAliasOutput).toContain('queryOptions: qraftQueryOptions');
  });

  it('handles local callbacks variables shared across multiple clients, exported callbacks, useMemo objects, and reused callbacks', () => {
    const sharedSafeSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { getQueryData } from '@openapi-qraft/react/callbacks/getQueryData';
      import { services } from './services';

      const callbacks = { fetchQuery, getQueryData };
      const clientA = qraftAPIClient(services, callbacks);
      const clientB = qraftAPIClient(services, callbacks);

      export function runBoth(queryClient: QueryClient) {
        const a = clientA.pet.getPetById.fetchQuery();
        const b = clientB.pet.getPetById.getQueryData();
        return [a, b];
      }
    `;

    const sharedSafeOutput = runAndVerifyIdempotent(
      sharedSafeSource,
      undefined,
      {
        codemodConfig: NO_NAME_MATCH_CONFIG,
      }
    );
    expect(sharedSafeOutput).not.toContain('callbacks/fetchQuery');
    expect(sharedSafeOutput).not.toContain('callbacks/getQueryData');
    expect(sharedSafeOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(sharedSafeOutput).toContain(
      "import { getQueryKey } from '@openapi-qraft/react/callbacks/getQueryKey';"
    );
    expect(sharedSafeOutput).toContain(
      'const callbacks = { queryOptions, getQueryKey };'
    );

    const sharedBlockedSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const callbacks = { fetchQuery };
      const clientA = qraftAPIClient(services, callbacks);
      const clientB = qraftAPIClient(services, callbacks);

      export function runMixed(queryClient: QueryClient, args: any[]) {
        const a = clientA.pet.getPetById.fetchQuery();
        const b = clientB.pet.getPetById.fetchQuery(...args);
        return [a, b];
      }
    `;

    const sharedBlockedOutput = runAndVerifyIdempotent(
      sharedBlockedSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(sharedBlockedOutput).toContain(
      "import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';"
    );
    expect(sharedBlockedOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(sharedBlockedOutput).toContain(
      'const callbacks = {\n  fetchQuery,\n  queryOptions\n};'
    );

    const exportedNamedCallbacksSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      export const callbacks = { fetchQuery };
      const client = qraftAPIClient(services, callbacks);

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery();
      }
    `;

    const exportedNamedOutput = runAndVerifyIdempotent(
      exportedNamedCallbacksSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(exportedNamedOutput).toContain(
      'export const callbacks = {\n  fetchQuery,\n  queryOptions\n};'
    );
    expect(exportedNamedOutput).toContain(
      "import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';"
    );

    const exportedSpecifierCallbacksSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const callbacks = { fetchQuery };
      const client = qraftAPIClient(services, callbacks);
      export { callbacks };

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery();
      }
    `;

    const exportedSpecifierOutput = runAndVerifyIdempotent(
      exportedSpecifierCallbacksSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(exportedSpecifierOutput).toContain(
      'const callbacks = {\n  fetchQuery,\n  queryOptions\n};'
    );

    const reusedElsewhereSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const callbacks = { fetchQuery };
      const client = qraftAPIClient(services, callbacks);
      export const snapshot = inspectCallbacks(callbacks);

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery();
      }
    `;

    const reusedElsewhereOutput = runAndVerifyIdempotent(
      reusedElsewhereSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(reusedElsewhereOutput).toContain(
      'const callbacks = {\n  fetchQuery,\n  queryOptions\n};'
    );

    const memoCallbacksSource = dedent`
      import { useMemo } from 'react';
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      export function Comp({ petId }: { petId: number }) {
        const callbacks = useMemo(() => ({ useQuery: useQraftQuery }), []);
        const client = qraftAPIClient(services, callbacks);
        return client.pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const memoCallbacksOutput = runAndVerifyIdempotent(
      memoCallbacksSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(memoCallbacksOutput).not.toContain('useQraftQuery');
    expect(memoCallbacksOutput).toContain(
      'const callbacks = useMemo(() => ({ queryOptions }), []);'
    );
  });

  it('keeps old callbacks safely when client escapes (exported, returned, dynamic access, or detached method)', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      export const exportedClient = qraftAPIClient(services, { fetchQuery });

      export function makeClient(queryClient: QueryClient) {
        const returnedClient = qraftAPIClient(services, { fetchQuery });
        returnedClient.pet.getPetById.fetchQuery();
        return returnedClient;
      }

      export function dynamicClient(queryClient: QueryClient, method: 'fetchQuery') {
        const dynClient = qraftAPIClient(services, { fetchQuery });
        const fn = dynClient.pet.getPetById.fetchQuery;
        dynClient.pet.getPetById.fetchQuery();
        dynClient.pet.getPetById[method]();
        return fn;
      }

      export function useExported(queryClient: QueryClient) {
        return exportedClient.pet.getPetById.fetchQuery();
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).toContain(
      "import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';"
    );
    expect(output).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(output).toContain(
      'export const exportedClient = qraftAPIClient(services, {\n  fetchQuery,\n  queryOptions\n});'
    );
    expect(output).toContain(
      'const returnedClient = qraftAPIClient(services, {\n    fetchQuery,\n    queryOptions\n  });'
    );
    expect(output).toContain(
      'const dynClient = qraftAPIClient(services, {\n    fetchQuery,\n    queryOptions\n  });'
    );
  });

  it('keeps unmigrated and unrelated callbacks while pruning fully migrated old methods', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import {
        fetchQuery,
        getQueryKey,
        invalidateQueries,
        query,
      } from '@openapi-qraft/react/callbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        fetchQuery,
        invalidateQueries,
        query,
        getQueryKey,
      });

      export function Mixed(queryClient: QueryClient, args: any[]) {
        const a = client.pet.getPetById.fetchQuery();
        const b = client.pet.getPetById.invalidateQueries();
        const c = client.pet.getPetById.query();
        const d = client.pet.getPetById.fetchQuery(...args);
        return [a, b, c, d];
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    // `fetchQuery` has a remaining spread call -> kept.
    // `invalidateQueries` and `query` had all calls migrated -> removed.
    // `getQueryKey` is unrelated -> kept.
    expect(output).toContain(
      "import { fetchQuery, getQueryKey, queryOptions } from '@openapi-qraft/react/callbacks';"
    );
    expect(output).toContain('fetchQuery,');
    expect(output).toContain('getQueryKey,');
    expect(output).toContain('queryOptions');
    expect(output).not.toContain('invalidateQueries,');
    expect(output).not.toMatch(/\bquery,/);
  });

  it('removes callback key from object but keeps import if old callback identifier is still referenced elsewhere', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery });
      export const customCallbacks = { fetchQuery };

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery();
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).toContain(
      "import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';"
    );
    expect(output).toContain(
      'const client = qraftAPIClient(services, { queryOptions });'
    );
    expect(output).toContain('export const customCallbacks = { fetchQuery };');
  });

  it('leaves namespace callback imports completely untouched without TODOs', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import * as callbacks from '@openapi-qraft/react/callbacks';
      import * as clientCallbacks from '@openapi-qraft/react-client/callbacks';
      import { services } from './services';

      const clientA = qraftAPIClient(services, callbacks);
      const clientB = qraftAPIClient(services, clientCallbacks);

      export function fetchPets(queryClient: QueryClient) {
        return [
          clientA.pet.getPetById.fetchQuery(),
          clientB.pet.getPetById.fetchQuery(),
        ];
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).not.toContain('TODO(@openapi-qraft/codemod)');
    expect(output).not.toContain('@openapi-qraft/react/callbacks/queryOptions');
    expect(output).toContain(
      'const clientA = qraftAPIClient(services, callbacks);'
    );
    expect(output).toContain(
      'const clientB = qraftAPIClient(services, clientCallbacks);'
    );
  });

  it('adds deduplicated TODO for external callback module imports only when new callbacks are required', () => {
    const needsCallbackSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { callbacks } from './callbacks';
      import defaultCallbacks from './defaultCallbacks';
      import { services } from './services';

      const clientA = qraftAPIClient(services, callbacks);
      const clientB = qraftAPIClient(services, defaultCallbacks);

      export function fetchPets(queryClient: QueryClient) {
        return [
          clientA.pet.getPetById.fetchQuery(),
          clientA.pet.updatePet.useMutation(),
          clientB.pet.getPetById.getQueryData(),
        ];
      }
    `;

    const outputWithTodo = runAndVerifyIdempotent(
      needsCallbackSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(outputWithTodo).toContain(
      "// TODO(@openapi-qraft/codemod): ensure callbacks imported from './callbacks' includes: mutationOptions, queryOptions"
    );
    expect(outputWithTodo).toContain(
      "// TODO(@openapi-qraft/codemod): ensure callbacks imported from './defaultCallbacks' includes: getQueryKey"
    );

    const zeroNewCallbackSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { callbacks } from './callbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, callbacks);

      export function invalidatePets(queryClient: QueryClient) {
        return client.pet.getPetById.invalidateQueries();
      }
    `;

    const outputNoTodo = runAndVerifyIdempotent(
      zeroNewCallbackSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(outputNoTodo).not.toContain('TODO(@openapi-qraft/codemod)');
  });

  it('adds TODO for dynamic or unresolvable callbacks expressions when new callbacks are required', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { services } from './services';

      export function makeAndUse(
        queryClient: QueryClient,
        paramCallbacks: any,
        config: { callbacks: any }
      ) {
        let reassignedCallbacks = { fetchQuery: () => null };
        reassignedCallbacks = paramCallbacks;

        const c1 = qraftAPIClient(services, paramCallbacks);
        const c2 = qraftAPIClient(services, createCallbacks());
        const c3 = qraftAPIClient(services, config.callbacks);
        const c4 = qraftAPIClient(services, reassignedCallbacks);

        return [
          c1.pet.getPetById.fetchQuery(),
          c2.pet.getPetById.fetchQuery(),
          c3.pet.getPetById.fetchQuery(),
          c4.pet.getPetById.fetchQuery(),
        ];
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    const todoMatches = output.match(
      /\/\/ TODO\(@openapi-qraft\/codemod\): ensure callbacks passed to qraftAPIClient includes: queryOptions/g
    );
    expect(todoMatches).toHaveLength(4);
  });

  it('updates callbacks on qraftReactAPIClient clones, shared local callbacks, reused clients, and surviving declarations', () => {
    // Case A: Inline object when original `const ctxClient` is removed by cleanupUnusedContextClients
    const inlineCleanedUpSource = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const ctxClient = qraftReactAPIClient(services, { useQuery: useQraftQuery }, MyCtx);

      export function Comp({ petId }: { petId: number }) {
        return ctxClient.pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const inlineCleanedUpOutput = runAndVerifyIdempotent(
      inlineCleanedUpSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(inlineCleanedUpOutput).not.toContain(
      '@openapi-qraft/react/callbacks/useQuery'
    );
    expect(inlineCleanedUpOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(inlineCleanedUpOutput).not.toContain('const ctxClient =');
    expect(inlineCleanedUpOutput).toContain(
      'const apiClient = qraftReactAPIClient(services, {\n    queryOptions\n  }, apiOptions!);'
    );

    // Case B: Inline object when original `const ctxClient` survives (`const { pet } = ctxClient`)
    const survivingOriginSource = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const ctxClient = qraftReactAPIClient(services, { useQuery: useQraftQuery }, MyCtx);
      const { pet } = ctxClient;

      export function Comp({ petId }: { petId: number }) {
        return pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const survivingOriginOutput = runAndVerifyIdempotent(
      survivingOriginSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(survivingOriginOutput).not.toContain('useQraftQuery');
    expect(survivingOriginOutput).toContain(
      'const ctxClient = qraftReactAPIClient(services, { queryOptions }, MyCtx);'
    );
    expect(survivingOriginOutput).toContain(
      'const apiClient = qraftReactAPIClient(services, {\n    queryOptions\n  }, apiOptions!);'
    );

    // Case C: Local `const callbacks = { useQuery }` when `const ctxClient` is removed
    const localCallbacksSource = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const callbacks = { useQuery: useQraftQuery };
      const ctxClient = qraftReactAPIClient(services, callbacks, MyCtx);

      export function Comp({ petId }: { petId: number }) {
        return ctxClient.pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const localCallbacksOutput = runAndVerifyIdempotent(
      localCallbacksSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(localCallbacksOutput).not.toContain('useQraftQuery');
    expect(localCallbacksOutput).toContain(
      'const callbacks = { queryOptions };'
    );
    expect(localCallbacksOutput).toContain(
      'const apiClient = qraftReactAPIClient(services, callbacks, apiOptions!);'
    );

    // Case D: External `callbacks` when `const ctxClient` is removed attaches TODO to live `apiClient`
    const externalCleanedSource = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { callbacks } from './callbacks';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const ctxClient = qraftReactAPIClient(services, callbacks, MyCtx);

      export function Comp({ petId }: { petId: number }) {
        return ctxClient.pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const externalCleanedOutput = runAndVerifyIdempotent(
      externalCleanedSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(externalCleanedOutput).not.toContain('const ctxClient =');
    expect(externalCleanedOutput).toContain(
      "// TODO(@openapi-qraft/codemod): ensure callbacks imported from './callbacks' includes: queryOptions\n  const apiClient = qraftReactAPIClient(services, callbacks, apiOptions!);"
    );

    // Case E: Reused existing `qraftReactAPIClient(services, { useQuery }, apiOptions!)`
    const reusedExistingSource = dedent`
      import { createContext, useContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const ctxClient = qraftReactAPIClient(services, { useQuery: useQraftQuery }, MyCtx);

      export function Comp({ petId }: { petId: number }) {
        const apiOptions = useContext(MyCtx);
        const existing = qraftReactAPIClient(services, { useQuery: useQraftQuery }, apiOptions!);
        return ctxClient.pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const reusedExistingOutput = runAndVerifyIdempotent(
      reusedExistingSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(reusedExistingOutput).toContain(
      'const existing = qraftReactAPIClient(services, {\n    useQuery: useQraftQuery,\n    queryOptions\n  }, apiOptions!);'
    );
  });

  it('updates cloned inline factory calls created by useQueries and useMutationState, and cleans orphaned imports', () => {
    const clonedUseQueriesSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useQueries as useQraftQueries } from '@openapi-qraft/react/callbacks/useQueries';
      import { services } from './services';

      export function MultiPets() {
        return qraftAPIClient(services, { useQueries: useQraftQueries }).pet.getPetById.useQueries({
          queries: [{ path: { petId: 1 } }, { path: { petId: 2 } }],
        });
      }
    `;

    const clonedOutput = runAndVerifyIdempotent(
      clonedUseQueriesSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(clonedOutput).not.toContain('useQraftQueries');
    expect(clonedOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(clonedOutput).toContain(
      'qraftAPIClient(services, {\n      queryOptions\n    })'
    );

    const clonedUseMutationStateSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useMutationState as useQraftMutationState } from '@openapi-qraft/react/callbacks/useMutationState';
      import { services } from './services';

      export function PendingUpdates() {
        return qraftAPIClient(services, { useMutationState: useQraftMutationState }).pet.updatePet.useMutationState();
      }
    `;

    const mutStateOutput = runAndVerifyIdempotent(
      clonedUseMutationStateSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(mutStateOutput).not.toContain('useQraftMutationState');
    expect(mutStateOutput).toContain(
      "import { mutationFilter } from '@openapi-qraft/react/callbacks/mutationFilter';"
    );
    expect(mutStateOutput).toContain(
      'qraftAPIClient(services, {\n      mutationFilter\n    })'
    );

    const emptyUseQueriesSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useQueries as useQraftQueries } from '@openapi-qraft/react/callbacks/useQueries';
      import { services } from './services';

      export function EmptyPets() {
        return qraftAPIClient(services, { useQueries: useQraftQueries }).pet.getPetById.useQueries({
          queries: [],
        });
      }
    `;

    const emptyOutput = runAndVerifyIdempotent(
      emptyUseQueriesSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(emptyOutput).not.toContain(
      '@openapi-qraft/react/callbacks/useQueries'
    );
    expect(emptyOutput).not.toContain('useQraftQueries');
  });

  it('handles useQuery callback import collision by leaving collision-safe @tanstack/react-query alias intact', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const client = qraftAPIClient(services, { useQuery });

      export function Comp({ petId }: { petId: number }) {
        return client.pet.getPetById.useQuery({ path: { petId } });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });
    expect(output).not.toContain('@openapi-qraft/react/callbacks/useQuery');
    expect(output).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(output).toContain(
      "import { useQuery as useQuery2 } from '@tanstack/react-query';"
    );
    expect(output).toContain(
      'return useQuery2(client.pet.getPetById.queryOptions({ path: { petId } }));'
    );
  });

  it('removes old callback on 0-new-callback migrations and ignores non-builtin clients or files with no migrated calls', () => {
    const zeroNewCallbackSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { invalidateQueries } from '@openapi-qraft/react/callbacks/invalidateQueries';
      import { services } from './services';

      const client = qraftAPIClient(services, { invalidateQueries });

      export function clearPets(queryClient: QueryClient) {
        return client.pet.getPetById.invalidateQueries();
      }
    `;

    const zeroNewOutput = runAndVerifyIdempotent(
      zeroNewCallbackSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );
    expect(zeroNewOutput).not.toContain(
      '@openapi-qraft/react/callbacks/invalidateQueries'
    );
    expect(zeroNewOutput).toContain(
      'const client = qraftAPIClient(services, {});'
    );

    const nonBuiltinFactorySource = dedent`
      import { createAPIClient } from '@/api';

      const client = createAPIClient(services, { fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery();
      }
    `;

    const nonBuiltinOutput = runAndVerifyIdempotent(
      nonBuiltinFactorySource,
      undefined,
      {
        codemodConfig: {
          clients: [{ factory: 'createAPIClient' }],
        },
      }
    );
    expect(nonBuiltinOutput).toContain(
      'const client = createAPIClient(services, { fetchQuery });'
    );
    expect(nonBuiltinOutput).not.toContain('@openapi-qraft');

    const unmigratedOnlySource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { callbacks } from './callbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, callbacks);

      export function readOnly() {
        return client.pet.getPetById.getQueriesData();
      }
    `;

    const untouched = runTransform(unmigratedOnlySource, undefined, {
      codemodConfig: {
        ...NO_NAME_MATCH_CONFIG,
        markUnmigratedTodo: true,
      },
    });
    expect(untouched).toBeDefined();
    expect(untouched).not.toContain('ensure callbacks imported');
  });
});
