import type { NodePath } from '@babel/traverse';
import type {
  ClientBinding,
  CreateImportEntry,
  GeneratedClientInfo,
  InlineCallbackImportRequest,
  InlineImportRequest,
  OperationUsage,
  RuntimeArgument,
  RuntimeLocalNames,
  SchemaUsage,
  TransformState,
  WrapperHelperDeclaration,
  WrapperRuntimeKind,
} from './types.js';
import * as traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import { resolveDefaultExport } from '../interop/resolve-default-export.js';
import {
  getStaticMemberPath,
  getStaticMemberRoot,
  getUsageScopeKey,
  isCallCallee,
  isMutationTarget,
  isPureArgumentExpression,
  isSupportedFactoryCallArity,
} from './ast-utils.js';
import {
  callbackNeedsOptions,
  callbackNeedsReactRuntime,
  isUtilityOperationCallback,
} from './callbacks.js';
import { getGeneratedInfoKey } from './generated-info-key.js';

const traverse =
  resolveDefaultExport<(typeof import('@babel/traverse'))['default']>(
    traverseModule
  );

type WrapperTypeLocalNames = {
  createAPIClientOptions: string;
  createAPIQueryClientOptions: string;
  createAPIBasicQueryClientOptions: string;
  createAPIBasicClientOptions: string;
  apiQueryClientServices: string;
  apiBasicQueryClientServices: string;
  apiBasicClientServices: string;
  apiUtilityClientServices: string;
  apiQueryClientMethodsServices: string | null;
  apiBasicQueryClientMethodsServices: string | null;
  apiBasicClientMethodsServices: string | null;
  apiQueryClientHooksServices: string | null;
};

function selectRuntimeHelper(
  callbackNames: readonly { callbackName: string }[]
): WrapperRuntimeKind {
  return callbackNames.some((callback) =>
    callbackNeedsReactRuntime(callback.callbackName)
  )
    ? 'react'
    : 'api';
}

function selectOptimizedClientRuntimeHelper(
  usage: OperationUsage,
  callbacks: Array<{ callbackName: string }>
): WrapperRuntimeKind {
  if (usage.client.runtimeInput.kind !== 'context') return 'api';
  return selectRuntimeHelper(callbacks);
}

function selectWrapperRuntimeHelper(
  generatedInfo: GeneratedClientInfo | null
): WrapperRuntimeKind {
  return generatedInfo?.contextName && generatedInfo.contextImportPath
    ? 'react'
    : 'api';
}

/**
 * Apply the collected transform mutations by rewriting call sites, inserting
 * imports, emitting optimized clients, and removing declarations that became
 * dead after the rewrite. The state owns the parsed Babel AST, and this
 * function mutates that AST in place.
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
 * applyTransformMutations(state);
 *
 * // `state.ast` now contains the rewritten named client call and imports.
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
 * applyTransformMutations(state);
 *
 * // `state.ast` now contains the rewritten precreated client call.
 * ```
 */
export function applyTransformMutations(state: TransformState): void {
  const { runtimeLocalNames } = state;
  const usages = [...state.namedUsages];
  const inlineCallbackUsages = state.inlineUsages.filter(
    (usage): usage is InlineCallbackImportRequest => usage.kind !== 'schema'
  );
  const wrapperHelpers: WrapperHelperDeclaration[] = [];
  rewriteNamedClientCalls(state.ast, state.clients, state.namedUsages);
  rewriteInlineClientCalls(
    state.ast,
    state.createImports,
    state.generatedInfoByImport,
    runtimeLocalNames,
    inlineCallbackUsages,
    wrapperHelpers
  );
  rewriteSchemaAccesses(
    state.ast,
    state.createImports,
    state.clients,
    state.schemaUsages
  );
  const optimizedOutput = insertOptimizedClients(
    state.ast,
    usages,
    state.generatedInfoByImport,
    wrapperHelpers,
    {
      api: runtimeLocalNames.api,
      react: runtimeLocalNames.react,
    }
  );
  resolveWrapperContextLocalNames(state.ast, wrapperHelpers);
  resolveWrapperCallbacksTypeNames(state.ast, wrapperHelpers);
  const wrapperTypeLocalNames = getWrapperTypeLocalNames(
    state.ast,
    wrapperHelpers
  );
  insertWrapperHelpers(state.ast, wrapperHelpers, wrapperTypeLocalNames, {
    api: runtimeLocalNames.api,
    react: runtimeLocalNames.react,
  });
  insertImports(
    state.ast,
    usages,
    inlineCallbackUsages,
    state.schemaUsages,
    state.generatedInfoByImport,
    optimizedOutput.generatedDeclarations,
    wrapperHelpers,
    wrapperTypeLocalNames,
    {
      api: runtimeLocalNames.api,
      react: runtimeLocalNames.react,
    }
  );
  const transformedClientBindings = new Set<t.Node>([
    ...usages.map((usage) => usage.client.bindingNode),
    ...state.schemaUsages.flatMap((usage) =>
      usage.client ? [usage.client.bindingNode] : []
    ),
  ]);
  removeFullyTransformedClients(
    state.ast,
    state.clients,
    transformedClientBindings
  );
  const createImportBindingNodes = new Set<t.Node>(
    [...state.createImports.values()].map((entry) => entry.bindingNode)
  );
  removeEmptyCreateImports(state.ast, createImportBindingNodes);
}

function rewriteNamedClientCalls(
  ast: t.File,
  clients: ClientBinding[],
  usages: OperationUsage[]
) {
  const usageByKey = new Map(
    usages.map((usage) => [
      [
        usage.client.clientSourceKey,
        usage.client.bindingId,
        usage.serviceName,
        usage.operationName,
        usage.callbackName,
        usage.scopeKey,
      ].join(':'),
      usage,
    ])
  );

  traverse(ast, {
    CallExpression(callPath) {
      const match = matchClientCall(callPath, clients);
      if (!match) return;

      const usage = usageByKey.get(
        [
          match.client.clientSourceKey,
          match.client.bindingId,
          match.serviceName,
          match.operationName,
          match.callbackName,
          getUsageScopeKey(callPath),
        ].join(':')
      );
      if (!usage) return;

      if (match.callbackName === 'operationInvokeFn') {
        callPath.node.callee = t.identifier(usage.localClientName);
        return;
      }

      const callee = callPath.node.callee as t.MemberExpression;
      callee.object = t.identifier(usage.localClientName);
    },
  });
}

