import type { NodePath, Scope } from '@babel/traverse';
import type { QraftModuleAccess } from '../resolvers/common.js';
import type { DiagnosticReporter } from './diagnostics.js';
import type { GeneratedMetadataCache } from './generated-metadata.js';
import type {
  ClientBinding,
  ClientEntrypoint,
  CreateImportEntry,
  DiagnosticReason,
  GeneratedClientInfo,
  GeneratedClientMetadata,
  GeneratedFactoryEntrypoint,
  GeneratedInfoRequest,
  InlineCallbackImportRequest,
  InlineImportRequest,
  OperationImportInfo,
  OperationUsage,
  PrecreatedClientEntrypoint,
  QraftTreeShakeOptions,
  RuntimeArgument,
  RuntimeLocalNames,
  SchemaUsage,
  TransformState,
} from './types.js';
import { parse } from '@babel/parser';
import * as traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import { resolveDefaultExport } from '../interop/resolve-default-export.js';
import { createTraceableQraftModuleAccess } from '../resolvers/common.js';
import {
  getStaticMemberPath,
  getStaticMemberRoot,
  getUsageScopeKey,
  isCallCallee,
  isExpression,
  isMutationTarget,
  isPureArgumentExpression,
  isRuntimeArgument,
  isSupportedFactoryCallArity,
  unwrapTransparentExpression,
} from './ast-utils.js';
import {
  callbackNeedsOptions,
  callbackNeedsReactRuntime,
  callbackNeedsRuntimeContext,
  isSupportedCallbackName,
} from './callbacks.js';
import { createDiagnosticReporter } from './diagnostics.js';
import { normalizeEntrypoints } from './entrypoints.js';
import {
  matchesConfiguredBinding,
  readExportedDeclarationChain,
} from './exported-declarations.js';
import { getGeneratedInfoKey } from './generated-info-key.js';
import { inspectGeneratedEntrypoints } from './generated-metadata.js';
import {
  applyConfiguredImportExtension,
  composeServiceOperationImportPath,
  normalizeResolvedId,
  resolvePrecreatedOptionsImportPath,
} from './path-rendering.js';

const traverse =
  resolveDefaultExport<(typeof import('@babel/traverse'))['default']>(
    traverseModule
  );

type EntrypointUseSignal = {
  key: string;
  bindingNode: t.Node;
  factoryCallbacks?: GeneratedFactoryEntrypoint['factoryCallbacks'];
  reactContext?: GeneratedFactoryEntrypoint['reactContext'];
};

/**
 * Parse the source, resolve the configured clients, and collect everything the
 * mutation phase needs without changing the AST.
 *
 * The returned state separates the discovered work into concrete buckets:
 * - `clients`: bindings for discovered client variables
 * - `namedUsages`: matched client method calls that already have a local client
 * - `inlineUsages`: inline `createAPIClient(...)` call sites that need rewrite
 * - `schemaUsages`: `.schema` accesses that rewrite directly to operations
 *
 * The state also carries the bookkeeping needed by the mutator to insert
 * imports, generate optimized clients, and clean up dead declarations.
 *
 * @example
 * ```ts
 * const source = `
 * import { createAPIClient } from './api';
 *
 * const api = createAPIClient();
 *
 * export function App() {
 *   api.pets.getPets.useQuery();
 * }
 * `;
 *
 * const state = await createTransformState(source, id, options);
 *
 * state.clients[0]
 * // {
 * //   name: 'api',
 * //   mode: { type: 'context' },
 * //   ...
 * // }
 *
 * state.namedUsages[0]
 * // {
 * //   client: { name: 'api' },
 * //   serviceName: 'pets',
 * //   operationName: 'getPets',
 * //   callbackName: 'useQuery',
 * //   ...
 * // }
 * ```
 *
 * @example
 * ```ts
 * const source = `
 * import { client } from './client';
 *
 * export function App() {
 *   client.pets.getPets.useQuery();
 * }
 * `;
 *
 * const state = await createTransformState(source, id, options);
 *
 * state.clients[0]
 * // {
 * //   name: 'client',
 * //   mode: { type: 'precreated' },
 * //   ...
 * // }
 *
 * state.namedUsages[0]
 * // {
 * //   client: { name: 'client' },
 * //   serviceName: 'pets',
 * //   operationName: 'getPets',
 * //   callbackName: 'useQuery',
 * //   ...
 * // }
 * ```
 */
