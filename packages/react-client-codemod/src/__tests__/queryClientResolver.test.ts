import type { ASTPath } from 'jscodeshift';
import type { FunctionNode } from '../ast/codemod.js';
import type { CodemodUserConfig } from '../config/types.js';
import type { QueryClientResolution } from '../transforms/migrate-to-options-and-filters/queryClientResolver.js';
import path from 'node:path';
import jscodeshiftModule from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { analyzeClients } from '../ast/clientDetector.js';
import { findHookScope, printSource } from '../ast/codemod.js';
import { loadCodemodConfig } from '../config/loadConfig.js';
import {
  addMissingQueryClientTodo,
  resolveQueryClientForHook,
  resolveQueryClientForImperative,
} from '../transforms/migrate-to-options-and-filters/queryClientResolver.js';
import {
  createTransformContext,
  resolveCallHookScope,
} from '../transforms/migrate-to-options-and-filters/transformContext.js';
import { createTempDir, writeTempConfig } from './testUtils.js';

const j = jscodeshiftModule.withParser('tsx');

function setupContext(
  source: string,
  userConfig: CodemodUserConfig = { clients: [{ names: ['api', 'qraft'] }] },
  filePath = '/repo/src/features/pets/PetCard.tsx'
) {
  const configPath = writeTempConfig(userConfig);
  const config = loadCodemodConfig({ config: configPath }, { cwd: '/repo' });
  const root = j(source);
  const analysis = analyzeClients({ j, root }, filePath, config);
  const ctx = createTransformContext({
    j,
    root,
    filePath,
    config,
    analysis,
  });
  return { ctx, root, analysis, config };
}

