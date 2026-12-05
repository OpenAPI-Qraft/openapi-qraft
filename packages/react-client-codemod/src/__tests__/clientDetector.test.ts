import type {
  ClientAnalysis,
  ClientBinding,
  ClientKind,
  ClientRootSource,
  DetectedClientCall,
  QraftMethodCategory,
  QraftOperationMethod,
  ResolvedClientContext,
} from '../ast/clientDetector.js';
import type { ResolvedCodemodConfig } from '../config/types.js';
import path from 'node:path';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import {
  analyzeClients,
  canonicalModulePath,
  getQraftMethodCategory,
  LEGACY_QRAFT_METHODS,
  matchesPreCreatedModule,
  MODERN_QRAFT_METHODS,
} from '../ast/clientDetector.js';
import { loadCodemodConfig } from '../config/loadConfig.js';

const j = jscodeshiftModule.withParser('tsx');

function createConfig(
  overrides: Partial<ResolvedCodemodConfig> = {}
): ResolvedCodemodConfig {
  const base = loadCodemodConfig({}, { cwd: '/repo' });
  return {
    ...base,
    ...overrides,
  };
}

function detect(
  source: string,
  filePath = '/repo/src/features/pets/PetCard.tsx',
  configOverrides: Partial<ResolvedCodemodConfig> = {}
): ClientAnalysis {
  const root = j(source);
  const config = createConfig(configOverrides);
  return analyzeClients({ j, root }, filePath, config);
}

function summarizeCall(call: DetectedClientCall): {
  readonly method: QraftOperationMethod;
  readonly category: QraftMethodCategory;
  readonly kind: ClientKind;
  readonly source: ClientRootSource;
  readonly segments: readonly string[];
  readonly contextName: string | undefined;
  readonly binding: ClientBinding | null;
  readonly context: ResolvedClientContext | undefined;
} {
  return {
    method: call.methodName,
    category: call.category,
    kind: call.clientKind,
    source: call.rootSource,
    segments: call.fullSegments,
    contextName: call.context?.contextName,
    binding: call.binding,
    context: call.context,
  };
}