export async function createTransformState(
  code: string,
  id: string,
  options: QraftTreeShakeOptions,
  moduleAccess: QraftModuleAccess,
  generatedMetadataCache?: GeneratedMetadataCache
): Promise<TransformState> {
  const traceableModuleAccess = createTraceableQraftModuleAccess(moduleAccess);
  const resolveModule = traceableModuleAccess.resolve;
  const entrypoints = normalizeEntrypoints(options);
  const generatedFactoryEntrypoints = entrypoints.filter(
    (entrypoint) => entrypoint.kind === 'generatedFactory'
  );
  const precreatedEntrypoints = entrypoints.filter(
    (entrypoint) => entrypoint.kind === 'precreatedClient'
  );
  const diagnostics = createDiagnosticReporter(options);
  const generatedMetadata = await inspectGeneratedEntrypoints({
    importerId: id,
    entrypoints,
    moduleAccess: traceableModuleAccess,
    cache: generatedMetadataCache,
  });
  const configuredFactoryNames = new Set(
    generatedFactoryEntrypoints.map(
      (entrypoint) => entrypoint.factory.exportName
    )
  );

  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['jsx', 'typescript'],
  });
  const fileBindingNames = getAllBindingNames(ast);
  const programScope = getProgramScope(ast);
  if (!programScope) {
    return emptyTransformState(ast);
  }
  const activeProgramScope = programScope;

  const factoryResolvedIds = new Map<
    GeneratedFactoryEntrypoint,
    string | null
  >();
  for (const entrypoint of generatedFactoryEntrypoints) {
    const resolved = await resolveFactoryModule(
      entrypoint.factory.moduleSpecifier,
      id,
      resolveModule
    );
    factoryResolvedIds.set(
      entrypoint,
      resolved ? normalizeResolvedId(resolved) : null
    );
  }
  const precreatedClientResolvedIds = new Map<
    PrecreatedClientEntrypoint,
    string | null
  >();
  for (const precreated of precreatedEntrypoints) {
    precreatedClientResolvedIds.set(
      precreated,
      await resolveFactoryModule(
        precreated.client.moduleSpecifier,
        id,
        resolveModule
      )
    );
  }

  const createImports = new Map<string, CreateImportEntry>();
  const factoryImportSignals = new Map<string, EntrypointUseSignal>();
  const precreatedImportSignals = new Map<string, EntrypointUseSignal>();
  const generatedInfoByImport = new Map<string, GeneratedClientInfo | null>();
  seedGeneratedInfoByImport(
    generatedInfoByImport,
    generatedMetadata.metadataByEntrypointKey,
    id,
    entrypoints,
    factoryResolvedIds
  );

  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node)) continue;
    const source = node.source.value;
    let resolvedAbs: string | null | undefined;
    let resolvedId: string | null | undefined;

    for (const specifier of node.specifiers) {
      if (
        !t.isImportSpecifier(specifier) ||
        !t.isIdentifier(specifier.imported) ||
        !t.isIdentifier(specifier.local)
      ) {
        continue;
      }
      const importedName = specifier.imported.name;
      const matchingEntrypoints = generatedFactoryEntrypoints.filter(
        (entrypoint) => entrypoint.factory.exportName === importedName
      );
      if (matchingEntrypoints.length === 0) continue;

      if (resolvedAbs === undefined) {
        resolvedAbs = (await resolveModule(source, id)) ?? null;
        resolvedId = resolvedAbs ? normalizeResolvedId(resolvedAbs) : null;
      }
      const matchedBySource = matchingEntrypoints.find((entrypoint) =>
        entrypointModuleMatchesImportSource(
          entrypoint.factory.moduleSpecifier,
          source,
          factoryResolvedIds.get(entrypoint) ?? null,
          resolvedId ?? null
        )
      );
      let matched: GeneratedFactoryEntrypoint | null = matchedBySource ?? null;
      if (!matched && resolvedAbs) {
        matched = await matchGeneratedFactoryEntrypointByImport({
          importedName,
          importLoadId: resolvedAbs,
          importResolvedId: resolvedId ?? normalizeResolvedId(resolvedAbs),
          candidates: matchingEntrypoints,
          metadataByEntrypointKey: generatedMetadata.metadataByEntrypointKey,
          factoryResolvedIds,
          moduleAccess: traceableModuleAccess,
        });
      }
      if (!matched) continue;

      factoryImportSignals.set(specifier.local.name, {
        key: matched.key,
        bindingNode: specifier.local,
        factoryCallbacks: matched.factoryCallbacks,
        reactContext: matched.reactContext,
      });

      if (resolvedAbs) {
        const createImportPath = resolvedId ?? normalizeResolvedId(resolvedAbs);
        const generatedInfo = generatedInfoByEntrypoint(
          generatedMetadata.metadataByEntrypointKey,
          matched.key,
          id
        );
        createImports.set(specifier.local.name, {
          sourceSpecifier: source,
          factoryFile: createImportPath,
          factoryLoadId: resolvedAbs,
          entrypointKey: matched.key,
          entrypoint: matched,
          bindingNode: specifier.local,
        });
        generatedInfoByImport.set(
          getGeneratedInfoKey(createImportPath, matched.key),
          generatedInfo
        );
      }
    }

    for (const specifier of node.specifiers) {
      if (
        !t.isImportSpecifier(specifier) &&
        !t.isImportDefaultSpecifier(specifier)
      ) {
        continue;
      }
      if (!t.isIdentifier(specifier.local)) {
        continue;
      }
      const importedName = t.isImportDefaultSpecifier(specifier)
        ? 'default'
        : t.isIdentifier(specifier.imported)
          ? specifier.imported.name
          : specifier.imported.value;
      const importResolvedId =
        resolvedId === undefined
          ? normalizeOptionalResolvedId(await resolveModule(source, id))
          : resolvedId;

      for (const precreated of precreatedEntrypoints) {
        if (precreated.client.exportName !== importedName) continue;
        if (
          !entrypointModuleMatchesImportSource(
            precreated.client.moduleSpecifier,
            source,
            precreatedClientResolvedIds.get(precreated) ?? null,
            importResolvedId
          )
        )
          continue;

        precreatedImportSignals.set(specifier.local.name, {
          key: precreated.key,
          bindingNode: specifier.local,
        });
      }
    }
  }

  const exportedClientBindingNodes = collectExportedClientBindingNodes(
    ast,
    activeProgramScope
  );
  const exportedFactoryCallNodes = collectExportedFactoryCallNodes(ast);

  const usedEntrypointKeys = collectUsedEntrypointKeys(
    ast,
    factoryImportSignals,
    precreatedImportSignals,
    exportedClientBindingNodes,
    exportedFactoryCallNodes
  );

  reportUsedUnresolvedEntrypoints(
    diagnostics,
    generatedMetadata.reasons,
    usedEntrypointKeys
  );

  const declarationBailoutReasons: DiagnosticReason[] = [];
  const priorityBailoutReasons: DiagnosticReason[] = [];
  const usageBailoutReasons: DiagnosticReason[] = [];
  let nextClientBindingId = 1;
  const allocateClientBindingId = () => nextClientBindingId++;

  const clients: ClientBinding[] = [];
  clients.push(
    ...(await findPrecreatedClients(
      ast,
      id,
      precreatedEntrypoints,
      generatedMetadata.metadataByEntrypointKey,
      traceableModuleAccess,
      activeProgramScope,
      exportedClientBindingNodes,
      declarationBailoutReasons,
      allocateClientBindingId,
      diagnostics
    ))
  );
  const operationImports = new Map<string, OperationImportInfo>();
  const importLocalNames = new Map<string, string>();
  const reservedImportLocalNames = new Set<string>();

  const reactRuntimeImportLocalName = getOrCreateProgramImportLocalName(
    activeProgramScope,
    importLocalNames,
    reservedImportLocalNames,
    '@openapi-qraft/react:qraftReactAPIClient',
    'qraftReactAPIClient',
    fileBindingNames
  );
  const apiRuntimeImportLocalName = getOrCreateProgramImportLocalName(
    activeProgramScope,
    importLocalNames,
    reservedImportLocalNames,
    '@openapi-qraft/react:qraftAPIClient',
    'qraftAPIClient',
    fileBindingNames
  );
  const runtimeLocalNames = {
    api: apiRuntimeImportLocalName,
    react: reactRuntimeImportLocalName,
  } satisfies RuntimeLocalNames;

  traverse(ast, {
    VariableDeclarator(variablePath) {
      const init = variablePath.node.init;
      const unwrappedInit = unwrapTransparentExpression(init);
      if (
        !unwrappedInit ||
        (!t.isCallExpression(unwrappedInit) &&
          !t.isOptionalCallExpression(unwrappedInit))
      ) {
        return;
      }
      if (!t.isIdentifier(unwrappedInit.callee)) return;

      const createImport = createImports.get(unwrappedInit.callee.name);
      const factorySignal = factoryImportSignals.get(unwrappedInit.callee.name);
      const factoryBindingNode =
        createImport?.bindingNode ?? factorySignal?.bindingNode;
      if (!factoryBindingNode) return;
      if (
        variablePath.scope.getBinding(unwrappedInit.callee.name)?.identifier !==
        factoryBindingNode
      ) {
        return;
      }

      const entrypointKey = createImport?.entrypointKey ?? factorySignal?.key;

      if (
        variablePath.parentPath.parentPath?.isExportNamedDeclaration() ||
        variablePath.parentPath.parentPath?.isExportDefaultDeclaration() ||
        (t.isIdentifier(variablePath.node.id) &&
          exportedClientBindingNodes.has(variablePath.node.id))
      ) {
        exportedFactoryCallNodes.add(unwrappedInit);
        diagnostics.ordinarySkip({
          layer: 'usage-collection',
          code: 'exported-client-declaration',
          message: 'Exported client declarations are skipped.',
          entrypointKey,
        });
        return;
      }

      if (
        !init ||
        (!t.isCallExpression(init) && !t.isOptionalCallExpression(init))
      ) {
        return;
      }

      if (t.isOptionalCallExpression(init)) {
        declarationBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-optional-chaining',
          message:
            'Optional chaining on Qraft client factory call is not supported for tree-shaking.',
          entrypointKey,
        });
        return;
      }

      if (!t.isIdentifier(variablePath.node.id)) {
        declarationBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-destructured-client',
          message:
            'Destructuring a Qraft client factory result is not supported for tree-shaking.',
          entrypointKey,
        });
        return;
      }

      const clientBinding = variablePath.scope.getBinding(
        variablePath.node.id.name
      );
      if (clientBinding && !clientBinding.constant) {
        declarationBailoutReasons.push({
          layer: 'usage-collection',
          code: 'reassigned-client-binding',
          message: `Cannot optimize reassigned Qraft client binding "${variablePath.node.id.name}".`,
          entrypointKey,
        });
        return;
      }

      const factoryCallbacks =
        createImport?.entrypoint.factoryCallbacks ??
        factorySignal?.factoryCallbacks;
      const args = init.arguments;
      if (args.length === 0) {
        if (!createImport) return;
        const createImportPath = createImport.factoryFile;
        const generatedInfo = generatedInfoByImport.get(
          getGeneratedInfoKey(createImportPath, createImport.entrypoint.key)
        );
        const hasConfiguredReactContext =
          createImport.entrypoint.kind === 'generatedFactory' &&
          createImport.entrypoint.reactContext !== null;
        const mode = hasConfiguredReactContext
          ? ({ type: 'context' } as const)
          : ({ type: 'none' } as const);
        const runtimeInput =
          hasConfiguredReactContext &&
          generatedInfo?.contextName &&
          generatedInfo.contextImportPath
            ? {
                kind: 'context' as const,
                context: {
                  exportName: generatedInfo.contextName,
                  moduleSpecifier: generatedInfo.contextImportPath,
                  importExtension: '',
                },
              }
            : { kind: 'none' as const };
        clients.push({
          bindingId: allocateClientBindingId(),
          name: variablePath.node.id.name,
          clientSourceKey: getClientSourceKey(
            createImportPath,
            createImport.entrypoint.key,
            mode
          ),
          createImportPath,
          createImportLoadId: createImport.factoryLoadId,
          entrypointKey: createImport.entrypoint.key,
          entrypoint: createImport.entrypoint,
          bindingNode: variablePath.node.id,
          declarationScope: variablePath.parentPath.scope,
          runtimeInput,
          localInitPath: variablePath,
          mode,
        });
        return;
      }

      if (args.length === 1) {
        const firstArg = args[0];
        if (factoryCallbacks !== 'partial' && t.isSpreadElement(firstArg)) {
          declarationBailoutReasons.push({
            layer: 'usage-collection',
            code: 'unsupported-factory-spread-argument',
            message:
              'Spread arguments on non-partial client factory calls are not supported for tree-shaking.',
            entrypointKey,
          });
          return;
        }
        if (
          !(factoryCallbacks === 'partial'
            ? isRuntimeArgument(firstArg)
            : isExpression(firstArg)) ||
          !isRuntimeArgument(firstArg)
        ) {
          declarationBailoutReasons.push({
            layer: 'usage-collection',
            code: 'unsupported-factory-arity',
            message: 'Unsupported client factory call arguments.',
            entrypointKey,
          });
          return;
        }
        if (!createImport) return;
        const createImportPath = createImport.factoryFile;
        const runtimeInput =
          factoryCallbacks === 'partial'
            ? {
                kind: 'callbacksOrOptionsExpression' as const,
                expression: t.cloneNode(firstArg, true),
              }
            : {
                kind: 'optionsExpression' as const,
                expression: t.cloneNode(firstArg, true),
              };
        const mode =
          factoryCallbacks === 'partial'
            ? {
                type: 'callbacksOrOptions' as const,
                callbacksOrOptionsExpression: t.cloneNode(firstArg, true),
              }
            : {
                type: 'options' as const,
                optionsExpression: t.cloneNode(firstArg, true),
              };
        clients.push({
          bindingId: allocateClientBindingId(),
          name: variablePath.node.id.name,
          clientSourceKey: getClientSourceKey(
            createImportPath,
            createImport.entrypoint.key,
            mode
          ),
          createImportPath,
          createImportLoadId: createImport.factoryLoadId,
          entrypointKey: createImport.entrypoint.key,
          entrypoint: createImport.entrypoint,
          bindingNode: variablePath.node.id,
          declarationScope: variablePath.parentPath.scope,
          runtimeInput,
          localInitPath: variablePath,
          mode,
        });
        return;
      }

      if (args.length === 2 && factoryCallbacks === 'partial') {
        const [firstArg, secondArg] = args;
        if (!isExpression(firstArg) || !isExpression(secondArg)) {
          declarationBailoutReasons.push({
            layer: 'usage-collection',
            code: 'unsupported-factory-arity',
            message: 'Unsupported partial client factory call arguments.',
            entrypointKey,
          });
          return;
        }
        if (!isPureArgumentExpression(secondArg)) {
          declarationBailoutReasons.push({
            layer: 'usage-collection',
            code: 'non-pure-factory-argument',
            message:
              'Cannot drop non-pure second argument passed to partial client factory.',
            entrypointKey,
          });
          return;
        }
        if (!createImport) return;
        const createImportPath = createImport.factoryFile;
        const runtimeInput = {
          kind: 'callbacksOrOptionsExpression' as const,
          expression: t.cloneNode(firstArg, true),
        };
        const mode = {
          type: 'callbacksOrOptions' as const,
          callbacksOrOptionsExpression: t.cloneNode(firstArg, true),
        };
        clients.push({
          bindingId: allocateClientBindingId(),
          name: variablePath.node.id.name,
          clientSourceKey: getClientSourceKey(
            createImportPath,
            createImport.entrypoint.key,
            mode
          ),
          createImportPath,
          createImportLoadId: createImport.factoryLoadId,
          entrypointKey: createImport.entrypoint.key,
          entrypoint: createImport.entrypoint,
          bindingNode: variablePath.node.id,
          declarationScope: variablePath.parentPath.scope,
          runtimeInput,
          localInitPath: variablePath,
          mode,
        });
        return;
      }

      if (
        factoryCallbacks !== 'partial' &&
        args.some((arg) => t.isSpreadElement(arg))
      ) {
        declarationBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-factory-spread-argument',
          message:
            'Spread arguments on non-partial client factory calls are not supported for tree-shaking.',
          entrypointKey,
        });
        return;
      }

      declarationBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-factory-arity',
        message: 'Unsupported client factory call arguments.',
        entrypointKey,
      });
    },
  });

  const validNamedCallNodes = new Set<t.CallExpression>();
  const validNamedSchemaNodes = new Set<t.MemberExpression>();
  const validInlineCallNodes = new Set<t.CallExpression>();
  const validInlineSchemaNodes = new Set<t.MemberExpression>();
  const clientsWithUntransformedRefs = new Set<ClientBinding>();

  classifyClientReferencesAndInlineCalls({
    ast,
    clients,
    createImports,
    factoryImportSignals,
    exportedFactoryCallNodes,
    validNamedCallNodes,
    validNamedSchemaNodes,
    validInlineCallNodes,
    validInlineSchemaNodes,
    clientsWithUntransformedRefs,
    usageBailoutReasons,
  });

  const usageMap = new Map<string, OperationUsage>();
  const inlineImports: InlineImportRequest[] = [];
  const inlineWrapperHelperNamesByOperation = new Map<
    string,
    {
      callbacksFunctionName: string;
      clientFunctionName: string;
    }
  >();
  const schemaUsageMap = new Map<string, SchemaUsage>();
  const generatedInfoRequests = new Map<string, GeneratedInfoRequest>();
  const localClientNamesByOperation = new Map<string, string>();
  const usageScopesByOperationKey = new Map<string, Scope[]>();
  const reservedScopedNamesByDeclarationScope = new Map<Scope, Set<string>>();

  for (const client of clients) {
    const key = getGeneratedInfoKey(
      client.createImportPath,
      client.entrypoint.key
    );
    if (!generatedInfoRequests.has(key)) {
      generatedInfoRequests.set(key, {
        createImportPath: client.createImportPath,
        createImportLoadId: client.createImportLoadId,
        entrypoint: client.entrypoint,
      });
    }
  }

  traverse(ast, {
    CallExpression(callPath) {
      const inlineMatch = matchInlineClientCall(callPath, createImports);
      if (inlineMatch) {
        const key = getGeneratedInfoKey(
          inlineMatch.createImportPath,
          inlineMatch.entrypoint.key
        );
        if (!generatedInfoRequests.has(key)) {
          generatedInfoRequests.set(key, {
            createImportPath: inlineMatch.createImportPath,
            createImportLoadId: inlineMatch.createImportLoadId,
            entrypoint: inlineMatch.entrypoint,
          });
        }
        if (!generatedInfoByImport.has(key)) {
          generatedInfoByImport.set(key, null);
        }
      }

      if (!validNamedCallNodes.has(callPath.node)) return;
      const match = matchClientCall(callPath, clients);
      if (!match) return;

      const generatedInfo = generatedInfoByImport.get(
        getGeneratedInfoKey(
          match.client.createImportPath,
          match.client.entrypoint.key
        )
      );
      if (!generatedInfo)
        return skipOrdinaryTransformCandidate(
          diagnostics,
          'generated-client-unresolved',
          'Generated client was not resolved.'
        );
      if (
        match.client.mode.type === 'context' &&
        match.client.runtimeInput.kind !== 'context' &&
        callbackNeedsRuntimeContext(match.callbackName)
      ) {
        return skipUnresolvedTransformCandidate(
          diagnostics,
          'context-client-unresolved',
          'Context client was not detected.'
        );
      }

      const operationImport = resolveOperationImport(
        generatedInfo,
        match.serviceName,
        match.operationName,
        activeProgramScope,
        fileBindingNames,
        reservedImportLocalNames,
        operationImports
      );
      if (!operationImport)
        return skipUnresolvedTransformCandidate(
          diagnostics,
          'operation-import-unresolved',
          'Operation import was not resolved.'
        );

      const callbackLocalName = getOrCreateProgramImportLocalName(
        activeProgramScope,
        importLocalNames,
        reservedImportLocalNames,
        `@openapi-qraft/react/callbacks/${match.callbackName}`,
        match.callbackName,
        fileBindingNames
      );

      const scopeKey = getUsageScopeKey(callPath);

      const operationKey = [
        match.client.clientSourceKey,
        match.client.bindingId,
        match.serviceName,
        match.operationName,
        scopeKey,
      ].join(':');
      const usageScopes = usageScopesByOperationKey.get(operationKey) ?? [];
      if (!usageScopes.includes(callPath.scope)) {
        usageScopes.push(callPath.scope);
        usageScopesByOperationKey.set(operationKey, usageScopes);
      }

      const shouldReserveDeclarationScopeNames =
        match.client.mode.type === 'options' ||
        match.client.mode.type === 'callbacksOrOptions' ||
        match.client.mode.type === 'none';
      const reservedScopedNames = shouldReserveDeclarationScopeNames
        ? (reservedScopedNamesByDeclarationScope.get(
            match.client.declarationScope
          ) ?? new Set<string>())
        : undefined;
      if (shouldReserveDeclarationScopeNames && reservedScopedNames) {
        reservedScopedNamesByDeclarationScope.set(
          match.client.declarationScope,
          reservedScopedNames
        );
      }

      const existingLocalClientName =
        localClientNamesByOperation.get(operationKey);
      let localClientName = existingLocalClientName;
      let existingWrapperHelperNames:
        | {
            callbacksFunctionName?: string;
            clientFunctionName?: string;
          }
        | undefined;

      if (localClientName) {
        for (const existingUsage of usageMap.values()) {
          if (
            existingUsage.client === match.client &&
            existingUsage.serviceName === match.serviceName &&
            existingUsage.operationName === match.operationName &&
            existingUsage.scopeKey === scopeKey
          ) {
            existingWrapperHelperNames = {
              callbacksFunctionName: existingUsage.wrapperCallbacksFunctionName,
              clientFunctionName: existingUsage.wrapperClientFunctionName,
            };
            break;
          }
        }
      }

      const baseLocalClientName = composeLocalClientName(
        match.client.name,
        match.serviceName,
        match.operationName
      );

      if (!localClientName) {
        localClientName =
          match.client.mode.type === 'precreated'
            ? createProgramUniqueName(
                activeProgramScope,
                baseLocalClientName,
                fileBindingNames,
                reservedImportLocalNames
              )
            : createAccessibleScopedUniqueName(
                match.client.declarationScope,
                usageScopes,
                baseLocalClientName,
                reservedScopedNames
              );
        if (reservedScopedNames) {
          reservedScopedNames.add(localClientName);
        }
        localClientNamesByOperation.set(operationKey, localClientName);
      } else if (
        match.client.mode.type !== 'precreated' &&
        usageScopes.some((scope) => Boolean(scope.getBinding(localClientName!)))
      ) {
        if (reservedScopedNames) {
          reservedScopedNames.delete(localClientName);
          if (existingWrapperHelperNames?.callbacksFunctionName) {
            reservedScopedNames.delete(
              existingWrapperHelperNames.callbacksFunctionName
            );
          }
          if (existingWrapperHelperNames?.clientFunctionName) {
            reservedScopedNames.delete(
              existingWrapperHelperNames.clientFunctionName
            );
          }
        }
        localClientName = createAccessibleScopedUniqueName(
          match.client.declarationScope,
          usageScopes,
          baseLocalClientName,
          reservedScopedNames
        );
        if (reservedScopedNames) {
          reservedScopedNames.add(localClientName);
        }
        localClientNamesByOperation.set(operationKey, localClientName);

        const reallocatedWrapperStem =
          match.client.runtimeInput.kind === 'callbacksOrOptionsExpression'
            ? toPascalCase(localClientName)
            : null;
        const reallocatedWrapperCallbacksName = reallocatedWrapperStem
          ? createScopedUniqueName(
              match.client.declarationScope,
              `create${reallocatedWrapperStem}Callbacks`,
              reservedScopedNames
            )
          : undefined;
        if (reservedScopedNames && reallocatedWrapperCallbacksName) {
          reservedScopedNames.add(reallocatedWrapperCallbacksName);
        }
        const reallocatedWrapperClientName = reallocatedWrapperStem
          ? createScopedUniqueName(
              match.client.declarationScope,
              `create${reallocatedWrapperStem}Client`,
              reservedScopedNames
            )
          : undefined;
        if (reservedScopedNames && reallocatedWrapperClientName) {
          reservedScopedNames.add(reallocatedWrapperClientName);
        }
        existingWrapperHelperNames = {
          callbacksFunctionName: reallocatedWrapperCallbacksName,
          clientFunctionName: reallocatedWrapperClientName,
        };

        for (const existingUsage of usageMap.values()) {
          if (
            existingUsage.client === match.client &&
            existingUsage.serviceName === match.serviceName &&
            existingUsage.operationName === match.operationName &&
            existingUsage.scopeKey === scopeKey
          ) {
            existingUsage.localClientName = localClientName;
            existingUsage.wrapperCallbacksFunctionName =
              reallocatedWrapperCallbacksName;
            existingUsage.wrapperClientFunctionName =
              reallocatedWrapperClientName;
          }
        }
      }

      const wrapperHelperStem =
        match.client.runtimeInput.kind === 'callbacksOrOptionsExpression'
          ? toPascalCase(localClientName)
          : null;
      const wrapperCallbacksFunctionName =
        existingWrapperHelperNames?.callbacksFunctionName ??
        (wrapperHelperStem
          ? createScopedUniqueName(
              match.client.declarationScope,
              `create${wrapperHelperStem}Callbacks`,
              reservedScopedNames
            )
          : undefined);
      if (
        !existingWrapperHelperNames?.callbacksFunctionName &&
        reservedScopedNames &&
        wrapperCallbacksFunctionName
      ) {
        reservedScopedNames.add(wrapperCallbacksFunctionName);
      }
      const wrapperClientFunctionName =
        existingWrapperHelperNames?.clientFunctionName ??
        (wrapperHelperStem
          ? createScopedUniqueName(
              match.client.declarationScope,
              `create${wrapperHelperStem}Client`,
              reservedScopedNames
            )
          : undefined);
      if (
        !existingWrapperHelperNames?.clientFunctionName &&
        reservedScopedNames &&
        wrapperClientFunctionName
      ) {
        reservedScopedNames.add(wrapperClientFunctionName);
      }

      const key = [
        match.client.clientSourceKey,
        match.client.bindingId,
        match.serviceName,
        match.operationName,
        match.callbackName,
        scopeKey,
      ].join(':');

      const usage = usageMap.get(key) ?? {
        client: match.client,
        serviceName: match.serviceName,
        operationName: match.operationName,
        callbackName: match.callbackName,
        callbackLocalName,
        localClientName,
        wrapperCallbacksFunctionName,
        wrapperClientFunctionName,
        operationImport,
        scopeKey,
      };
      usageMap.set(key, usage);
    },
    MemberExpression(memberPath) {
      registerInlineSchemaRequest(memberPath);
    },
  });

  assignScopeLocalClientNames(
    [...usageMap.values()],
    activeProgramScope,
    fileBindingNames,
    reservedImportLocalNames,
    localClientNamesByOperation
  );

  traverse(ast, {
    CallExpression(callPath) {
      if (!validInlineCallNodes.has(callPath.node)) return;
      const match = matchInlineClientCall(callPath, createImports);
      if (!match) return;

      const generatedInfo = generatedInfoByImport.get(
        getGeneratedInfoKey(match.createImportPath, match.entrypoint.key)
      );
      if (!generatedInfo)
        return skipOrdinaryTransformCandidate(
          diagnostics,
          'generated-inline-client-unresolved',
          'Generated inline client was not resolved.'
        );

      const operationImport = resolveOperationImport(
        generatedInfo,
        match.serviceName,
        match.operationName,
        activeProgramScope,
        fileBindingNames,
        reservedImportLocalNames,
        operationImports
      );
      if (!operationImport)
        return skipUnresolvedTransformCandidate(
          diagnostics,
          'inline-operation-import-unresolved',
          'Inline operation import was not resolved.'
        );

      const callbackLocalName = getOrCreateProgramImportLocalName(
        activeProgramScope,
        importLocalNames,
        reservedImportLocalNames,
        `@openapi-qraft/react/callbacks/${match.callbackName}`,
        match.callbackName,
        fileBindingNames
      );

      const runtimeInput: InlineCallbackImportRequest['runtimeInput'] =
        match.optionsExpression
          ? match.entrypoint.factoryCallbacks === 'partial'
            ? {
                kind: 'callbacksOrOptionsExpression',
                expression: t.cloneNode(match.optionsExpression, true),
              }
            : {
                kind: 'optionsExpression',
                expression: t.cloneNode(match.optionsExpression, true),
              }
          : { kind: 'none' };
      const wrapperHelperNames =
        runtimeInput.kind === 'callbacksOrOptionsExpression'
          ? getOrCreateInlineWrapperHelperNames({
              wrapperHelperNamesByOperation:
                inlineWrapperHelperNamesByOperation,
              createImportPath: match.createImportPath,
              entrypointKey: match.entrypoint.key,
              serviceName: match.serviceName,
              operationName: match.operationName,
              programScope: activeProgramScope,
              fileBindingNames,
              reservedImportLocalNames,
            })
          : null;

      inlineImports.push({
        createImportPath: match.createImportPath,
        createImportLoadId: match.createImportLoadId,
        entrypoint: match.entrypoint,
        runtimeInput,
        serviceName: match.serviceName,
        operationName: match.operationName,
        callbackName: match.callbackName,
        callbackLocalName,
        operationImport,
        wrapperCallbacksFunctionName: wrapperHelperNames?.callbacksFunctionName,
        wrapperClientFunctionName: wrapperHelperNames?.clientFunctionName,
      });
    },
    MemberExpression(memberPath) {
      collectSchemaUsage(memberPath);
    },
  });

  function registerInlineSchemaRequest(
    memberPath: NodePath<t.MemberExpression>
  ) {
    if (!validInlineSchemaNodes.has(memberPath.node)) return;
    const match = matchSchemaAccess(memberPath, createImports, clients);
    if (!match || match.kind !== 'inline') return;

    const key = getGeneratedInfoKey(
      match.createImportPath,
      match.entrypoint.key
    );
    if (!generatedInfoRequests.has(key)) {
      generatedInfoRequests.set(key, {
        createImportPath: match.createImportPath,
        createImportLoadId: match.createImportLoadId,
        entrypoint: match.entrypoint,
      });
    }
    if (!generatedInfoByImport.has(key)) {
      generatedInfoByImport.set(key, null);
    }
  }

  function collectSchemaUsage(memberPath: NodePath<t.MemberExpression>) {
    if (
      !validNamedSchemaNodes.has(memberPath.node) &&
      !validInlineSchemaNodes.has(memberPath.node)
    ) {
      return;
    }
    const match = matchSchemaAccess(memberPath, createImports, clients);
    if (!match) return;

    const generatedInfo =
      match.kind === 'named'
        ? generatedInfoByImport.get(
            getGeneratedInfoKey(
              match.client.createImportPath,
              match.client.entrypoint.key
            )
          )
        : generatedInfoByImport.get(
            getGeneratedInfoKey(match.createImportPath, match.entrypoint.key)
          );
    if (!generatedInfo)
      return skipOrdinaryTransformCandidate(
        diagnostics,
        'generated-client-unresolved',
        'Generated client was not resolved.'
      );

    const operationImport = resolveOperationImport(
      generatedInfo,
      match.serviceName,
      match.operationName,
      activeProgramScope,
      fileBindingNames,
      reservedImportLocalNames,
      operationImports
    );
    if (!operationImport)
      return skipUnresolvedTransformCandidate(
        diagnostics,
        'operation-import-unresolved',
        'Operation import was not resolved.'
      );

    const scopeKey = getUsageScopeKey(memberPath);
    const sourceKey =
      match.kind === 'named'
        ? `${match.client.clientSourceKey}:${match.client.bindingId}`
        : match.createImportPath;
    const key = [
      sourceKey,
      match.serviceName,
      match.operationName,
      scopeKey,
    ].join(':');

    if (!schemaUsageMap.has(key)) {
      schemaUsageMap.set(key, {
        client: match.kind === 'named' ? match.client : null,
        sourceKey,
        serviceName: match.serviceName,
        operationName: match.operationName,
        operationImport,
        scopeKey,
      });
    }
  }

  const l3BailedOutClients = new Set<ClientBinding>();
  for (const client of clients) {
    if (
      client.mode.type !== 'options' &&
      client.mode.type !== 'callbacksOrOptions'
    ) {
      continue;
    }

    const runtimeArg =
      client.mode.type === 'options'
        ? client.mode.optionsExpression
        : client.mode.callbacksOrOptionsExpression;
    if (isPureArgumentExpression(runtimeArg)) continue;

    const emittedLocalNames = new Set<string>();
    for (const usage of usageMap.values()) {
      if (usage.client === client) {
        emittedLocalNames.add(usage.localClientName);
      }
    }

    let schemaCount = 0;
    for (const schemaUsage of schemaUsageMap.values()) {
      if (schemaUsage.client === client) {
        schemaCount += 1;
      }
    }

    const hasUntransformedRef = clientsWithUntransformedRefs.has(client);
    const wouldSplitOrDrop =
      emittedLocalNames.size >= 2 ||
      (emittedLocalNames.size >= 1 && hasUntransformedRef) ||
      (emittedLocalNames.size === 0 && schemaCount > 0 && !hasUntransformedRef);

    if (!wouldSplitOrDrop) continue;

    l3BailedOutClients.add(client);
    priorityBailoutReasons.push({
      layer: 'usage-collection',
      code: 'non-pure-factory-argument',
      message:
        'Cannot safely split or drop a client factory call with a non-pure argument expression.',
      entrypointKey: client.entrypointKey,
    });
  }

  if (l3BailedOutClients.size > 0) {
    for (const [key, usage] of usageMap) {
      if (l3BailedOutClients.has(usage.client)) {
        usageMap.delete(key);
      }
    }
    for (const [key, schemaUsage] of schemaUsageMap) {
      if (schemaUsage.client && l3BailedOutClients.has(schemaUsage.client)) {
        schemaUsageMap.delete(key);
      }
    }
    for (let index = clients.length - 1; index >= 0; index -= 1) {
      if (l3BailedOutClients.has(clients[index])) {
        clients.splice(index, 1);
      }
    }
  }

  for (const reason of [
    ...declarationBailoutReasons,
    ...priorityBailoutReasons,
    ...usageBailoutReasons,
  ]) {
    diagnostics.bailout(reason);
  }

  if (
    schemaUsageMap.size > 0 &&
    usageMap.size === 0 &&
    inlineImports.length === 0
  ) {
    const firstSchemaUsage = schemaUsageMap.values().next().value;
    if (firstSchemaUsage) {
      inlineImports.push({
        createImportPath: firstSchemaUsage.sourceKey,
        serviceName: firstSchemaUsage.serviceName,
        operationName: firstSchemaUsage.operationName,
        callbackName: 'schema',
        callbackLocalName: 'schema',
        operationImport: firstSchemaUsage.operationImport,
        kind: 'schema',
      });
    }
  }

  return {
    ast,
    clients,
    namedUsages: [...usageMap.values()],
    inlineUsages: inlineImports,
    schemaUsages: [...schemaUsageMap.values()],
    generatedInfoByImport,
    generatedInfoRequests,
    runtimeLocalNames,
    createImports,
    configuredFactoryNames,
  };
}

