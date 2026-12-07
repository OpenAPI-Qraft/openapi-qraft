import { describe, expect, it } from 'vitest';
import { dedent, runAndVerifyIdempotent, runTransform } from './testUtils.js';

const NO_NAME_MATCH_CONFIG = {
  clients: [{ names: ['unrelatedClient'] }],
} as const;

describe('migrate-to-options-and-filters (callbacks migration)', () => {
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

  it('migrates useInfiniteQuery to infiniteQueryOptions and useMutation to mutationOptions callbacks and imports', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useInfiniteQuery as useQraftInfiniteQuery } from '@openapi-qraft/react/callbacks/useInfiniteQuery';
      import { useMutation as useQraftMutation } from '@openapi-qraft/react/callbacks/useMutation';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        useInfiniteQuery: useQraftInfiniteQuery,
        useMutation: useQraftMutation,
      });

      export function PetFeed() {
        const feed = client.pet.listPets.useInfiniteQuery(
          { query: { limit: 10 } },
          { initialPageParam: 1, getNextPageParam: () => undefined }
        );
        const mutation = client.pet.updatePet.useMutation();
        return { feed, mutation };
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).not.toContain(
      '@openapi-qraft/react/callbacks/useInfiniteQuery'
    );
    expect(output).not.toContain('@openapi-qraft/react/callbacks/useMutation');
    expect(output).not.toContain('useQraftInfiniteQuery');
    expect(output).not.toContain('useQraftMutation');
    expect(output).toContain(
      "import { infiniteQueryOptions } from '@openapi-qraft/react/callbacks/infiniteQueryOptions';"
    );
    expect(output).toContain(
      "import { mutationOptions } from '@openapi-qraft/react/callbacks/mutationOptions';"
    );
    expect(output).toContain(
      'const client = qraftAPIClient(services, {\n  infiniteQueryOptions,\n  mutationOptions,\n});'
    );
    expect(output).toContain(
      'const feed = useInfiniteQuery(client.pet.listPets.infiniteQueryOptions('
    );
    expect(output).toContain(
      'const mutation = useMutation(client.pet.updatePet.mutationOptions());'
    );
  });

  it('migrates regular and infinite filter calls to queryFilter and infiniteQueryFilter callbacks and imports', () => {
    const barrelInvalidateSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { invalidateQueries } from '@openapi-qraft/react/callbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, { invalidateQueries });

      export function refreshPets(queryClient: QueryClient) {
        client.pet.listPets.invalidateQueries({ parameters: { query: { page: 1 } } });
        client.pet.listPets.invalidateQueries({ infinite: true });
      }
    `;

    const barrelInvalidateOutput = runAndVerifyIdempotent(
      barrelInvalidateSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(barrelInvalidateOutput).toContain(
      "import { queryFilter, infiniteQueryFilter } from '@openapi-qraft/react/callbacks';"
    );
    expect(barrelInvalidateOutput).not.toContain('listPets.invalidateQueries(');
    expect(barrelInvalidateOutput).not.toContain('{ invalidateQueries');
    expect(barrelInvalidateOutput).toContain(
      'const client = qraftAPIClient(services, {\n  queryFilter,\n  infiniteQueryFilter\n});'
    );
    expect(barrelInvalidateOutput).toContain(
      'queryClient.invalidateQueries(client.pet.listPets.queryFilter({'
    );
    expect(barrelInvalidateOutput).toContain(
      'queryClient.invalidateQueries(client.pet.listPets.infiniteQueryFilter());'
    );

    const regularFetchingSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useIsFetching as useQraftIsFetching } from '@openapi-qraft/react/callbacks/useIsFetching';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        useIsFetching: useQraftIsFetching,
      });

      export function PetFetchingCount() {
        return client.pet.getPetById.useIsFetching({ infinite: false });
      }
    `;

    const regularFetchingOutput = runAndVerifyIdempotent(
      regularFetchingSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(regularFetchingOutput).not.toContain(
      '@openapi-qraft/react/callbacks/useIsFetching'
    );
    expect(regularFetchingOutput).not.toContain('useQraftIsFetching');
    expect(regularFetchingOutput).toContain(
      "import { queryFilter } from '@openapi-qraft/react/callbacks/queryFilter';"
    );
    expect(regularFetchingOutput).not.toContain('infiniteQueryFilter');
    expect(regularFetchingOutput).toContain(
      'const client = qraftAPIClient(services, {\n  queryFilter,\n});'
    );
    expect(regularFetchingOutput).toContain(
      'return useIsFetching(client.pet.getPetById.queryFilter());'
    );

    const infiniteFetchingSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { useIsFetching as useQraftIsFetching } from '@openapi-qraft/react/callbacks/useIsFetching';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        useIsFetching: useQraftIsFetching,
      });

      export function InfinitePetFetchingCount() {
        return client.pet.listPets.useIsFetching({ infinite: true });
      }
    `;

    const infiniteFetchingOutput = runAndVerifyIdempotent(
      infiniteFetchingSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(infiniteFetchingOutput).not.toContain(
      '@openapi-qraft/react/callbacks/useIsFetching'
    );
    expect(infiniteFetchingOutput).not.toContain('useQraftIsFetching');
    expect(infiniteFetchingOutput).toContain(
      "import { infiniteQueryFilter } from '@openapi-qraft/react/callbacks/infiniteQueryFilter';"
    );
    expect(infiniteFetchingOutput).not.toContain(
      '@openapi-qraft/react/callbacks/queryFilter'
    );
    expect(infiniteFetchingOutput).toContain(
      'const client = qraftAPIClient(services, {\n  infiniteQueryFilter,\n});'
    );
    expect(infiniteFetchingOutput).toContain(
      'return useIsFetching(client.pet.listPets.infiniteQueryFilter());'
    );
  });

  it('migrates useIsMutating, useMutationState, and isMutating to mutationFilter callback and import', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { isMutating } from '@openapi-qraft/react/callbacks/isMutating';
      import { useIsMutating as useQraftIsMutating } from '@openapi-qraft/react/callbacks/useIsMutating';
      import { useMutationState as useQraftMutationState } from '@openapi-qraft/react/callbacks/useMutationState';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        useIsMutating: useQraftIsMutating,
        useMutationState: useQraftMutationState,
        isMutating,
      });

      export function PetMutationStatus() {
        const active = client.pet.updatePet.useIsMutating();
        const states = client.pet.updatePet.useMutationState();
        return { active, states };
      }

      export function countPetMutations(queryClient: QueryClient) {
        return client.pet.updatePet.isMutating();
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).not.toContain(
      '@openapi-qraft/react/callbacks/useIsMutating'
    );
    expect(output).not.toContain(
      '@openapi-qraft/react/callbacks/useMutationState'
    );
    expect(output).not.toContain('@openapi-qraft/react/callbacks/isMutating');
    expect(output).not.toContain('useQraftIsMutating');
    expect(output).not.toContain('useQraftMutationState');
    expect(output).toContain(
      "import { mutationFilter } from '@openapi-qraft/react/callbacks/mutationFilter';"
    );
    expect(output).toContain(
      'const client = qraftAPIClient(services, {\n  mutationFilter\n});'
    );
    expect(output).toContain(
      'const active = useIsMutating(client.pet.updatePet.mutationFilter());'
    );
    expect(output).toContain('filters: client.pet.updatePet.mutationFilter()');
    expect(output).toContain(
      'return queryClient.isMutating(client.pet.updatePet.mutationFilter());'
    );
  });

  it('migrates regular and infinite cache methods to getQueryKey and getInfiniteQueryKey callbacks and imports', () => {
    const regularCacheSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { getQueryData } from '@openapi-qraft/react/callbacks/getQueryData';
      import { getQueryState } from '@openapi-qraft/react/callbacks/getQueryState';
      import { setQueryData } from '@openapi-qraft/react/callbacks/setQueryData';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        getQueryData,
        setQueryData,
        getQueryState,
      });

      export function managePetCache(queryClient: QueryClient, next: unknown) {
        const cached = client.pet.getPetById.getQueryData({ path: { petId: 1 } });
        client.pet.getPetById.setQueryData({ path: { petId: 1 } }, next);
        const state = client.pet.getPetById.getQueryState({ path: { petId: 1 } });
        return { cached, state };
      }
    `;

    const regularCacheOutput = runAndVerifyIdempotent(
      regularCacheSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(regularCacheOutput).not.toContain(
      '@openapi-qraft/react/callbacks/getQueryData'
    );
    expect(regularCacheOutput).not.toContain(
      '@openapi-qraft/react/callbacks/setQueryData'
    );
    expect(regularCacheOutput).not.toContain(
      '@openapi-qraft/react/callbacks/getQueryState'
    );
    expect(regularCacheOutput).toContain(
      "import { getQueryKey } from '@openapi-qraft/react/callbacks/getQueryKey';"
    );
    expect(regularCacheOutput).toContain(
      'const client = qraftAPIClient(services, {\n  getQueryKey\n});'
    );
    expect(regularCacheOutput).toContain(
      'queryClient.getQueryData(client.pet.getPetById.getQueryKey({ path: { petId: 1 } }))'
    );
    expect(regularCacheOutput).toContain(
      'queryClient.setQueryData(client.pet.getPetById.getQueryKey({ path: { petId: 1 } }), next);'
    );
    expect(regularCacheOutput).toContain(
      'queryClient.getQueryState(client.pet.getPetById.getQueryKey({ path: { petId: 1 } }))'
    );

    const infiniteCacheSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { getInfiniteQueryData } from '@openapi-qraft/react/callbacks/getInfiniteQueryData';
      import { getInfiniteQueryState } from '@openapi-qraft/react/callbacks/getInfiniteQueryState';
      import { setInfiniteQueryData } from '@openapi-qraft/react/callbacks/setInfiniteQueryData';
      import { services } from './services';

      const client = qraftAPIClient(services, {
        getInfiniteQueryData,
        setInfiniteQueryData,
        getInfiniteQueryState,
      });

      export function manageInfiniteCache(queryClient: QueryClient, next: unknown) {
        const cached = client.pet.listPets.getInfiniteQueryData({ query: { page: 1 } });
        client.pet.listPets.setInfiniteQueryData({ query: { page: 1 } }, next);
        const state = client.pet.listPets.getInfiniteQueryState({ query: { page: 1 } });
        return { cached, state };
      }
    `;

    const infiniteCacheOutput = runAndVerifyIdempotent(
      infiniteCacheSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(infiniteCacheOutput).not.toContain(
      '@openapi-qraft/react/callbacks/getInfiniteQueryData'
    );
    expect(infiniteCacheOutput).not.toContain(
      '@openapi-qraft/react/callbacks/setInfiniteQueryData'
    );
    expect(infiniteCacheOutput).not.toContain(
      '@openapi-qraft/react/callbacks/getInfiniteQueryState'
    );
    expect(infiniteCacheOutput).toContain(
      "import { getInfiniteQueryKey } from '@openapi-qraft/react/callbacks/getInfiniteQueryKey';"
    );
    expect(infiniteCacheOutput).toContain(
      'const client = qraftAPIClient(services, {\n  getInfiniteQueryKey\n});'
    );
    expect(infiniteCacheOutput).toContain(
      'queryClient.getQueryData(client.pet.listPets.getInfiniteQueryKey({ query: { page: 1 } }))'
    );
    expect(infiniteCacheOutput).toContain(
      'queryClient.setQueryData(client.pet.listPets.getInfiniteQueryKey({ query: { page: 1 } }), next);'
    );
    expect(infiniteCacheOutput).toContain(
      'queryClient.getQueryState(client.pet.listPets.getInfiniteQueryKey({ query: { page: 1 } }))'
    );
  });

  it("preserves unmigrated hook callbacks when partially migrating with transforms: ['fetch']", () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery, useQuery });

      export function PetView() {
        return client.pet.getPetById.useQuery({ path: { petId: 1 } });
      }

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: {
        ...NO_NAME_MATCH_CONFIG,
        transforms: ['fetch'],
      },
    });

    expect(output).not.toContain('@openapi-qraft/react/callbacks/fetchQuery');
    expect(output).toContain(
      "import { useQuery } from '@openapi-qraft/react/callbacks/useQuery';"
    );
    expect(output).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(output).toContain(
      'const client = qraftAPIClient(services, { useQuery, queryOptions });'
    );
    expect(output).toContain(
      'return client.pet.getPetById.useQuery({ path: { petId: 1 } });'
    );
    expect(output).toContain(
      'return queryClient.fetchQuery(client.pet.getPetById.queryOptions({ path: { petId: 1 } }));'
    );
  });

  it('migrates non-shorthand callback properties for both qraft and custom callback values', () => {
    const qraftNonShorthandSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery: fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const qraftNonShorthandOutput = runAndVerifyIdempotent(
      qraftNonShorthandSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(qraftNonShorthandOutput).not.toContain(
      '@openapi-qraft/react/callbacks/fetchQuery'
    );
    expect(qraftNonShorthandOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(qraftNonShorthandOutput).toContain(
      'const client = qraftAPIClient(services, { queryOptions });'
    );

    const customNonShorthandSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { myCustomFetchQuery } from './customCallbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery: myCustomFetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const customNonShorthandOutput = runAndVerifyIdempotent(
      customNonShorthandSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(customNonShorthandOutput).toContain(
      "import { myCustomFetchQuery } from './customCallbacks';"
    );
    expect(customNonShorthandOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(customNonShorthandOutput).toContain(
      'const client = qraftAPIClient(services, { queryOptions });'
    );
    expect(customNonShorthandOutput).not.toContain(
      'fetchQuery: myCustomFetchQuery'
    );
  });

  it('preserves spread elements in inline and local callbacks objects while migrating explicit callbacks', () => {
    const inlineWithSpreadSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { baseCallbacks } from './baseCallbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, { ...baseCallbacks, fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const inlineWithSpreadOutput = runAndVerifyIdempotent(
      inlineWithSpreadSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(inlineWithSpreadOutput).not.toContain(
      '@openapi-qraft/react/callbacks/fetchQuery'
    );
    expect(inlineWithSpreadOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(inlineWithSpreadOutput).toContain(
      'const client = qraftAPIClient(services, { ...baseCallbacks, queryOptions });'
    );
    expect(inlineWithSpreadOutput).not.toMatch(/\bfetchQuery\b(?!\()/);

    const localWithSpreadSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { baseCallbacks } from './baseCallbacks';
      import { services } from './services';

      const callbacks = { ...baseCallbacks, fetchQuery };
      const client = qraftAPIClient(services, callbacks);

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const localWithSpreadOutput = runAndVerifyIdempotent(
      localWithSpreadSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(localWithSpreadOutput).not.toContain(
      '@openapi-qraft/react/callbacks/fetchQuery'
    );
    expect(localWithSpreadOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(localWithSpreadOutput).toContain(
      'const callbacks = { ...baseCallbacks, queryOptions };'
    );
    expect(localWithSpreadOutput).not.toMatch(/\bfetchQuery\b(?!\()/);

    const spreadOnlySource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { baseCallbacks } from './baseCallbacks';
      import { services } from './services';

      const client = qraftAPIClient(services, { ...baseCallbacks });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const spreadOnlyOutput = runAndVerifyIdempotent(
      spreadOnlySource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(spreadOnlyOutput).not.toContain('TODO(@openapi-qraft/codemod)');
    expect(spreadOnlyOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(spreadOnlyOutput).toContain(
      'const client = qraftAPIClient(services, {\n  ...baseCallbacks,\n  queryOptions\n});'
    );
  });

  it('migrates callbacks for multi-level aliased service and operation bindings on qraftAPIClient and qraftReactAPIClient', () => {
    const qraftClientAliasSource = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const qraft = qraftAPIClient(services, { fetchQuery });
      const pets = qraft.pets;
      const probe = pets.getPet;
      const directProbe = qraft.pets.listPets;

      export async function loadPets(queryClient: QueryClient) {
        const one = await probe.fetchQuery({ parameters: { path: { petId: 1 } } });
        const list = await directProbe.fetchQuery({ parameters: { query: { page: 1 } } });
        return [one, list];
      }
    `;

    const qraftClientAliasOutput = runAndVerifyIdempotent(
      qraftClientAliasSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(qraftClientAliasOutput).not.toContain(
      '@openapi-qraft/react/callbacks/fetchQuery'
    );
    expect(qraftClientAliasOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(qraftClientAliasOutput).toContain(
      'const qraft = qraftAPIClient(services, { queryOptions });'
    );
    expect(qraftClientAliasOutput).toContain(
      'await queryClient.fetchQuery(probe.queryOptions({ path: { petId: 1 } }))'
    );
    expect(qraftClientAliasOutput).toContain(
      'await queryClient.fetchQuery(directProbe.queryOptions({ query: { page: 1 } }))'
    );

    const reactContextAliasSource = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const qraft = qraftReactAPIClient(services, { fetchQuery }, MyCtx);
      const pets = qraft.pets;
      const probe = pets.getPet;

      export function PetLoader() {
        const handleLoad = async () => {
          return await probe.fetchQuery({ parameters: { path: { petId: 1 } } });
        };
        return handleLoad;
      }
    `;

    const reactContextAliasOutput = runAndVerifyIdempotent(
      reactContextAliasSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(reactContextAliasOutput).not.toContain(
      '@openapi-qraft/react/callbacks/fetchQuery'
    );
    expect(reactContextAliasOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(reactContextAliasOutput).toContain(
      'const qraft = qraftReactAPIClient(services, { queryOptions }, MyCtx);'
    );
    expect(reactContextAliasOutput).toContain(
      'const apiOptions = useContext(MyCtx);'
    );
    expect(reactContextAliasOutput).toContain(
      'const apiClient = qraftReactAPIClient(services, {\n    queryOptions\n  }, apiOptions!);'
    );
    expect(reactContextAliasOutput).toContain(
      'const queryClient = useQueryClient();'
    );
    expect(reactContextAliasOutput).toContain(
      'return await queryClient.fetchQuery(apiClient.pets.getPet.queryOptions({ path: { petId: 1 } }));'
    );

    const reactRegularAliasSource = dedent`
      import { qraftReactAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { apiOptions } from './apiOptions';
      import { services } from './services';

      const qraft = qraftReactAPIClient(services, { fetchQuery }, apiOptions);
      const probe = qraft.pets.getPet;

      export async function loadPet(queryClient: QueryClient) {
        return await probe.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const reactRegularAliasOutput = runAndVerifyIdempotent(
      reactRegularAliasSource,
      undefined,
      { codemodConfig: NO_NAME_MATCH_CONFIG }
    );

    expect(reactRegularAliasOutput).not.toContain(
      '@openapi-qraft/react/callbacks/fetchQuery'
    );
    expect(reactRegularAliasOutput).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(reactRegularAliasOutput).toContain(
      'const qraft = qraftReactAPIClient(services, { queryOptions }, apiOptions);'
    );
    expect(reactRegularAliasOutput).toContain(
      'return await queryClient.fetchQuery(probe.queryOptions({ path: { petId: 1 } }));'
    );
  });

  it('does not add introduced callbacks to local callbacks of a dead context client reusing another injected apiClient', () => {
    const source = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { useQuery as useQraftQuery } from '@openapi-qraft/react/callbacks/useQuery';
      import { services } from './services';

      const MyCtx = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const callbacksA = { useQuery: useQraftQuery };
      const callbacksB = { useQuery: useQraftQuery };
      const qraftA = qraftReactAPIClient(services, callbacksA, MyCtx);
      const qraftB = qraftReactAPIClient(services, callbacksB, MyCtx);

      export function Comp({ petId }: { petId: number }) {
        const a = qraftA.pet.getPetById.useQuery({ path: { petId } });
        const b = qraftB.pet.getPetById.useQuery({ path: { petId } });
        return [a, b];
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).not.toContain('const qraftA =');
    expect(output).not.toContain('const qraftB =');
    expect(output).not.toContain('useQraftQuery');
    expect(output).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
    expect(output).toContain('const callbacksA = { queryOptions };');
    expect(output).toContain('const callbacksB = {};');
    expect(output).toContain(
      'const apiClient = qraftReactAPIClient(services, callbacksA, apiOptions!);'
    );
  });

  it('treats destructuring reassignments of local callbacks as dynamic with TODO without flagging non-write pattern positions', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery';
      import { services } from './services';

      export function makeAndUse(
        queryClient: QueryClient,
        nextObj: { objCallbacks: any },
        nextArr: [any]
      ) {
        let objCallbacks = { fetchQuery };
        ({ objCallbacks } = nextObj);

        let arrCallbacks = { fetchQuery };
        [arrCallbacks] = nextArr;

        let defaultValueCallbacks = { fetchQuery };
        let other: any;
        ({ a: other = defaultValueCallbacks } = nextObj as any);

        const c1 = qraftAPIClient(services, objCallbacks);
        const c2 = qraftAPIClient(services, arrCallbacks);
        const c3 = qraftAPIClient(services, defaultValueCallbacks);

        return [
          c1.pet.getPetById.fetchQuery(),
          c2.pet.getPetById.fetchQuery(),
          c3.pet.getPetById.fetchQuery(),
        ];
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    const todoMatches = output.match(
      /\/\/ TODO\(@openapi-qraft\/codemod\): ensure callbacks passed to qraftAPIClient includes: queryOptions/g
    );
    expect(todoMatches).toHaveLength(2);
    expect(output).toContain('let objCallbacks = { fetchQuery };');
    expect(output).toContain('let arrCallbacks = { fetchQuery };');
    expect(output).toContain(
      'let defaultValueCallbacks = {\n    fetchQuery,\n    queryOptions\n  };'
    );
  });

  it('preserves leading comments without carrying over trailing inline comments when removing the first callback import', () => {
    const source = dedent`
      // Leading header comment
      import { fetchQuery } from '@openapi-qraft/react/callbacks/fetchQuery'; // Trailing inline comment
      import { qraftAPIClient } from '@openapi-qraft/react';
      import { services } from './services';

      const client = qraftAPIClient(services, { fetchQuery });

      export function fetchPet(queryClient: QueryClient) {
        return client.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: NO_NAME_MATCH_CONFIG,
    });

    expect(output).toContain('// Leading header comment');
    expect(output).not.toContain('// Trailing inline comment');
    expect(output).not.toContain('@openapi-qraft/react/callbacks/fetchQuery');
    expect(output).toContain(
      "import { queryOptions } from '@openapi-qraft/react/callbacks/queryOptions';"
    );
  });
});