function rewriteInlineClientCalls(
  ast: t.File,
  createImports: Map<string, CreateImportEntry>,
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  runtimeLocalNames: RuntimeLocalNames,
  inlineUsages: InlineCallbackImportRequest[],
  wrapperHelpers: WrapperHelperDeclaration[]
) {
  const inlineUsagesByMatchKey = new Map<string, InlineCallbackImportRequest>();
  for (const usage of inlineUsages) {
    const key = getInlineUsageMatchKey(usage);
    const existing = inlineUsagesByMatchKey.get(key);
    if (!existing) {
      inlineUsagesByMatchKey.set(key, usage);
      continue;
    }

    inlineUsagesByMatchKey.set(
      key,
      existing.wrapperCallbacksFunctionName ||
        existing.wrapperClientFunctionName
        ? existing
        : usage
    );
  }

  traverse(ast, {
    CallExpression(callPath) {
      const match = matchInlineClientCall(callPath, createImports);
      if (!match) return;

      const usage = inlineUsagesByMatchKey.get(getInlineUsageMatchKey(match));
      if (!usage) return;

      const currentRuntimeInput = deriveInlineRuntimeInputForCallSite(match);
      const newClientCall =
        currentRuntimeInput.kind === 'callbacksOrOptionsExpression'
          ? createInlineWrappedClientCall(
              usage,
              currentRuntimeInput,
              generatedInfoByImport,
              wrapperHelpers,
              runtimeLocalNames.api
            )
          : createInlineDirectClientCall(
              usage,
              currentRuntimeInput.expression,
              runtimeLocalNames.api
            );

      if (match.callbackName === 'operationInvokeFn') {
        callPath.node.callee = newClientCall;
      } else {
        const callee = callPath.node.callee as t.MemberExpression;
        callee.object = newClientCall;
      }
    },
  });
}

function deriveInlineRuntimeInputForCallSite(match: {
  entrypointKey: ClientBinding['entrypointKey'];
  factoryCallbacks?: CreateImportEntry['entrypoint']['factoryCallbacks'];
  optionsExpression: RuntimeArgument | null;
  serviceName: string;
  operationName: string;
  callbackName: string;
  createImportPath: string;
}) {
  const expression = match.optionsExpression
    ? t.cloneNode(match.optionsExpression, true)
    : null;

  if (!expression) {
    return {
      kind: 'none',
      expression: null,
    } as const;
  }

  return {
    kind:
      match.factoryCallbacks === 'partial'
        ? 'callbacksOrOptionsExpression'
        : 'optionsExpression',
    expression,
  } as const;
}

function createInlineWrappedClientCall(
  usage: InlineCallbackImportRequest,
  currentRuntimeInput: {
    kind: 'none' | 'optionsExpression' | 'callbacksOrOptionsExpression';
    expression: RuntimeArgument | null;
  },
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  wrapperHelpers: WrapperHelperDeclaration[],
  runtimeLocalName: string
) {
  const callbacksFunctionName = usage.wrapperCallbacksFunctionName;
  const clientFunctionName = usage.wrapperClientFunctionName;
  if (currentRuntimeInput.kind !== 'callbacksOrOptionsExpression') {
    return createInlineDirectClientCall(
      usage,
      currentRuntimeInput.expression,
      runtimeLocalName
    );
  }

  if (!currentRuntimeInput.expression) {
    return createInlineDirectClientCall(
      usage,
      currentRuntimeInput.expression,
      runtimeLocalName
    );
  }

  if (!callbacksFunctionName || !clientFunctionName) {
    throw new Error(
      'Missing generated partial factory wrapper helper names for inline client usage.'
    );
  }

  const generatedInfo = generatedInfoByImport.get(
    getGeneratedInfoKey(usage.createImportPath, usage.entrypoint.key)
  );
  registerWrapperHelperDeclaration(wrapperHelpers, {
    key: `${callbacksFunctionName}:${clientFunctionName}`,
    runtimeKind: selectWrapperRuntimeHelper(generatedInfo ?? null),
    callbacksFunctionName,
    callbacksTypeName: createCallbackTypeName(callbacksFunctionName),
    clientFunctionName,
    operationLocalName: usage.operationImport.localName,
    callbacks: [
      {
        callbackName: usage.callbackName,
        callbackLocalName: usage.callbackLocalName,
      },
    ],
    contextImportPath: generatedInfo?.contextImportPath ?? null,
    contextImportName: generatedInfo?.contextName ?? null,
    contextLocalName: null,
  });

  return t.callExpression(t.identifier(clientFunctionName), [
    currentRuntimeInput.expression,
  ]);
}

function createInlineDirectClientCall(
  usage: InlineCallbackImportRequest,
  currentRuntimeExpression: RuntimeArgument | null,
  runtimeLocalName: string
) {
  const args: RuntimeArgument[] = [
    t.identifier(usage.operationImport.localName),
    t.objectExpression([
      t.objectProperty(
        t.identifier(usage.callbackName),
        t.identifier(usage.callbackLocalName),
        false,
        true
      ),
    ]),
  ];

  if (currentRuntimeExpression) {
    args.push(currentRuntimeExpression);
  }

  return t.callExpression(t.identifier(runtimeLocalName), args);
}

function getInlineUsageMatchKey({
  createImportPath,
  serviceName,
  operationName,
  callbackName,
}: Pick<
  InlineImportRequest,
  'createImportPath' | 'serviceName' | 'operationName' | 'callbackName'
>) {
  return [createImportPath, serviceName, operationName, callbackName].join(':');
}

function rewriteSchemaAccesses(
  ast: t.File,
  createImports: Map<string, CreateImportEntry>,
  clients: ClientBinding[],
  schemaUsages: SchemaUsage[]
) {
  const schemaUsageByKey = new Map(
    schemaUsages.map((usage) => [
      [
        usage.sourceKey,
        usage.serviceName,
        usage.operationName,
        usage.scopeKey,
      ].join(':'),
      usage,
    ])
  );

  traverse(ast, {
    MemberExpression(memberPath) {
      rewriteSchemaAccess(memberPath);
    },
  });

  function rewriteSchemaAccess(memberPath: NodePath<t.MemberExpression>) {
    const match = matchSchemaAccess(memberPath, createImports, clients);
    if (!match) return;

    const usage = schemaUsageByKey.get(
      [
        match.sourceKey,
        match.serviceName,
        match.operationName,
        getUsageScopeKey(memberPath),
      ].join(':')
    );
    if (!usage) return;

    memberPath.node.object = t.identifier(usage.operationImport.localName);
  }
}

