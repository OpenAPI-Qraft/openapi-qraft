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
import type {
  CodemodUserConfig,
  ResolvedCodemodConfig,
} from '../config/types.js';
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
import { DEFAULT_CLIENT_QUERY_CLIENT_CONFIG } from '../config/types.js';
import { runAndVerifyIdempotent, writeTempConfig } from './testUtils.js';

const j = jscodeshiftModule.withParser('tsx');

function createConfig(
  userConfig: CodemodUserConfig = { clients: [{ names: ['api', 'qraft'] }] },
  cwd = '/repo'
): ResolvedCodemodConfig {
  const configPath = writeTempConfig(userConfig);
  return loadCodemodConfig({ config: configPath }, { cwd });
}

function detect(
  source: string,
  filePath = '/repo/src/features/pets/PetCard.tsx',
  userConfig: CodemodUserConfig = { clients: [{ names: ['api', 'qraft'] }] },
  cwd = '/repo'
): ClientAnalysis {
  const root = j(source);
  const config = createConfig(userConfig, cwd);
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
  describe('module path matching & clients[].modules', () => {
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
        export: '*',
      } as const;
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
          export: '*',
        })
      ).toBe(false);
    });

    it('detects clients[].modules with export default, named, alias, and context configs while rejecting third-party api', () => {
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

      const analysis = detect(source, '/repo/src/features/pets/PetCard.tsx', {
        clients: [
          {
            modules: [
              { filePath: '/repo/src/api/client.ts', export: 'default' },
              {
                filePath: '/repo/src/api/named.tsx',
                importSpecifiers: ['@/api/named'],
                export: 'api',
              },
            ],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/petsQC',
              importName: 'petsQC',
            },
          },
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            contextComment: 'check pets context',
            importFrom: '@/api',
            modules: [
              {
                filePath: '/repo/src/api/context-client.mjs',
                export: 'default',
              },
            ],
            queryClient: { source: 'context' },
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
            contextComment: summary.context?.comment,
            qcSource: c.queryClient.source,
          };
        })
      ).toEqual([
        {
          method: 'useQuery',
          kind: 'regular',
          source: 'preCreatedClient',
          segments: ['pet', 'getPetById'],
          context: undefined,
          contextComment: undefined,
          qcSource: 'import',
        },
        {
          method: 'useMutation',
          kind: 'regular',
          source: 'preCreatedClient',
          segments: ['pet', 'updatePet'],
          context: undefined,
          contextComment: undefined,
          qcSource: 'import',
        },
        {
          method: 'useQuery',
          kind: 'context',
          source: 'preCreatedClient',
          segments: ['pet', 'findPetsByStatus'],
          context: 'APIClientContext',
          contextComment: 'check pets context',
          qcSource: 'context',
        },
      ]);
    });

    it('skips factory/context/queryClient helpers when export is "*" on clients[].modules', () => {
      const source = [
        "import petDefault, { petApi, createAPIClient, customQC, APIClientContext } from './client';",
        'petDefault.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });',
        'petApi.pet.getPetById.fetchQuery({ parameters: { path: { petId: 2 } } });',
        'customQC.pet.getPetById.fetchQuery();',
        'APIClientContext.pet.getPetById.fetchQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/service.ts', {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            modules: [
              {
                filePath: '/repo/src/client.ts',
              },
            ],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/qc',
              importName: 'customQC',
            },
          },
        ],
      });

      expect(analysis.calls).toHaveLength(2);
      expect(analysis.calls.map((c) => c.binding?.localName)).toEqual([
        'petDefault',
        'petApi',
      ]);
      expect(analysis.calls.every((c) => c.clientKind === 'context')).toBe(
        true
      );
    });

    it('does not allow an aliased factory import to exclude a matching pre-created module export', () => {
      const source = [
        "import { createAPIClient as api } from '@/other-api';",
        "import { api as petsClient, createAPIClient } from './client';",
        'petsClient.pet.getPetById.fetchQuery({ parameters: { path: { petId: 1 } } });',
        'createAPIClient.pet.getPetById.fetchQuery({ parameters: { path: { petId: 2 } } });',
      ].join('\n');

      const analysis = detect(source, '/repo/src/service.ts', {
        clients: [
          {
            factory: 'createAPIClient',
            modules: [{ filePath: '/repo/src/client.ts' }],
          },
        ],
      });

      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].binding?.localName).toBe('petsClient');
      expect(analysis.calls[0].rootSource).toBe('preCreatedClient');
    });

    it('rejects named imports when export is "default" and rejects default imports when export is named', () => {
      const source = [
        "import defaultFromNamed, { namedFromDefault } from './clients';",
        'defaultFromNamed.pet.getPetById.useQuery();',
        'namedFromDefault.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Test.tsx', {
        clients: [
          {
            modules: [
              {
                filePath: '/repo/src/clients.ts',
                export: 'default',
              },
            ],
          },
          {
            modules: [
              {
                filePath: '/repo/src/other.ts',
                export: 'api',
              },
            ],
          },
        ],
      });

      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].binding?.localName).toBe('defaultFromNamed');
    });
  });

  describe('clients[].names, aliases, and Context clients', () => {
    it('supports import aliases for plain and Context clients[].names, plus ambient names', () => {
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
        clients: [
          {
            names: ['api', 'qraft'],
          },
          {
            factory: 'createCtxClient',
            context: 'MyAPIClientContext',
            contextComment: 'custom comment',
            importFrom: '@/api',
            names: ['ctxApi'],
            queryClient: { source: 'context' },
          },
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            names: ['defaultCtxApi'],
          },
        ],
      });

      expect(analysis.calls).toHaveLength(3);
      expect(analysis.calls[0].binding?.localName).toBe('petApi');
      expect(analysis.calls[0].clientKind).toBe('regular');
      expect(analysis.calls[1].binding?.localName).toBe('customCtx');
      expect(analysis.calls[1].clientKind).toBe('context');
      expect(analysis.calls[1].queryClient).toEqual({
        source: 'context',
        importName: 'queryClient',
        isDefault: false,
      });
      expect(analysis.calls[1].context).toEqual({
        factoryName: 'createCtxClient',
        contextName: 'MyAPIClientContext',
        importFrom: '@/api',
        comment: 'custom comment',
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

    it('prevents ambient Context clients[].names from overriding local factories, unrelated imports, or local objects (C-B4)', () => {
      const userConfig: CodemodUserConfig = {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            importFrom: '@/api',
            names: ['api'],
          },
        ],
      };

      const localFactorySource = [
        "import { createAPIClient } from '@/api';",
        'const api = createAPIClient(customOpts);',
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      const localFactoryAnalysis = detect(
        localFactorySource,
        '/repo/src/LocalFactory.tsx',
        userConfig
      );
      expect(localFactoryAnalysis.calls).toHaveLength(1);
      expect(localFactoryAnalysis.calls[0].clientKind).toBe('regular');
      expect(localFactoryAnalysis.calls[0].rootSource).toBe('factory');

      const unrelatedImportSource = [
        "import { thirdParty as api } from 'third-party-lib';",
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      expect(
        detect(unrelatedImportSource, '/repo/src/Unrelated.tsx', userConfig)
          .calls
      ).toHaveLength(0);

      const localObjectSource = [
        'const api = { pet: { getPetById: { useQuery: () => null } } };',
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      expect(
        detect(localObjectSource, '/repo/src/LocalObj.tsx', userConfig).calls
      ).toHaveLength(0);

      const ambientSource = [
        'let api: any;',
        'api.pet.getPetById.useQuery();',
      ].join('\n');
      const ambientAnalysis = detect(
        ambientSource,
        '/repo/src/AmbientCtx.tsx',
        userConfig
      );
      expect(ambientAnalysis.calls).toHaveLength(1);
      expect(ambientAnalysis.calls[0].clientKind).toBe('context');
      expect(ambientAnalysis.calls[0].rootSource).toBe('contextClientAmbient');
    });

    it('enforces client detection priority: modules > Context names > factory/alias > plain names', () => {
      const source = [
        "import api from './spa-client';",
        "import { ctxApi } from './ctx-barrel';",
        'api.pet.getPetById.useQuery();',
        'ctxApi.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Priority.tsx', {
        clients: [
          {
            // Priority 4 plain name should not override Priority 1 module or Priority 2 context name
            names: ['api', 'ctxApi'],
            queryClient: { source: 'import', importFrom: '@/lib/wrong' },
          },
          {
            modules: [
              { filePath: '/repo/src/spa-client.ts', export: 'default' },
            ],
            queryClient: { source: 'useQueryClient', passToHooks: true },
          },
          {
            factory: 'createCtxClient',
            context: 'CtxClientContext',
            importFrom: '@/ctx',
            names: ['ctxApi'],
            queryClient: { source: 'context' },
          },
        ],
      });

      expect(analysis.calls).toHaveLength(2);
      expect(analysis.calls[0].rootSource).toBe('preCreatedClient');
      expect(analysis.calls[0].clientKind).toBe('regular');
      expect(analysis.calls[0].queryClient.source).toBe('useQueryClient');
      expect(analysis.calls[1].rootSource).toBe('contextClient');
      expect(analysis.calls[1].clientKind).toBe('context');
      expect(analysis.calls[1].queryClient.source).toBe('context');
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
        clients: [{ names: ['api', 'qraft', 'customClient'] }],
      });
      expect(analysis.calls).toHaveLength(0);

      const nsFactorySource = [
        "import * as api from './store-api';",
        'const client = api.createAPIClient(opts);',
        'client.pet.getPetById.useQuery();',
      ].join('\n');
      const nsAnalysis = detect(nsFactorySource, '/repo/src/NsFactory.tsx', {
        clients: [{ factory: 'createAPIClient', names: ['api'] }],
      });
      expect(nsAnalysis.calls).toHaveLength(1);
      expect(nsAnalysis.calls[0].rootSource).toBe('factory');
    });

    it('resolves relative filePath against process.cwd() rather than config.cwd for modules (E13)', () => {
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

      const analysis = detect(
        source,
        relFromProcessCwd,
        {
          clients: [
            {
              modules: [
                {
                  filePath: clientFileAbs,
                  export: 'default',
                },
              ],
            },
          ],
        },
        '/completely/unrelated/root'
      );
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].rootSource).toBe('preCreatedClient');
    });
  });

  describe('local factory calls, inline chains, and multi-API disambiguation', () => {
    it('does not auto-detect unconfigured createAPIClient while keeping built-in qraftAPIClient and qraftReactAPIClient with default queryClient', () => {
      const source = [
        "import { createContext } from 'react';",
        "import { qraftAPIClient, qraftReactAPIClient } from '@openapi-qraft/react';",
        'const LocalContext = createContext(undefined);',
        'const customApi = createAPIClient(opts);',
        'const builtinRegular = qraftAPIClient(services, callbacks, opts);',
        'const builtinContext = qraftReactAPIClient(services, callbacks, LocalContext);',
        'customApi.pet.getPetById.useQuery();',
        'builtinRegular.pet.getPetById.fetchQuery();',
        'builtinContext.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Builtins.tsx', {
        clients: [{ names: ['otherClient'] }],
      });

      expect(analysis.calls).toHaveLength(2);
      expect(analysis.calls[0].binding?.localName).toBe('builtinRegular');
      expect(analysis.calls[0].clientKind).toBe('regular');
      expect(analysis.calls[0].queryClient).toEqual(
        DEFAULT_CLIENT_QUERY_CLIENT_CONFIG
      );
      expect(analysis.calls[1].binding?.localName).toBe('builtinContext');
      expect(analysis.calls[1].clientKind).toBe('context');
      expect(analysis.calls[1].queryClient).toEqual(
        DEFAULT_CLIENT_QUERY_CLIENT_CONFIG
      );
    });

    it('distinguishes regular vs context factory calls including useMemo, namespace, importFrom alias, outputDir, and builtins', () => {
      const source = [
        "import { createContext, useMemo } from 'react';",
        "import { qraftAPIClient, qraftReactAPIClient } from '@openapi-qraft/react';",
        "import { createAPIClient as makeClient } from './pets-api';",
        "import { createAPIClient as makeBillingClient } from '@/api/billing';",
        "import * as storeMod from './store-api';",
        '',
        'const LocalContext = createContext(undefined);',
        'const ctxClient = makeClient();',
        'const billingCtx = makeBillingClient();',
        'const regularClient = makeClient(apiOptions);',
        'const qraftRegular = qraftAPIClient(services, callbacks, apiOptions);',
        'const qraftCtx = qraftReactAPIClient(services, callbacks, LocalContext);',
        'const nsCtx = storeMod.createAPIClient();',
        '',
        'export function View() {',
        '  const memoClient = useMemo(() => makeClient(apiOptions), []);',
        '  ctxClient.pet.getPetById.useQuery();',
        '  billingCtx.billing.getInvoice.useQuery();',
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
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsAPIClientContext',
            contextComment: 'pets ctx',
            outputDir: '/repo/src/pets-api',
            queryClient: { source: 'useQueryClient', passToHooks: true },
          },
          {
            factory: 'createAPIClient',
            context: 'StoreAPIClientContext',
            outputDir: '/repo/src/store-api',
            queryClient: { source: 'context' },
          },
          {
            factory: 'createAPIClient',
            context: 'BillingClientContext',
            importFrom: '@/api/billing',
            queryClient: {
              source: 'import',
              importFrom: '@/lib/billingQC',
              importName: 'billingQC',
            },
          },
        ],
      });

      expect(analysis.calls).toHaveLength(9);
      expect(
        analysis.calls.map((call) => ({
          kind: call.clientKind,
          source: call.rootSource,
          contextName: call.context?.contextName,
          contextComment: call.context?.comment,
          qcSource: call.queryClient.source,
          method: call.methodName,
        }))
      ).toEqual([
        {
          kind: 'context',
          source: 'factory',
          contextName: 'PetsAPIClientContext',
          contextComment: 'pets ctx',
          qcSource: 'useQueryClient',
          method: 'useQuery',
        },
        {
          kind: 'context',
          source: 'factory',
          contextName: 'BillingClientContext',
          contextComment: undefined,
          qcSource: 'import',
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'factory',
          contextName: undefined,
          contextComment: undefined,
          qcSource: 'useQueryClient',
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'factory',
          contextName: undefined,
          contextComment: undefined,
          qcSource: 'useQueryClient',
          method: 'fetchQuery',
        },
        {
          kind: 'context',
          source: 'factory',
          contextName: 'LocalContext',
          contextComment: undefined,
          qcSource: 'useQueryClient',
          method: 'useQuery',
        },
        {
          kind: 'context',
          source: 'factory',
          contextName: 'StoreAPIClientContext',
          contextComment: undefined,
          qcSource: 'context',
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'factory',
          contextName: undefined,
          contextComment: undefined,
          qcSource: 'useQueryClient',
          method: 'useQuery',
        },
        {
          kind: 'regular',
          source: 'inlineFactory',
          contextName: undefined,
          contextComment: undefined,
          qcSource: 'useQueryClient',
          method: 'setQueryData',
        },
        {
          kind: 'context',
          source: 'inlineFactory',
          contextName: 'PetsAPIClientContext',
          contextComment: 'pets ctx',
          qcSource: 'useQueryClient',
          method: 'useQuery',
        },
      ]);

      expect(analysis.calls[0].binding?.declaratorPath).toBeDefined();
    });

    it('treats zero-arg factory calls without context as regular clients', () => {
      const source = [
        'const utilApi = createAPIClient();',
        'utilApi.pet.getPetById.getQueryKey();',
        'utilApi.pet.getPetById.useIsFetching();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/Util.tsx', {
        clients: [{ factory: 'createAPIClient' }],
      });
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].clientKind).toBe('regular');
    });

    it('ignores dynamic computed member access on factory calls when collecting bindings', () => {
      const source = [
        'const bad = createAPIClient()[dynamicKey];',
        'bad.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/DynamicFactoryMember.tsx', {
        clients: [{ factory: 'createAPIClient' }],
      });
      expect(analysis.bindings).toHaveLength(0);
      expect(analysis.calls).toHaveLength(0);
    });

    it('matches clients[].importSpecifiers for direct-file aliases while generating Context imports from importFrom', () => {
      const source = [
        "import { createAPIClient } from '@/api/pets/create-api-client';",
        '',
        'const petsApi = createAPIClient();',
        '',
        'export function PetsWidget() {',
        '  return petsApi.pet.findPetsByStatus.useQuery();',
        '}',
      ].join('\n');

      const codemodConfig: CodemodUserConfig = {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importFrom: '@/api/pets',
            importSpecifiers: ['@/api/pets/create-api-client'],
            outputDir: '/repo/src/api/pets',
          },
          {
            factory: 'createAPIClient',
            context: 'StoreClientContext',
            importFrom: '@/api/store',
          },
        ],
      };

      const analysis = detect(
        source,
        '/repo/src/features/pets/PetsWidget.tsx',
        codemodConfig
      );
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].clientKind).toBe('context');
      expect(analysis.calls[0].context?.contextName).toBe('PetsClientContext');
      expect(analysis.calls[0].context?.importFrom).toBe('@/api/pets');

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/PetsWidget.tsx',
        { codemodConfig }
      );
      expect(output).toContain(
        "import { PetsClientContext } from '@/api/pets';"
      );
      expect(output).toContain(
        "import { createAPIClient } from '@/api/pets/create-api-client';"
      );
      expect(output).toContain(
        'const apiOptions = useContext(PetsClientContext);'
      );
      expect(output).toContain(
        'const apiClient = createAPIClient(apiOptions!);'
      );
      expect(output).toContain(
        'useQuery(apiClient.pet.findPetsByStatus.queryOptions())'
      );
    });

    it('imports createAPIClient and Context when factory is called via namespace import', () => {
      const source = [
        "import * as api from '@/api/pets';",
        '',
        'const client = api.createAPIClient();',
        '',
        'export function PetsWidget() {',
        '  return client.pet.findPetsByStatus.useQuery();',
        '}',
      ].join('\n');

      const codemodConfig: CodemodUserConfig = {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importFrom: '@/api/pets',
          },
        ],
      };

      const analysis = detect(
        source,
        '/repo/src/features/pets/PetsWidget.tsx',
        codemodConfig
      );
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].clientKind).toBe('context');
      expect(analysis.calls[0].context?.localFactoryName).toBeUndefined();

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/PetsWidget.tsx',
        { codemodConfig }
      );
      expect(output).not.toContain('const client = api.createAPIClient();');
      expect(output).toContain(
        "import { PetsClientContext, createAPIClient } from '@/api/pets';"
      );
      expect(output).toContain(
        'const apiOptions = useContext(PetsClientContext);'
      );
      expect(output).toContain(
        'const apiClient = createAPIClient(apiOptions!);'
      );
      expect(output).toContain(
        'useQuery(apiClient.pet.findPetsByStatus.queryOptions())'
      );
    });

    it('reuses existing Context import from clients[].importSpecifiers for factory bindings, aliases, and inline calls', () => {
      const source = [
        "import { createAPIClient, PetsClientContext } from '@/api/pets/create-api-client';",
        '',
        'const petsClient = createAPIClient();',
        'const petService = petsClient.pet;',
        '',
        'export function LocalBindingWidget() {',
        '  return petsClient.pet.findPetsByStatus.useQuery();',
        '}',
        '',
        'export function AliasWidget() {',
        '  return petService.getPetById.useQuery({ path: { petId: 1 } });',
        '}',
        '',
        'export function InlineFactoryWidget() {',
        '  return createAPIClient().pet.findPetsByStatus.useQuery();',
        '}',
      ].join('\n');

      const codemodConfig: CodemodUserConfig = {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importFrom: '@/api/pets',
            importSpecifiers: ['@/api/pets/create-api-client'],
          },
          {
            factory: 'createAPIClient',
            context: 'StoreClientContext',
            importFrom: '@/api/store',
          },
        ],
      };

      const output = runAndVerifyIdempotent(
        source,
        '/repo/src/features/pets/PetsWidget.tsx',
        { codemodConfig }
      );
      expect(output).toContain(
        "import { createAPIClient, PetsClientContext } from '@/api/pets/create-api-client';"
      );
      expect(output).not.toContain("from '@/api/pets'");
      expect(output).not.toContain('PetsClientContext2');
      expect(output.match(/useContext\(PetsClientContext\)/g)).toHaveLength(3);
      expect(output.match(/createAPIClient\(apiOptions!\)/g)).toHaveLength(3);
    });

    it('returns no match for multi-client factory imports from unrelated modules instead of falling back to candidates[0]', () => {
      const source = [
        "import { createAPIClient } from '@other/sdk';",
        "import * as otherSdk from '@other/sdk';",
        '',
        'const otherApi = createAPIClient();',
        'const nsApi = otherSdk.createAPIClient();',
        'otherApi.pet.getPetById.useQuery();',
        'nsApi.store.getInventory.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/UnrelatedFactory.tsx', {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'PetsClientContext',
            importSpecifiers: ['@/api/pets/create-api-client'],
          },
          {
            factory: 'createAPIClient',
            context: 'StoreClientContext',
            importFrom: '@/api/store',
            outputDir: '/repo/src/api/store',
          },
        ],
      });

      expect(analysis.bindings).toHaveLength(0);
      expect(analysis.calls).toHaveLength(0);
    });

    it('supports wildcard fallback (score = 1) when one candidate lacks importFrom, importSpecifiers, and outputDir, and keeps single-candidate barrel matching', () => {
      const wildcardSource = [
        "import { createAPIClient } from '@/barrels/shared';",
        'const sharedApi = createAPIClient();',
        'sharedApi.pet.getPetById.useQuery();',
      ].join('\n');

      const wildcardAnalysis = detect(
        wildcardSource,
        '/repo/src/SharedWidget.tsx',
        {
          clients: [
            {
              factory: 'createAPIClient',
              context: 'PetsClientContext',
              importFrom: '@/api/pets',
              importSpecifiers: ['@/api/pets/create-api-client'],
              outputDir: '/repo/src/api/pets',
            },
            {
              factory: 'createAPIClient',
              context: 'FallbackClientContext',
            },
          ],
        }
      );

      expect(wildcardAnalysis.calls).toHaveLength(1);
      expect(wildcardAnalysis.calls[0].clientKind).toBe('context');
      expect(wildcardAnalysis.calls[0].context?.contextName).toBe(
        'FallbackClientContext'
      );

      const singleSource = [
        "import { createAPIClient } from '@/custom-barrel';",
        'const singleApi = createAPIClient();',
        'singleApi.pet.getPetById.useQuery();',
      ].join('\n');

      const singleAnalysis = detect(
        singleSource,
        '/repo/src/SingleBarrelWidget.tsx',
        {
          clients: [
            {
              factory: 'createAPIClient',
              context: 'SingleClientContext',
              importFrom: '@/api/single',
            },
          ],
        }
      );

      expect(singleAnalysis.calls).toHaveLength(1);
      expect(singleAnalysis.calls[0].clientKind).toBe('context');
      expect(singleAnalysis.calls[0].context?.contextName).toBe(
        'SingleClientContext'
      );
      expect(singleAnalysis.calls[0].context?.importFrom).toBe('@/api/single');
    });

    it('prefers the more specific nested outputDir when multiple clients match score = 2', () => {
      const source = [
        "import { createAPIClient as createRootClient } from '../../api/create-api-client';",
        "import { createAPIClient as createAdminClient } from '../../api/admin/create-api-client';",
        '',
        'const rootClient = createRootClient();',
        'const adminClient = createAdminClient();',
        '',
        'rootClient.pet.getPetById.useQuery();',
        'adminClient.admin.listUsers.useQuery();',
      ].join('\n');

      const analysis = detect(
        source,
        '/repo/src/features/dashboard/Widget.tsx',
        {
          clients: [
            {
              factory: 'createAPIClient',
              context: 'RootApiContext',
              importFrom: '@/api',
              outputDir: '/repo/src/api',
            },
            {
              factory: 'createAPIClient',
              context: 'AdminApiContext',
              importFrom: '@/api/admin',
              outputDir: '/repo/src/api/admin',
            },
          ],
        }
      );

      expect(analysis.calls).toHaveLength(2);
      expect(
        analysis.calls.map((c) => ({
          contextName: c.context?.contextName,
          importFrom: c.context?.importFrom,
        }))
      ).toEqual([
        { contextName: 'RootApiContext', importFrom: '@/api' },
        { contextName: 'AdminApiContext', importFrom: '@/api/admin' },
      ]);
    });
  });

  describe('aliases, destructuring, proxy depths, optional chaining, and non-null assertions', () => {
    it('tracks destructuring, transitive aliases, all 3 proxy depths, !, and ?., propagating queryClient', () => {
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
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            queryClient: { source: 'context' },
          },
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/qc',
              importName: 'qc',
            },
          },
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
          qcSource: c.queryClient.source,
        }))
      ).toEqual([
        {
          depth: 3,
          callSegments: ['pet', 'getPetById'],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'regular',
          qcSource: 'import',
        },
        {
          depth: 2,
          callSegments: ['getPetById'],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'context',
          qcSource: 'context',
        },
        {
          depth: 2,
          callSegments: ['getPetById'],
          fullSegments: ['pet', 'getPetById'],
          isOptional: true,
          kind: 'regular',
          qcSource: 'import',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'regular',
          qcSource: 'import',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'getPetById'],
          isOptional: false,
          kind: 'context',
          qcSource: 'context',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'updatePet'],
          isOptional: false,
          kind: 'regular',
          qcSource: 'import',
        },
        {
          depth: 1,
          callSegments: [],
          fullSegments: ['pet', 'findPetsByStatus'],
          isOptional: false,
          kind: 'regular',
          qcSource: 'context',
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
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
          },
          {
            names: ['api'],
          },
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
        {
          name: 'localPet',
          kind: 'regular',
          fullSegments: ['pet', 'getPetById'],
        },
        {
          name: 'scopedClient',
          kind: 'regular',
          fullSegments: ['pet', 'getPetById'],
        },
        {
          name: 'ctxApi',
          kind: 'regular',
          fullSegments: ['pet', 'getPetById'],
        },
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

  describe('built-in factory origin tracking', () => {
    it('tracks named, aliased, namespace, ambient, useMemo, and optional built-in factory calls in source order', () => {
      const source = [
        "import { createContext, useMemo } from 'react';",
        "import { qraftAPIClient, qraftReactAPIClient as makeReactClient } from '@openapi-qraft/react';",
        "import * as qraftNs from '@openapi-qraft/react';",
        '',
        'const AppContext = createContext(undefined);',
        'const namedApi = qraftAPIClient(services, callbacks);',
        'const aliasedReactCtx = makeReactClient(services, callbacks, AppContext);',
        'const nsRegular = qraftNs.qraftAPIClient?.(services, callbacks);',
        'const nsReactRegular = qraftNs.qraftReactAPIClient(services, callbacks, {});',
        'const unusedAmbient = qraftAPIClient(services, callbacks);',
        '',
        'export function Widget() {',
        '  const memoApi = useMemo(() => qraftAPIClient(services, callbacks), []);',
        '  namedApi.pet.getPetById.useQuery();',
        '  aliasedReactCtx.pet.getPetById.useQuery();',
        '  nsRegular?.pet.getPetById.fetchQuery();',
        '  nsReactRegular.pet.getPetById.useMutation();',
        '  memoApi.pet.getPetById.useQuery();',
        '}',
      ].join('\n');

      const analysis = detect(source, '/repo/src/BuiltinTracking.tsx', {
        clients: [{ names: ['other'] }],
      });

      expect(analysis.builtinFactoryCalls).toHaveLength(6);
      expect(
        analysis.builtinFactoryCalls.map((origin) => ({
          factoryName: origin.factoryName,
          importSource: origin.importSource,
          matchesNode: origin.callPath.node === origin.callNode,
        }))
      ).toEqual([
        {
          factoryName: 'qraftAPIClient',
          importSource: '@openapi-qraft/react',
          matchesNode: true,
        },
        {
          factoryName: 'qraftReactAPIClient',
          importSource: '@openapi-qraft/react',
          matchesNode: true,
        },
        {
          factoryName: 'qraftAPIClient',
          importSource: '@openapi-qraft/react',
          matchesNode: true,
        },
        {
          factoryName: 'qraftReactAPIClient',
          importSource: '@openapi-qraft/react',
          matchesNode: true,
        },
        {
          factoryName: 'qraftAPIClient',
          importSource: '@openapi-qraft/react',
          matchesNode: true,
        },
        {
          factoryName: 'qraftAPIClient',
          importSource: '@openapi-qraft/react',
          matchesNode: true,
        },
      ]);

      expect(analysis.calls).toHaveLength(5);
      expect(analysis.calls[0].builtinFactory).toBe(
        analysis.builtinFactoryCalls[0]
      );
      expect(analysis.calls[1].builtinFactory).toBe(
        analysis.builtinFactoryCalls[1]
      );
      expect(analysis.calls[1].clientKind).toBe('context');
      expect(analysis.calls[2].builtinFactory).toBe(
        analysis.builtinFactoryCalls[2]
      );
      expect(analysis.calls[3].builtinFactory).toBe(
        analysis.builtinFactoryCalls[3]
      );
      expect(analysis.calls[3].clientKind).toBe('regular');
      expect(analysis.calls[4].builtinFactory).toBe(
        analysis.builtinFactoryCalls[5]
      );
    });

    it('detects ambient built-in factory calls without explicit importSource', () => {
      const source = [
        'const ambientApi = qraftAPIClient(services, callbacks);',
        'ambientApi.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/AmbientBuiltin.tsx', {
        clients: [{ names: ['other'] }],
      });

      expect(analysis.builtinFactoryCalls).toHaveLength(1);
      expect(analysis.builtinFactoryCalls[0].factoryName).toBe(
        'qraftAPIClient'
      );
      expect(analysis.builtinFactoryCalls[0].importSource).toBeUndefined();
      expect(analysis.calls).toHaveLength(1);
      expect(analysis.calls[0].builtinFactory).toBe(
        analysis.builtinFactoryCalls[0]
      );
    });

    it('propagates builtinFactory identity across multi-hop aliases, nested destructuring, chained declarators, inline factories, and modern opt-in calls', () => {
      const source = [
        "import { qraftAPIClient } from '@openapi-qraft/react';",
        '',
        'const qraft = qraftAPIClient(services, callbacks);',
        'const svc = qraft.pet;',
        'const op = svc.getPetById;',
        'const { pet: { updatePet } } = qraft;',
        'const chainedOp = qraftAPIClient(services, callbacks).store.getInventory;',
        '',
        'op.useQuery();',
        'updatePet.useMutation();',
        'chainedOp.fetchQuery();',
        'qraftAPIClient(services, callbacks).pet.findPetsByStatus.fetchQuery();',
        'op.queryOptions();',
      ].join('\n');

      const root = j(source);
      const analysis = analyzeClients(
        { j, root },
        '/repo/src/Propagation.tsx',
        createConfig({ clients: [{ names: ['unrelatedClient'] }] })
      );

      expect(analysis.builtinFactoryCalls).toHaveLength(3);
      const [rootOrigin, chainedOrigin, inlineOrigin] =
        analysis.builtinFactoryCalls;

      const byLocalName = new Map(
        analysis.bindings.map((binding) => [binding.localName, binding])
      );
      expect(byLocalName.get('qraft')?.builtinFactory).toBe(rootOrigin);
      expect(byLocalName.get('svc')?.builtinFactory).toBe(rootOrigin);
      expect(byLocalName.get('op')?.builtinFactory).toBe(rootOrigin);
      expect(byLocalName.get('updatePet')?.builtinFactory).toBe(rootOrigin);
      expect(byLocalName.get('chainedOp')?.builtinFactory).toBe(chainedOrigin);

      expect(analysis.calls).toHaveLength(4);
      expect(analysis.calls[0].builtinFactory).toBe(rootOrigin);
      expect(analysis.calls[1].builtinFactory).toBe(rootOrigin);
      expect(analysis.calls[2].builtinFactory).toBe(chainedOrigin);
      expect(analysis.calls[3].builtinFactory).toBe(inlineOrigin);
      expect(analysis.calls[3].rootSource).toBe('inlineFactory');

      const modernCallPath = root
        .find(j.CallExpression)
        .paths()
        .find((callPath) => {
          const callee = callPath.node.callee;
          return (
            j.MemberExpression.check(callee) &&
            j.Identifier.check(callee.property) &&
            callee.property.name === 'queryOptions'
          );
        });
      expect(modernCallPath).toBeDefined();
      if (modernCallPath) {
        const modernCall = analysis.matchCall(modernCallPath, {
          includeModern: true,
        });
        expect(modernCall?.category).toBe('modern');
        expect(modernCall?.builtinFactory).toBe(rootOrigin);
      }
    });

    it('excludes non-builtin factories, preCreated/named clients, and shadowed qraftAPIClient from builtinFactoryCalls', () => {
      const source = [
        "import preCreated from './client';",
        "import { createAPIClient, ctxApi } from './ctx';",
        '',
        'const customApi = createAPIClient();',
        'function Shadowed(qraftAPIClient: any) {',
        '  const local = qraftAPIClient(services, callbacks);',
        '  local.pet.getPetById.useQuery();',
        '}',
        '',
        'preCreated.pet.getPetById.useQuery();',
        'ctxApi.pet.getPetById.useQuery();',
        'customApi.pet.getPetById.useQuery();',
        'api.pet.getPetById.useQuery();',
      ].join('\n');

      const analysis = detect(source, '/repo/src/NonBuiltin.tsx', {
        clients: [
          {
            modules: [{ filePath: '/repo/src/client.ts', export: 'default' }],
          },
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            names: ['ctxApi'],
          },
          { names: ['api'] },
        ],
      });

      expect(analysis.builtinFactoryCalls).toHaveLength(0);
      expect(analysis.calls).toHaveLength(4);
      expect(
        analysis.calls.every((call) => call.builtinFactory === undefined)
      ).toBe(true);
      expect(
        analysis.bindings.every(
          (binding) => binding.builtinFactory === undefined
        )
      ).toBe(true);
    });
  });
});