function collectExportedClientBindingNodes(
  ast: t.File,
  programScope: Scope
): Set<t.Node> {
  const exportedBindingNodes = new Set<t.Node>();

  for (const node of ast.program.body) {
    if (t.isExportNamedDeclaration(node)) {
      if (t.isVariableDeclaration(node.declaration)) {
        for (const declarator of node.declaration.declarations) {
          if (t.isIdentifier(declarator.id)) {
            exportedBindingNodes.add(declarator.id);
          }
        }
      } else if (!node.source) {
        for (const specifier of node.specifiers) {
          if (
            !t.isExportSpecifier(specifier) ||
            !t.isIdentifier(specifier.local)
          ) {
            continue;
          }
          const binding = programScope.getBinding(specifier.local.name);
          if (binding) {
            exportedBindingNodes.add(binding.identifier);
          }
        }
      }
      continue;
    }

    if (t.isExportDefaultDeclaration(node)) {
      const unwrapped = unwrapTransparentExpression(node.declaration);
      if (t.isIdentifier(unwrapped)) {
        const binding = programScope.getBinding(unwrapped.name);
        if (binding) {
          exportedBindingNodes.add(binding.identifier);
        }
      }
    }
  }

  return exportedBindingNodes;
}

function collectExportedFactoryCallNodes(ast: t.File): Set<t.Node> {
  const exportedFactoryCallNodes = new Set<t.Node>();

  for (const node of ast.program.body) {
    if (t.isExportDefaultDeclaration(node)) {
      const unwrapped = unwrapTransparentExpression(node.declaration);
      if (
        t.isCallExpression(unwrapped) ||
        t.isOptionalCallExpression(unwrapped)
      ) {
        exportedFactoryCallNodes.add(unwrapped);
      }
    }
  }

  return exportedFactoryCallNodes;
}

