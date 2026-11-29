import type { Scope } from '@babel/traverse';
import type { QraftModuleAccess } from '../resolvers/common.js';
import type { EntrypointUseSignal } from './classify.js';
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
  InlineCallbackImportRequest,
  InlineImportRequest,
  OperationGroupRecord,
  OperationImportInfo,
  OperationUsage,
  PrecreatedClientEntrypoint,
  QraftTreeShakeOptions,
  RuntimeLocalNames,
  SchemaUsage,
  TransformState,
  WrapperHelperNames,
} from './types.js';
import { parse } from '@babel/parser';
import * as traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import { resolveDefaultExport } from '../interop/resolve-default-export.js';
import { createTraceableQraftModuleAccess } from '../resolvers/common.js';
import {
  getUsageScopeKey,
  isPureArgumentExpression,
  unwrapTransparentExpression,
} from './ast-utils.js';
import { callbackNeedsOptions } from './callbacks.js';
import {
  classifyClientReferencesAndInlineCalls,
  collectExportedClientBindingNodes,
  collectExportedFactoryCallNodes,
  collectUsedEntrypointKeys,
} from './classify.js';
import { createDiagnosticReporter } from './diagnostics.js';
import { normalizeEntrypoints } from './entrypoints.js';
import {
  matchesConfiguredBinding,
  readExportedDeclarationChain,
} from './exported-declarations.js';
import { getGeneratedInfoKey } from './generated-info-key.js';
import { inspectGeneratedEntrypoints } from './generated-metadata.js';
import {
  getInlineWrapperOperationKey,
  getOperationGroupKey,
  getOperationUsageKey,
  getSchemaUsageKey,
  matchClientCall,
  matchInlineClientCall,
  matchSchemaAccess,
  validateFactoryCallArguments,
} from './matchers.js';
import {
  assignScopeLocalClientNames,
  composeLocalClientName,
  createAccessibleScopedUniqueName,
  createProgramUniqueName,
  createScopedUniqueName,
  getAllBindingNames,
  getOrCreateProgramImportLocalName,
  getProgramScope,
  toPascalCase,
} from './naming.js';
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

  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['jsx', 'typescript'],
  });
  const fileBindingNames = getAllBindingNames(ast);
  const activeProgramScope = getProgramScope(ast);
  if (!activeProgramScope) {
    return emptyTransformState(ast);
  }

  const {
    createImports,
    factoryImportSignals,
    precreatedImportSignals,
    generatedInfoByImport,
  } = await collectImportedEntrypoints({
    ast,
    importerId: id,
    entrypoints,
    generatedFactoryEntrypoints,
    precreatedEntrypoints,
    metadataByEntrypointKey: generatedMetadata.metadataByEntrypointKey,
    moduleAccess: traceableModuleAccess,
  });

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

  const clients: ClientBinding[] = [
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
    )),
  ];

  const operationImports = new Map<string, OperationImportInfo>();
  const importLocalNames = new Map<string, string>();
  const reservedImportLocalNames = new Set<string>();
  const runtimeLocalNames: RuntimeLocalNames = {
    react: getOrCreateProgramImportLocalName(
      activeProgramScope,
      importLocalNames,
      reservedImportLocalNames,
      '@openapi-qraft/react:qraftReactAPIClient',
      'qraftReactAPIClient',
      fileBindingNames
    ),
    api: getOrCreateProgramImportLocalName(
      activeProgramScope,
      importLocalNames,
      reservedImportLocalNames,
      '@openapi-qraft/react:qraftAPIClient',
      'qraftAPIClient',
      fileBindingNames
    ),
  };

  discoverLocalFactoryClients({
    ast,
    createImports,
    factoryImportSignals,
    generatedInfoByImport,
    exportedClientBindingNodes,
    exportedFactoryCallNodes,
    clients,
    declarationBailoutReasons,
    allocateClientBindingId,
    diagnostics,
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

  const usageMap = collectNamedUsages({
    ast,
    clients,
    validNamedCallNodes,
    generatedInfoByImport,
    activeProgramScope,
    fileBindingNames,
    importLocalNames,
    reservedImportLocalNames,
    operationImports,
    diagnostics,
  });

  const { inlineImports, schemaUsageMap } = collectInlineAndSchemaUsages({
    ast,
    clients,
    createImports,
    validInlineCallNodes,
    validNamedSchemaNodes,
    validInlineSchemaNodes,
    generatedInfoByImport,
    activeProgramScope,
    fileBindingNames,
    importLocalNames,
    reservedImportLocalNames,
    operationImports,
    diagnostics,
  });

  applyPurityBailouts({
    clients,
    usageMap,
    schemaUsageMap,
    clientsWithUntransformedRefs,
    priorityBailoutReasons,
  });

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
    runtimeLocalNames,
    createImports,
  };
}

