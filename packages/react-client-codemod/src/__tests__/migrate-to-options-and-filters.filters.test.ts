import { describe, expect, it } from 'vitest';
import { dedent, runAndVerifyIdempotent, runTransform } from './testUtils.js';

describe('migrate-to-options-and-filters (Checkpoint 5: filters)', () => {
  it('migrates invalidateQueries, cancelQueries, removeQueries, resetQueries, and refetchQueries preserving 2nd argument options', () => {
    const source = dedent`
      export async function manageCache(queryClient: QueryClient, petId: number) {
        await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } }, { cancelRefetch: false });
        await api.pet.getPetById.cancelQueries({ parameters: { path: { petId } } }, { silent: true });
        api.pet.getPetById.removeQueries({ parameters: { path: { petId } } });
        await api.pet.getPetById.resetQueries({ parameters: { path: { petId } } }, { throwOnError: true });
        await api.pet.getPetById.refetchQueries({ parameters: { path: { petId } } }, { throwOnError: false });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimQueryFilter');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function manageCache(queryClient: QueryClient, petId: number) {
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }), { cancelRefetch: false });
        await queryClient.cancelQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }), { silent: true });
        queryClient.removeQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }));
        await queryClient.resetQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }), { throwOnError: true });
        await queryClient.refetchQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }), { throwOnError: false });
      }"
    `);
  });

  it('migrates isFetching and isMutating including infinite flag, generics, and 0-arg calls', () => {
    const source = dedent`
      export async function checkActivity(queryClient: QueryClient, petId: number) {
        const fetching = api.pet.getPetById.isFetching({ infinite: true, stale: true });
        const mutating = api.pet.updatePet.isMutating<MyCtx>({ parameters: { path: { petId } } });
        const mutatingEmpty = api.pet.updatePet.isMutating();
        return [fetching, mutating, mutatingEmpty];
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimQueryFilter');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function checkActivity(queryClient: QueryClient, petId: number) {
        const fetching = queryClient.isFetching(api.pet.getPetById.infiniteQueryFilter({
          stale: true
        }));
        const mutating = queryClient.isMutating(
          api.pet.updatePet.mutationFilter<MyCtx>({ parameters: { path: { petId } } })
        );
        const mutatingEmpty = queryClient.isMutating(api.pet.updatePet.mutationFilter());
        return [fetching, mutating, mutatingEmpty];
      }"
    `);
  });

  it('migrates 0-arg and undefined filter calls using default unscopedFilterMode "schema"', () => {
    const source = dedent`
      export async function resetAll(queryClient: QueryClient) {
        await api.pet.getPetById.invalidateQueries();
        await api.posts.getPosts.invalidateQueries(undefined, { cancelRefetch: true });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('TODO(@openapi-qraft/codemod)');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function resetAll(queryClient: QueryClient) {
        await queryClient.invalidateQueries({
          queryKey: [api.pet.getPetById.schema]
        });
        await queryClient.invalidateQueries({
          queryKey: [api.posts.getPosts.schema]
        }, { cancelRefetch: true });
      }"
    `);
  });

  it('migrates 0-arg and undefined filter calls under unscopedFilterMode "schema-todo"', () => {
    const source = dedent`
      export async function resetAll(queryClient: QueryClient) {
        await api.pet.getPetById.invalidateQueries();
        await api.posts.getPosts.invalidateQueries(undefined, { cancelRefetch: true });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: {
        clients: [{ names: ['api', 'qraft'] }],
        unscopedFilterMode: 'schema-todo',
      },
    });
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function resetAll(queryClient: QueryClient) {
        // TODO(@openapi-qraft/codemod): invalidateQueries() matched both regular and infinite queries via [op.schema]; replace with queryFilter() or infiniteQueryFilter() if only one query type is needed
        await queryClient.invalidateQueries({
          queryKey: [api.pet.getPetById.schema]
        });
        // TODO(@openapi-qraft/codemod): invalidateQueries() matched both regular and infinite queries via [op.schema]; replace with queryFilter() or infiniteQueryFilter() if only one query type is needed
        await queryClient.invalidateQueries({
          queryKey: [api.posts.getPosts.schema]
        }, { cancelRefetch: true });
      }"
    `);
  });

  it('migrates 0-arg and undefined filter calls under unscopedFilterMode "queryFilter-todo"', () => {
    const source = dedent`
      export async function resetAll(queryClient: QueryClient) {
        await api.pet.getPetById.invalidateQueries();
        await api.posts.getPosts.invalidateQueries(undefined, { cancelRefetch: true });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: {
        clients: [{ names: ['api', 'qraft'] }],
        unscopedFilterMode: 'queryFilter-todo',
      },
    });
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function resetAll(queryClient: QueryClient) {
        // TODO(@openapi-qraft/codemod): invalidateQueries() was migrated to queryFilter() which only matches regular queries (not infinite); use infiniteQueryFilter() or { queryKey: [op.schema] } if infinite queries should also match
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter());
        // TODO(@openapi-qraft/codemod): invalidateQueries() was migrated to queryFilter() which only matches regular queries (not infinite); use infiniteQueryFilter() or { queryKey: [op.schema] } if infinite queries should also match
        await queryClient.invalidateQueries(api.posts.getPosts.queryFilter(), { cancelRefetch: true });
      }"
    `);
  });

  it('migrates 0-arg and undefined filter calls under unscopedFilterMode "queryFilter"', () => {
    const source = dedent`
      export async function resetAll(queryClient: QueryClient) {
        await api.pet.getPetById.invalidateQueries();
        await api.posts.getPosts.invalidateQueries(undefined, { cancelRefetch: true });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      codemodConfig: {
        clients: [{ names: ['api', 'qraft'] }],
        unscopedFilterMode: 'queryFilter',
      },
    });
    expect(output).not.toContain('TODO(@openapi-qraft/codemod)');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function resetAll(queryClient: QueryClient) {
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter());
        await queryClient.invalidateQueries(api.posts.getPosts.queryFilter(), { cancelRefetch: true });
      }"
    `);
  });

  it('handles static infinite flags, empty filter objects, and strips legacy <true> generics without shims', () => {
    const source = dedent`
      export async function staticFilterVariants(queryClient: QueryClient, petId: number) {
        await api.pet.getPetById.invalidateQueries({ infinite: false, parameters: { path: { petId } } });
        await api.posts.getPosts.invalidateQueries({ infinite: true, refetchType: 'active' });
        await api.pet.getPetById.invalidateQueries({});
        await api.posts.getPosts.invalidateQueries<true>({ infinite: true });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).not.toContain('qraftShimQueryFilter');
    expect(output).not.toContain('infiniteQueryFilter<true>');
    expect(output).toMatchInlineSnapshot(`
      "export async function staticFilterVariants(queryClient: QueryClient, petId: number) {
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }));
        await queryClient.invalidateQueries(api.posts.getPosts.infiniteQueryFilter({
          refetchType: 'active'
        }));
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter());
        await queryClient.invalidateQueries(api.posts.getPosts.infiniteQueryFilter());
      }"
    `);
  });

  it('infers queryFilter vs infiniteQueryFilter from known queryKey expressions without shims', () => {
    const source = dedent`
      export async function knownQueryKeyFilters(queryClient: QueryClient, petId: number) {
        await api.pet.getPetById.invalidateQueries({ queryKey: api.pet.getPetById.getQueryKey({ path: { petId } }), exact: true });
        await api.pet.getPetById.invalidateQueries({ queryKey: api.pet.getPetById.queryOptions({ path: { petId } }).queryKey });
        await api.posts.getPosts.invalidateQueries({ queryKey: api.posts.getPosts.getInfiniteQueryKey(), type: 'active' });
        await api.posts.getPosts.invalidateQueries({ queryKey: api.posts.getPosts.infiniteQueryOptions().queryKey });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).not.toContain('qraftShimQueryFilter');
    expect(output).toMatchInlineSnapshot(`
      "export async function knownQueryKeyFilters(queryClient: QueryClient, petId: number) {
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
          queryKey: api.pet.getPetById.getQueryKey({ path: { petId } }),
          exact: true
        }));
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
          queryKey: api.pet.getPetById.queryOptions({ path: { petId } }).queryKey
        }));
        await queryClient.invalidateQueries(api.posts.getPosts.infiniteQueryFilter({
          queryKey: api.posts.getPosts.getInfiniteQueryKey(),
          type: 'active'
        }));
        await queryClient.invalidateQueries(api.posts.getPosts.infiniteQueryFilter({
          queryKey: api.posts.getPosts.infiniteQueryOptions().queryKey
        }));
      }"
    `);
  });

  it('handles unknown queryKey with explicit infinite flag and ignores queryKey: undefined without shims', () => {
    const source = dedent`
      export async function explicitFlagFilterVariants(queryClient: QueryClient, petId: number, keyVar: any) {
        await api.pet.getPetById.invalidateQueries({ queryKey: keyVar, infinite: true, stale: true });
        await api.pet.getPetById.invalidateQueries({ queryKey: keyVar, infinite: false, stale: true });
        await api.pet.getPetById.invalidateQueries({ queryKey: undefined, parameters: { path: { petId } } });
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).not.toContain('qraftShimQueryFilter');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "export async function explicitFlagFilterVariants(queryClient: QueryClient, petId: number, keyVar: any) {
        await queryClient.invalidateQueries(api.pet.getPetById.infiniteQueryFilter({
          queryKey: keyVar,
          stale: true
        }));
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
          queryKey: keyVar,
          stale: true
        }));
        await queryClient.invalidateQueries(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }));
      }"
    `);
  });

  it('wraps unknown queryKey, dynamic infinite, spread, and variable filters in a single deduplicated qraftShimQueryFilter import', () => {
    const source = dedent`
      export async function dynamicFilterVariants(
        queryClient: QueryClient,
        petId: number,
        keyVar: any,
        filtersVar: any,
        dynInf: boolean
      ) {
        await api.pet.getPetById.invalidateQueries({ queryKey: keyVar, stale: true });
        await api.pet.getPetById.invalidateQueries({ infinite: dynInf, parameters: { path: { petId } } });
        await api.pet.getPetById.invalidateQueries({ ...filtersVar, exact: true });
        await api.pet.getPetById.invalidateQueries(filtersVar);
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(
      output.match(/from '\.\.\/\.\.\/qraft-migration-shims'/g)
    ).toHaveLength(1);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimQueryFilter } from '../../qraft-migration-shims';
      export async function dynamicFilterVariants(
        queryClient: QueryClient,
        petId: number,
        keyVar: any,
        filtersVar: any,
        dynInf: boolean
      ) {
        await queryClient.invalidateQueries(
          qraftShimQueryFilter(api.pet.getPetById.schema, { queryKey: keyVar, stale: true })
        );
        await queryClient.invalidateQueries(qraftShimQueryFilter(
          api.pet.getPetById.schema,
          { infinite: dynInf, parameters: { path: { petId } } }
        ));
        await queryClient.invalidateQueries(
          qraftShimQueryFilter(api.pet.getPetById.schema, { ...filtersVar, exact: true })
        );
        await queryClient.invalidateQueries(qraftShimQueryFilter(api.pet.getPetById.schema, filtersVar));
      }"
    `);
  });

  it('migrates useIsFetching under filters group (not hooks) without useQueryClient by default', () => {
    const source = dedent`
      export function FetchingBadge({ petId }: { petId: number }) {
        const a = api.pet.getPetById.useIsFetching({ infinite: false, parameters: { path: { petId } } });
        const b = api.posts.getPosts.useIsFetching();
        return a + b;
      }
    `;

    // Gated by filters, NOT hooks
    expect(
      runTransform(source, undefined, { transforms: 'hooks' })
    ).toBeUndefined();

    const output = runAndVerifyIdempotent(source, undefined, {
      transforms: 'filters',
    });
    expect(output).not.toContain('useQueryClient');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "import { useIsFetching } from '@tanstack/react-query';
      export function FetchingBadge({ petId }: { petId: number }) {
        const a = useIsFetching(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }));
        const b = useIsFetching({
          queryKey: [api.posts.getPosts.schema]
        });
        return a + b;
      }"
    `);
  });

  it('passes useQueryClient() to useIsFetching under queryClient.passToHooks', () => {
    const source = dedent`
      export function FetchingBadge({ petId }: { petId: number }) {
        const a = api.pet.getPetById.useIsFetching({ infinite: false, parameters: { path: { petId } } });
        const b = api.posts.getPosts.useIsFetching();
        return a + b;
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      transforms: 'filters',
      codemodConfig: {
        clients: [
          {
            names: ['api'],
            queryClient: { passToHooks: true },
          },
        ],
      },
    });
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "import { useQueryClient, useIsFetching } from '@tanstack/react-query';
      export function FetchingBadge({ petId }: { petId: number }) {
        const queryClient = useQueryClient();
        const a = useIsFetching(api.pet.getPetById.queryFilter({
          parameters: { path: { petId } }
        }), queryClient);
        const b = useIsFetching({
          queryKey: [api.posts.getPosts.schema]
        }, queryClient);
        return a + b;
      }"
    `);
  });

  it('migrates qraftReactAPIClient Context useIsFetching with queryClient.source: context', () => {
    const source = dedent`
      import { createContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { services } from './services';
      import * as callbacks from './callbacks';
      const MyContext = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const api = qraftReactAPIClient(services, callbacks, MyContext);
      export function ContextFetching() {
        return api.pet.getPetById.useIsFetching({ parameters: { path: { petId: 1 } } });
      }
    `;

    const output = runAndVerifyIdempotent(source, undefined, {
      transforms: 'filters',
      codemodConfig: {
        clients: [
          {
            factory: 'qraftReactAPIClient',
            context: 'MyContext',
            queryClient: { source: 'context' },
          },
        ],
      },
    });
    expect(output).not.toContain('createAPIClient');
    expect(output).not.toContain('useQueryClient');
    expect(output).not.toContain('qraft-migration-shims');
    expect(output).toMatchInlineSnapshot(`
      "import { createContext, useContext } from 'react';
      import { qraftReactAPIClient, type CreateAPIQueryClientOptions } from '@openapi-qraft/react';
      import { services } from './services';
      import * as callbacks from './callbacks';
      import { useIsFetching } from '@tanstack/react-query';
      const MyContext = createContext<CreateAPIQueryClientOptions | undefined>(undefined);
      const api = qraftReactAPIClient(services, callbacks, MyContext);
      export function ContextFetching() {
        const apiOptions = useContext(MyContext);
        return useIsFetching(api.pet.getPetById.queryFilter({
          parameters: { path: { petId: 1 } }
        }), apiOptions!.queryClient);
      }"
    `);
  });

  it('preserves optional chaining on unscoped and shimmed filter calls', () => {
    const source = dedent`
      export async function optionalInvalidate(queryClient: QueryClient, filtersVar: any) {
        await api?.pet?.getPetById?.invalidateQueries();
        await api?.pet?.getPetById?.invalidateQueries(filtersVar);
      }
    `;

    const output = runAndVerifyIdempotent(source);
    expect(output).toMatchInlineSnapshot(`
      "import { qraftShimQueryFilter } from '../../qraft-migration-shims';
      export async function optionalInvalidate(queryClient: QueryClient, filtersVar: any) {
        // TODO(@openapi-qraft/codemod): migrated optional-chained invalidateQueries call; verify whether optional chaining is still needed because the outer call no longer short-circuits
        await queryClient.invalidateQueries({
          queryKey: [api?.pet?.getPetById?.schema]
        });
        // TODO(@openapi-qraft/codemod): migrated optional-chained invalidateQueries call; verify whether optional chaining is still needed because the outer call no longer short-circuits
        await queryClient.invalidateQueries(qraftShimQueryFilter(api?.pet?.getPetById?.schema, filtersVar));
      }"
    `);
  });
});