function insertImports(
  ast: t.File,
  usages: OperationUsage[],
  inlineImports: InlineImportRequest[],
  schemaUsages: SchemaUsage[],
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  generatedDeclarations: t.VariableDeclaration[],
  wrapperHelpers: WrapperHelperDeclaration[],
  wrapperTypeLocalNames: WrapperTypeLocalNames,
  runtimeLocalNames: RuntimeLocalNames
) {
  const body = ast.program.body;
  const imported = getExistingImports(ast);
  const declarations: t.ImportDeclaration[] = [];
  const callbackInlineImports = inlineImports.filter(
    (inline) => inline.kind !== 'schema'
  );
  const hasScopeSplitContextUsage = hasScopeSplitUsage(usages);
  const callbacksByClientScopeKey = new Map<
    string,
    Array<{ callbackName: string }>
  >();
  for (const usage of usages) {
    if (
      usage.client.runtimeInput.kind === 'optionsFactoryCall' ||
      usage.client.runtimeInput.kind === 'callbacksOrOptionsExpression'
    ) {
      continue;
    }
    const usageKey = getRuntimeHelperUsageKey(usage);
    const callbacks = callbacksByClientScopeKey.get(usageKey) ?? [];
    callbacks.push({ callbackName: usage.callbackName });
    callbacksByClientScopeKey.set(usageKey, callbacks);
  }
  const runtimeHelperKindsByClientScopeKey = new Map<
    string,
    WrapperRuntimeKind
  >();
  for (const [usageKey, callbackNames] of callbacksByClientScopeKey) {
    const usage = usages.find(
      (candidate) => getRuntimeHelperUsageKey(candidate) === usageKey
    );
    if (!usage) continue;
    runtimeHelperKindsByClientScopeKey.set(
      usageKey,
      selectOptimizedClientRuntimeHelper(usage, callbackNames)
    );
  }
  let needsApiRuntimeImport =
    usages.some(
      (usage) => usage.client.runtimeInput.kind === 'optionsFactoryCall'
    ) || hasScopeSplitContextUsage;
  let needsReactRuntimeImport = false;
  for (const kind of runtimeHelperKindsByClientScopeKey.values()) {
    if (kind === 'api') {
      needsApiRuntimeImport = true;
    } else {
      needsReactRuntimeImport = true;
    }
  }
  if (
    callbackInlineImports.some(
      (inline) =>
        !inline.wrapperCallbacksFunctionName ||
        !inline.wrapperClientFunctionName
    )
  ) {
    needsApiRuntimeImport = true;
  }
  for (const wrapperHelper of wrapperHelpers) {
    if (wrapperHelper.runtimeKind === 'api') {
      needsApiRuntimeImport = true;
    } else {
      needsReactRuntimeImport = true;
    }
  }

  if (needsApiRuntimeImport) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'qraftAPIClient',
      runtimeLocalNames.api
    );
  }

  if (needsReactRuntimeImport) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'qraftReactAPIClient',
      runtimeLocalNames.react
    );
  }

  if (wrapperHelpers.length > 0) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'CreateAPIClientOptions',
      wrapperTypeLocalNames.createAPIClientOptions,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'CreateAPIQueryClientOptions',
      wrapperTypeLocalNames.createAPIQueryClientOptions,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'CreateAPIBasicQueryClientOptions',
      wrapperTypeLocalNames.createAPIBasicQueryClientOptions,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'CreateAPIBasicClientOptions',
      wrapperTypeLocalNames.createAPIBasicClientOptions,
      'type'
    );
  }
  if (
    wrapperHelpers.some((wrapperHelper) => wrapperHelper.runtimeKind === 'api')
  ) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIQueryClientServices',
      wrapperTypeLocalNames.apiQueryClientServices,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIBasicQueryClientServices',
      wrapperTypeLocalNames.apiBasicQueryClientServices,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIBasicClientServices',
      wrapperTypeLocalNames.apiBasicClientServices,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIUtilityClientServices',
      wrapperTypeLocalNames.apiUtilityClientServices,
      'type'
    );
  }
  if (
    wrapperHelpers.some(
      (wrapperHelper) => wrapperHelper.runtimeKind === 'react'
    ) &&
    wrapperTypeLocalNames.apiQueryClientMethodsServices &&
    wrapperTypeLocalNames.apiBasicQueryClientMethodsServices &&
    wrapperTypeLocalNames.apiBasicClientMethodsServices &&
    wrapperTypeLocalNames.apiQueryClientHooksServices
  ) {
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIQueryClientMethodsServices',
      wrapperTypeLocalNames.apiQueryClientMethodsServices,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIBasicQueryClientMethodsServices',
      wrapperTypeLocalNames.apiBasicQueryClientMethodsServices,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIBasicClientMethodsServices',
      wrapperTypeLocalNames.apiBasicClientMethodsServices,
      'type'
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      '@openapi-qraft/react',
      'APIQueryClientHooksServices',
      wrapperTypeLocalNames.apiQueryClientHooksServices,
      'type'
    );
  }

  for (const wrapperHelper of wrapperHelpers) {
    const shouldImportContext =
      wrapperHelper.runtimeKind === 'react' &&
      wrapperHelper.contextImportPath !== null &&
      wrapperHelper.contextImportName !== null &&
      wrapperHelper.contextLocalName !== null;

    if (!shouldImportContext) continue;
    if (
      wrapperHelper.contextImportPath === null ||
      wrapperHelper.contextImportName === null ||
      wrapperHelper.contextLocalName === null
    ) {
      continue;
    }

    const contextImportPath = wrapperHelper.contextImportPath;
    const contextImportName = wrapperHelper.contextImportName;
    const contextLocalName = wrapperHelper.contextLocalName;

    addNamedImportDeclaration(
      declarations,
      imported,
      contextImportPath,
      contextImportName,
      contextLocalName
    );
  }

  for (const usage of usages) {
    const generatedInfo =
      usage.client.runtimeInput.kind === 'context'
        ? generatedInfoByImport.get(
            getGeneratedInfoKey(
              usage.client.createImportPath,
              usage.client.entrypointKey
            )
          )
        : null;
    const contextImportPath = generatedInfo?.contextImportPath ?? null;
    const contextName = generatedInfo?.contextName ?? null;
    const shouldImportContext =
      usage.client.runtimeInput.kind === 'context' &&
      callbackNeedsOptions(usage.callbackName) &&
      contextName !== null &&
      contextImportPath !== null &&
      !hasImportLocalName(ast, contextName);

    if (shouldImportContext && usage.callbackName === 'operationInvokeFn') {
      addNamedImportDeclaration(
        declarations,
        imported,
        contextImportPath,
        contextName
      );
    }

    addNamedImportDeclaration(
      declarations,
      imported,
      `@openapi-qraft/react/callbacks/${usage.callbackName}`,
      usage.callbackName,
      usage.callbackLocalName
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      usage.operationImport.importPath,
      usage.operationImport.operationName,
      usage.operationImport.localName
    );

    if (shouldImportContext && usage.callbackName !== 'operationInvokeFn') {
      addNamedImportDeclaration(
        declarations,
        imported,
        contextImportPath,
        contextName
      );
    }

    if (usage.client.runtimeInput.kind === 'optionsFactoryCall') {
      addNamedImportDeclaration(
        declarations,
        imported,
        usage.client.runtimeInput.target.moduleSpecifier,
        usage.client.runtimeInput.target.exportName
      );
    }
  }

  for (const inline of callbackInlineImports) {
    addNamedImportDeclaration(
      declarations,
      imported,
      `@openapi-qraft/react/callbacks/${inline.callbackName}`,
      inline.callbackName,
      inline.callbackLocalName
    );
    addNamedImportDeclaration(
      declarations,
      imported,
      inline.operationImport.importPath,
      inline.operationImport.operationName,
      inline.operationImport.localName
    );
  }

  for (const schema of schemaUsages) {
    addNamedImportDeclaration(
      declarations,
      imported,
      schema.operationImport.importPath,
      schema.operationImport.operationName,
      schema.operationImport.localName
    );
  }

  const lastImportIndex = findLastImportIndex(body);
  const firstGeneratedDeclarationIndex = findFirstGeneratedDeclarationIndex(
    body,
    generatedDeclarations
  );
  const insertIndex =
    firstGeneratedDeclarationIndex === -1
      ? lastImportIndex + 1
      : Math.min(lastImportIndex + 1, firstGeneratedDeclarationIndex);
  body.splice(insertIndex, 0, ...declarations);
}

function addNamedImportDeclaration(
  declarations: t.ImportDeclaration[],
  imported: Set<string>,
  source: string,
  importedName: string,
  localName = importedName,
  importKind: 'value' | 'type' = 'value'
) {
  const key = `${importKind}:${source}:${importedName}:${localName}`;
  if (imported.has(key)) return;
  imported.add(key);
  const specifier = t.importSpecifier(
    t.identifier(localName),
    t.identifier(importedName)
  );
  specifier.importKind = importKind;
  declarations.push(t.importDeclaration([specifier], t.stringLiteral(source)));
}