function collectUsedEntrypointKeys(
  ast: t.File,
  factoryImportSignals: Map<string, EntrypointUseSignal>,
  precreatedImportSignals: Map<string, EntrypointUseSignal>,
  exportedClientBindingNodes: Set<t.Node>,
  exportedFactoryCallNodes: Set<t.Node>
) {
  const usedEntrypointKeys = new Set<string>();
  const localClientSignals = new Map<t.Identifier, EntrypointUseSignal>();

  traverse(ast, {
    VariableDeclarator(variablePath) {
      if (
        variablePath.parentPath.parentPath?.isExportNamedDeclaration() ||
        variablePath.parentPath.parentPath?.isExportDefaultDeclaration() ||
        (t.isIdentifier(variablePath.node.id) &&
          exportedClientBindingNodes.has(variablePath.node.id))
      ) {
        return;
      }
      if (!t.isIdentifier(variablePath.node.id)) return;
      const clientBinding = variablePath.scope.getBinding(
        variablePath.node.id.name
      );
      if (clientBinding && !clientBinding.constant) return;
      if (!t.isCallExpression(variablePath.node.init)) return;
      if (!t.isIdentifier(variablePath.node.init.callee)) return;

      const factorySignal = factoryImportSignals.get(
        variablePath.node.init.callee.name
      );
      if (
        !factorySignal ||
        !isSupportedFactoryCallArity(
          variablePath.node.init,
          factorySignal.factoryCallbacks
        ) ||
        (factorySignal.factoryCallbacks === 'partial' &&
          variablePath.node.init.arguments.length === 2 &&
          !isPureArgumentExpression(variablePath.node.init.arguments[1])) ||
        !bindingMatches(
          variablePath,
          variablePath.node.init.callee.name,
          factorySignal
        )
      ) {
        return;
      }

      localClientSignals.set(variablePath.node.id, {
        key: factorySignal.key,
        bindingNode: variablePath.node.id,
      });
    },
  });

  traverse(ast, {
    MemberExpression(memberPath) {
      collectMemberEntrypointUse(memberPath);
    },
  });

  return usedEntrypointKeys;

  function collectMemberEntrypointUse(
    memberPath: NodePath<t.MemberExpression>
  ) {
    const path = getStaticMemberPath(memberPath.node);
    if (!path) return;

    const root = getStaticMemberRoot(memberPath.node);
    if (t.isCallExpression(root) && t.isIdentifier(root.callee)) {
      if (exportedFactoryCallNodes.has(root)) return;
      if (!isInlineTransformCandidateMemberUse(memberPath, path)) return;

      const factorySignal = factoryImportSignals.get(root.callee.name);
      if (
        factorySignal &&
        isSupportedFactoryCallArity(root, factorySignal.factoryCallbacks) &&
        !(
          factorySignal.factoryCallbacks === 'partial' &&
          root.arguments.length === 2 &&
          !isPureArgumentExpression(root.arguments[1])
        ) &&
        bindingMatches(memberPath, root.callee.name, factorySignal) &&
        path.length >= 2
      ) {
        usedEntrypointKeys.add(factorySignal.key);
      }
      return;
    }

    const clientName = path[0];
    if (!clientName || path.length < 3) return;
    if (!isNamedTransformCandidateMemberUse(memberPath, path)) return;

    const binding = memberPath.scope.getBinding(clientName);
    const clientBinding = binding?.identifier;
    const clientSignal =
      (clientBinding ? localClientSignals.get(clientBinding) : undefined) ??
      precreatedImportSignals.get(clientName);
    if (
      !clientSignal ||
      exportedClientBindingNodes.has(clientSignal.bindingNode) ||
      (binding && !binding.constant) ||
      !bindingMatches(memberPath, clientName, clientSignal)
    ) {
      return;
    }

    usedEntrypointKeys.add(clientSignal.key);
  }
}