describe('ast/clientDetector', () => {
  describe('module path matching & clientModules', () => {
    it('canonicalizes extensions and /index segments cleanly', () => {
      expect(canonicalModulePath('/repo/src/api/client.ts')).toBe(
        '/repo/src/api/client'
      );
      expect(canonicalModulePath('/repo/src/api/index.tsx')).toBe(
        '/repo/src/api'
      );
      expect(canonicalModulePath('/repo/src/api/client/index.mjs')).toBe(
        '/repo/src/api/client'
      );
      expect(canonicalModulePath('@/api/client.js')).toBe('@/api/client');
    });

    it('matches relative paths (.ts/.tsx/.js/.mjs & /index) and importSpecifiers without false positives', () => {
      const preCreated = {
        filePath: '/repo/src/api/client/index.ts',
        importSpecifiers: ['@/api/client'],
        exportKind: 'both' as const,
      };
      const file = '/repo/src/features/pets/PetCard.tsx';

      expect(
        matchesPreCreatedModule('../../api/client', file, preCreated)
      ).toBe(true);
      expect(
        matchesPreCreatedModule('../../api/client.js', file, preCreated)
      ).toBe(true);
      expect(
        matchesPreCreatedModule('../../api/client/index.mjs', file, preCreated)
      ).toBe(true);
      expect(matchesPreCreatedModule('@/api/client', file, preCreated)).toBe(
        true
      );
      expect(matchesPreCreatedModule('third-party-lib', file, preCreated)).toBe(
        false
      );
      // Bare specifier must NOT resolve relative to currentFilePath
      expect(
        matchesPreCreatedModule('client', '/repo/src/api/other.ts', {
          filePath: '/repo/src/api/client.ts',
          importSpecifiers: [],
          exportKind: 'both',
        })
      ).toBe(false);
    });

    it('detects clientModules with default, named, alias, and context configs while rejecting third-party api', () => {
      const source = [
        "import petClient from '../../api/client.js';",
        "import { api as namedAlias, queryClient, APIClientContext } from '@/api/named';",
        "import ctxApi from '../../api/context-client';",
        "import { api } from 'unrelated-third-party';",
        '',
        'export function PetCard({ petId }: { petId: number }) {',
        '  petClient.pet.getPetById.useQuery({ path: { petId } });',
        '  namedAlias.pet.updatePet.useMutation({ path: { petId } });',
        '  ctxApi.pet.findPetsByStatus.useQuery();',
        '  queryClient.pet.getPetById.useQuery({ path: { petId } });',
        '  api.pet.getPetById.useQuery({ path: { petId } });',
        '}',
      ].join('\n');

      const config = loadCodemodConfig(
        {
          'client-modules': [
            './src/api/client.ts#default',
            './src/api/named.tsx:@/api/named#api',
          ],
        },
        { cwd: '/repo' }
      );

      // Add a preCreated context client directly as in JSON config
      const analysis = detect(source, '/repo/src/features/pets/PetCard.tsx', {
        ...config,
        clientModules: [
          ...config.clientModules,
          {
            filePath: path.resolve('/repo', './src/api/context-client.mjs'),
            importSpecifiers: [],
            exportKind: 'default',
            context: {
              factoryName: 'createAPIClient',
              contextName: 'APIClientContext',
              importFrom: '@/api',
            },
          },
        ],
      });

      expect(analysis.calls).toHaveLength(3);
      expect(
        analysis.calls.map((c) => {
          const summary = summarizeCall(c);
          return {
            method: summary.method,
            kind: summary.kind,
            source: summary.source,
            segments: summary.segments,
            context: summary.context?.contextName,
          };
        })
      ).toEqual([
        {
          method: 'useQuery',
          kind: 'regular',
          source: 'preCreatedClient',
          segments: ['pet', 'getPetById'],
          context: undefined,
        },
        {
          method: 'useMutation',
          kind: 'regular',
          source: 'preCreatedClient',
          segments: ['pet', 'updatePet'],
          context: undefined,
        },
        {
          method: 'useQuery',
          kind: 'context',
          source: 'preCreatedClient',
          segments: ['pet', 'findPetsByStatus'],
          context: 'APIClientContext',
        },
      ]);
    });

    it('skips factory/context/queryClient helpers when exportName is omitted on named clientModules', () => {
      const source = [
        "import { petApi, createAPIClient, queryClient, APIClientContext } from './client';",
        'petApi.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });',
        'queryClient.pet.getPetById.fetchQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/service.ts', {
        clientNames: [],
        clientFactories: [
          { name: 'createAPIClient', contextName: 'APIClientContext' },
        ],
        clientModules: [
          {
            filePath: '/repo/src/client.ts',
            importSpecifiers: [],
            exportKind: 'named',
          },
        ],
      });

      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].binding?.localName).toBe('petApi');
    });
  });

  describe('clientNames, aliases, and contextClients', () => {
    it('supports import aliases for clientNames and contextClients, plus ambient clientNames', () => {
      const source = [
        "import { api as petApi } from './pet-api';",
        "import { ctxApi as customCtx } from './ctx-instance';",
        "import { defaultCtxApi } from './default-ctx-instance';",
        "import { unrelated as qraft } from 'other-pkg';",
        '',
        'const localNonQraft = { pet: { getPetById: { useQuery: () => null } } };',
        'petApi.pet.getPetById.useQuery();',
        'customCtx.store.getInventory.useQuery();',
        'defaultCtxApi.store.getOrder.useQuery();',
        'qraft.pet.getPetById.useQuery();',
        'localNonQraft.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Test.tsx', {
        clientNames: ['api', 'qraft'],
        contextClients: [
          {
            clientName: 'ctxApi',
            factoryName: 'createCtxClient',
            contextName: 'MyAPIClientContext',
            importFrom: '@/api',
          },
          {
            clientName: 'defaultCtxApi',
            factoryName: 'createAPIClient',
            contextName: 'APIClientContext',
          },
        ],
      });

      expect(analysis.calls).toHaveLength(3);
      expect(analysis.calls[0].binding?.localName).toBe('petApi');
      expect(analysis.calls[0].clientKind).toBe('regular');
      expect(analysis.calls[1].binding?.localName).toBe('customCtx');
      expect(analysis.calls[1].clientKind).toBe('context');
      expect(analysis.calls[1].context).toEqual({
        factoryName: 'createCtxClient',
        contextName: 'MyAPIClientContext',
        importFrom: '@/api',
      });
      expect(analysis.calls[2].binding?.localName).toBe('defaultCtxApi');
      expect(analysis.calls[2].clientKind).toBe('context');
      expect(analysis.calls[2].context).toEqual({
        factoryName: 'createAPIClient',
        contextName: 'APIClientContext',
        importFrom: './default-ctx-instance',
      });
    });

    it('detects ambient clientName when variable is declared without initializer', () => {
      const source = ['let api: any;', 'api.pet.getPetById.useQuery();'].join(
        '\n'
      );
      const analysis = detect(source);
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].rootSource).toBe('clientName');
    });

    it('prevents ambient contextClients from overriding local factories, unrelated imports, or local objects (C-B4)', () => {
      const contextClients = [
        {
          clientName: 'api',
          factoryName: 'createAPIClient',
          contextName: 'APIClientContext',
          importFrom: '@/api',
        },
      ];

      const localFactorySource = [
        "import { createAPIClient } from '@/api';",
        'const api = createAPIClient(customOpts);',
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      const localFactoryAnalysis = detect(
        localFactorySource,
        '/repo/src/LocalFactory.tsx',
        { contextClients }
      );
      expect(localFactoryAnalysis.calls).toHaveLength(1);
      expect(localFactoryAnalysis.calls[0].clientKind).toBe('regular');
      expect(localFactoryAnalysis.calls[0].rootSource).toBe('factory');

      const unrelatedImportSource = [
        "import { thirdParty as api } from 'third-party-lib';",
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      expect(
        detect(unrelatedImportSource, '/repo/src/Unrelated.tsx', {
          contextClients,
        }).calls
      ).toHaveLength(0);

      const localObjectSource = [
        'const api = { pet: { getPetById: { useQuery: () => null } } };',
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      expect(
        detect(localObjectSource, '/repo/src/LocalObj.tsx', { contextClients })
          .calls
      ).toHaveLength(0);

      const ambientSource = [
        'let api: any;',
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      const ambientAnalysis = detect(
        ambientSource,
        '/repo/src/AmbientCtx.tsx',
        { contextClients }
      );
      expect(ambientAnalysis.calls).toHaveLength(1);
      expect(ambientAnalysis.calls[0].clientKind).toBe('context');
      expect(ambientAnalysis.calls[0].rootSource).toBe('contextClientAmbient');
    });

    it('excludes namespace imports, TS enums, and TS namespaces from ambient clientNames (E8)', () => {
      const source = [
        "import * as api from './utils';",
        'enum qraft { A = 1 }',
        'namespace customClient { export const pet = {}; }',
        'api.pet.getPetById.useQuery();',
        'qraft.pet.getPetById.useQuery();',
        'customClient.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Exclusions.tsx', {
        clientNames: ['api', 'qraft', 'customClient'],
      });
      expect(analysis.calls).toHaveLength(0);

      const nsFactorySource = [
        "import * as api from './store-api';",
        'const client = api.createAPIClient(opts);',
        'client.pet.getPetById.useQuery();',
      ].join('\n');
      const nsAnalysis = detect(nsFactorySource, '/repo/src/NsFactory.tsx', {
        clientNames: ['api'],
      });
      expect(nsAnalysis.calls).toHaveLength(1);
      expect(nsAnalysis.calls[0].rootSource).toBe('factory');
    });

    it('resolves relative filePath against process.cwd() rather than config.cwd for clientModules (E13)', () => {
      const absTarget = path.resolve(
        process.cwd(),
        'packages/react-client-codemod/src/__tests__/virtual-feature/PetCard.tsx'
      );
      const relFromProcessCwd = path.relative(process.cwd(), absTarget);
      const clientFileAbs = path.resolve(
        path.dirname(absTarget),
        '../api/client.ts'
      );

      const source = [
        "import petClient from '../api/client';",
        'petClient.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, relFromProcessCwd, {
        cwd: '/completely/unrelated/root',
        clientNames: [],
        clientModules: [
          {
            filePath: clientFileAbs,
            importSpecifiers: [],
            exportKind: 'default',
          },
        ],
      });
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].rootSource).toBe('preCreatedClient');
    });
  });

  describe('local factory calls, inline chains, and multi-API disambiguation', () => {
    it('distinguishes regular vs context factory calls including useMemo, namespace, and builtin factories', () => {
      const source = [
        "import { createContext, useMemo } from 'react';",
        "import { qraftAPIClient, qraftReactAPIClient } from '@openapi-qraft/react';",
        "import { createAPIClient as makeClient } from './pets-api';",
        "import * as storeMod from './store-api';",
        '',
        'const LocalContext = createContext(undefined);',
        'const ctxClient = makeClient();',
        'const regularClient = makeClient(apiOptions);',
        'const qraftRegular = qraftAPIClient(services, callbacks, apiOptions);',
        'const qraftCtx = qraftReactAPIClient(services, callbacks, LocalContext);',
        'const nsCtx = storeMod.createAPIClient();',
        '',
        'export function View() {',
        '  const memoClient = useMemo(() => makeClient(apiOptions), []);',
        '  ctxClient.pet.getPetById.useQuery();',
        '  regularClient.pet.getPetById.useQuery();',
        '  qraftRegular.pet.getPetById.fetchQuery();',
        '  qraftCtx.pet.getPetById.useQuery();',
        '  nsCtx.store.getOrder.useQuery();',
        '  memoClient.pet.getPetById.useQuery();',
        '  makeClient(apiOptions!).pet.getPetById.setQueryData({ path: { petId: 1 } }, next);',
        '  makeClient().pet.getPetById.useQuery();',
        '}',
      ].join('\n');

      const analysis = detect(source, '/repo/src/View.tsx', {
        clientNames: [],
        clientFactories: [
          {
            name: 'createAPIClient',
            contextName: 'PetsAPIClientContext',
            outputDir: '/repo/src/pets-api',
          },
          {
            name: 'createAPIClient',
            contextName: 'StoreAPIClientContext',
            outputDir: '/repo/src/store-api',
          },
        ],
      });

      expect(analysis.calls).toHaveLength(8);
      expect(
        analysis.calls.map((call) => ({
          kind: call.clientKind,
          source: call.rootSource,
          contextName: call.context?.contextName,
          method: call.methodName,
        }))
      ).toEqual([
        {
          kind: 'context',
          source: 'factory',
          contextName: 'PetsAPIClientContext',
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'factory',
          contextName: undefined,
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'factory',
          contextName: undefined,
          method: 'fetchQuery',
        },
        {
          kind: 'context',
          source: 'factory',
          contextName: 'LocalContext',
          method: 'useQuery',
        },
        {
          kind: 'context',
          source: 'factory',
          contextName: 'StoreAPIClientContext',
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'factory',
          contextName: undefined,
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'inlineFactory',
          contextName: undefined,
          method: 'setQueryData',
        },
        {
          kind: 'context',
          source: 'inlineFactory',
          contextName: 'PetsAPIClientContext',
          method: 'useQuery',
        },
      ]);

      expect(analysis.calls[0].binding?.declaratorPath).toBeDefined();
    });

    it('treats zero-arg factory calls without contextName as regular clients', () => {
      const source = [
        'const utilApi = createAPIClient();',
        'utilApi.pet.getPetById.getQueryKey();',
        'utilApi.pet.getPetById.useIsFetching();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Util.tsx', {
        clientFactories: [{ name: 'createAPIClient' }],
      });
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].clientKind).toBe('regular');
    });
  });

  describe('aliases, destructuring, proxy depths, optional chaining, and non-null assertions', () => {
    it('tracks destructuring, transitive aliases, all 3 proxy depths, !, and ?.', () => {
      const source = [
        'const ctxApi = createAPIClient();',
        'const { pet } = ctxApi;',
        'const { pet: renamedPet } = api;',
        'const { pet: { getPetById } } = api;',
        'const getPet = pet.getPetById;',
        'const { updatePet } = api.pet;',
        'const fromFactory = createAPIClient(opts).pet.findPetsByStatus;',
        '',
        'function Details(petId: number) {',
        '  api.pet.getPetById.useQuery({ path: { petId } });',
        '  pet.getPetById.useQuery({ path: { petId } });',
        '  renamedPet?.getPetById!.useQuery?.({ path: { petId } });',
        '  (getPetById!).useQuery({ path: { petId } });',
        '  getPet.useQuery({ path: { petId } });',
        '  updatePet.useMutation({ path: { petId } });',
        '  fromFactory.fetchQuery();',
        '  // Depth 4 must NOT match',
        '  api.pet.getPetById.extra.useQuery();',
        '  // Dynamic computed key must NOT match',
        '  api[dynamicKey].getPetById.useQuery();',
        '}',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Details.tsx', {
        clientFactories: [
          { name: 'createAPIClient', contextName: 'APIClientContext' },
        ],
      });

      expect(analysis.calls).toHaveLength(7);
      expect(
        analysis.calls.map((c) => ({
          depth: c.callDepth,
          callSegments: c.callSegments,
          fullSegments: c.fullSegments,
          isOptional: c.isOptional,
          kind: c.clientKind,
        }))
      ).toEqual([
        {
          depth: 3,
          callSegments: ['pet', 'getPetById'],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'regular',
        },
        {
          depth: 2,
          callSegments: ['getPetById'],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'context',
        },
        {
          depth: 2,
          callSegments: ['getPetById'],
          fullSegments: ['pet', 'getPetById'],
          isOptional: true,
          kind: 'regular',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'regular',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'context',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'updatePet'],
          isOptional: false,
          kind: 'regular',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'findPetsByStatus'],
          isOptional: false,
          kind: 'regular',
        },
      ]);
    });
  });

  describe('shadowing and block scope isolation', () => {
    it('prevents matching shadowed parameters, blocks, sibling scopes, and destructured shadows', () => {
      const source = [
        'const ctxApi = createAPIClient();',
        'const getPet = ctxApi.pet.getPetById;',
        '',
        'function ShadowParam(api: any) {',
        '  const { pet } = api;',
        '  api.pet.getPetById.useQuery();',
        '  pet.getPetById.useQuery();',
        '}',
        '',
        'function ShadowDestructure({ pet }: any) {',
        '  const { pet: localPet } = api;',
        '  localPet.getPetById.useQuery();',
        '  return pet.getPetById.useQuery();',
        '}',
        '',
        'function ShadowCallback(items: any[]) {',
        '  return items.map((getPet) => getPet.useQuery());',
        '}',
        '',
        'function ShadowBlock() {',
        '  if (true) {',
        '    const scopedClient = createAPIClient(opts);',
        '    scopedClient.pet.getPetById.useQuery();',
        '  }',
        '  if (false) {',
        '    scopedClient.pet.getPetById.useQuery();',
        '  }',
        '  {',
        '    const ctxApi = createAPIClient(overrideOpts);',
        '    ctxApi.pet.getPetById.useQuery();',
        '  }',
        '  return ctxApi.pet.getPetById.useQuery();',
        '}',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Shadow.tsx', {
        clientFactories: [
          { name: 'createAPIClient', contextName: 'APIClientContext' },
        ],
      });

      expect(analysis.calls).toHaveLength(4);
      expect(
        analysis.calls.map((c) => ({
          name: c.binding?.localName,
          kind: c.clientKind,
          fullSegments: c.fullSegments,
        }))
      ).toEqual([
        // ShadowDestructure: `localPet` uses unshadowed outer `api`
        {
          name: 'localPet',
          kind: 'regular',
          fullSegments: ['pet', 'getPetById'],
        },
        // ShadowBlock: `scopedClient` inside first `if`
        {
          name: 'scopedClient',
          kind: 'regular',
          fullSegments: ['pet', 'getPetById'],
        },
        // ShadowBlock: inner `const ctxApi = createAPIClient(overrideOpts)` overrides outer context client
        {
          name: 'ctxApi',
          kind: 'regular',
          fullSegments: ['pet', 'getPetById'],
        },
        // ShadowBlock: outer return still sees outer context client
        {
          name: 'ctxApi',
          kind: 'context',
          fullSegments: ['pet', 'getPetById'],
        },
      ]);
    });
  });

  describe('method categorization & modern opt-in matching', () => {
    it('classifies all legacy and modern methods and excludes modern by default', () => {
      expect(LEGACY_QRAFT_METHODS.size).toBe(34);
      expect(MODERN_QRAFT_METHODS.size).toBe(9);
      expect(getQraftMethodCategory('useQuery')).toBe('hook');
      expect(getQraftMethodCategory('fetchQuery')).toBe('fetch');
      expect(getQraftMethodCategory('invalidateQueries')).toBe('filter');
      expect(getQraftMethodCategory('setInfiniteQueryData')).toBe('cache');
      expect(getQraftMethodCategory('getQueriesData')).toBe('unmigrated');
      expect(getQraftMethodCategory('queryOptions')).toBe('modern');
      expect(getQraftMethodCategory('unknownMethod')).toBeNull();

      const source = [
        'api.pet.getPetById.useQuery();',
        'api.pet.getPetById.fetchQuery();',
        'api.pet.getPetById.invalidateQueries();',
        'api.pet.getPetById.getQueryData();',
        'api.pet.getPetById.getMutationCache();',
        'api.pet.getPetById.queryOptions();',
      ].join('\n');

      const root = j(source);
      const analysis = analyzeClients(
        { j, root },
        '/repo/src/Methods.tsx',
        createConfig()
      );

      expect(analysis.calls.map((c) => c.category)).toEqual([
        'hook',
        'fetch',
        'filter',
        'cache',
        'unmigrated',
      ]);

      const modernCall = root.find(j.CallExpression).paths()[5];
      expect(analysis.matchCall(modernCall)).toBeNull();
      expect(
        analysis.matchCall(modernCall, { includeModern: true })?.category
      ).toBe('modern');
    });
  });
});