function getRuntimeHelperUsageKey(usage: OperationUsage) {
  return `${usage.client.bindingId}:${usage.localClientName}:${usage.scopeKey}`;
}

function getExistingImports(ast: t.File) {
  const imported = new Set<string>();
  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node)) continue;
    for (const specifier of node.specifiers) {
      if (
        t.isImportSpecifier(specifier) &&
        t.isIdentifier(specifier.imported)
      ) {
        if (t.isIdentifier(specifier.local)) {
          imported.add(
            `${getImportKindForSpecifier(node, specifier)}:${node.source.value}:${specifier.imported.name}:${specifier.local.name}`
          );
        }
      }
    }
  }
  return imported;
}

function getWrapperTypeLocalNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[]
): WrapperTypeLocalNames {
  const programScope = getProgramScope(ast);
  if (!programScope) {
    return {
      createAPIClientOptions: 'CreateAPIClientOptions',
      createAPIQueryClientOptions: 'CreateAPIQueryClientOptions',
      createAPIBasicQueryClientOptions: 'CreateAPIBasicQueryClientOptions',
      createAPIBasicClientOptions: 'CreateAPIBasicClientOptions',
      apiQueryClientServices: 'APIQueryClientServices',
      apiBasicQueryClientServices: 'APIBasicQueryClientServices',
      apiBasicClientServices: 'APIBasicClientServices',
      apiUtilityClientServices: 'APIUtilityClientServices',
      apiQueryClientMethodsServices: 'APIQueryClientMethodsServices',
      apiBasicQueryClientMethodsServices: 'APIBasicQueryClientMethodsServices',
      apiBasicClientMethodsServices: 'APIBasicClientMethodsServices',
      apiQueryClientHooksServices: 'APIQueryClientHooksServices',
    };
  }

  const fileBindingNames = getAllBindingNames(ast);
  const reservedImportLocalNames = getAllImportLocalNames(ast);
  const importLocalNames = new Map<string, string>();
  const hasReactWrappers = wrapperHelpers.some(
    (wrapperHelper) => wrapperHelper.runtimeKind === 'react'
  );

  return {
    createAPIClientOptions: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'CreateAPIClientOptions',
      preferredLocalName: 'CreateAPIClientOptions',
      importKind: 'type',
    }),
    createAPIQueryClientOptions: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'CreateAPIQueryClientOptions',
      preferredLocalName: 'CreateAPIQueryClientOptions',
      importKind: 'type',
    }),
    createAPIBasicQueryClientOptions: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'CreateAPIBasicQueryClientOptions',
      preferredLocalName: 'CreateAPIBasicQueryClientOptions',
      importKind: 'type',
    }),
    createAPIBasicClientOptions: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'CreateAPIBasicClientOptions',
      preferredLocalName: 'CreateAPIBasicClientOptions',
      importKind: 'type',
    }),
    apiQueryClientServices: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'APIQueryClientServices',
      preferredLocalName: 'APIQueryClientServices',
      importKind: 'type',
    }),
    apiBasicQueryClientServices: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'APIBasicQueryClientServices',
      preferredLocalName: 'APIBasicQueryClientServices',
      importKind: 'type',
    }),
    apiBasicClientServices: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'APIBasicClientServices',
      preferredLocalName: 'APIBasicClientServices',
      importKind: 'type',
    }),
    apiUtilityClientServices: getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName: 'APIUtilityClientServices',
      preferredLocalName: 'APIUtilityClientServices',
      importKind: 'type',
    }),
    apiQueryClientMethodsServices: hasReactWrappers
      ? getOrCreateImportLocalName({
          ast,
          importLocalNames,
          reservedImportLocalNames,
          fileBindingNames,
          programScope,
          source: '@openapi-qraft/react',
          importedName: 'APIQueryClientMethodsServices',
          preferredLocalName: 'APIQueryClientMethodsServices',
          importKind: 'type',
        })
      : null,
    apiBasicQueryClientMethodsServices: hasReactWrappers
      ? getOrCreateImportLocalName({
          ast,
          importLocalNames,
          reservedImportLocalNames,
          fileBindingNames,
          programScope,
          source: '@openapi-qraft/react',
          importedName: 'APIBasicQueryClientMethodsServices',
          preferredLocalName: 'APIBasicQueryClientMethodsServices',
          importKind: 'type',
        })
      : null,
    apiBasicClientMethodsServices: hasReactWrappers
      ? getOrCreateImportLocalName({
          ast,
          importLocalNames,
          reservedImportLocalNames,
          fileBindingNames,
          programScope,
          source: '@openapi-qraft/react',
          importedName: 'APIBasicClientMethodsServices',
          preferredLocalName: 'APIBasicClientMethodsServices',
          importKind: 'type',
        })
      : null,
    apiQueryClientHooksServices: hasReactWrappers
      ? getOrCreateImportLocalName({
          ast,
          importLocalNames,
          reservedImportLocalNames,
          fileBindingNames,
          programScope,
          source: '@openapi-qraft/react',
          importedName: 'APIQueryClientHooksServices',
          preferredLocalName: 'APIQueryClientHooksServices',
          importKind: 'type',
        })
      : null,
  };
}

function resolveWrapperContextLocalNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[]
) {
  const reactContextWrappers = wrapperHelpers.filter(
    (wrapperHelper) =>
      wrapperHelper.runtimeKind === 'react' &&
      wrapperHelper.contextImportPath !== null &&
      wrapperHelper.contextImportName !== null
  );
  if (reactContextWrappers.length === 0) return;

  const programScope = getProgramScope(ast);
  if (!programScope) {
    for (const wrapperHelper of reactContextWrappers) {
      wrapperHelper.contextLocalName = wrapperHelper.contextImportName;
    }
    return;
  }

  const fileBindingNames = getAllBindingNames(ast);
  const reservedImportLocalNames = getAllImportLocalNames(ast);
  const importLocalNames = new Map<string, string>();

  for (const wrapperHelper of reactContextWrappers) {
    const contextImportPath = wrapperHelper.contextImportPath;
    const contextImportName = wrapperHelper.contextImportName;
    if (!contextImportPath || !contextImportName) continue;

    wrapperHelper.contextLocalName = getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: contextImportPath,
      importedName: contextImportName,
      preferredLocalName: contextImportName,
      importKind: 'value',
    });
  }
}

function resolveWrapperCallbacksTypeNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[]
) {
  const programScope = getProgramScope(ast);
  if (!programScope) return;

  const fileBindingNames = getAllBindingNames(ast);
  const reservedNames = new Set([
    ...fileBindingNames,
    ...getAllImportLocalNames(ast),
    ...wrapperHelpers.map(
      (wrapperHelper) => wrapperHelper.callbacksFunctionName
    ),
    ...wrapperHelpers.map((wrapperHelper) => wrapperHelper.clientFunctionName),
  ]);

  for (const wrapperHelper of dedupeWrapperHelpers(wrapperHelpers)) {
    wrapperHelper.callbacksTypeName = createProgramUniqueSuffixName(
      programScope,
      wrapperHelper.callbacksTypeName,
      fileBindingNames,
      reservedNames
    );
    reservedNames.add(wrapperHelper.callbacksTypeName);
  }
}