function isInlineTransformCandidateMemberUse(
  memberPath: NodePath<t.MemberExpression>,
  path: string[]
) {
  if (path.length === 3 && path[2] === 'schema') {
    return !isCallCallee(memberPath) && !isMutationTarget(memberPath);
  }

  if (!isRegularCallCallee(memberPath)) return false;
  const callbackName =
    path.length === 2
      ? 'operationInvokeFn'
      : path.length === 3
        ? path[2]
        : null;

  return Boolean(callbackName && isSupportedCallbackName(callbackName));
}

function isNamedTransformCandidateMemberUse(
  memberPath: NodePath<t.MemberExpression>,
  path: string[]
) {
  if (path.length === 4 && path[3] === 'schema') {
    return !isCallCallee(memberPath) && !isMutationTarget(memberPath);
  }

  if (!isRegularCallCallee(memberPath)) return false;
  const callbackName =
    path.length === 3
      ? 'operationInvokeFn'
      : path.length === 4
        ? path[3]
        : null;

  return Boolean(callbackName && isSupportedCallbackName(callbackName));
}

function isRegularCallCallee(memberPath: NodePath<t.MemberExpression>) {
  return (
    memberPath.parentPath.isCallExpression() &&
    memberPath.parentPath.node.callee === memberPath.node
  );
}

function classifyClientReferencesAndInlineCalls({
  ast,
  clients,
  createImports,
  factoryImportSignals,
  exportedFactoryCallNodes,
  validNamedCallNodes,
  validNamedSchemaNodes,
  validInlineCallNodes,
  validInlineSchemaNodes,
  clientsWithUntransformedRefs,
  usageBailoutReasons,
}: {
  ast: t.File;
  clients: ClientBinding[];
  createImports: Map<string, CreateImportEntry>;
  factoryImportSignals: Map<string, EntrypointUseSignal>;
  exportedFactoryCallNodes: Set<t.Node>;
  validNamedCallNodes: Set<t.CallExpression>;
  validNamedSchemaNodes: Set<t.MemberExpression>;
  validInlineCallNodes: Set<t.CallExpression>;
  validInlineSchemaNodes: Set<t.MemberExpression>;
  clientsWithUntransformedRefs: Set<ClientBinding>;
  usageBailoutReasons: DiagnosticReason[];
}) {
  const clientByBindingNode = new Map(
    clients.map((client) => [client.bindingNode, client])
  );

  function walkClientMemberChain(startPath: NodePath) {
    let current: NodePath = startPath;
    const segments: string[] = [];
    let hasOptional = false;
    let hasComputed = false;
    let schemaPath: NodePath<t.MemberExpression> | null = null;

    while (
      current.parentPath &&
      (current.parentPath.isMemberExpression() ||
        current.parentPath.isOptionalMemberExpression()) &&
      current.parentPath.node.object === current.node
    ) {
      current = current.parentPath;
      if (current.isOptionalMemberExpression()) {
        hasOptional = true;
      }
      const memberNode = current.node as
        | t.MemberExpression
        | t.OptionalMemberExpression;
      if (memberNode.computed || !t.isIdentifier(memberNode.property)) {
        hasComputed = true;
      } else if (!hasOptional && !hasComputed) {
        segments.push(memberNode.property.name);
        if (segments.length === 3 && segments[2] === 'schema') {
          schemaPath = current as NodePath<t.MemberExpression>;
          break;
        }
      }
    }

    const isOptionalCall = Boolean(
      current.parentPath?.isOptionalCallExpression() &&
      current.parentPath.node.callee === current.node
    );
    const isCall = Boolean(
      current.parentPath?.isCallExpression() &&
      current.parentPath.node.callee === current.node
    );

    return {
      current,
      segments,
      hasOptional,
      hasComputed,
      schemaPath,
      isOptionalCall,
      isCall,
    };
  }

  function recordNamedReferenceBailout(
    client: ClientBinding,
    code: string,
    message: string
  ) {
    clientsWithUntransformedRefs.add(client);
    usageBailoutReasons.push({
      layer: 'usage-collection',
      code,
      message,
      entrypointKey: client.entrypointKey,
    });
  }

  function classifyInlineFactoryCall(
    callPath: NodePath<t.CallExpression | t.OptionalCallExpression>
  ) {
    if (!t.isIdentifier(callPath.node.callee)) return;
    const createImport = createImports.get(callPath.node.callee.name);
    const factorySignal = factoryImportSignals.get(callPath.node.callee.name);
    const factoryBindingNode =
      createImport?.bindingNode ?? factorySignal?.bindingNode;
    if (!factoryBindingNode) return;
    if (
      callPath.scope.getBinding(callPath.node.callee.name)?.identifier !==
      factoryBindingNode
    ) {
      return;
    }

    if (
      callPath.parentPath.isVariableDeclarator() &&
      callPath.parentPath.node.init === callPath.node
    ) {
      return;
    }
    if (exportedFactoryCallNodes.has(callPath.node)) {
      return;
    }

    const entrypointKey = createImport?.entrypointKey ?? factorySignal?.key;
    const factoryCallbacks =
      createImport?.entrypoint.factoryCallbacks ??
      factorySignal?.factoryCallbacks;
    const reactContext =
      createImport?.entrypoint.reactContext ?? factorySignal?.reactContext;

    if (callPath.isOptionalCallExpression()) {
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-optional-chaining',
        message:
          'Optional chaining on Qraft client factory call is not supported for tree-shaking.',
        entrypointKey,
      });
      return;
    }

    const args = callPath.node.arguments;
    if (args.length === 1) {
      if (factoryCallbacks !== 'partial' && t.isSpreadElement(args[0])) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-factory-spread-argument',
          message:
            'Spread arguments on non-partial client factory calls are not supported for tree-shaking.',
          entrypointKey,
        });
        return;
      }
      if (
        !(factoryCallbacks === 'partial'
          ? isRuntimeArgument(args[0])
          : isExpression(args[0]))
      ) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-factory-arity',
          message: 'Unsupported client factory call arguments.',
          entrypointKey,
        });
        return;
      }
    } else if (args.length === 2 && factoryCallbacks === 'partial') {
      if (!isExpression(args[0]) || !isExpression(args[1])) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-factory-arity',
          message: 'Unsupported partial client factory call arguments.',
          entrypointKey,
        });
        return;
      }
      if (!isPureArgumentExpression(args[1])) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'non-pure-factory-argument',
          message:
            'Cannot drop non-pure second argument passed to partial client factory.',
          entrypointKey,
        });
        return;
      }
    } else if (args.length > 0) {
      if (
        factoryCallbacks !== 'partial' &&
        args.some((arg) => t.isSpreadElement(arg))
      ) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-factory-spread-argument',
          message:
            'Spread arguments on non-partial client factory calls are not supported for tree-shaking.',
          entrypointKey,
        });
        return;
      }
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-factory-arity',
        message: 'Unsupported client factory call arguments.',
        entrypointKey,
      });
      return;
    }

    const {
      current,
      segments,
      hasOptional,
      hasComputed,
      schemaPath,
      isOptionalCall,
      isCall,
    } = walkClientMemberChain(callPath);

    if (hasOptional || isOptionalCall) {
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-optional-chaining',
        message:
          'Optional chaining on Qraft client expressions is not supported for tree-shaking.',
        entrypointKey,
      });
      return;
    }

    if (hasComputed) {
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-computed-access',
        message:
          'Computed member access on Qraft client expressions is not supported for tree-shaking.',
        entrypointKey,
      });
      return;
    }

    if (schemaPath !== null) {
      if (isCall) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-callback',
          message: 'Calling `.schema` on a Qraft operation is not supported.',
          entrypointKey,
        });
        return;
      }
      if (isMutationTarget(schemaPath)) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-schema-mutation',
          message:
            'Mutating `.schema` on a Qraft operation is not supported for tree-shaking.',
          entrypointKey,
        });
        return;
      }
      if (args.some((arg) => !isPureArgumentExpression(arg))) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'non-pure-factory-argument',
          message:
            'Cannot drop non-pure argument passed to inline client factory `.schema` access.',
          entrypointKey,
        });
        return;
      }
      validInlineSchemaNodes.add(schemaPath.node);
      return;
    }

    if (isCall) {
      const callbackName =
        segments.length === 2
          ? 'operationInvokeFn'
          : segments.length === 3
            ? segments[2]
            : null;
      if (!callbackName || !isSupportedCallbackName(callbackName)) {
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-callback',
          message: callbackName
            ? `Unsupported Qraft callback "${callbackName}".`
            : 'Unsupported Qraft client call depth.',
          entrypointKey,
        });
        return;
      }

      if (args.length === 0 && callbackNeedsOptions(callbackName)) {
        if (reactContext !== null && !callbackNeedsReactRuntime(callbackName)) {
          usageBailoutReasons.push({
            layer: 'usage-collection',
            code: 'context-client-unsupported-callback',
            message: `Callback "${callbackName}" requires runtime options and cannot be used on a React context client.`,
            entrypointKey,
          });
          return;
        }
        usageBailoutReasons.push({
          layer: 'usage-collection',
          code: 'unsupported-inline-factory-call',
          message: `Callback "${callbackName}" cannot be called on a zero-argument inline client factory call.`,
          entrypointKey,
        });
        return;
      }

      validInlineCallNodes.add(
        (current.parentPath as NodePath<t.CallExpression>).node
      );
      return;
    }

    if (
      current.parentPath?.isVariableDeclarator() &&
      current.parentPath.node.init === current.node &&
      !t.isIdentifier(current.parentPath.node.id)
    ) {
      usageBailoutReasons.push({
        layer: 'usage-collection',
        code: 'unsupported-destructured-client',
        message:
          'Destructuring a Qraft client or service is not supported for tree-shaking.',
        entrypointKey,
      });
      return;
    }

    usageBailoutReasons.push({
      layer: 'usage-collection',
      code: 'unsupported-client-reference',
      message:
        'Direct or aliased Qraft client references cannot be tree-shaken safely.',
      entrypointKey,
    });
  }

  traverse(ast, {
    Identifier(idPath) {
      const binding = idPath.scope.getBinding(idPath.node.name);
      const client = binding
        ? clientByBindingNode.get(binding.identifier)
        : undefined;
      if (!client) return;
      if (idPath.node === client.bindingNode) return;
      if (!idPath.isReferencedIdentifier()) return;

      const {
        current,
        segments,
        hasOptional,
        hasComputed,
        schemaPath,
        isOptionalCall,
        isCall,
      } = walkClientMemberChain(idPath);

      if (hasOptional || isOptionalCall) {
        recordNamedReferenceBailout(
          client,
          'unsupported-optional-chaining',
          'Optional chaining on Qraft client expressions is not supported for tree-shaking.'
        );
        return;
      }

      if (hasComputed) {
        recordNamedReferenceBailout(
          client,
          'unsupported-computed-access',
          'Computed member access on Qraft client expressions is not supported for tree-shaking.'
        );
        return;
      }

      if (schemaPath !== null) {
        if (isCall) {
          recordNamedReferenceBailout(
            client,
            'unsupported-callback',
            'Calling `.schema` on a Qraft operation is not supported.'
          );
          return;
        }
        if (isMutationTarget(schemaPath)) {
          recordNamedReferenceBailout(
            client,
            'unsupported-schema-mutation',
            'Mutating `.schema` on a Qraft operation is not supported for tree-shaking.'
          );
          return;
        }
        validNamedSchemaNodes.add(schemaPath.node);
        return;
      }

      if (isCall) {
        const callbackName =
          segments.length === 2
            ? 'operationInvokeFn'
            : segments.length === 3
              ? segments[2]
              : null;
        if (!callbackName || !isSupportedCallbackName(callbackName)) {
          recordNamedReferenceBailout(
            client,
            'unsupported-callback',
            callbackName
              ? `Unsupported Qraft callback "${callbackName}".`
              : 'Unsupported Qraft client call depth.'
          );
          return;
        }

        if (
          client.mode.type === 'context' &&
          callbackNeedsOptions(callbackName) &&
          !callbackNeedsReactRuntime(callbackName)
        ) {
          recordNamedReferenceBailout(
            client,
            'context-client-unsupported-callback',
            `Callback "${callbackName}" requires runtime options and cannot be used on a React context client.`
          );
          return;
        }

        validNamedCallNodes.add(
          (current.parentPath as NodePath<t.CallExpression>).node
        );
        return;
      }

      if (
        current.parentPath?.isVariableDeclarator() &&
        current.parentPath.node.init === current.node &&
        !t.isIdentifier(current.parentPath.node.id)
      ) {
        recordNamedReferenceBailout(
          client,
          'unsupported-destructured-client',
          'Destructuring a Qraft client or service is not supported for tree-shaking.'
        );
        return;
      }

      recordNamedReferenceBailout(
        client,
        'unsupported-client-reference',
        'Direct or aliased Qraft client references cannot be tree-shaken safely.'
      );
    },
    CallExpression(callPath) {
      classifyInlineFactoryCall(callPath);
    },
    OptionalCallExpression(callPath) {
      classifyInlineFactoryCall(callPath);
    },
  });
}

