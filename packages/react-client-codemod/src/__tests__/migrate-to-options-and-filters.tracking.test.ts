import type {
  ClientAnalysis,
  DetectedClientCall,
} from '../ast/clientDetector.js';
import type { CodemodUserConfig } from '../config/types.js';
import type {
  BuiltinFactoryMigrationSummary,
  IntroducedCallbackMethod,
  TransformContext,
} from '../transforms/migrate-to-options-and-filters/transformContext.js';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { analyzeClients } from '../ast/clientDetector.js';
import { loadCodemodConfig } from '../config/loadConfig.js';
import {
  cleanupUnusedContextClients,
  precomputeContextApiClientScopes,
} from '../transforms/migrate-to-options-and-filters/contextClient.js';
import {
  dispatchCallTransform,
  isCallEnabled,
} from '../transforms/migrate-to-options-and-filters/methodRegistry.js';
import {
  collectBuiltinFactoryMigrationSummaries,
  createTransformContext,
  orderCallsInnermostFirst,
} from '../transforms/migrate-to-options-and-filters/transformContext.js';
import { dedent, writeTempConfig } from './testUtils.js';

const j = jscodeshiftModule.withParser('tsx');

interface TrackedTransformResult {
  readonly ctx: TransformContext;
  readonly analysis: ClientAnalysis;
  readonly enabledCalls: readonly DetectedClientCall[];
  readonly summaries: readonly BuiltinFactoryMigrationSummary[];
}

function runTrackedTransform(
  source: string,
  options?: {
    readonly filePath?: string;
    readonly codemodConfig?: CodemodUserConfig;
  }
): TrackedTransformResult {
  const filePath = options?.filePath ?? '/repo/src/features/pets/PetPage.tsx';
  const cwd = '/repo';
  const configPath = writeTempConfig(
    options?.codemodConfig ?? { clients: [{ names: ['unrelatedClient'] }] }
  );
  const config = loadCodemodConfig({ config: configPath }, { cwd });
  const root = j(source);
  const analysis = analyzeClients({ j, root }, filePath, config);
  const enabledCalls = analysis.calls.filter((call) =>
    isCallEnabled(call, config)
  );
  const ctx = createTransformContext({
    j,
    root,
    filePath,
    config,
    analysis,
  });

  precomputeContextApiClientScopes(ctx, enabledCalls);
  for (const call of orderCallsInnermostFirst(enabledCalls)) {
    dispatchCallTransform(ctx, call);
  }
  cleanupUnusedContextClients(ctx);

  return {
    ctx,
    analysis,
    enabledCalls,
    summaries: collectBuiltinFactoryMigrationSummaries(ctx),
  };
}

function callbacksByMethod(
  ctx: TransformContext,
  calls: readonly DetectedClientCall[]
): Array<readonly [string, readonly IntroducedCallbackMethod[]]> {
  return calls.map((call) => {
    const recorded = ctx.migratedCalls.get(call);
    return [
      call.methodName,
      recorded ? Array.from(recorded).sort() : [],
    ] as const;
  });
}