function getOrCreateImportLocalName({
  ast,
  importLocalNames,
  reservedImportLocalNames,
  fileBindingNames,
  programScope,
  source,
  importedName,
  preferredLocalName,
  importKind,
}: {
  ast: t.File;
  importLocalNames: Map<string, string>;
  reservedImportLocalNames: Set<string>;
  fileBindingNames: Set<string>;
  programScope: import('@babel/traverse').Scope;
  source: string;
  importedName: string;
  preferredLocalName: string;
  importKind: 'value' | 'type';
}) {
  const key = `${importKind}:${source}:${importedName}`;
  const existing = importLocalNames.get(key);
  if (existing) return existing;

  const existingImportLocalName = findExistingImportLocalName(
    ast,
    source,
    importedName,
    importKind
  );
  if (existingImportLocalName) {
    importLocalNames.set(key, existingImportLocalName);
    reservedImportLocalNames.add(existingImportLocalName);
    return existingImportLocalName;
  }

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

function findExistingImportLocalName(
  ast: t.File,
  source: string,
  importedName: string,
  importKind: 'value' | 'type'
) {
  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node) || node.source.value !== source) continue;
    for (const specifier of node.specifiers) {
      if (
        t.isImportSpecifier(specifier) &&
        t.isIdentifier(specifier.imported) &&
        t.isIdentifier(specifier.local) &&
        specifier.imported.name === importedName &&
        getImportKindForSpecifier(node, specifier) === importKind
      ) {
        return specifier.local.name;
      }
    }
  }

  return null;
}

function getImportKindForSpecifier(
  declaration: t.ImportDeclaration,
  specifier: t.ImportSpecifier
): 'value' | 'type' {
  return declaration.importKind === 'type' || specifier.importKind === 'type'
    ? 'type'
    : 'value';
}

function getAllImportLocalNames(ast: t.File) {
  const names = new Set<string>();

  for (const node of ast.program.body) {
    if (!t.isImportDeclaration(node)) continue;
    for (const specifier of node.specifiers) {
      names.add(specifier.local.name);
    }
  }

  return names;
}

function hasImportLocalName(ast: t.File, name: string) {
  return ast.program.body.some(
    (node) =>
      t.isImportDeclaration(node) &&
      node.specifiers.some(
        (specifier) =>
          t.isImportSpecifier(specifier) &&
          t.isIdentifier(specifier.local) &&
          specifier.local.name === name
      )
  );
}

function insertOptimizedClients(
  ast: t.File,
  usages: OperationUsage[],
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  wrapperHelpers: WrapperHelperDeclaration[],
  runtimeLocalNames: RuntimeLocalNames
): {
  generatedDeclarations: t.VariableDeclaration[];
} {
  const implicitRuntimeUsages = usages.filter(
    (usage) =>
      usage.client.mode.type === 'context' || usage.client.mode.type === 'none'
  );
  const explicitRuntimeUsages = usages.filter(
    (usage) =>
      usage.client.mode.type === 'options' ||
      usage.client.mode.type === 'callbacksOrOptions'
  );
  const precreatedUsages = usages.filter(
    (usage) => usage.client.mode.type === 'precreated'
  );
  const precreatedDeclarations = createOptimizedClientDeclarations(
    precreatedUsages,
    precreatedUsages,
    generatedInfoByImport,
    wrapperHelpers,
    runtimeLocalNames
  );

  const insertedDeclarations: t.VariableDeclaration[] = [];
  const implicitRuntimeUsagesByClient = new Map<
    ClientBinding,
    OperationUsage[]
  >();
  for (const usage of implicitRuntimeUsages) {
    const clientUsages = implicitRuntimeUsagesByClient.get(usage.client) ?? [];
    clientUsages.push(usage);
    implicitRuntimeUsagesByClient.set(usage.client, clientUsages);
  }

  const topLevelImplicitRuntimeDeclarations: t.VariableDeclaration[] = [];
  for (const [client, clientUsages] of implicitRuntimeUsagesByClient) {
    const scopeBuckets = groupContextUsagesByScope(clientUsages);
    const declarations = scopeBuckets.flatMap((bucket) =>
      createOptimizedClientDeclarations(
        bucket.usages,
        bucket.usages,
        generatedInfoByImport,
        wrapperHelpers,
        runtimeLocalNames
      )
    );
    const statementPath = client.localInitPath?.parentPath;
    if (statementPath?.isVariableDeclaration()) {
      if (statementPath.parentPath?.isProgram()) {
        topLevelImplicitRuntimeDeclarations.push(
          ...dedupeDeclarations(declarations)
        );
      } else {
        statementPath.insertAfter(dedupeDeclarations(declarations));
      }
    }
  }

  const topLevelDeclarations = dedupeDeclarations([
    ...topLevelImplicitRuntimeDeclarations,
    ...precreatedDeclarations,
  ]);

  const usagesByClient = new Map<
    ClientBinding,
    Map<string, OperationUsage[]>
  >();
  for (const usage of explicitRuntimeUsages) {
    const scopeUsagesByClient = usagesByClient.get(usage.client) ?? new Map();
    const scopeUsages = scopeUsagesByClient.get(usage.scopeKey) ?? [];
    scopeUsages.push(usage);
    scopeUsagesByClient.set(usage.scopeKey, scopeUsages);
    usagesByClient.set(usage.client, scopeUsagesByClient);
  }

  for (const [client, scopeUsagesByClient] of usagesByClient) {
    for (const clientUsages of scopeUsagesByClient.values()) {
      const declarations = createOptimizedClientDeclarations(
        clientUsages,
        clientUsages,
        generatedInfoByImport,
        wrapperHelpers,
        runtimeLocalNames
      );
      const statementPath = client.localInitPath?.parentPath;
      if (statementPath?.isVariableDeclaration()) {
        const optimizedDeclarations = dedupeDeclarations(declarations);
        statementPath.insertAfter(optimizedDeclarations);
        insertedDeclarations.push(...optimizedDeclarations);
      }
    }
  }

  const body = ast.program.body;
  const lastImportIndex = findLastImportIndex(body);
  body.splice(lastImportIndex + 1, 0, ...topLevelDeclarations);
  insertedDeclarations.push(...topLevelDeclarations);

  return {
    generatedDeclarations: insertedDeclarations,
  };
}

function hasScopeSplitUsage(usages: OperationUsage[]) {
  const scopeKeysByOperation = new Map<string, Set<string>>();

  for (const usage of usages) {
    if (usage.client.mode.type === 'precreated') continue;
    const key = [
      usage.client.clientSourceKey,
      usage.client.bindingId,
      usage.serviceName,
      usage.operationName,
    ].join(':');
    const scopeKeys = scopeKeysByOperation.get(key) ?? new Set<string>();
    scopeKeys.add(usage.scopeKey);
    scopeKeysByOperation.set(key, scopeKeys);
  }

  return [...scopeKeysByOperation.values()].some(
    (scopeKeys) => scopeKeys.size > 1
  );
}

type ScopeUsageBucket = {
  scopeKey: string;
  usages: OperationUsage[];
};