function bindingMatches(
  path: NodePath,
  name: string,
  signal: EntrypointUseSignal
) {
  return path.scope.getBinding(name)?.identifier === signal.bindingNode;
}

function reportUsedUnresolvedEntrypoints(
  diagnostics: DiagnosticReporter,
  reasons: DiagnosticReason[],
  usedEntrypointKeys: Set<string>
) {
  for (const reason of reasons) {
    if (!reason.entrypointKey) continue;
    if (!usedEntrypointKeys.has(reason.entrypointKey)) continue;
    diagnostics.unresolved(reason);
  }
}

function skipUnresolvedTransformCandidate(
  diagnostics: DiagnosticReporter,
  code: string,
  message: string
) {
  return diagnostics.unresolved({
    layer: 'usage-collection',
    code,
    message,
  });
}

function skipOrdinaryTransformCandidate(
  diagnostics: DiagnosticReporter,
  code: string,
  message: string
) {
  return diagnostics.ordinarySkip({
    layer: 'usage-collection',
    code,
    message,
  });
}

function entrypointModuleMatchesImportSource(
  moduleSpecifier: string,
  importSource: string,
  configuredResolvedId: string | null,
  importResolvedId: string | null
) {
  if (configuredResolvedId && importResolvedId) {
    return configuredResolvedId === importResolvedId;
  }

  return moduleSpecifier === importSource;
}

async function matchGeneratedFactoryEntrypointByImport({
  importedName,
  importLoadId,
  importResolvedId,
  candidates,
  metadataByEntrypointKey,
  factoryResolvedIds,
  moduleAccess,
}: {
  importedName: string;
  importLoadId: string;
  importResolvedId: string;
  candidates: GeneratedFactoryEntrypoint[];
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>;
  factoryResolvedIds: Map<GeneratedFactoryEntrypoint, string | null>;
  moduleAccess: QraftModuleAccess;
}) {
  const resolvedExport = await readExportedDeclarationChain(
    importLoadId,
    importedName,
    moduleAccess
  );
  if (!resolvedExport) return null;

  return (
    candidates.find((candidate) => {
      const metadata = metadataByEntrypointKey.get(candidate.key) ?? null;
      if (metadata?.factoryFile === resolvedExport.sourceFile) {
        return true;
      }

      const configuredResolvedId = factoryResolvedIds.get(candidate) ?? null;
      return configuredResolvedId === importResolvedId;
    }) ?? null
  );
}

function generatedInfoByEntrypoint(
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>,
  entrypointKey: string,
  importerId: string
) {
  const metadata = metadataByEntrypointKey.get(entrypointKey) ?? null;
  return metadata
    ? toGeneratedClientInfo(metadata, metadata.entrypoint, importerId)
    : null;
}

async function findPrecreatedClients(
  ast: t.File,
  importerId: string,
  configs: PrecreatedClientEntrypoint[],
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>,
  moduleAccess: QraftModuleAccess,
  programScope: Scope,
  exportedClientBindingNodes: Set<t.Node>,
  declarationBailoutReasons: DiagnosticReason[],
  allocateClientBindingId: () => number,
  diagnostics: DiagnosticReporter
): Promise<ClientBinding[]> {
  if (configs.length === 0) return [];
  const resolveModule = moduleAccess.resolve;

  const resolvedConfigs = await Promise.all(
    configs.map(async (config) => {
      const clientLoadId =
        (await resolveModule(config.client.moduleSpecifier, importerId)) ??
        null;
      const clientFile = clientLoadId
        ? normalizeResolvedId(clientLoadId)
        : null;
      const factoryModuleLoadId =
        (await resolveModule(config.factory.moduleSpecifier, importerId)) ??
        null;
      const factoryModuleFile = factoryModuleLoadId
        ? normalizeResolvedId(factoryModuleLoadId)
        : null;
      const factoryExport = factoryModuleLoadId
        ? await readExportedDeclarationChain(
            factoryModuleLoadId,
            config.factory.exportName,
            moduleAccess
          )
        : null;
      const factoryFile = factoryExport?.sourceFile ?? factoryModuleFile;
      const factoryLoadId =
        factoryExport?.sourceLoadId ?? factoryModuleLoadId ?? factoryFile;
      const optionsModule = config.optionsFactory.moduleSpecifier;
      const optionsFile = await resolveFactoryModule(
        optionsModule,
        importerId,
        resolveModule
      );
      const optionsImportPath = resolvePrecreatedOptionsImportPath(
        importerId,
        optionsModule,
        optionsFile,
        config.optionsFactory.importExtension ?? ''
      );

      return {
        config,
        clientFile,
        clientLoadId,
        clientResolvedId: clientFile,
        factoryFile,
        factoryLoadId,
        factoryResolvedId: factoryFile
          ? normalizeResolvedId(factoryFile)
          : null,
        metadata: findPrecreatedMetadata(config, metadataByEntrypointKey),
        optionsImportPath,
      };
    })
  );

  const clients: ClientBinding[] = [];
  const validated = new Map<
    PrecreatedClientEntrypoint,
    PrecreatedClientEntrypoint | null
  >();

  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node)) continue;

    const resolvedImport = await resolveModule(node.source.value, importerId);
    const resolvedImportId = resolvedImport
      ? normalizeResolvedId(resolvedImport)
      : null;
    if (!resolvedImportId) continue;

    for (const specifier of node.specifiers) {
      const match = resolvedConfigs.find((item) => {
        if (item.clientResolvedId !== resolvedImportId) return false;
        if (
          item.config.client.exportName === 'default' &&
          t.isImportDefaultSpecifier(specifier)
        ) {
          return true;
        }
        return (
          t.isImportSpecifier(specifier) &&
          t.isIdentifier(specifier.imported) &&
          t.isIdentifier(specifier.local) &&
          specifier.imported.name === item.config.client.exportName
        );
      });
      const factoryFile = match?.metadata?.factoryFile ?? match?.factoryFile;
      const factoryLoadId =
        match?.metadata?.factoryLoadId ?? match?.factoryLoadId;
      if (!match?.clientFile || !factoryFile) continue;
      if (
        !t.isImportDefaultSpecifier(specifier) &&
        !t.isImportSpecifier(specifier)
      ) {
        continue;
      }
      if (!t.isIdentifier(specifier.local)) continue;

      let validatedConfig = validated.get(match.config) ?? null;
      if (!validated.has(match.config)) {
        if (match.metadata?.entrypoint.kind === 'precreatedClient') {
          validatedConfig = match.metadata.entrypoint;
        } else if (match.factoryResolvedId) {
          validatedConfig = await validatePrecreatedClientConfig(
            match.config,
            match.clientLoadId ?? match.clientFile,
            match.factoryResolvedId,
            moduleAccess
          );
        } else {
          validatedConfig = null;
        }
        validated.set(match.config, validatedConfig);
      }
      if (!validatedConfig) continue;

      if (exportedClientBindingNodes.has(specifier.local)) {
        diagnostics.ordinarySkip({
          layer: 'usage-collection',
          code: 'exported-client-declaration',
          message: 'Exported precreated client declarations are skipped.',
          entrypointKey: validatedConfig.key,
        });
        continue;
      }

      const binding = programScope.getBinding(specifier.local.name);
      if (binding && !binding.constant) {
        declarationBailoutReasons.push({
          layer: 'usage-collection',
          code: 'reassigned-client-binding',
          message: `Cannot optimize reassigned Qraft client binding "${specifier.local.name}".`,
          entrypointKey: validatedConfig.key,
        });
        continue;
      }

      const mode = {
        type: 'precreated',
        optionsImportPath: match.optionsImportPath,
        optionsExportName: match.config.optionsFactory.exportName,
      } as const;
      const runtimeInput = {
        kind: 'optionsFactoryCall' as const,
        target: {
          exportName: match.config.optionsFactory.exportName,
          moduleSpecifier: match.optionsImportPath,
        },
      };

      clients.push({
        bindingId: allocateClientBindingId(),
        name: specifier.local.name,
        clientSourceKey: getClientSourceKey(
          factoryFile,
          match.config.key,
          mode
        ),
        createImportPath: factoryFile,
        createImportLoadId: factoryLoadId ?? factoryFile,
        entrypointKey: validatedConfig.key,
        entrypoint: validatedConfig,
        bindingNode: specifier.local,
        declarationScope: programScope,
        runtimeInput,
        mode,
      });
    }
  }

  return clients;
}