async function collectImportedEntrypoints({
  ast,
  importerId,
  entrypoints,
  generatedFactoryEntrypoints,
  precreatedEntrypoints,
  metadataByEntrypointKey,
  moduleAccess,
}: {
  ast: t.File;
  importerId: string;
  entrypoints: ClientEntrypoint[];
  generatedFactoryEntrypoints: GeneratedFactoryEntrypoint[];
  precreatedEntrypoints: PrecreatedClientEntrypoint[];
  metadataByEntrypointKey: Map<string, GeneratedClientMetadata | null>;
  moduleAccess: QraftModuleAccess;
}) {
  const resolveModule = moduleAccess.resolve;
  const factoryResolvedIds = new Map<
    GeneratedFactoryEntrypoint,
    string | null
  >();
  for (const entrypoint of generatedFactoryEntrypoints) {
    const resolved = await resolveFactoryModule(
      entrypoint.factory.moduleSpecifier,
      importerId,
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
        importerId,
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
    metadataByEntrypointKey,
    importerId,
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
        resolvedAbs = (await resolveModule(source, importerId)) ?? null;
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
          metadataByEntrypointKey,
          factoryResolvedIds,
          moduleAccess,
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
          metadataByEntrypointKey,
          matched.key,
          importerId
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
          ? normalizeOptionalResolvedId(await resolveModule(source, importerId))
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
        ) {
          continue;
        }

        precreatedImportSignals.set(specifier.local.name, {
          key: precreated.key,
          bindingNode: specifier.local,
        });
      }
    }
  }

  return {
    createImports,
    factoryImportSignals,
    precreatedImportSignals,
    generatedInfoByImport,
  };
}

function discoverLocalFactoryClients({
  ast,
  createImports,
  factoryImportSignals,
  generatedInfoByImport,
  exportedClientBindingNodes,
  exportedFactoryCallNodes,
  clients,
  declarationBailoutReasons,
  allocateClientBindingId,
  diagnostics,
}: {
  ast: t.File;
  createImports: Map<string, CreateImportEntry>;
  factoryImportSignals: Map<string, EntrypointUseSignal>;
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>;
  exportedClientBindingNodes: Set<t.Node>;
  exportedFactoryCallNodes: Set<t.Node>;
  clients: ClientBinding[];
  declarationBailoutReasons: DiagnosticReason[];
  allocateClientBindingId: () => number;
  diagnostics: DiagnosticReporter;
}) {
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
      const validation = validateFactoryCallArguments(
        init,
        factoryCallbacks,
        entrypointKey
      );
      if (!validation.ok) {
        declarationBailoutReasons.push(validation.reason);
        return;
      }
      if (!createImport) return;

      const createImportPath = createImport.factoryFile;
      if (validation.argKind === 'none') {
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

      const clonedExpression = t.cloneNode(validation.expression, true);
      const runtimeInput =
        factoryCallbacks === 'partial'
          ? {
              kind: 'callbacksOrOptionsExpression' as const,
              expression: clonedExpression,
            }
          : {
              kind: 'optionsExpression' as const,
              expression: clonedExpression,
            };
      const mode =
        factoryCallbacks === 'partial'
          ? {
              type: 'callbacksOrOptions' as const,
              callbacksOrOptionsExpression: t.cloneNode(
                validation.expression,
                true
              ),
            }
          : {
              type: 'options' as const,
              optionsExpression: t.cloneNode(validation.expression, true),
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
    },
  });
}

function allocateScopedWrapperHelperNames(
  declarationScope: Scope,
  localClientName: string,
  reservedScopedNames: Set<string> | undefined
): WrapperHelperNames {
  const wrapperHelperStem = toPascalCase(localClientName);
  const callbacksFunctionName = createScopedUniqueName(
    declarationScope,
    `create${wrapperHelperStem}Callbacks`,
    reservedScopedNames
  );
  if (reservedScopedNames) {
    reservedScopedNames.add(callbacksFunctionName);
  }
  const clientFunctionName = createScopedUniqueName(
    declarationScope,
    `create${wrapperHelperStem}Client`,
    reservedScopedNames
  );
  if (reservedScopedNames) {
    reservedScopedNames.add(clientFunctionName);
  }

  return {
    callbacksFunctionName,
    clientFunctionName,
  };
}