function groupUsagesByScope(usages: OperationUsage[]): ScopeUsageBucket[] {
  const buckets = new Map<string, OperationUsage[]>();

  for (const usage of usages) {
    const next = buckets.get(usage.scopeKey) ?? [];
    next.push(usage);
    buckets.set(usage.scopeKey, next);
  }

  return [...buckets.entries()].map(([scopeKey, scopeUsages]) => ({
    scopeKey,
    usages: scopeUsages,
  }));
}

function groupContextUsagesByScope(
  usages: OperationUsage[]
): ScopeUsageBucket[] {
  return groupUsagesByScope(usages);
}

function createOptimizedClientDeclarations(
  declarationsUsages: OperationUsage[],
  callbackUsages: OperationUsage[],
  generatedInfoByImport: Map<string, GeneratedClientInfo | null>,
  wrapperHelpers: WrapperHelperDeclaration[],
  runtimeLocalNames: RuntimeLocalNames
) {
  return declarationsUsages.map((usage) => {
    const callbacks = callbackUsages
      .filter((item) => item.localClientName === usage.localClientName)
      .map((item) => ({
        callbackName: item.callbackName,
        callbackLocalName: item.callbackLocalName,
      }))
      .filter(
        (item, index, all) =>
          all.findIndex(
            (candidate) => candidate.callbackName === item.callbackName
          ) === index
      );
    const generatedInfo = generatedInfoByImport.get(
      getGeneratedInfoKey(
        usage.client.createImportPath,
        usage.client.entrypointKey
      )
    );

    return createOptimizedClientDeclaration(
      usage,
      callbacks,
      generatedInfo ?? null,
      wrapperHelpers,
      runtimeLocalNames
    );
  });
}

function createOptimizedClientDeclaration(
  usage: OperationUsage,
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>,
  generatedInfo: GeneratedClientInfo | null,
  wrapperHelpers: WrapperHelperDeclaration[],
  runtimeLocalNames: RuntimeLocalNames
) {
  if (usage.client.runtimeInput.kind === 'callbacksOrOptionsExpression') {
    const callbacksFunctionName = usage.wrapperCallbacksFunctionName;
    const clientFunctionName = usage.wrapperClientFunctionName;

    if (!callbacksFunctionName || !clientFunctionName) {
      throw new Error(
        'Missing generated partial factory wrapper helper names for named client usage.'
      );
    }

    registerWrapperHelperDeclaration(wrapperHelpers, {
      key: `${callbacksFunctionName}:${clientFunctionName}`,
      runtimeKind: selectWrapperRuntimeHelper(generatedInfo),
      callbacksFunctionName,
      callbacksTypeName: createCallbackTypeName(callbacksFunctionName),
      clientFunctionName,
      operationLocalName: usage.operationImport.localName,
      callbacks,
      contextImportPath: generatedInfo?.contextImportPath ?? null,
      contextImportName: generatedInfo?.contextName ?? null,
      contextLocalName: null,
    });

    return t.variableDeclaration('const', [
      t.variableDeclarator(
        t.identifier(usage.localClientName),
        t.callExpression(t.identifier(clientFunctionName), [
          t.cloneNode(usage.client.runtimeInput.expression, true),
        ])
      ),
    ]);
  }

  return createDirectOptimizedClientDeclaration(
    usage,
    callbacks,
    runtimeLocalNames
  );
}

function createDirectOptimizedClientDeclaration(
  usage: OperationUsage,
  callbacks: Array<{ callbackName: string; callbackLocalName: string }>,
  runtimeLocalNames: RuntimeLocalNames
) {
  const args: RuntimeArgument[] = [
    t.identifier(usage.operationImport.localName),
    t.objectExpression(
      callbacks.map((callback) =>
        t.objectProperty(
          t.identifier(callback.callbackName),
          t.identifier(callback.callbackLocalName),
          false,
          true
        )
      )
    ),
  ];

  const runtimeHelperKind = selectOptimizedClientRuntimeHelper(
    usage,
    callbacks
  );
  const needsOptions = callbacks.some((callback) =>
    callbackNeedsOptions(callback.callbackName)
  );

  if (usage.client.runtimeInput.kind === 'context') {
    if (needsOptions) {
      args.push(t.identifier(usage.client.runtimeInput.context.exportName));
    }
  } else if (usage.client.runtimeInput.kind === 'optionsExpression') {
    args.push(t.cloneNode(usage.client.runtimeInput.expression, true));
  } else if (usage.client.runtimeInput.kind === 'optionsFactoryCall') {
    args.push(
      t.callExpression(
        t.identifier(usage.client.runtimeInput.target.exportName),
        []
      )
    );
  }

  const runtimeImportLocalName =
    usage.client.runtimeInput.kind === 'optionsFactoryCall' ||
    runtimeHelperKind === 'api'
      ? runtimeLocalNames.api
      : runtimeLocalNames.react;

  return t.variableDeclaration('const', [
    t.variableDeclarator(
      t.identifier(usage.localClientName),
      t.callExpression(t.identifier(runtimeImportLocalName), args)
    ),
  ]);
}

function registerWrapperHelperDeclaration(
  wrapperHelpers: WrapperHelperDeclaration[],
  wrapperHelper: WrapperHelperDeclaration
) {
  const existing = wrapperHelpers.find(
    (candidate) => candidate.key === wrapperHelper.key
  );
  if (!existing) {
    wrapperHelpers.push(wrapperHelper);
    return;
  }

  if (wrapperHelper.runtimeKind === 'react') {
    existing.runtimeKind = 'react';
  }

  if (!existing.contextImportName && wrapperHelper.contextImportName) {
    existing.contextImportName = wrapperHelper.contextImportName;
  }

  if (!existing.contextImportPath && wrapperHelper.contextImportPath) {
    existing.contextImportPath = wrapperHelper.contextImportPath;
  }

  if (!existing.contextLocalName && wrapperHelper.contextLocalName) {
    existing.contextLocalName = wrapperHelper.contextLocalName;
  }

  if (!existing.callbacksTypeName && wrapperHelper.callbacksTypeName) {
    existing.callbacksTypeName = wrapperHelper.callbacksTypeName;
  }

  for (const callback of wrapperHelper.callbacks) {
    if (
      existing.callbacks.some(
        (candidate) => candidate.callbackName === callback.callbackName
      )
    ) {
      continue;
    }
    existing.callbacks.push(callback);
  }
}

function insertWrapperHelpers(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[],
  wrapperTypeLocalNames: WrapperTypeLocalNames,
  runtimeLocalNames: RuntimeLocalNames
) {
  const declarations = dedupeWrapperHelpers(wrapperHelpers).flatMap(
    (wrapperHelper) => [
      createCallbacksFunctionDeclaration(wrapperHelper),
      createCallbacksTypeAliasDeclaration(wrapperHelper),
      ...createClientFunctionDeclarations(
        wrapperHelper,
        wrapperTypeLocalNames,
        runtimeLocalNames
      ),
    ]
  );

  if (declarations.length === 0) return;

  const body = ast.program.body;
  body.push(...declarations);
}

function dedupeWrapperHelpers(wrapperHelpers: WrapperHelperDeclaration[]) {
  return wrapperHelpers.filter(
    (wrapperHelper, index, all) =>
      all.findIndex((candidate) => candidate.key === wrapperHelper.key) ===
      index
  );
}