function findPrecreatedMetadata(
  config: PrecreatedClientEntrypoint,
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>
) {
  return metadataByEntrypointKey.get(config.key) ?? null;
}

async function validatePrecreatedClientConfig(
  config: PrecreatedClientEntrypoint,
  clientLoadId: string,
  factoryResolvedId: string,
  moduleAccess: QraftModuleAccess
): Promise<PrecreatedClientEntrypoint | null> {
  const skip = (_reason: string) => null;

  const resolvedExport = await readExportedDeclarationChain(
    clientLoadId,
    config.client.exportName,
    moduleAccess
  );
  if (!resolvedExport) return skip('precreated client export was not found');
  const { init, importBindings, sourceFile } = resolvedExport;
  if (!t.isCallExpression(init)) {
    return skip('precreated client export is not a factory call');
  }
  if (!t.isIdentifier(init.callee)) {
    return skip('precreated client factory is not an identifier');
  }

  if (
    !(await matchesConfiguredBinding(
      init.callee.name,
      config.factory.exportName,
      new Set([factoryResolvedId]),
      sourceFile,
      importBindings
    ))
  ) {
    return skip('precreated client factory did not match configuration');
  }

  return config;
}

function matchClientCall(
  callPath: NodePath<t.CallExpression>,
  clients: ClientBinding[]
): {
  client: ClientBinding;
  serviceName: string;
  operationName: string;
  callbackName: string;
} | null {
  const callee = callPath.node.callee;
  if (!t.isMemberExpression(callee)) {
    return null;
  }

  const path = getStaticMemberPath(callee);
  if (!path) return null;

  const [clientName, serviceName, operationName, callbackName] =
    path.length === 3
      ? [path[0], path[1], path[2], 'operationInvokeFn']
      : path.length === 4
        ? path
        : [];

  if (!clientName || !serviceName || !operationName || !callbackName)
    return null;
  if (!isSupportedCallbackName(callbackName)) return null;

  const binding = callPath.scope.getBinding(clientName);
  const client = clients.find((item) => {
    if (item.name !== clientName) return false;
    return binding?.identifier === item.bindingNode;
  });
  if (!client) return null;

  return { client, serviceName, operationName, callbackName };
}

function matchSchemaAccess(
  memberPath: NodePath<t.MemberExpression>,
  createImports: Map<string, CreateImportEntry>,
  clients: ClientBinding[]
):
  | {
      kind: 'named';
      client: ClientBinding;
      serviceName: string;
      operationName: string;
    }
  | {
      kind: 'inline';
      createImportPath: string;
      createImportLoadId: string;
      entrypoint: GeneratedFactoryEntrypoint;
      serviceName: string;
      operationName: string;
    }
  | null {
  if (isCallCallee(memberPath) || isMutationTarget(memberPath)) return null;

  const { node } = memberPath;
  const path = getStaticMemberPath(node);
  if (!path) return null;

  if (path.length === 4) {
    const [clientName, serviceName, operationName, propertyName] = path;
    if (propertyName !== 'schema') return null;

    const binding = memberPath.scope.getBinding(clientName);
    const client = clients.find((item) => {
      if (item.name !== clientName) return false;
      return binding?.identifier === item.bindingNode;
    });
    if (!client) return null;

    return { kind: 'named', client, serviceName, operationName };
  }

  if (path.length !== 3) return null;
  const [serviceName, operationName, propertyName] = path;
  if (propertyName !== 'schema') return null;

  const root = getStaticMemberRoot(node);
  if (!t.isCallExpression(root)) return null;
  if (!t.isIdentifier(root.callee)) return null;

  const createImport = createImports.get(root.callee.name);
  if (!createImport) return null;
  if (
    memberPath.scope.getBinding(root.callee.name)?.identifier !==
    createImport.bindingNode
  ) {
    return null;
  }
  if (
    !isSupportedFactoryCallArity(root, createImport.entrypoint.factoryCallbacks)
  ) {
    return null;
  }
  if (root.arguments.some((arg) => !isPureArgumentExpression(arg))) {
    return null;
  }

  return {
    kind: 'inline',
    createImportPath: createImport.factoryFile,
    createImportLoadId: createImport.factoryLoadId,
    entrypoint: createImport.entrypoint,
    serviceName,
    operationName,
  };
}

function matchInlineClientCall(
  callPath: NodePath<t.CallExpression>,
  createImports: Map<string, CreateImportEntry>
): {
  createImportPath: string;
  createImportLoadId: string;
  entrypoint: GeneratedFactoryEntrypoint;
  optionsExpression: RuntimeArgument | null;
  serviceName: string;
  operationName: string;
  callbackName: string;
} | null {
  const callee = callPath.node.callee;
  if (!t.isMemberExpression(callee)) {
    return null;
  }

  const path = getStaticMemberPath(callee);
  if (!path) return null;

  const [serviceName, operationName, callbackName] =
    path.length === 2
      ? [path[0], path[1], 'operationInvokeFn']
      : path.length === 3
        ? path
        : [];
  if (!serviceName || !operationName || !callbackName) return null;
  if (!isSupportedCallbackName(callbackName)) return null;

  const root = getStaticMemberRoot(callee);
  if (!t.isCallExpression(root)) return null;
  if (!t.isIdentifier(root.callee)) return null;

  const createImport = createImports.get(root.callee.name);
  if (!createImport) return null;
  if (
    callPath.scope.getBinding(root.callee.name)?.identifier !==
    createImport.bindingNode
  ) {
    return null;
  }
  if (
    !isSupportedFactoryCallArity(root, createImport.entrypoint.factoryCallbacks)
  ) {
    return null;
  }

  if (root.arguments.length === 0) {
    if (callbackNeedsOptions(callbackName)) return null;
    return {
      createImportPath: createImport.factoryFile,
      createImportLoadId: createImport.factoryLoadId,
      entrypoint: createImport.entrypoint,
      optionsExpression: null,
      serviceName,
      operationName,
      callbackName,
    };
  }

  if (root.arguments.length === 1) {
    return {
      createImportPath: createImport.factoryFile,
      createImportLoadId: createImport.factoryLoadId,
      entrypoint: createImport.entrypoint,
      optionsExpression: t.cloneNode(
        root.arguments[0] as RuntimeArgument,
        true
      ),
      serviceName,
      operationName,
      callbackName,
    };
  }

  if (
    root.arguments.length === 2 &&
    createImport.entrypoint.factoryCallbacks === 'partial' &&
    isPureArgumentExpression(root.arguments[1])
  ) {
    return {
      createImportPath: createImport.factoryFile,
      createImportLoadId: createImport.factoryLoadId,
      entrypoint: createImport.entrypoint,
      optionsExpression: t.cloneNode(
        root.arguments[0] as RuntimeArgument,
        true
      ),
      serviceName,
      operationName,
      callbackName,
    };
  }

  return null;
}

function resolveOperationImport(
  generatedInfo: GeneratedClientInfo,
  serviceName: string,
  operationName: string,
  programScope: Scope,
  fileBindingNames: Set<string>,
  reservedImportLocalNames: Set<string>,
  operationImports: Map<string, OperationImportInfo>
): OperationImportInfo | null {
  const key = JSON.stringify([
    generatedInfo.clientFile,
    generatedInfo.servicesModuleSpecifierBase,
    generatedInfo.servicesDir,
    generatedInfo.servicesFileNamePostfix,
    generatedInfo.servicesImportExtension,
    serviceName,
    operationName,
  ]);
  const cached = operationImports.get(key);
  if (cached) return cached;

  const serviceImportPath = `./${serviceNameToFileBase(
    serviceName,
    generatedInfo.servicesFileNamePostfix
  )}`;
  const resolved = {
    importPath: composeServiceOperationImportPath(
      generatedInfo.servicesModuleSpecifierBase,
      generatedInfo.servicesDir,
      serviceImportPath,
      generatedInfo.servicesImportExtension
    ),
    operationName,
    localName: createProgramUniqueName(
      programScope,
      operationName,
      fileBindingNames,
      reservedImportLocalNames
    ),
  };
  reservedImportLocalNames.add(resolved.localName);
  operationImports.set(key, resolved);
  return resolved;
}

function seedGeneratedInfoByImport(
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>,
  importerId: string,
  entrypoints: ClientEntrypoint[],
  factoryResolvedIds: Map<GeneratedFactoryEntrypoint, string | null>
) {
  for (const entrypoint of entrypoints) {
    const metadata = metadataByEntrypointKey.get(entrypoint.key) ?? null;
    const generatedInfo = metadata
      ? toGeneratedClientInfo(metadata, entrypoint, importerId)
      : null;
    const sourceIds = new Set<string>();

    if (entrypoint.kind === 'generatedFactory') {
      const configuredResolvedId = factoryResolvedIds.get(entrypoint) ?? null;
      if (configuredResolvedId) {
        sourceIds.add(configuredResolvedId);
      }
    }
    if (metadata) {
      sourceIds.add(metadata.factoryFile);
    }

    for (const sourceId of sourceIds) {
      generatedInfoByImport.set(
        getGeneratedInfoKey(sourceId, entrypoint.key),
        generatedInfo
      );
    }
  }
}

