import type { NodePath } from '@babel/traverse';
import type { MatchedInlineClientCall } from './matchers.js';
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
import type { WrapperTypeLocalNames } from './wrapper-helpers.js';
import * as traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import { resolveDefaultExport } from '../interop/resolve-default-export.js';
import { getImportKindForSpecifier, getUsageScopeKey } from './ast-utils.js';
import {
  callbackNeedsOptions,
  callbackNeedsReactRuntime,
} from './callbacks.js';
import { getGeneratedInfoKey } from './generated-info-key.js';
import {
  getInlineUsageMatchKey,
  getOperationIdentityKey,
  getOperationUsageKey,
  getSchemaUsageKey,
  getWrapperHelperKey,
  matchClientCall,
  matchInlineClientCall,
  matchSchemaAccess,
} from './matchers.js';
import { getAllBindingNames, getProgramScope, toPascalCase } from './naming.js';
import {
  API_WRAPPER_TYPES,
  COMMON_WRAPPER_TYPES,
  getWrapperTypeLocalNames,
  insertWrapperHelpers,
  REACT_WRAPPER_TYPES,
  registerWrapperHelperDeclaration,
  resolveWrapperCallbacksTypeNames,
  resolveWrapperContextLocalNames,
  selectWrapperRuntimeHelper,
} from './wrapper-helpers.js';

const traverse =
  resolveDefaultExport<(typeof import('@babel/traverse'))['default']>(
    traverseModule
  );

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
  const programScope = getProgramScope(state.ast);
  const fileBindingNames = getAllBindingNames(state.ast);
  resolveWrapperContextLocalNames(
    state.ast,
    wrapperHelpers,
    programScope,
    fileBindingNames
  );
  resolveWrapperCallbacksTypeNames(
    state.ast,
    wrapperHelpers,
    programScope,
    fileBindingNames
  );
  const wrapperTypeLocalNames = getWrapperTypeLocalNames(
    state.ast,
    wrapperHelpers,
    programScope,
    fileBindingNames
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
      getOperationUsageKey(
        usage.client,
        usage.serviceName,
        usage.operationName,
        usage.callbackName,
        usage.scopeKey
      ),
      usage,
    ])
  );

  traverse(ast, {
    CallExpression(callPath) {
      const match = matchClientCall(callPath, clients);
      if (!match) return;

      const usage = usageByKey.get(
        getOperationUsageKey(
          match.client,
          match.serviceName,
          match.operationName,
          match.callbackName,
          getUsageScopeKey(callPath)
        )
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
      existing.wrapperHelperNames ? existing : usage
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

function deriveInlineRuntimeInputForCallSite(match: MatchedInlineClientCall) {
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
      match.entrypoint.factoryCallbacks === 'partial'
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
  const { callbacksFunctionName, clientFunctionName } =
    usage.wrapperHelperNames ?? {};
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
    key: getWrapperHelperKey(callbacksFunctionName, clientFunctionName),
    runtimeKind: selectWrapperRuntimeHelper(generatedInfo ?? null),
    callbacksFunctionName,
    callbacksTypeName: toPascalCase(callbacksFunctionName),
    clientFunctionName,
    operationLocalName: usage.operationImport.localName,
    callbacks: [
      {
        callbackName: usage.callbackName,
        callbackLocalName: usage.callbackLocalName,
      },
    ],
    context:
      generatedInfo?.contextImportPath && generatedInfo.contextName
        ? {
            importPath: generatedInfo.contextImportPath,
            importName: generatedInfo.contextName,
            localName: null,
          }
        : null,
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

function rewriteSchemaAccesses(
  ast: t.File,
  createImports: Map<string, CreateImportEntry>,
  clients: ClientBinding[],
  schemaUsages: SchemaUsage[]
) {
  const schemaUsageByKey = new Map(
    schemaUsages.map((usage) => [
      getSchemaUsageKey(
        usage.sourceKey,
        usage.serviceName,
        usage.operationName,
        usage.scopeKey
      ),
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
      getSchemaUsageKey(
        match.sourceKey,
        match.serviceName,
        match.operationName,
        getUsageScopeKey(memberPath)
      )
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
  if (callbackInlineImports.some((inline) => !inline.wrapperHelperNames)) {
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
    for (const entry of COMMON_WRAPPER_TYPES) {
      addNamedImportDeclaration(
        declarations,
        imported,
        '@openapi-qraft/react',
        entry.importedName,
        wrapperTypeLocalNames[entry.key],
        'type'
      );
    }
  }
  if (
    wrapperHelpers.some((wrapperHelper) => wrapperHelper.runtimeKind === 'api')
  ) {
    for (const entry of API_WRAPPER_TYPES) {
      addNamedImportDeclaration(
        declarations,
        imported,
        '@openapi-qraft/react',
        entry.importedName,
        wrapperTypeLocalNames[entry.key],
        'type'
      );
    }
  }
  if (
    wrapperHelpers.some(
      (wrapperHelper) => wrapperHelper.runtimeKind === 'react'
    ) &&
    REACT_WRAPPER_TYPES.every(
      (entry) => wrapperTypeLocalNames[entry.key] !== null
    )
  ) {
    for (const entry of REACT_WRAPPER_TYPES) {
      const localName = wrapperTypeLocalNames[entry.key];
      if (!localName) continue;
      addNamedImportDeclaration(
        declarations,
        imported,
        '@openapi-qraft/react',
        entry.importedName,
        localName,
        'type'
      );
    }
  }

  for (const wrapperHelper of wrapperHelpers) {
    if (
      wrapperHelper.runtimeKind !== 'react' ||
      !wrapperHelper.context?.localName
    ) {
      continue;
    }

    addNamedImportDeclaration(
      declarations,
      imported,
      wrapperHelper.context.importPath,
      wrapperHelper.context.importName,
      wrapperHelper.context.localName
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
    const scopeBuckets = groupUsagesByScope(clientUsages);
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
    const key = getOperationIdentityKey(
      usage.client,
      usage.serviceName,
      usage.operationName
    );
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
    const { callbacksFunctionName, clientFunctionName } =
      usage.wrapperHelperNames ?? {};

    if (!callbacksFunctionName || !clientFunctionName) {
      throw new Error(
        'Missing generated partial factory wrapper helper names for named client usage.'
      );
    }

    registerWrapperHelperDeclaration(wrapperHelpers, {
      key: getWrapperHelperKey(callbacksFunctionName, clientFunctionName),
      runtimeKind: selectWrapperRuntimeHelper(generatedInfo),
      callbacksFunctionName,
      callbacksTypeName: toPascalCase(callbacksFunctionName),
      clientFunctionName,
      operationLocalName: usage.operationImport.localName,
      callbacks,
      context:
        generatedInfo?.contextImportPath && generatedInfo.contextName
          ? {
              importPath: generatedInfo.contextImportPath,
              importName: generatedInfo.contextName,
              localName: null,
            }
          : null,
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