function createCallbacksFunctionDeclaration(
  wrapperHelper: WrapperHelperDeclaration
) {
  const callbacksObject = t.objectExpression(
    wrapperHelper.callbacks.map((callback) =>
      t.objectProperty(
        t.identifier(callback.callbackName),
        t.identifier(callback.callbackLocalName),
        false,
        true
      )
    )
  );

  return t.functionDeclaration(
    t.identifier(wrapperHelper.callbacksFunctionName),
    [],
    t.blockStatement([
      t.returnStatement(
        t.tsAsExpression(
          callbacksObject,
          t.tsTypeReference(t.identifier('const'))
        )
      ),
    ])
  );
}

function createCallbacksTypeAliasDeclaration(
  wrapperHelper: WrapperHelperDeclaration
) {
  return t.tsTypeAliasDeclaration(
    t.identifier(wrapperHelper.callbacksTypeName),
    null,
    t.tsTypeReference(
      t.identifier('ReturnType'),
      t.tsTypeParameterInstantiation([
        t.tsTypeQuery(t.identifier(wrapperHelper.callbacksFunctionName)),
      ])
    )
  );
}

function createClientFunctionDeclarations(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames,
  runtimeLocalNames: RuntimeLocalNames
) {
  const returnTypes = createWrapperReturnTypes(
    wrapperHelper,
    wrapperTypeLocalNames
  );
  const [
    queryClientReturnType,
    basicQueryClientReturnType,
    basicClientReturnType,
    fallbackReturnType,
  ] = returnTypes;

  if (returnTypes.length !== 4) {
    throw new Error(
      'Expected four generated partial factory wrapper return types.'
    );
  }

  const overloadDeclarations = [
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIQueryClientOptions
      ),
      t.cloneNode(queryClientReturnType, true)
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIBasicQueryClientOptions
      ),
      t.cloneNode(basicQueryClientReturnType, true)
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIBasicClientOptions
      ),
      t.cloneNode(basicClientReturnType, true)
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIClientOptions
      ),
      t.tsUnionType([
        t.cloneNode(queryClientReturnType, true),
        t.cloneNode(basicQueryClientReturnType, true),
        t.cloneNode(basicClientReturnType, true),
      ])
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createFallbackParameter(),
      t.cloneNode(fallbackReturnType, true)
    ),
  ];

  const callbacksOrOptionsIdentifier = createImplementationParameter(
    wrapperTypeLocalNames
  );
  const runtimeIdentifier = t.identifier(
    wrapperHelper.runtimeKind === 'api'
      ? runtimeLocalNames.api
      : runtimeLocalNames.react
  );

  const fallbackArgs: t.Expression[] = [
    t.identifier(wrapperHelper.operationLocalName),
  ];
  if (wrapperHelper.runtimeKind === 'react' && wrapperHelper.contextLocalName) {
    fallbackArgs.push(
      t.callExpression(t.identifier(wrapperHelper.callbacksFunctionName), []),
      t.identifier(wrapperHelper.contextLocalName)
    );
  } else {
    fallbackArgs.push(
      t.tsAsExpression(
        t.callExpression(t.identifier(wrapperHelper.callbacksFunctionName), []),
        t.tsNeverKeyword()
      )
    );
  }

  const declaration = t.functionDeclaration(
    t.identifier(wrapperHelper.clientFunctionName),
    [callbacksOrOptionsIdentifier],
    t.blockStatement([
      t.returnStatement(
        t.tsAsExpression(
          t.conditionalExpression(
            createObjectPropertyCheck('requestFn'),
            t.callExpression(runtimeIdentifier, [
              t.identifier(wrapperHelper.operationLocalName),
              t.callExpression(
                t.identifier(wrapperHelper.callbacksFunctionName),
                []
              ),
              t.tsAsExpression(
                t.identifier('callbacksOrOptions'),
                t.tsNeverKeyword()
              ),
            ]),
            t.conditionalExpression(
              createObjectPropertyCheck('queryClient'),
              t.callExpression(runtimeIdentifier, [
                t.identifier(wrapperHelper.operationLocalName),
                t.callExpression(
                  t.identifier(wrapperHelper.callbacksFunctionName),
                  []
                ),
                t.tsAsExpression(
                  t.identifier('callbacksOrOptions'),
                  t.tsNeverKeyword()
                ),
              ]),
              t.callExpression(runtimeIdentifier, fallbackArgs)
            )
          ),
          t.tsNeverKeyword()
        )
      ),
    ])
  );
  declaration.returnType = t.tsTypeAnnotation(
    t.tsUnionType(
      returnTypes.map((returnType) => t.cloneNode(returnType, true))
    )
  );

  return [...overloadDeclarations, declaration];
}

function createObjectPropertyCheck(propertyName: string) {
  return t.logicalExpression(
    '&&',
    t.logicalExpression(
      '&&',
      t.binaryExpression(
        '===',
        t.unaryExpression('typeof', t.identifier('callbacksOrOptions')),
        t.stringLiteral('object')
      ),
      t.binaryExpression(
        '!==',
        t.identifier('callbacksOrOptions'),
        t.nullLiteral()
      )
    ),
    t.binaryExpression(
      'in',
      t.stringLiteral(propertyName),
      t.identifier('callbacksOrOptions')
    )
  );
}

function createServiceReturnType(
  serviceTypeName: string,
  wrapperHelper: WrapperHelperDeclaration
) {
  return t.tsTypeReference(
    t.identifier(serviceTypeName),
    t.tsTypeParameterInstantiation([
      t.tsTypeQuery(t.identifier(wrapperHelper.operationLocalName)),
      t.tsTypeReference(t.identifier(wrapperHelper.callbacksTypeName)),
    ])
  );
}

function createApiWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  const hasUtilityCallback = wrapperHelper.callbacks.some((callback) =>
    isUtilityOperationCallback(callback.callbackName)
  );

  return [
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicQueryClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicClientServices,
      wrapperHelper
    ),
    hasUtilityCallback
      ? createServiceReturnType(
          wrapperTypeLocalNames.apiUtilityClientServices,
          wrapperHelper
        )
      : t.tsTypeReference(
          t.identifier(wrapperTypeLocalNames.apiUtilityClientServices),
          t.tsTypeParameterInstantiation([
            t.tsTypeQuery(t.identifier(wrapperHelper.operationLocalName)),
            t.tsTypeLiteral([]),
          ])
        ),
  ];
}

function createReactWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  if (
    !wrapperTypeLocalNames.apiQueryClientMethodsServices ||
    !wrapperTypeLocalNames.apiBasicQueryClientMethodsServices ||
    !wrapperTypeLocalNames.apiBasicClientMethodsServices ||
    !wrapperTypeLocalNames.apiQueryClientHooksServices
  ) {
    throw new Error(
      'Missing React wrapper service type local names for generated partial factory wrapper.'
    );
  }

  return [
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicQueryClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientHooksServices,
      wrapperHelper
    ),
  ];
}

function createWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  return wrapperHelper.runtimeKind === 'react'
    ? createReactWrapperReturnTypes(wrapperHelper, wrapperTypeLocalNames)
    : createApiWrapperReturnTypes(wrapperHelper, wrapperTypeLocalNames);
}

function createTypedParameter(name: string, typeName: string) {
  const parameter = t.identifier(name);
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsTypeReference(t.identifier(typeName))
  );
  return parameter;
}