function toGeneratedClientInfo(
  metadata: GeneratedClientMetadata,
  entrypoint: ClientEntrypoint,
  importerId: string
): GeneratedClientInfo {
  return {
    importerId,
    clientFile: metadata.factoryFile,
    servicesModuleSpecifierBase:
      metadata.entrypoint.services.moduleSpecifierBase,
    servicesDir: metadata.entrypoint.services.directory,
    servicesFileNamePostfix: metadata.entrypoint.services.fileNamePostfix,
    servicesImportExtension: metadata.entrypoint.services.importExtension,
    contextImportPath: resolveMetadataContextImportPath(metadata, entrypoint),
    contextName:
      entrypoint.kind === 'generatedFactory'
        ? (entrypoint.reactContext?.exportName ?? null)
        : null,
  };
}

function resolveMetadataContextImportPath(
  metadata: GeneratedClientMetadata,
  entrypoint: ClientEntrypoint
) {
  if (entrypoint.kind !== 'generatedFactory') return null;
  if (metadata.entrypoint.kind !== 'generatedFactory') return null;
  const reactContext = metadata.entrypoint.reactContext;
  if (!reactContext) return null;
  return applyConfiguredImportExtension(
    reactContext.moduleSpecifier,
    reactContext.importExtension
  );
}

function serviceNameToFileBase(serviceName: string, fileNamePostfix: string) {
  return `${serviceName[0]?.toUpperCase() ?? ''}${serviceName.slice(1)}${fileNamePostfix}`;
}

function composeLocalClientName(
  clientName: string,
  serviceName: string,
  operationName: string
) {
  return `${clientName}_${serviceName}_${operationName}`;
}

function getOrCreateInlineWrapperHelperNames({
  wrapperHelperNamesByOperation,
  createImportPath,
  entrypointKey,
  serviceName,
  operationName,
  programScope,
  fileBindingNames,
  reservedImportLocalNames,
}: {
  wrapperHelperNamesByOperation: Map<
    string,
    {
      callbacksFunctionName: string;
      clientFunctionName: string;
    }
  >;
  createImportPath: string;
  entrypointKey: string;
  serviceName: string;
  operationName: string;
  programScope: Scope;
  fileBindingNames: Set<string>;
  reservedImportLocalNames: Set<string>;
}) {
  const key = [
    createImportPath,
    entrypointKey,
    serviceName,
    operationName,
  ].join(':');
  const existing = wrapperHelperNamesByOperation.get(key);
  if (existing) return existing;

  const wrapperHelperStem = toPascalCase(
    composeLocalClientName('api', serviceName, operationName)
  );
  const next = {
    callbacksFunctionName: createProgramUniqueName(
      programScope,
      `create${wrapperHelperStem}Callbacks`,
      fileBindingNames,
      reservedImportLocalNames
    ),
    clientFunctionName: createProgramUniqueName(
      programScope,
      `create${wrapperHelperStem}Client`,
      fileBindingNames,
      reservedImportLocalNames
    ),
  };
  reservedImportLocalNames.add(next.callbacksFunctionName);
  reservedImportLocalNames.add(next.clientFunctionName);
  wrapperHelperNamesByOperation.set(key, next);
  return next;
}

function toPascalCase(value: string) {
  return value
    .split(/[_\W]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function getAllBindingNames(ast: t.File) {
  const names = new Set<string>();

  traverse(ast, {
    Scopable(path) {
      for (const name of Object.keys(path.scope.bindings)) {
        names.add(name);
      }
    },
  });

  return names;
}

function createAccessibleScopedUniqueName(
  declarationScope: Scope,
  usageScopes: Scope[],
  baseName: string,
  reservedNames?: Set<string>
) {
  const isOccupied = (name: string) =>
    Boolean(declarationScope.getBinding(name)) ||
    declarationScope.hasGlobal(name) ||
    usageScopes.some((scope) => Boolean(scope.getBinding(name))) ||
    Boolean(reservedNames?.has(name));

  if (!isOccupied(baseName)) {
    return baseName;
  }

  let candidate = declarationScope.generateUidIdentifier(baseName).name;
  while (isOccupied(candidate)) {
    candidate = declarationScope.generateUidIdentifier(baseName).name;
  }
  return candidate;
}

function createScopedUniqueName(
  scope: Scope,
  baseName: string,
  reservedNames?: Set<string>
) {
  const isOccupied = (name: string) =>
    Boolean(scope.getBinding(name)) ||
    scope.hasGlobal(name) ||
    Boolean(reservedNames?.has(name));

  if (!isOccupied(baseName)) {
    return baseName;
  }

  let candidate = scope.generateUidIdentifier(baseName).name;
  while (isOccupied(candidate)) {
    candidate = scope.generateUidIdentifier(baseName).name;
  }
  return candidate;
}

function getProgramScope(ast: t.File) {
  let programScope: Scope | null = null;

  traverse(ast, {
    Program(path) {
      programScope = path.scope;
      path.stop();
    },
  });

  return programScope;
}

function getOrCreateProgramImportLocalName(
  programScope: Scope,
  importLocalNames: Map<string, string>,
  reservedImportLocalNames: Set<string>,
  key: string,
  preferredLocalName: string,
  fileBindingNames: Set<string>
) {
  const existing = importLocalNames.get(key);
  if (existing) return existing;

  const localName = createProgramUniqueName(
    programScope,
    preferredLocalName,
    fileBindingNames,
    reservedImportLocalNames
  );

  importLocalNames.set(key, localName);
  reservedImportLocalNames.add(localName);
  return localName;
}

function createProgramUniqueName(
  programScope: Scope,
  baseName: string,
  fileBindingNames: Set<string>,
  reservedImportLocalNames: Set<string>
) {
  if (
    !fileBindingNames.has(baseName) &&
    !reservedImportLocalNames.has(baseName) &&
    !programScope.hasBinding(baseName) &&
    !programScope.hasGlobal(baseName)
  ) {
    return baseName;
  }

  if (
    (fileBindingNames.has(baseName) ||
      reservedImportLocalNames.has(baseName)) &&
    !programScope.hasBinding(baseName) &&
    !programScope.hasGlobal(baseName)
  ) {
    programScope.addGlobal(t.identifier(baseName));
  }

  let candidate = programScope.generateUidIdentifier(baseName).name;
  while (reservedImportLocalNames.has(candidate)) {
    candidate = programScope.generateUidIdentifier(baseName).name;
  }
  return candidate;
}

function getClientSourceKey(
  createImportPath: string,
  entrypointKey: string,
  mode: ClientBinding['mode']
) {
  const generatedInfoKey = getGeneratedInfoKey(createImportPath, entrypointKey);

  if (mode.type === 'precreated') {
    return [
      'precreated',
      generatedInfoKey,
      mode.optionsImportPath,
      mode.optionsExportName,
    ].join('::');
  }

  return [mode.type, generatedInfoKey].join('::');
}

async function resolveFactoryModule(
  specifier: string,
  importerId: string,
  resolveModule: QraftModuleAccess['resolve']
): Promise<string | null> {
  const resolved = await resolveModule(specifier, importerId);
  return normalizeOptionalResolvedId(resolved);
}

function normalizeOptionalResolvedId(resolved: string | null | undefined) {
  return resolved ? normalizeResolvedId(resolved) : null;
}

function emptyTransformState(ast: t.File): TransformState {
  return {
    ast,
    clients: [],
    namedUsages: [],
    inlineUsages: [],
    schemaUsages: [],
    generatedInfoByImport: new Map(),
    generatedInfoRequests: new Map(),
    runtimeLocalNames: {
      api: 'qraftAPIClient',
      react: 'qraftReactAPIClient',
    },
    createImports: new Map(),
    configuredFactoryNames: new Set(),
  };
}

function assignScopeLocalClientNames(
  usages: OperationUsage[],
  programScope: Scope,
  fileBindingNames: Set<string>,
  reservedImportLocalNames: Set<string>,
  localClientNamesByOperation: Map<string, string>
) {
  const contextUsages = usages.filter(
    (usage) => usage.client.mode.type === 'context'
  );
  const usagesByOperation = new Map<string, Map<string, OperationUsage[]>>();

  for (const usage of contextUsages) {
    const operationKey = [
      usage.client.clientSourceKey,
      usage.client.bindingId,
      usage.serviceName,
      usage.operationName,
    ].join(':');
    const scopeUsagesByOperation =
      usagesByOperation.get(operationKey) ?? new Map();
    const scopeUsages = scopeUsagesByOperation.get(usage.scopeKey) ?? [];
    scopeUsages.push(usage);
    scopeUsagesByOperation.set(usage.scopeKey, scopeUsages);
    usagesByOperation.set(operationKey, scopeUsagesByOperation);
  }

  for (const scopeUsagesByOperation of usagesByOperation.values()) {
    if (scopeUsagesByOperation.size <= 1) continue;

    const scopeEntries = [...scopeUsagesByOperation.entries()].map(
      ([scopeKey, scopeUsages]) => ({
        scopeKey,
        scopeUsages,
        scopeRange: parseScopeKey(scopeKey),
      })
    );

    const rootEntries = scopeEntries.filter(
      (entry) =>
        !scopeEntries.some(
          (candidate) =>
            candidate.scopeKey !== entry.scopeKey &&
            scopeContains(candidate.scopeRange, entry.scopeRange)
        )
    );

    if (rootEntries.length <= 1) continue;

    for (const entry of scopeEntries) {
      if (rootEntries.includes(entry)) continue;
      const rootParent = rootEntries.find((root) =>
        scopeContains(root.scopeRange, entry.scopeRange)
      );
      if (rootParent) {
        rootParent.scopeUsages.push(...entry.scopeUsages);
      }
    }

    for (const scopeEntry of rootEntries) {
      const usage = scopeEntry.scopeUsages[0];
      if (!usage) continue;

      const localClientName = createProgramUniqueName(
        programScope,
        composeLocalClientName(
          usage.client.name,
          usage.serviceName,
          usage.operationName
        ),
        fileBindingNames,
        reservedImportLocalNames
      );
      reservedImportLocalNames.add(localClientName);

      for (const scopeUsage of scopeEntry.scopeUsages) {
        scopeUsage.localClientName = localClientName;
        localClientNamesByOperation.set(
          [
            scopeUsage.client.clientSourceKey,
            scopeUsage.client.bindingId,
            scopeUsage.serviceName,
            scopeUsage.operationName,
            scopeUsage.scopeKey,
          ].join(':'),
          localClientName
        );
      }
    }
  }
}

function parseScopeKey(scopeKey: string) {
  const [, startText = '-1', endText = '-1'] = scopeKey.split(':', 3);
  return {
    start: Number(startText),
    end: Number(endText),
  };
}

function scopeContains(
  outer: { start: number; end: number },
  inner: { start: number; end: number }
) {
  return outer.start < inner.start && outer.end > inner.end;
}