describe('migrate-to-options-and-filters callback & factory origin tracking', () => {
  it('records the exact introduced callbacks for all 31 transformable legacy methods', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';

      const qraft = qraftAPIClient(services, callbacks);

      export function PetPage() {
        qraft.pet.getPetById.useQuery({ path: { petId: 1 } });
        qraft.pet.getPetById.useSuspenseQuery({ path: { petId: 1 } });
        qraft.pet.listPets.useInfiniteQuery({ query: { page: 1 } });
        qraft.pet.listPets.useSuspenseInfiniteQuery({ query: { page: 1 } });
        qraft.pet.updatePet.useMutation();
        qraft.pet.getPetById.useQueries({ queries: [{ path: { petId: 1 } }] });
        qraft.pet.getPetById.useSuspenseQueries({ queries: [{ path: { petId: 1 } }] });
        qraft.pet.updatePet.useIsMutating();
        qraft.pet.updatePet.useMutationState();
        qraft.pet.getPetById.useIsFetching({ infinite: false });

        qraft.pet.getPetById.query({ parameters: { path: { petId: 1 } } });
        qraft.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });
        qraft.pet.getPetById.prefetchQuery({ parameters: { path: { petId: 1 } } });
        qraft.pet.getPetById.ensureQueryData({ parameters: { path: { petId: 1 } } });
        qraft.pet.listPets.infiniteQuery({ parameters: { query: { page: 1 } } });
        qraft.pet.listPets.fetchInfiniteQuery({ parameters: { query: { page: 1 } } });
        qraft.pet.listPets.prefetchInfiniteQuery({ parameters: { query: { page: 1 } } });
        qraft.pet.listPets.ensureInfiniteQueryData({ parameters: { query: { page: 1 } } });

        qraft.pet.getPetById.invalidateQueries({ infinite: false });
        qraft.pet.getPetById.cancelQueries({ infinite: false });
        qraft.pet.getPetById.removeQueries({ infinite: false });
        qraft.pet.getPetById.resetQueries({ infinite: false });
        qraft.pet.getPetById.refetchQueries({ infinite: false });
        qraft.pet.getPetById.isFetching({ infinite: false });
        qraft.pet.updatePet.isMutating();

        qraft.pet.getPetById.getQueryData({ path: { petId: 1 } });
        qraft.pet.getPetById.setQueryData({ path: { petId: 1 } }, next);
        qraft.pet.getPetById.getQueryState({ path: { petId: 1 } });
        qraft.pet.listPets.getInfiniteQueryData({ query: { page: 1 } });
        qraft.pet.listPets.setInfiniteQueryData({ query: { page: 1 } }, next);
        qraft.pet.listPets.getInfiniteQueryState({ query: { page: 1 } });
      }
    `;

    const { ctx, analysis, summaries } = runTrackedTransform(source);

    expect(analysis.calls).toHaveLength(31);
    expect(ctx.migratedCalls.size).toBe(31);
    expect(callbacksByMethod(ctx, analysis.calls)).toEqual([
      ['useQuery', ['queryOptions']],
      ['useSuspenseQuery', ['queryOptions']],
      ['useInfiniteQuery', ['infiniteQueryOptions']],
      ['useSuspenseInfiniteQuery', ['infiniteQueryOptions']],
      ['useMutation', ['mutationOptions']],
      ['useQueries', ['queryOptions']],
      ['useSuspenseQueries', ['queryOptions']],
      ['useIsMutating', ['mutationFilter']],
      ['useMutationState', ['mutationFilter']],
      ['useIsFetching', ['queryFilter']],
      ['query', ['queryOptions']],
      ['fetchQuery', ['queryOptions']],
      ['prefetchQuery', ['queryOptions']],
      ['ensureQueryData', ['queryOptions']],
      ['infiniteQuery', ['infiniteQueryOptions']],
      ['fetchInfiniteQuery', ['infiniteQueryOptions']],
      ['prefetchInfiniteQuery', ['infiniteQueryOptions']],
      ['ensureInfiniteQueryData', ['infiniteQueryOptions']],
      ['invalidateQueries', ['queryFilter']],
      ['cancelQueries', ['queryFilter']],
      ['removeQueries', ['queryFilter']],
      ['resetQueries', ['queryFilter']],
      ['refetchQueries', ['queryFilter']],
      ['isFetching', ['queryFilter']],
      ['isMutating', ['mutationFilter']],
      ['getQueryData', ['getQueryKey']],
      ['setQueryData', ['getQueryKey']],
      ['getQueryState', ['getQueryKey']],
      ['getInfiniteQueryData', ['getInfiniteQueryKey']],
      ['setInfiniteQueryData', ['getInfiniteQueryKey']],
      ['getInfiniteQueryState', ['getInfiniteQueryKey']],
    ]);

    expect(summaries).toHaveLength(1);
    expect(summaries[0].migratedCalls).toHaveLength(31);
    expect(summaries[0].unmigratedCalls).toHaveLength(0);
    expect(Array.from(summaries[0].introducedCallbacks).sort()).toEqual([
      'getInfiniteQueryKey',
      'getQueryKey',
      'infiniteQueryOptions',
      'mutationFilter',
      'mutationOptions',
      'queryFilter',
      'queryOptions',
    ]);
  });

  it('distinguishes queryFilter vs infiniteQueryFilter and tracks 0-callback migrated calls', () => {
    const source = dedent`
      import { qraftAPIClient } from '@openapi-qraft/react';

      const qraft = qraftAPIClient(services, callbacks);

      export function FilterAndCacheVariants({ dynamicFilter }: { dynamicFilter: any }) {
        qraft.pet.listPets.useIsFetching();
        qraft.pet.listPets.useIsFetching({ infinite: true });
        qraft.pet.listPets.invalidateQueries();
        qraft.pet.listPets.invalidateQueries({ infinite: true });
        qraft.pet.listPets.invalidateQueries({ queryKey: qraft.pet.listPets.getInfiniteQueryKey() });
        qraft.pet.getPetById.invalidateQueries({ queryKey: qraft.pet.getPetById.queryOptions().queryKey });
        qraft.pet.getPetById.cancelQueries(dynamicFilter);
        qraft.pet.getPetById.getQueryData([qraft.pet.getPetById.schema]);
        qraft.pet.listPets.getInfiniteQueryData(qraft.pet.listPets.getInfiniteQueryKey());
        qraft.pet.getPetById.setQueryData(qraft.pet.getPetById.queryOptions().queryKey, next);
        qraft.pet.getPetById.useQueries({ queries: [] });
        qraft.pet.getPetById.useSuspenseQueries({ queries: [] });
      }
    `;

    const schemaResult = runTrackedTransform(source, {
      codemodConfig: {
        clients: [{ names: ['unrelatedClient'] }],
        unscopedFilterMode: 'schema',
      },
    });

    expect(schemaResult.ctx.migratedCalls.size).toBe(12);
    expect(
      callbacksByMethod(schemaResult.ctx, schemaResult.analysis.calls)
    ).toEqual([
      ['useIsFetching', []],
      ['useIsFetching', ['infiniteQueryFilter']],
      ['invalidateQueries', []],
      ['invalidateQueries', ['infiniteQueryFilter']],
      ['invalidateQueries', ['infiniteQueryFilter']],
      ['invalidateQueries', ['queryFilter']],
      ['cancelQueries', []],
      ['getQueryData', []],
      ['getInfiniteQueryData', []],
      ['setQueryData', []],
      ['useQueries', []],
      ['useSuspenseQueries', []],
    ]);
    expect(schemaResult.summaries[0].unmigratedCalls).toHaveLength(0);
    expect(
      Array.from(schemaResult.summaries[0].introducedCallbacks).sort()
    ).toEqual(['infiniteQueryFilter', 'queryFilter']);

    const queryFilterTodoResult = runTrackedTransform(source, {
      codemodConfig: {
        clients: [{ names: ['unrelatedClient'] }],
        unscopedFilterMode: 'queryFilter-todo',
      },
    });

    expect(
      callbacksByMethod(
        queryFilterTodoResult.ctx,
        queryFilterTodoResult.analysis.calls
      ).slice(0, 3)
    ).toEqual([
      ['useIsFetching', ['queryFilter']],
      ['useIsFetching', ['infiniteQueryFilter']],
      ['invalidateQueries', ['queryFilter']],
    ]);
  });

  it('does not record unmigrated, skipped, spread-rejected, disabled, or non-migrated TODO calls', () => {
    const source = dedent`
      import { createContext } from 'react';
      import { qraftAPIClient, qraftReactAPIClient } from '@openapi-qraft/react';

      const AppContext = createContext(undefined);
      const qraft = qraftAPIClient(services, callbacks);
      const ctxQraft = qraftReactAPIClient(services, callbacks, AppContext);

      export function Mixed(args: any[], qcArgs: any[]) {
        qraft.pet.getPetById.useQuery();
        qraft.pet.getPetById.fetchQuery(...qcArgs);
        qraft.pet.getPetById.invalidateQueries(...args);
        qraft.pet.getPetById.getQueryData(...args);
        qraft.pet.getPetById.useQueries(...args);
        qraft.pet.getPetById.useMutationState(...args);
        qraft.pet.getPetById.getQueriesData();
        qraft.pet.getPetById.setQueriesData({ path: { petId: 1 } }, next);
        qraft.pet.updatePet.getMutationCache();
      }

      export async function outsideReact() {
        await qraft.pet.getPetById.fetchQuery();
        ctxQraft.pet.getPetById.useQuery();
      }
    `;

    const withTodo = runTrackedTransform(source, {
      codemodConfig: {
        clients: [{ names: ['unrelatedClient'] }],
        markUnmigratedTodo: true,
      },
    });

    expect(withTodo.ctx.migratedCalls.size).toBe(1);
    expect(withTodo.summaries).toHaveLength(2);

    const [regularSummary, ctxSummary] = withTodo.summaries;
    expect(regularSummary.migratedCalls.map((c) => c.methodName)).toEqual([
      'useQuery',
    ]);
    expect(regularSummary.unmigratedCalls.map((c) => c.methodName)).toEqual([
      'fetchQuery',
      'invalidateQueries',
      'getQueryData',
      'useQueries',
      'useMutationState',
      'getQueriesData',
      'setQueriesData',
      'getMutationCache',
      'fetchQuery',
    ]);
    expect(Array.from(regularSummary.introducedCallbacks)).toEqual([
      'queryOptions',
    ]);

    expect(ctxSummary.migratedCalls).toHaveLength(0);
    expect(ctxSummary.unmigratedCalls.map((c) => c.methodName)).toEqual([
      'useQuery',
    ]);
    expect(ctxSummary.introducedCallbacks.size).toBe(0);

    const hooksOnly = runTrackedTransform(source, {
      codemodConfig: {
        clients: [{ names: ['unrelatedClient'] }],
        transforms: ['hooks'],
        markUnmigratedTodo: false,
      },
    });

    expect(hooksOnly.ctx.migratedCalls.size).toBe(1);
    expect(
      hooksOnly.summaries[0].unmigratedCalls.map((c) => c.methodName)
    ).toHaveLength(9);
  });

  it('aggregates migrated calls and callbacks separately per built-in factory across aliases and inline calls', () => {
    const source = dedent`
      import { createContext } from 'react';
      import { qraftAPIClient, qraftReactAPIClient } from '@openapi-qraft/react';
      import { createAPIClient } from '@/custom-api';

      const AppContext = createContext(undefined);
      const regularApi = qraftAPIClient(services, callbacks);
      const petService = regularApi.pet;
      const getPet = petService.getPetById;
      const ctxApi = qraftReactAPIClient(services, callbacks, AppContext);
      const unusedApi = qraftAPIClient(services, callbacks);
      const customApi = createAPIClient();

      export function MultiFactory() {
        getPet.useQuery({ path: { petId: 1 } });
        regularApi.pet.getPetById.getQueriesData();
        ctxApi.pet.updatePet.useMutation();
        customApi.pet.getPetById.useQuery();
        return qraftAPIClient(services, callbacks).pet.findPetsByStatus.fetchQuery();
      }
    `;

    const { analysis, summaries } = runTrackedTransform(source, {
      codemodConfig: {
        clients: [{ factory: 'createAPIClient' }],
      },
    });

    expect(analysis.builtinFactoryCalls).toHaveLength(4);
    expect(summaries.map((s) => s.origin)).toEqual(
      analysis.builtinFactoryCalls
    );

    const [regularSummary, ctxSummary, unusedSummary, inlineSummary] =
      summaries;

    const assertOriginMatches = (
      summary: BuiltinFactoryMigrationSummary,
      index: number
    ) => {
      expect(summary.origin).toBe(analysis.builtinFactoryCalls[index]);
    };

    assertOriginMatches(regularSummary, 0);
    expect(regularSummary.calls.map((c) => c.methodName)).toEqual([
      'useQuery',
      'getQueriesData',
    ]);
    expect(regularSummary.migratedCalls.map((c) => c.methodName)).toEqual([
      'useQuery',
    ]);
    expect(regularSummary.unmigratedCalls.map((c) => c.methodName)).toEqual([
      'getQueriesData',
    ]);
    expect(Array.from(regularSummary.introducedCallbacks)).toEqual([
      'queryOptions',
    ]);

    assertOriginMatches(ctxSummary, 1);
    expect(ctxSummary.origin.factoryName).toBe('qraftReactAPIClient');
    expect(ctxSummary.migratedCalls.map((c) => c.methodName)).toEqual([
      'useMutation',
    ]);
    expect(ctxSummary.unmigratedCalls).toHaveLength(0);
    expect(Array.from(ctxSummary.introducedCallbacks)).toEqual([
      'mutationOptions',
    ]);

    assertOriginMatches(unusedSummary, 2);
    expect(unusedSummary.calls).toHaveLength(0);
    expect(unusedSummary.migratedCalls).toHaveLength(0);
    expect(unusedSummary.unmigratedCalls).toHaveLength(0);
    expect(unusedSummary.introducedCallbacks.size).toBe(0);

    assertOriginMatches(inlineSummary, 3);
    expect(inlineSummary.migratedCalls.map((c) => c.methodName)).toEqual([
      'fetchQuery',
    ]);
    expect(inlineSummary.unmigratedCalls).toHaveLength(0);
    expect(Array.from(inlineSummary.introducedCallbacks)).toEqual([
      'queryOptions',
    ]);
  });
});