describe('queryClientResolver', () => {
  describe('resolveQueryClientForHook', () => {
    it('returns null when passToHooks is false and client is regular', () => {
      const source = [
        'export function PetCard({ petId }: { petId: number }) {',
        '  return api.pet.getPetById.useQuery({ path: { petId } });',
        '}',
      ].join('\n');
      const { ctx, analysis } = setupContext(source);
      const call = analysis.calls[0];
      const hookScope = resolveCallHookScope(j, call);

      expect(resolveQueryClientForHook(ctx, call, hookScope)).toBeNull();
      expect(ctx.isModified()).toBe(false);
    });

    it('resolves apiOptions!.queryClient for Context clients when queryClient.source is context', () => {
      const source = [
        "import { createAPIClient } from '@/api';",
        'const api = createAPIClient();',
        'export function PetCard({ petId }: { petId: number }) {',
        '  return api.pet.getPetById.useQuery({ path: { petId } });',
        '}',
      ].join('\n');
      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            contextComment: 'TODO(qraft): check context',
            importFrom: '@/api',
            queryClient: { source: 'context' },
          },
        ],
      });

      const call = analysis.calls[0];
      const hookScope = resolveCallHookScope(j, call);
      const expr = resolveQueryClientForHook(ctx, call, hookScope);

      expect(expr).not.toBeNull();
      expect(j(expr!).toSource()).toBe('apiOptions!.queryClient');
      const output = printSource({ j, root }, source);
      expect(output).toContain("import { useContext } from 'react';");
      expect(output).toContain(
        "import { createAPIClient, APIClientContext } from '@/api';"
      );
      expect(output).toContain('// TODO(qraft): check context');
      expect(output).toContain(
        'const apiOptions = useContext(APIClientContext);'
      );
      expect(output).not.toContain('useQueryClient');
    });

    it('injects useQueryClient() in hook mode with passToHooks, reuses existing hook call, and avoids TDZ', () => {
      const source = [
        "import { useQueryClient as useQC } from '@tanstack/react-query';",
        'export function ExistingHookComp({ petId }: { petId: number }) {',
        '  const qc = useQC();',
        '  return api.pet.getPetById.useQuery({ path: { petId } });',
        '}',
        'export const ConciseComp = ({ petId }: { petId: number }) =>',
        '  api.pet.getPetById.useQuery({ path: { petId } });',
        'export function TdzComp({ petId }: { petId: number }) {',
        '  const res = api.pet.getPetById.useQuery({ path: { petId } });',
        '  const queryClient = useQC();',
        '  return [res, queryClient];',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'useQueryClient',
              passToHooks: true,
              comment: 'TODO(qraft): verify hook QueryClient',
            },
          },
        ],
      });

      const [callExisting, callConcise, callTdz] = analysis.calls;

      const expr1 = resolveQueryClientForHook(
        ctx,
        callExisting,
        resolveCallHookScope(j, callExisting)
      );
      expect(j(expr1!).toSource()).toBe('qc');

      const expr2 = resolveQueryClientForHook(
        ctx,
        callConcise,
        resolveCallHookScope(j, callConcise)
      );
      expect(j(expr2!).toSource()).toBe('queryClient');

      const expr3 = resolveQueryClientForHook(
        ctx,
        callTdz,
        resolveCallHookScope(j, callTdz)
      );
      expect(j(expr3!).toSource()).toBe('queryClient2');

      const printed = printSource({ j, root }, source);
      expect(printed).toContain('const queryClient = useQC();');
      expect(printed).toContain('const queryClient2 = useQC();');
      expect(printed).toContain('// TODO(qraft): verify hook QueryClient');
    });

    it('imports named or default queryClient in import mode with passToHooks', () => {
      const source = [
        'export function PetCard({ petId }: { petId: number }) {',
        '  return api.pet.getPetById.useQuery({ path: { petId } });',
        '}',
      ].join('\n');

      // Named import + comment
      const namedSetup = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/queryClient',
              importName: 'sharedClient',
              passToHooks: true,
              comment: 'TODO(qraft): shared client',
            },
          },
        ],
      });
      const namedExpr = resolveQueryClientForHook(
        namedSetup.ctx,
        namedSetup.analysis.calls[0],
        resolveCallHookScope(j, namedSetup.analysis.calls[0])
      );
      expect(j(namedExpr!).toSource()).toBe('sharedClient');
      const namedPrinted = printSource({ j, root: namedSetup.root }, source);
      expect(namedPrinted).toContain(
        "import { sharedClient } from '@/lib/queryClient';"
      );
      expect(namedPrinted).toContain('// TODO(qraft): shared client');

      // Default import
      const defaultSetup = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/qc',
              importName: 'appClient',
              isDefault: true,
              passToHooks: true,
            },
          },
        ],
      });
      const defaultExpr = resolveQueryClientForHook(
        defaultSetup.ctx,
        defaultSetup.analysis.calls[0],
        resolveCallHookScope(j, defaultSetup.analysis.calls[0])
      );
      expect(j(defaultExpr!).toSource()).toBe('appClient');
      expect(printSource({ j, root: defaultSetup.root }, source)).toContain(
        "import appClient from '@/lib/qc';"
      );
    });

    it('reuses useQueryClient called via a @tanstack/react-query namespace import', () => {
      const source = [
        "import * as RQ from '@tanstack/react-query';",
        'export function NamespaceHookComp({ petId }: { petId: number }) {',
        '  const qc = RQ.useQueryClient();',
        '  return api.pet.getPetById.useQuery({ path: { petId } });',
        '}',
      ].join('\n');

      const { ctx, analysis } = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'useQueryClient',
              passToHooks: true,
            },
          },
        ],
      });
      const call = analysis.calls[0];
      const expr = resolveQueryClientForHook(
        ctx,
        call,
        resolveCallHookScope(j, call)
      );

      expect(expr).not.toBeNull();
      expect(j(expr!).toSource()).toBe('qc');
      expect(ctx.isModified()).toBe(false);
    });
  });

  describe('resolveQueryClientForImperative & addMissingQueryClientTodo', () => {
    it('reuses queryClient in lexical scope both inside and outside React without adding import comments', () => {
      const source = [
        'export async function loadPet({ queryClient }: { queryClient: QueryClient }, petId: number) {',
        '  return api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });',
        '}',
        'export function PetButton({ petId }: { petId: number }) {',
        '  const queryClient = useCustomClient();',
        '  const onClick = () => api.pet.getPetById.invalidateQueries();',
        '  return [queryClient, onClick];',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              importFrom: '@/lib/queryClient',
              comment: 'TODO(qraft): should not appear',
            },
          },
        ],
      });

      const res1: QueryClientResolution = resolveQueryClientForImperative(
        ctx,
        analysis.calls[0]
      );
      expect(res1.resolved).toBe(true);
      if (res1.resolved) {
        expect(res1.source).toBe('scope');
        expect(j(res1.expression).toSource()).toBe('queryClient');
      }

      const res2 = resolveQueryClientForImperative(ctx, analysis.calls[1]);
      expect(res2.resolved).toBe(true);
      if (res2.resolved) {
        expect(res2.source).toBe('scope');
        expect(j(res2.expression).toSource()).toBe('queryClient');
      }

      const output = printSource({ j, root }, source);
      expect(output).not.toContain('@/lib/queryClient');
      expect(output).not.toContain('should not appear');
    });

    it('does not reuse queryClient declared below sync render callbacks or React callbacks to avoid TDZ (H-B2)', () => {
      const source = [
        "import { useState, useMemo } from 'react';",
        "import { useQueryClient } from '@tanstack/react-query';",
        'export function UseStateTdz({ petId }: { petId: number }) {',
        '  const [cached] = useState(() => api.pet.getPetById.getQueryData({ path: { petId } }));',
        '  const queryClient = useQueryClient();',
        '  return [cached, queryClient];',
        '}',
        'export function UseMemoTdz({ petId }: { petId: number }) {',
        '  const val = useMemo(() => api.pet.getPetById.getQueryData({ path: { petId } }), [petId]);',
        '  const queryClient = useCustomClient();',
        '  return [val, queryClient];',
        '}',
        'export function CallbackTdz() {',
        '  const onClick = () => api.pet.getPetById.invalidateQueries();',
        '  const queryClient = useQueryClient();',
        '  return [onClick, queryClient];',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source);

      for (const call of analysis.calls) {
        const res = resolveQueryClientForImperative(ctx, call);
        expect(res.resolved).toBe(true);
        if (res.resolved) {
          expect(res.source).toBe('reactHook');
          expect(j(res.expression).toSource()).toBe('queryClient2');
        }
      }

      const output = printSource({ j, root }, source);
      const injectedMatches = output.match(
        /const queryClient2 = useQueryClient\(\);/g
      );
      expect(injectedMatches).toHaveLength(3);
    });

    it('treats pre-imported configured queryClient as imported so marker comments apply to every call', () => {
      const source = [
        "import { queryClient } from '@/lib/queryClient';",
        'export async function refreshPet(petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
        'export function PetActions({ petId }: { petId: number }) {',
        '  const onClick = () => {',
        '    void api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '  };',
        '  return onClick;',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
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
      });

      const res1 = resolveQueryClientForImperative(ctx, analysis.calls[0]);
      const res2 = resolveQueryClientForImperative(ctx, analysis.calls[1]);

      expect(res1).toMatchObject({ resolved: true, source: 'imported' });
      expect(res2).toMatchObject({ resolved: true, source: 'imported' });

      const printed = printSource({ j, root }, source);
      const commentMatches = printed.match(
        /\/\/ TODO\(qraft\): check queryClient/g
      );
      expect(commentMatches).toHaveLength(2);
    });

    it('reuses equivalent pre-existing import specifiers (such as .js extension) without duplicating or marking injected', () => {
      const source = [
        "import { queryClient } from '@/lib/queryClient.js';",
        'export async function refreshPet(petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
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
      });

      const res = resolveQueryClientForImperative(ctx, analysis.calls[0]);
      expect(res).toMatchObject({ resolved: true, source: 'imported' });
      if (res.resolved) {
        expect(j(res.expression).toSource()).toBe('queryClient');
      }
      expect(ctx.injectedQueryClientImports.size).toBe(0);

      const printed = printSource({ j, root }, source);
      expect(
        printed.match(/from '@\/lib\/queryClient(?:\.js)?'/g)
      ).toHaveLength(1);
      expect(printed).toContain('// TODO(qraft): check queryClient');
    });

    it('returns noQueryClientConfigured outside React when no scope/import exists and attaches idempotent TODO', () => {
      const source = [
        'export async function fetchOutside(petId: number) {',
        '  return api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source);
      const call = analysis.calls[0];

      expect(findHookScope(j, call.callPath)).toBeNull();
      const res = resolveQueryClientForImperative(ctx, call);
      expect(res).toEqual({
        resolved: false,
        reason: 'noQueryClientConfigured',
      });

      expect(addMissingQueryClientTodo(ctx, call)).toBe(true);
      expect(addMissingQueryClientTodo(ctx, call)).toBe(false);

      const printed = printSource({ j, root }, source);
      expect(printed).toContain(
        '// TODO(@openapi-qraft/codemod): configure clients[].queryClient.importFrom to migrate fetchQuery'
      );
    });

    it('resolves Context apiOptions!.queryClient inside React and falls back to importFrom outside React', () => {
      const source = [
        "import { createAPIClient } from '@/api';",
        'const api = createAPIClient();',
        'export function PetEditor() {',
        '  const onSave = () => api.pet.findPetsByStatus.invalidateQueries();',
        '  return onSave;',
        '}',
        'export function prefetchOutside(petId: number) {',
        '  return api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            factory: 'createAPIClient',
            context: 'APIClientContext',
            importFrom: '@/api',
            queryClient: {
              source: 'context',
              importFrom: '@/lib/fallbackQC',
              importName: 'fallbackQC',
              comment: 'TODO(qraft): check fallbackQC',
            },
          },
        ],
      });

      const resReact = resolveQueryClientForImperative(ctx, analysis.calls[0]);
      expect(resReact.resolved).toBe(true);
      if (resReact.resolved) {
        expect(resReact.source).toBe('contextApiOptions');
        expect(j(resReact.expression).toSource()).toBe(
          'apiOptions!.queryClient'
        );
      }
      const hookScope = findHookScope(
        j,
        analysis.calls[0].callPath
      ) as ASTPath<FunctionNode>;
      expect(hookScope).not.toBeNull();

      const resOutside = resolveQueryClientForImperative(
        ctx,
        analysis.calls[1]
      );
      expect(resOutside.resolved).toBe(true);
      if (resOutside.resolved) {
        expect(resOutside.source).toBe('imported');
        expect(j(resOutside.expression).toSource()).toBe('fallbackQC');
      }
      const printed = printSource({ j, root }, source);
      expect(printed).toContain(
        "import { fallbackQC } from '@/lib/fallbackQC';"
      );
      expect(printed).toContain('// TODO(qraft): check fallbackQC');
    });

    it('resolves relative queryClient.importFrom against configDir when configDir differs from cwd', () => {
      const cwd = createTempDir('qraft-qc-resolver-cwd-');
      const configDir = path.join(cwd, 'apps', 'web');
      const filePath = path.join(
        configDir,
        'src',
        'features',
        'pets',
        'PetCard.tsx'
      );
      const configPath = writeTempConfig(
        {
          clients: [
            {
              names: ['api'],
              queryClient: {
                source: 'import',
                importFrom: './src/lib/queryClient',
                importName: 'queryClient',
                comment: 'TODO(qraft): check queryClient',
              },
            },
          ],
        },
        { dir: configDir }
      );
      const config = loadCodemodConfig({ config: configPath }, { cwd });

      expect(config.cwd).toBe(cwd);
      expect(config.configDir).toBe(configDir);

      // Case A: default importName matching via checkProgramStatementsForQueryClient + findVisibleConfiguredImport
      const sourceDefaultName = [
        "import { queryClient } from '../../lib/queryClient.js';",
        'export async function refreshPet(petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');
      const rootA = j(sourceDefaultName);
      const analysisA = analyzeClients({ j, root: rootA }, filePath, config);
      const ctxA = createTransformContext({
        j,
        root: rootA,
        filePath,
        config,
        analysis: analysisA,
      });

      const resA = resolveQueryClientForImperative(ctxA, analysisA.calls[0]);
      expect(resA).toMatchObject({ resolved: true, source: 'imported' });
      if (resA.resolved) {
        expect(j(resA.expression).toSource()).toBe('queryClient');
      }
      expect(ctxA.injectedQueryClientImports.size).toBe(0);
      const printedA = printSource({ j, root: rootA }, sourceDefaultName);
      expect(
        printedA.match(/from '\.\.\/\.\.\/lib\/queryClient\.js'/g)
      ).toHaveLength(1);
      expect(printedA).not.toContain("'./src/lib/queryClient'");
      expect(printedA).toContain('// TODO(qraft): check queryClient');

      // Case B: aliased import matching via findVisibleConfiguredImport
      const sourceAliased = [
        "import { queryClient as existingQc } from '../../lib/queryClient.js';",
        'export async function refreshPet(petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');
      const rootB = j(sourceAliased);
      const analysisB = analyzeClients({ j, root: rootB }, filePath, config);
      const ctxB = createTransformContext({
        j,
        root: rootB,
        filePath,
        config,
        analysis: analysisB,
      });

      const resB = resolveQueryClientForImperative(ctxB, analysisB.calls[0]);
      expect(resB).toMatchObject({ resolved: true, source: 'imported' });
      if (resB.resolved) {
        expect(j(resB.expression).toSource()).toBe('existingQc');
      }
      expect(ctxB.injectedQueryClientImports.size).toBe(0);
      const printedB = printSource({ j, root: rootB }, sourceAliased);
      expect(
        printedB.match(/from '\.\.\/\.\.\/lib\/queryClient\.js'/g)
      ).toHaveLength(1);
      expect(printedB).not.toContain("'./src/lib/queryClient'");
      expect(printedB).toContain('// TODO(qraft): check queryClient');
    });

    it('isolates per-client QueryClient resolution when multiple clients share a React component', () => {
      const config: CodemodUserConfig = {
        clients: [
          {
            names: ['petsApi'],
            queryClient: { source: 'useQueryClient' },
          },
          {
            names: ['storeApi'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/storeQueryClient',
              importName: 'queryClient',
            },
          },
        ],
      };

      // Order 1: useQueryClient client first, import client second
      const useHookFirstSource = [
        'export function MultiClientA() {',
        '  const a = petsApi.pet.findPetsByStatus.getQueryData();',
        '  const b = storeApi.store.getInventory.getQueryData();',
        '  return [a, b];',
        '}',
      ].join('\n');
      const firstSetup = setupContext(useHookFirstSource, config);
      const resA1 = resolveQueryClientForImperative(
        firstSetup.ctx,
        firstSetup.analysis.calls[0]
      );
      const resA2 = resolveQueryClientForImperative(
        firstSetup.ctx,
        firstSetup.analysis.calls[1]
      );
      expect(resA1).toMatchObject({ resolved: true, source: 'reactHook' });
      expect(resA2).toMatchObject({ resolved: true, source: 'imported' });
      const printedA = printSource(
        { j, root: firstSetup.root },
        useHookFirstSource
      );
      expect(printedA).toContain('const queryClient = useQueryClient();');
      expect(printedA).toContain(
        "import { queryClient as queryClient2 } from '@/lib/storeQueryClient';"
      );

      // Order 2: import client first, useQueryClient client second
      const importFirstSource = [
        'export function MultiClientB() {',
        '  const a = storeApi.store.getInventory.getQueryData();',
        '  const b = petsApi.pet.findPetsByStatus.getQueryData();',
        '  return [a, b];',
        '}',
      ].join('\n');
      const secondSetup = setupContext(importFirstSource, config);
      const resB1 = resolveQueryClientForImperative(
        secondSetup.ctx,
        secondSetup.analysis.calls[0]
      );
      const resB2 = resolveQueryClientForImperative(
        secondSetup.ctx,
        secondSetup.analysis.calls[1]
      );
      expect(resB1).toMatchObject({ resolved: true, source: 'imported' });
      if (resB1.resolved) {
        expect(j(resB1.expression).toSource()).toBe('queryClient');
      }
      expect(resB2).toMatchObject({ resolved: true, source: 'reactHook' });
      if (resB2.resolved) {
        expect(j(resB2.expression).toSource()).toBe('queryClient2');
      }
      const printedB = printSource(
        { j, root: secondSetup.root },
        importFirstSource
      );
      expect(printedB).toContain(
        "import { queryClient } from '@/lib/storeQueryClient';"
      );
      expect(printedB).toContain('const queryClient2 = useQueryClient();');
    });

    it('reuses lexical queryClient declared in ClassMethod params and CatchClause params', () => {
      const source = [
        'export class PetService {',
        '  async refresh(queryClient: QueryClient, petId: number) {',
        '    return api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });',
        '  }',
        '}',
        'export function recoverPet(petId: number) {',
        '  try {',
        "    throw new Error('offline');",
        '  } catch (queryClient) {',
        '    return api.pet.getPetById.getQueryData({ path: { petId } });',
        '  }',
        '}',
      ].join('\n');

      const { ctx, analysis } = setupContext(source);

      for (const call of analysis.calls) {
        const res = resolveQueryClientForImperative(ctx, call);
        expect(res.resolved).toBe(true);
        if (res.resolved) {
          expect(res.source).toBe('scope');
          expect(j(res.expression).toSource()).toBe('queryClient');
        }
      }
    });

    it('ignores local useQueryClient() and lexical queryClient in scope when queryClient.source is import', () => {
      const source = [
        "import { useQueryClient } from '@tanstack/react-query';",
        'export function PetPanel({ petId }: { petId: number }) {',
        '  const queryClient = useQueryClient();',
        '  const query = api.pet.getPetById.useQuery({ path: { petId } });',
        '  const cached = api.pet.getPetById.getQueryData({ path: { petId } });',
        '  return [queryClient, query, cached];',
        '}',
        'export async function loadPet(queryClient: QueryClient, petId: number) {',
        '  return api.pet.getPetById.fetchQuery({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/queryClient',
              importName: 'queryClient',
              passToHooks: true,
              comment: 'TODO(qraft): shared client',
            },
          },
        ],
      });

      const hookExpr = resolveQueryClientForHook(
        ctx,
        analysis.calls[0],
        resolveCallHookScope(j, analysis.calls[0])
      );
      expect(hookExpr).not.toBeNull();
      expect(j(hookExpr!).toSource()).toBe('queryClient2');

      const impInHook = resolveQueryClientForImperative(ctx, analysis.calls[1]);
      expect(impInHook).toMatchObject({ resolved: true, source: 'imported' });
      if (impInHook.resolved) {
        expect(j(impInHook.expression).toSource()).toBe('queryClient2');
      }

      const impOutside = resolveQueryClientForImperative(
        ctx,
        analysis.calls[2]
      );
      expect(impOutside).toMatchObject({ resolved: true, source: 'imported' });
      if (impOutside.resolved) {
        expect(j(impOutside.expression).toSource()).toBe('queryClient2');
      }

      const printed = printSource({ j, root }, source);
      expect(printed).toContain(
        "import { queryClient as queryClient2 } from '@/lib/queryClient';"
      );
      expect(printed).toContain('const queryClient = useQueryClient();');
      expect(printed.match(/\/\/ TODO\(qraft\): shared client/g)).toHaveLength(
        3
      );
    });

    it('aliases pre-imported configured queryClient when shadowed by local useQueryClient() in import mode', () => {
      const source = [
        "import { useQueryClient } from '@tanstack/react-query';",
        "import { queryClient } from '@/lib/queryClient';",
        'export function ShadowedComp({ petId }: { petId: number }) {',
        '  const queryClient = useQueryClient();',
        '  const cached = api.pet.getPetById.getQueryData({ path: { petId } });',
        '  return [queryClient, cached];',
        '}',
        'export function UnshadowedComp({ petId }: { petId: number }) {',
        '  return api.pet.getPetById.getQueryData({ path: { petId } });',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/queryClient',
              importName: 'queryClient',
            },
          },
        ],
      });

      const shadowedRes = resolveQueryClientForImperative(
        ctx,
        analysis.calls[0]
      );
      expect(shadowedRes).toMatchObject({ resolved: true, source: 'imported' });
      if (shadowedRes.resolved) {
        expect(j(shadowedRes.expression).toSource()).toBe('queryClient2');
      }

      const unshadowedRes = resolveQueryClientForImperative(
        ctx,
        analysis.calls[1]
      );
      expect(unshadowedRes).toMatchObject({
        resolved: true,
        source: 'imported',
      });
      if (unshadowedRes.resolved) {
        expect(j(unshadowedRes.expression).toSource()).toBe('queryClient');
      }

      const printed = printSource({ j, root }, source);
      expect(printed).toContain('queryClient as queryClient2');
    });

    it('re-checks shadowing for an existing useQueryClient() binding across multiple calls in the same hook scope', () => {
      const source = [
        "import { useQueryClient } from '@tanstack/react-query';",
        'export function MixedShadowComp({ petId }: { petId: number }) {',
        '  const qc = useQueryClient();',
        '  const first = api.pet.getPetById.getQueryData({ path: { petId } });',
        '  const run = (qc: string) => {',
        '    void qc;',
        '    return api.pet.getPetById.getQueryData({ path: { petId } });',
        '  };',
        '  return [qc, first, run];',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source);

      const res1 = resolveQueryClientForImperative(ctx, analysis.calls[0]);
      expect(res1).toMatchObject({ resolved: true, source: 'reactHook' });
      if (res1.resolved) {
        expect(j(res1.expression).toSource()).toBe('qc');
      }

      const res2 = resolveQueryClientForImperative(ctx, analysis.calls[1]);
      expect(res2).toMatchObject({ resolved: true, source: 'reactHook' });
      if (res2.resolved) {
        expect(j(res2.expression).toSource()).toBe('queryClient');
      }

      const printed = printSource({ j, root }, source);
      expect(printed).toContain('const queryClient = useQueryClient();');
    });

    it('computes file-relative specifiers for newly inserted relative queryClient.importFrom and merges aliased equivalents', () => {
      const cwd = createTempDir('qraft-qc-relative-insert-');
      const configDir = path.join(cwd, 'apps', 'web');
      const filePath = path.join(
        configDir,
        'src',
        'features',
        'pets',
        'PetCard.tsx'
      );
      const relativeConfigPath = writeTempConfig(
        {
          clients: [
            {
              names: ['api'],
              queryClient: {
                source: 'import',
                importFrom: './src/lib/queryClient',
                importName: 'queryClient',
              },
            },
          ],
        },
        { dir: configDir }
      );
      const relativeConfig = loadCodemodConfig(
        { config: relativeConfigPath },
        { cwd }
      );

      // Case A: inserting a brand-new relative import produces ../../lib/queryClient
      const freshSource = [
        'export async function refreshPet(petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');
      const rootA = j(freshSource);
      const analysisA = analyzeClients(
        { j, root: rootA },
        filePath,
        relativeConfig
      );
      const ctxA = createTransformContext({
        j,
        root: rootA,
        filePath,
        config: relativeConfig,
        analysis: analysisA,
      });
      const resA = resolveQueryClientForImperative(ctxA, analysisA.calls[0]);
      expect(resA).toMatchObject({ resolved: true, source: 'imported' });
      if (resA.resolved) {
        expect(j(resA.expression).toSource()).toBe('queryClient');
      }
      const printedA = printSource({ j, root: rootA }, freshSource);
      expect(printedA).toContain(
        "import { queryClient } from '../../lib/queryClient';"
      );
      expect(printedA).not.toContain("'./src/lib/queryClient'");

      // Case B: aliasing when shadowed against existing relative .js import merges into it
      const shadowedRelativeSource = [
        "import { queryClient } from '../../lib/queryClient.js';",
        'export async function refreshPet(queryClient: QueryClient, petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');
      const rootB = j(shadowedRelativeSource);
      const analysisB = analyzeClients(
        { j, root: rootB },
        filePath,
        relativeConfig
      );
      const ctxB = createTransformContext({
        j,
        root: rootB,
        filePath,
        config: relativeConfig,
        analysis: analysisB,
      });
      const resB = resolveQueryClientForImperative(ctxB, analysisB.calls[0]);
      expect(resB).toMatchObject({ resolved: true, source: 'imported' });
      if (resB.resolved) {
        expect(j(resB.expression).toSource()).toBe('queryClient2');
      }
      const printedB = printSource({ j, root: rootB }, shadowedRelativeSource);
      expect(
        printedB.match(/from '\.\.\/\.\.\/lib\/queryClient\.js'/g)
      ).toHaveLength(1);
      expect(printedB).toContain(
        "import { queryClient, queryClient as queryClient2 } from '../../lib/queryClient.js';"
      );

      // Case C: aliasing when shadowed against existing alias .js import merges into it
      const shadowedAliasSource = [
        "import { queryClient } from '@/lib/queryClient.js';",
        'export async function refreshPet(queryClient: QueryClient, petId: number) {',
        '  await api.pet.getPetById.invalidateQueries({ parameters: { path: { petId } } });',
        '}',
      ].join('\n');
      const aliasSetup = setupContext(shadowedAliasSource, {
        clients: [
          {
            names: ['api'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/queryClient',
              importName: 'queryClient',
            },
          },
        ],
      });
      const resC = resolveQueryClientForImperative(
        aliasSetup.ctx,
        aliasSetup.analysis.calls[0]
      );
      expect(resC).toMatchObject({ resolved: true, source: 'imported' });
      if (resC.resolved) {
        expect(j(resC.expression).toSource()).toBe('queryClient2');
      }
      const printedC = printSource(
        { j, root: aliasSetup.root },
        shadowedAliasSource
      );
      expect(
        printedC.match(/from '@\/lib\/queryClient(?:\.js)?'/g)
      ).toHaveLength(1);
      expect(printedC).toContain(
        "import { queryClient, queryClient as queryClient2 } from '@/lib/queryClient.js';"
      );
    });

    it('does not reuse another client configured QueryClient import when resolving a useQueryClient client', () => {
      const source = [
        "import { queryClient } from '@/lib/storeQueryClient';",
        'export function PetPanel() {',
        '  const a = petsApi.pet.findPetsByStatus.getQueryData();',
        '  return [queryClient, a];',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source, {
        clients: [
          {
            names: ['petsApi'],
            queryClient: { source: 'useQueryClient' },
          },
          {
            names: ['storeApi'],
            queryClient: {
              source: 'import',
              importFrom: '@/lib/storeQueryClient',
              importName: 'queryClient',
            },
          },
        ],
      });

      const res = resolveQueryClientForImperative(ctx, analysis.calls[0]);
      expect(res).toMatchObject({ resolved: true, source: 'reactHook' });
      if (res.resolved) {
        expect(j(res.expression).toSource()).toBe('queryClient2');
      }

      const printed = printSource({ j, root }, source);
      expect(printed).toContain('const queryClient2 = useQueryClient();');
    });

    it('blocks outer queryClient when a post-call local var queryClient shadows it at runtime', () => {
      const source = [
        'const queryClient = createSharedClient();',
        'export function PetCard({ petId }: { petId: number }) {',
        '  const cached = api.pet.getPetById.getQueryData({ path: { petId } });',
        '  var queryClient = getLocalClient();',
        '  return [cached, queryClient];',
        '}',
        'export function loadPet(petId: number) {',
        '  const cached = api.pet.getPetById.getQueryData({ path: { petId } });',
        '  var queryClient = getLocalClient();',
        '  return [cached, queryClient];',
        '}',
      ].join('\n');

      const { ctx, root, analysis } = setupContext(source);

      const hookRes = resolveQueryClientForImperative(ctx, analysis.calls[0]);
      expect(hookRes).toMatchObject({ resolved: true, source: 'reactHook' });
      if (hookRes.resolved) {
        expect(j(hookRes.expression).toSource()).toBe('queryClient2');
      }

      const plainRes = resolveQueryClientForImperative(ctx, analysis.calls[1]);
      expect(plainRes).toEqual({
        resolved: false,
        reason: 'noQueryClientConfigured',
      });

      const printed = printSource({ j, root }, source);
      expect(printed).toContain('const queryClient2 = useQueryClient();');
    });
  });
});