function createFallbackParameter() {
  const parameter = t.identifier('callbacksOrOptions');
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeLiteral([]),
      t.tsNullKeyword(),
      t.tsUndefinedKeyword(),
    ])
  );
  return parameter;
}

function createImplementationParameter(
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  const parameter = t.identifier('callbacksOrOptions');
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeReference(
        t.identifier(wrapperTypeLocalNames.createAPIClientOptions)
      ),
      t.tsTypeLiteral([]),
      t.tsNullKeyword(),
      t.tsUndefinedKeyword(),
    ])
  );
  return parameter;
}

function createClientFunctionOverloadDeclaration(
  wrapperHelper: WrapperHelperDeclaration,
  parameter: t.Identifier,
  returnType: t.TSType
) {
  return t.tsDeclareFunction(
    t.identifier(wrapperHelper.clientFunctionName),
    null,
    [parameter],
    t.tsTypeAnnotation(returnType)
  );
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

function getProgramScope(ast: t.File) {
  let programScope: import('@babel/traverse').Scope | null = null;

  traverse(ast, {
    Program(path) {
      programScope = path.scope;
      path.stop();
    },
  });

  return programScope;
}

function createProgramUniqueName(
  programScope: import('@babel/traverse').Scope,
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

function createProgramUniqueSuffixName(
  programScope: import('@babel/traverse').Scope,
  baseName: string,
  fileBindingNames: Set<string>,
  reservedNames: Set<string>
) {
  const isReserved = (name: string) =>
    fileBindingNames.has(name) ||
    reservedNames.has(name) ||
    programScope.hasBinding(name) ||
    programScope.hasGlobal(name);

  if (!isReserved(baseName)) {
    return baseName;
  }

  let suffix = 2;
  let candidate = `${baseName}${suffix}`;
  while (isReserved(candidate)) {
    suffix += 1;
    candidate = `${baseName}${suffix}`;
  }

  return candidate;
}

function createCallbackTypeName(callbacksFunctionName: string) {
  return callbacksFunctionName
    .split(/[_\W]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function dedupeDeclarations(declarations: t.VariableDeclaration[]) {
  return declarations.filter((declaration, index, all) => {
    const name = (declaration.declarations[0].id as t.Identifier).name;
    return (
      all.findIndex(
        (item) => (item.declarations[0].id as t.Identifier).name === name
      ) === index
    );
  });
}

function removeFullyTransformedClients(
  ast: t.File,
  clients: ClientBinding[],
  transformedClientBindings: Set<t.Node>
) {
  for (const client of clients) {
    if (!transformedClientBindings.has(client.bindingNode)) continue;
    if (hasIdentifierReference(ast, client.name, client.bindingNode)) continue;

    if (client.mode.type === 'precreated') {
      removeImportSpecifier(ast, client.bindingNode);
      continue;
    }

    const declarationPath = client.localInitPath?.parentPath;
    if (!declarationPath?.isVariableDeclaration()) continue;
    if (declarationPath.node.declarations.length === 1) {
      declarationPath.remove();
    } else if (client.localInitPath) {
      client.localInitPath.remove();
    }
  }
}

function removeImportSpecifier(ast: t.File, localNode: t.Node) {
  traverse(ast, {
    ImportDeclaration(importPath) {
      const remainingSpecifiers = importPath.node.specifiers.filter(
        (specifier) => specifier.local !== localNode
      );
      if (remainingSpecifiers.length === importPath.node.specifiers.length) {
        return;
      }
      if (remainingSpecifiers.length === 0) {
        importPath.remove();
      } else {
        importPath.node.specifiers = remainingSpecifiers;
      }
      importPath.stop();
    },
  });
}

function hasIdentifierReference(
  ast: t.File,
  name: string,
  declarationId: t.Node
) {
  let found = false;

  traverse(ast, {
    Identifier(identifierPath) {
      if (found) return;
      if (
        identifierPath.node !== declarationId &&
        identifierPath.node.name === name &&
        identifierPath.isReferencedIdentifier() &&
        identifierPath.scope.getBinding(name)?.identifier === declarationId
      ) {
        found = true;
      }
    },
  });

  return found;
}

function removeEmptyCreateImports(
  ast: t.File,
  createImportBindingNodes: Set<t.Node>
) {
  traverse(ast, {
    ImportDeclaration(importPath) {
      const remainingSpecifiers = importPath.node.specifiers.filter(
        (specifier) => {
          if (!createImportBindingNodes.has(specifier.local)) {
            return true;
          }
          return hasIdentifierReference(
            ast,
            specifier.local.name,
            specifier.local
          );
        }
      );
      if (remainingSpecifiers.length === 0) {
        importPath.remove();
      } else {
        importPath.node.specifiers = remainingSpecifiers;
      }
    },
  });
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
): {
  sourceKey: string;
  serviceName: string;
  operationName: string;
} | null {
  if (isCallCallee(memberPath) || isMutationTarget(memberPath)) return null;

  const path = getStaticMemberPath(memberPath.node);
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

    return {
      sourceKey: `${client.clientSourceKey}:${client.bindingId}`,
      serviceName,
      operationName,
    };
  }

  if (path.length !== 3) return null;
  const [serviceName, operationName, propertyName] = path;
  if (propertyName !== 'schema') return null;

  const root = getStaticMemberRoot(memberPath.node);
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
    sourceKey: createImport.factoryFile,
    serviceName,
    operationName,
  };
}

function matchInlineClientCall(
  callPath: NodePath<t.CallExpression>,
  createImports: Map<string, CreateImportEntry>
): {
  createImportPath: string;
  entrypointKey: ClientBinding['entrypointKey'];
  factoryCallbacks?: CreateImportEntry['entrypoint']['factoryCallbacks'];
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
      entrypointKey: createImport.entrypointKey,
      factoryCallbacks: createImport.entrypoint.factoryCallbacks,
      optionsExpression: null,
      serviceName,
      operationName,
      callbackName,
    };
  }

  if (root.arguments.length === 1) {
    return {
      createImportPath: createImport.factoryFile,
      entrypointKey: createImport.entrypointKey,
      factoryCallbacks: createImport.entrypoint.factoryCallbacks,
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
      entrypointKey: createImport.entrypointKey,
      factoryCallbacks: createImport.entrypoint.factoryCallbacks,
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

function findLastImportIndex(body: t.Statement[]) {
  for (let index = body.length - 1; index >= 0; index -= 1) {
    if (t.isImportDeclaration(body[index])) return index;
  }
  return -1;
}

function findFirstGeneratedDeclarationIndex(
  body: t.Statement[],
  generatedDeclarations: t.VariableDeclaration[]
) {
  const generatedNames = new Set(
    generatedDeclarations.flatMap((declaration) => {
      const declaratorId = declaration.declarations[0]?.id;
      return t.isIdentifier(declaratorId) ? [declaratorId.name] : [];
    })
  );

  for (let index = 0; index < body.length; index += 1) {
    const statement = body[index];
    if (
      !t.isVariableDeclaration(statement) ||
      statement.declarations.length === 0
    ) {
      continue;
    }

    const declaratorId = statement.declarations[0].id;
    if (t.isIdentifier(declaratorId) && generatedNames.has(declaratorId.name)) {
      return index;
    }
  }

  return -1;
}