function collectNamedUsages({
  ast,
  clients,
  validNamedCallNodes,
  generatedInfoByImport,
  activeProgramScope,
  fileBindingNames,
  importLocalNames,
  reservedImportLocalNames,
  operationImports,
  diagnostics,
}: {
  ast: t.File;
  clients: ClientBinding[];
  validNamedCallNodes: Set<t.CallExpression>;
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>;
  activeProgramScope: Scope;
  fileBindingNames: Set<string>;
  importLocalNames: Map<string, string>;
  reservedImportLocalNames: Set<string>;
  operationImports: Map<string, OperationImportInfo>;
  diagnostics: DiagnosticReporter;
}) {
  const usageMap = new Map<string, OperationUsage>();
  const operationGroups = new Map<string, OperationGroupRecord>();
  const reservedScopedNamesByDeclarationScope = new Map<Scope, Set<string>>();

  traverse(ast, {
    CallExpression(callPath) {
      if (!validNamedCallNodes.has(callPath.node)) return;
      const match = matchClientCall(callPath, clients);
      if (!match) return;

      const generatedInfo = generatedInfoByImport.get(
        getGeneratedInfoKey(
          match.client.createImportPath,
          match.client.entrypoint.key
        )
      );
      if (!generatedInfo) {
        return skipOrdinaryTransformCandidate(
          diagnostics,
          'generated-client-unresolved',
          'Generated client was not resolved.'
        );
      }
      if (
        match.client.mode.type === 'context' &&
        match.client.runtimeInput.kind !== 'context' &&
        callbackNeedsOptions(match.callbackName)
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
      if (!operationImport) {
        return skipUnresolvedTransformCandidate(
          diagnostics,
          'operation-import-unresolved',
          'Operation import was not resolved.'
        );
      }

      const callbackLocalName = getOrCreateProgramImportLocalName(
        activeProgramScope,
        importLocalNames,
        reservedImportLocalNames,
        `@openapi-qraft/react/callbacks/${match.callbackName}`,
        match.callbackName,
        fileBindingNames
      );

      const scopeKey = getUsageScopeKey(callPath);
      const operationKey = getOperationGroupKey(
        match.client,
        match.serviceName,
        match.operationName,
        scopeKey
      );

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

      const baseLocalClientName = composeLocalClientName(
        match.client.name,
        match.serviceName,
        match.operationName
      );
      const isPartialWrapperClient =
        match.client.runtimeInput.kind === 'callbacksOrOptionsExpression';

      let group = operationGroups.get(operationKey);
      if (!group) {
        const usageScopes = [callPath.scope];
        const localClientName =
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
        const wrapperHelperNames = isPartialWrapperClient
          ? allocateScopedWrapperHelperNames(
              match.client.declarationScope,
              localClientName,
              reservedScopedNames
            )
          : undefined;
        group = {
          localClientName,
          ...(wrapperHelperNames ? { wrapperHelperNames } : {}),
          usageScopes,
          usages: [],
        };
        operationGroups.set(operationKey, group);
      } else {
        if (!group.usageScopes.includes(callPath.scope)) {
          group.usageScopes.push(callPath.scope);
        }

        if (
          match.client.mode.type !== 'precreated' &&
          group.usageScopes.some((scope) =>
            Boolean(scope.getBinding(group!.localClientName))
          )
        ) {
          if (reservedScopedNames) {
            reservedScopedNames.delete(group.localClientName);
            if (group.wrapperHelperNames) {
              reservedScopedNames.delete(
                group.wrapperHelperNames.callbacksFunctionName
              );
              reservedScopedNames.delete(
                group.wrapperHelperNames.clientFunctionName
              );
            }
          }

          const localClientName = createAccessibleScopedUniqueName(
            match.client.declarationScope,
            group.usageScopes,
            baseLocalClientName,
            reservedScopedNames
          );
          if (reservedScopedNames) {
            reservedScopedNames.add(localClientName);
          }

          const wrapperHelperNames = isPartialWrapperClient
            ? allocateScopedWrapperHelperNames(
                match.client.declarationScope,
                localClientName,
                reservedScopedNames
              )
            : undefined;

          group.localClientName = localClientName;
          group.wrapperHelperNames = wrapperHelperNames;

          for (const existingUsage of group.usages) {
            existingUsage.localClientName = localClientName;
            existingUsage.wrapperHelperNames = wrapperHelperNames;
          }
        }
      }

      const usageKey = getOperationUsageKey(
        match.client,
        match.serviceName,
        match.operationName,
        match.callbackName,
        scopeKey
      );
      if (!usageMap.has(usageKey)) {
        const usage: OperationUsage = {
          client: match.client,
          serviceName: match.serviceName,
          operationName: match.operationName,
          callbackName: match.callbackName,
          callbackLocalName,
          localClientName: group.localClientName,
          ...(group.wrapperHelperNames
            ? { wrapperHelperNames: group.wrapperHelperNames }
            : {}),
          operationImport,
          scopeKey,
        };
        usageMap.set(usageKey, usage);
        group.usages.push(usage);
      }
    },
  });

  assignScopeLocalClientNames(
    [...usageMap.values()],
    activeProgramScope,
    fileBindingNames,
    reservedImportLocalNames,
    operationGroups
  );

  return usageMap;
}

function collectInlineAndSchemaUsages({
  ast,
  clients,
  createImports,
  validInlineCallNodes,
  validNamedSchemaNodes,
  validInlineSchemaNodes,
  generatedInfoByImport,
  activeProgramScope,
  fileBindingNames,
  importLocalNames,
  reservedImportLocalNames,
  operationImports,
  diagnostics,
}: {
  ast: t.File;
  clients: ClientBinding[];
  createImports: Map<string, CreateImportEntry>;
  validInlineCallNodes: Set<t.CallExpression>;
  validNamedSchemaNodes: Set<t.MemberExpression>;
  validInlineSchemaNodes: Set<t.MemberExpression>;
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>;
  activeProgramScope: Scope;
  fileBindingNames: Set<string>;
  importLocalNames: Map<string, string>;
  reservedImportLocalNames: Set<string>;
  operationImports: Map<string, OperationImportInfo>;
  diagnostics: DiagnosticReporter;
}) {
  const inlineImports: InlineImportRequest[] = [];
  const inlineWrapperHelperNamesByOperation = new Map<
    string,
    WrapperHelperNames
  >();
  const schemaUsageMap = new Map<string, SchemaUsage>();

  traverse(ast, {
    CallExpression(callPath) {
      if (!validInlineCallNodes.has(callPath.node)) return;
      const match = matchInlineClientCall(callPath, createImports);
      if (!match) return;

      const generatedInfo = generatedInfoByImport.get(
        getGeneratedInfoKey(match.createImportPath, match.entrypoint.key)
      );
      if (!generatedInfo) {
        return skipOrdinaryTransformCandidate(
          diagnostics,
          'generated-inline-client-unresolved',
          'Generated inline client was not resolved.'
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
      if (!operationImport) {
        return skipUnresolvedTransformCandidate(
          diagnostics,
          'inline-operation-import-unresolved',
          'Inline operation import was not resolved.'
        );
      }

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
          : undefined;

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
        ...(wrapperHelperNames ? { wrapperHelperNames } : {}),
        kind: 'callback',
      });
    },
    MemberExpression(memberPath) {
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
      if (!generatedInfo) {
        return skipOrdinaryTransformCandidate(
          diagnostics,
          'generated-client-unresolved',
          'Generated client was not resolved.'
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
      if (!operationImport) {
        return skipUnresolvedTransformCandidate(
          diagnostics,
          'operation-import-unresolved',
          'Operation import was not resolved.'
        );
      }

      const scopeKey = getUsageScopeKey(memberPath);
      const key = getSchemaUsageKey(
        match.sourceKey,
        match.serviceName,
        match.operationName,
        scopeKey
      );

      if (!schemaUsageMap.has(key)) {
        schemaUsageMap.set(key, {
          client: match.kind === 'named' ? match.client : null,
          sourceKey: match.sourceKey,
          serviceName: match.serviceName,
          operationName: match.operationName,
          operationImport,
          scopeKey,
        });
      }
    },
  });

  return { inlineImports, schemaUsageMap };
}

function applyPurityBailouts({
  clients,
  usageMap,
  schemaUsageMap,
  clientsWithUntransformedRefs,
  priorityBailoutReasons,
}: {
  clients: ClientBinding[];
  usageMap: Map<string, OperationUsage>;
  schemaUsageMap: Map<string, SchemaUsage>;
  clientsWithUntransformedRefs: Set<ClientBinding>;
  priorityBailoutReasons: DiagnosticReason[];
}) {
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
        metadata: metadataByEntrypointKey.get(config.key) ?? null,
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
  wrapperHelperNamesByOperation: Map<string, WrapperHelperNames>;
  createImportPath: string;
  entrypointKey: string;
  serviceName: string;
  operationName: string;
  programScope: Scope;
  fileBindingNames: Set<string>;
  reservedImportLocalNames: Set<string>;
}): WrapperHelperNames {
  const key = getInlineWrapperOperationKey(
    createImportPath,
    entrypointKey,
    serviceName,
    operationName
  );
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
    runtimeLocalNames: {
      api: 'qraftAPIClient',
      react: 'qraftReactAPIClient',
    },
    createImports: new Map(),
  };
}
