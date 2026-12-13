import type {
  ASTNode,
  ASTPath,
  BlockStatement,
  CallExpression,
  JSCodeshift,
  VariableDeclaration,
  VariableDeclarator,
} from 'jscodeshift';
import type {
  DetectedClientCall,
  ResolvedClientContext,
} from '../../ast/clientDetector.js';
import type { ExpressionKind, FunctionNode } from '../../ast/codemod.js';
import type {
  ScopeContextUsage,
  TransformContext,
} from './transformContext.js';
import {
  addLeadingComment,
  bodyStatements,
  ensureNamedImport,
  getImportedName,
  insertAfterDeclarator,
  isInside,
  isShadowed,
  isValueReference,
  paramBindings,
  uniqueName,
  unwrapExpression,
} from '../../ast/codemod.js';
import { cloneAstNode } from '../../ast/expressions.js';
import {
  isOptionsRequiringMethod,
  resolveCallHookScope,
} from './transformContext.js';

type ContextClientCall = Extract<
  DetectedClientCall,
  { readonly clientKind: 'context' }
>;

/**
 * Precomputes which React hook/component scopes require an `apiClient = createAPIClient(apiOptions!)`
 * binding because at least one `*Options`-requiring call in that scope uses the Context client.
 *
 * @remarks
 * Running this pre-pass before transforming individual calls makes filter-only hooks
 * (such as `useIsMutating`) order-independent when they appear before `useQuery`.
 */
export function precomputeContextApiClientScopes(
  ctx: TransformContext,
  enabledCalls: readonly DetectedClientCall[]
): void {
  const { j } = ctx;
  for (const call of enabledCalls) {
    if (call.clientKind !== 'context') {
      continue;
    }

    const hookScope = resolveCallHookScope(j, call);
    if (!hookScope) continue;

    const key = contextKeyOf(call.context);
    let usages = ctx.contextScopeUsages.get(hookScope.node);
    if (!usages) {
      usages = new Map<string, ScopeContextUsage>();
      ctx.contextScopeUsages.set(hookScope.node, usages);
    }

    const { stmtIndex, statement, declarator } = locateInHookScopeBody(
      j,
      hookScope,
      call.callPath
    );

    const existing = usages.get(key);
    const needsApiClient =
      isOptionsRequiringMethod(call.methodName) &&
      Boolean(call.context.factoryName);
    if (!existing) {
      usages.set(key, {
        requiresApiClient: needsApiClient,
        earliestStatement: statement,
        earliestDeclarator: declarator,
        earliestStmtIndex: stmtIndex,
        callPaths: [call.callPath],
      });
    } else {
      existing.callPaths.push(call.callPath);
      if (needsApiClient) {
        existing.requiresApiClient = true;
      }
      if (
        stmtIndex !== -1 &&
        (existing.earliestStmtIndex === -1 ||
          stmtIndex < existing.earliestStmtIndex)
      ) {
        existing.earliestStmtIndex = stmtIndex;
        existing.earliestStatement = statement;
        existing.earliestDeclarator = declarator;
      }
    }
  }
}

/**
 * Ensures `const apiOptions = useContext(APIClientContext)` (or an existing equivalent
 * declaration) is present at the top of `hookScope` and returns its local variable name.
 *
 * @returns Local identifier name holding the context options.
 */
export function ensureContextOptions(
  ctx: TransformContext,
  call: ContextClientCall,
  hookScope: ASTPath<FunctionNode>
): string {
  const context = call.context;
  const key = contextKeyOf(context);
  let scopeHandles = ctx.contextScopes.get(hookScope.node);
  const existingHandle = scopeHandles?.get(key);
  if (existingHandle) {
    return existingHandle.optionsVarName;
  }

  const { j, root } = ctx;
  const bodyPath = hookScope.get('body') as ASTPath;
  const contextLocalName = resolveContextIdentifier(
    ctx,
    context,
    call.binding?.importSource ?? call.importSource,
    bodyPath
  );

  const usage = ctx.contextScopeUsages.get(hookScope.node)?.get(key);
  const cutoff = resolveCutoffStatement(j, hookScope, usage, call.callPath);
  const targetCallPaths =
    usage && usage.callPaths.length > 0 ? usage.callPaths : [call.callPath];

  const existingUseContext = findExistingUseContextDeclarator(
    ctx,
    hookScope,
    contextLocalName,
    cutoff,
    targetCallPaths
  );

  if (existingUseContext) {
    if (!scopeHandles) {
      scopeHandles = new Map();
      ctx.contextScopes.set(hookScope.node, scopeHandles);
    }
    scopeHandles.set(key, {
      optionsVarName: existingUseContext.varName,
      optionsDeclaration: existingUseContext.declaration,
      optionsDeclaratorPath: existingUseContext.declaratorPath,
    });
    return existingUseContext.varName;
  }

  const useContextLocal = ensureNamedImport(
    { j, root },
    {
      source: 'react',
      name: 'useContext',
      at: bodyPath,
    }
  );
  const optionsVarName = uniqueName(j, hookScope, 'apiOptions');
  const optionsDeclaration = j.variableDeclaration('const', [
    j.variableDeclarator(
      j.identifier(optionsVarName),
      j.callExpression(j.identifier(useContextLocal), [
        j.identifier(contextLocalName),
      ])
    ),
  ]);

  if (context.comment) {
    addLeadingComment(j, optionsDeclaration, context.comment);
  }

  const body = bodyStatements(j, hookScope);
  body.unshift(optionsDeclaration);
  ctx.markModified();

  if (!scopeHandles) {
    scopeHandles = new Map();
    ctx.contextScopes.set(hookScope.node, scopeHandles);
  }
  scopeHandles.set(key, {
    optionsVarName,
    optionsDeclaration,
    optionsDeclaratorPath: null,
  });

  return optionsVarName;
}

/**
 * Resolves the receiver expression for a detected client call, rewriting
 * Context-hooks clients onto the injected `apiClient` when `*Options` methods
 * are required or when an `apiClient` is already created in the same scope.
 *
 * @returns The resolved operation expression or failure reason.
 */
export function resolveOperationExpression(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null
):
  | {
      readonly ok: true;
      readonly operationNode: ExpressionKind;
    }
  | {
      readonly ok: false;
      readonly reason: 'missingHookScope' | 'missingContextMetadata';
    } {
  if (call.clientKind !== 'context') {
    return { ok: true, operationNode: call.operationNode };
  }

  const key = contextKeyOf(call.context);
  const scopeRequiresClient =
    hookScope !== null &&
    (ctx.contextScopeUsages.get(hookScope.node)?.get(key)?.requiresApiClient ===
      true ||
      ctx.contextScopes.get(hookScope.node)?.get(key)?.clientVarName !==
        undefined);

  if (!isOptionsRequiringMethod(call.methodName) && !scopeRequiresClient) {
    return { ok: true, operationNode: call.operationNode };
  }

  if (!hookScope) {
    return { ok: false, reason: 'missingHookScope' };
  }

  const resolved = ensureContextApiClient(ctx, call, hookScope);
  if (!resolved) {
    return { ok: false, reason: 'missingContextMetadata' };
  }

  const { j } = ctx;
  if (call.binding && call.binding.segmentsFromRoot.length > 0) {
    return {
      ok: true,
      operationNode: buildMemberChainFromSegments(
        j,
        resolved.clientVarName,
        call.fullSegments
      ),
    };
  }

  return {
    ok: true,
    operationNode: rewriteOperationChainRoot(
      j,
      call.operationNode,
      resolved.clientVarName
    ),
  };
}

/**
 * Builds the `apiOptions!.queryClient` member expression used when
 * `clients[].queryClient.source` is configured to `'context'`.
 *
 * @returns Member expression AST node `optionsVarName!.queryClient`.
 */
export function buildContextQueryClientExpression(
  j: JSCodeshift,
  optionsVarName: string
): ExpressionKind {
  return j.memberExpression(
    j.tsNonNullExpression(j.identifier(optionsVarName)),
    j.identifier('queryClient')
  );
}

/**
 * Removes static module-level or local `const api = createAPIClient()` context
 * client declarations once all remaining runtime value references have been migrated.
 */
export function cleanupUnusedContextClients(ctx: TransformContext): void {
  const { j, analysis } = ctx;
  const visitedDeclarators = new Set<VariableDeclarator>();

  for (const binding of analysis.bindings) {
    if (
      binding.kind !== 'context' ||
      binding.source !== 'factory' ||
      !binding.declarator ||
      !binding.declaratorPath
    ) {
      continue;
    }

    if (visitedDeclarators.has(binding.declarator)) {
      continue;
    }
    visitedDeclarators.add(binding.declarator);

    const declaratorPath = j(binding.scope)
      .find(j.VariableDeclarator)
      .paths()
      .find((candidatePath) => candidatePath.node === binding.declarator);
    if (!declaratorPath) {
      continue;
    }

    const declarationPath = declaratorPath.parent;
    const declarationNode = declarationPath?.node;
    if (
      !declarationPath ||
      !j.VariableDeclaration.check(declarationNode) ||
      !declarationNode.declarations.some(
        (declaration) => declaration === declaratorPath.node
      )
    ) {
      continue;
    }

    const parentNode = declarationPath.parent?.node;
    if (
      j.ExportNamedDeclaration.check(parentNode) ||
      j.ExportDefaultDeclaration.check(parentNode)
    ) {
      continue;
    }

    const remainingRefs = j(binding.scope)
      .find(j.Identifier, { name: binding.localName })
      .paths()
      .filter((identPath) => {
        if (isInside(identPath, declaratorPath)) {
          return false;
        }
        if (!isValueReference(j, identPath)) {
          return false;
        }
        return !isShadowed(j, identPath, {
          scope: binding.scope,
          name: binding.localName,
          declarator: binding.declarator,
        });
      });

    if (remainingRefs.length > 0) {
      continue;
    }

    if (declarationNode.declarations.length === 1) {
      j(declarationPath).remove();
    } else {
      j(declaratorPath).remove();
    }
    ctx.markModified();
  }
}

function contextKeyOf(context: ResolvedClientContext): string {
  return `${context.contextName}\0${context.factoryName ?? ''}\0${context.importFrom ?? ''}`;
}

function ensureContextApiClient(
  ctx: TransformContext,
  call: ContextClientCall,
  hookScope: ASTPath<FunctionNode>
): {
  readonly optionsVarName: string;
  readonly clientVarName: string;
} | null {
  const context = call.context;
  if (!context.factoryName) {
    return null;
  }
  const factoryName = context.factoryName;

  const { j } = ctx;
  let originalArgs: readonly [ExpressionKind, ExpressionKind] | null = null;
  if (factoryName === 'qraftReactAPIClient') {
    originalArgs = extractQraftReactFactoryArgs(ctx, call);
    if (!originalArgs) {
      return null;
    }
  }

  const optionsVarName = ensureContextOptions(ctx, call, hookScope);

  const key = contextKeyOf(context);
  const handle = ctx.contextScopes.get(hookScope.node)?.get(key);
  if (!handle) {
    return null;
  }

  if (handle.clientVarName) {
    if (factoryName === 'qraftReactAPIClient' && handle.clientFactoryCallNode) {
      ctx.recordReusedContextFactoryCall(call, handle.clientFactoryCallNode);
    }
    return {
      optionsVarName: handle.optionsVarName,
      clientVarName: handle.clientVarName,
    };
  }

  const bodyPath = hookScope.get('body') as ASTPath;
  const factoryLocalName = resolveFactoryIdentifier(
    ctx,
    context,
    factoryName,
    call.binding?.importSource ?? call.importSource,
    bodyPath
  );

  const usage = ctx.contextScopeUsages.get(hookScope.node)?.get(key);
  const cutoff = resolveCutoffStatement(j, hookScope, usage, call.callPath);
  const targetCallPaths =
    usage && usage.callPaths.length > 0 ? usage.callPaths : [call.callPath];

  const existingClient = findExistingFactoryClientDeclarator(
    j,
    hookScope,
    factoryLocalName,
    optionsVarName,
    factoryName === 'qraftReactAPIClient' ? 2 : 0,
    cutoff,
    targetCallPaths
  );
  if (existingClient) {
    handle.clientVarName = existingClient.varName;
    handle.clientFactoryCallNode = existingClient.callNode;
    if (factoryName === 'qraftReactAPIClient') {
      ctx.recordReusedContextFactoryCall(call, existingClient.callNode);
    }
    return {
      optionsVarName: handle.optionsVarName,
      clientVarName: existingClient.varName,
    };
  }

  const factoryCall = buildContextFactoryCall(
    j,
    factoryName,
    factoryLocalName,
    optionsVarName,
    originalArgs
  );
  if (!factoryCall) {
    return null;
  }

  let clientVarName = uniqueName(j, hookScope, 'apiClient');
  if (clientVarName === optionsVarName) {
    clientVarName = uniqueName(j, hookScope, 'apiClient2');
  }

  const clientDeclaration = j.variableDeclaration('const', [
    j.variableDeclarator(j.identifier(clientVarName), factoryCall),
  ]);

  if (handle.optionsDeclaratorPath) {
    insertAfterDeclarator(j, handle.optionsDeclaratorPath, clientDeclaration);
  } else {
    const body = bodyStatements(j, hookScope);
    const optionsIndex = body.indexOf(handle.optionsDeclaration);
    if (optionsIndex !== -1) {
      body.splice(optionsIndex + 1, 0, clientDeclaration);
    } else {
      body.unshift(clientDeclaration);
    }
  }

  handle.clientVarName = clientVarName;
  handle.clientFactoryCallNode = factoryCall;
  if (factoryName === 'qraftReactAPIClient' && call.builtinFactory) {
    ctx.recordClonedBuiltinFactoryCall(call.builtinFactory, factoryCall);
  }
  ctx.markModified();

  return {
    optionsVarName: handle.optionsVarName,
    clientVarName,
  };
}

function resolveContextIdentifier(
  ctx: TransformContext,
  context: ResolvedClientContext,
  bindingImportSource: string | undefined,
  at: ASTPath
): string {
  if (context.factoryName === 'qraftReactAPIClient') {
    return context.contextName;
  }

  return resolveValueIdentifier(
    ctx,
    context.contextName,
    collectCandidateModuleSources(context.importFrom, bindingImportSource),
    context.importFrom ?? bindingImportSource,
    at
  );
}

function resolveFactoryIdentifier(
  ctx: TransformContext,
  context: ResolvedClientContext,
  factoryName: string,
  bindingImportSource: string | undefined,
  at: ASTPath
): string {
  const { j, root } = ctx;

  if (
    context.localFactoryName &&
    isVisibleIdentifierAt(j, root, at, context.localFactoryName)
  ) {
    return context.localFactoryName;
  }

  const primarySource =
    context.importFrom ??
    (factoryName === 'qraftReactAPIClient'
      ? '@openapi-qraft/react'
      : bindingImportSource);

  return resolveValueIdentifier(
    ctx,
    factoryName,
    collectCandidateModuleSources(context.importFrom, bindingImportSource),
    primarySource,
    at
  );
}

function resolveValueIdentifier(
  ctx: TransformContext,
  exportedName: string,
  candidateSources: readonly string[],
  primarySource: string | undefined,
  at: ASTPath
): string {
  const { j, root } = ctx;

  for (const source of candidateSources) {
    const importedLocal = findExistingNamedValueImport(
      j,
      root,
      source,
      exportedName,
      at
    );
    if (importedLocal) {
      return importedLocal;
    }
  }

  if (hasVisibleTopLevelValueDeclaration(j, root, at, exportedName)) {
    return exportedName;
  }

  if (primarySource) {
    return ensureNamedImport(
      { j, root },
      {
        source: primarySource,
        name: exportedName,
        at,
      }
    );
  }

  return exportedName;
}

function collectCandidateModuleSources(
  importFrom: string | undefined,
  bindingImportSource: string | undefined
): string[] {
  const sources: string[] = [];
  if (importFrom) {
    sources.push(importFrom);
  }
  if (bindingImportSource && !sources.includes(bindingImportSource)) {
    sources.push(bindingImportSource);
  }
  return sources;
}

function findExistingNamedValueImport(
  j: JSCodeshift,
  root: TransformContext['root'],
  source: string,
  exportedName: string,
  at: ASTPath
): string | null {
  const programPath = root.paths()[0] as ASTPath | undefined;
  const declarations = root.find(j.ImportDeclaration, {
    source: { value: source },
  });

  for (const importPath of declarations.paths()) {
    if (importPath.node.importKind === 'type') continue;
    for (const specifier of importPath.node.specifiers ?? []) {
      if (!j.ImportSpecifier.check(specifier)) continue;
      if ((specifier as { importKind?: string | null }).importKind === 'type') {
        continue;
      }

      const importedName = getImportedName(j, specifier);
      if (importedName !== exportedName) continue;

      const localName = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : exportedName;

      if (
        !programPath ||
        !isShadowed(j, at, {
          scope: programPath,
          name: localName,
          declarator: null,
        })
      ) {
        return localName;
      }
    }
  }

  return null;
}

function hasVisibleTopLevelValueDeclaration(
  j: JSCodeshift,
  root: TransformContext['root'],
  at: ASTPath,
  name: string
): boolean {
  const programPath = root.paths()[0] as ASTPath | undefined;
  const body = root.find(j.Program).nodes()[0]?.body ?? [];

  let declaredAsValue = false;
  for (const rawStatement of body) {
    const statement =
      (j.ExportNamedDeclaration.check(rawStatement) ||
        j.ExportDefaultDeclaration.check(rawStatement)) &&
      rawStatement.declaration
        ? rawStatement.declaration
        : rawStatement;

    if (
      (j.FunctionDeclaration.check(statement) ||
        j.ClassDeclaration.check(statement)) &&
      j.Identifier.check(statement.id) &&
      statement.id.name === name
    ) {
      declaredAsValue = true;
      break;
    }

    if (j.VariableDeclaration.check(statement)) {
      const hasName = statement.declarations.some(
        (declarator) =>
          j.VariableDeclarator.check(declarator) &&
          paramBindings(j, [declarator.id]).has(name)
      );
      if (hasName) {
        declaredAsValue = true;
        break;
      }
    }
  }

  if (!declaredAsValue) {
    return false;
  }

  return (
    !programPath ||
    !isShadowed(j, at, {
      scope: programPath,
      name,
      declarator: null,
    })
  );
}

function isVisibleIdentifierAt(
  j: JSCodeshift,
  root: TransformContext['root'],
  at: ASTPath,
  name: string
): boolean {
  const programPath = root.paths()[0] as ASTPath | undefined;
  return (
    !programPath ||
    !isShadowed(j, at, {
      scope: programPath,
      name,
      declarator: null,
    })
  );
}

function locateInHookScopeBody(
  j: JSCodeshift,
  hookScope: ASTPath<FunctionNode>,
  targetPath: ASTPath
): {
  readonly stmtIndex: number;
  readonly statement: BlockStatement['body'][number] | null;
  readonly declarator: VariableDeclarator | null;
} {
  if (!j.BlockStatement.check(hookScope.node.body)) {
    return { stmtIndex: -1, statement: null, declarator: null };
  }

  const bodyPath = hookScope.get('body', 'body') as ASTPath;
  const statements = hookScope.node.body.body;
  const stmtIndex = statements.findIndex((_, index) =>
    isInside(targetPath, bodyPath.get(index) as ASTPath)
  );
  if (stmtIndex === -1) {
    return { stmtIndex: -1, statement: null, declarator: null };
  }

  const statement = statements[stmtIndex] ?? null;
  let declarator: VariableDeclarator | null = null;
  if (statement && j.VariableDeclaration.check(statement)) {
    const declsPath = bodyPath.get(stmtIndex, 'declarations') as ASTPath;
    for (let i = 0; i < statement.declarations.length; i++) {
      const candidate = statement.declarations[i];
      if (
        j.VariableDeclarator.check(candidate) &&
        isInside(targetPath, declsPath.get(i) as ASTPath)
      ) {
        declarator = candidate;
        break;
      }
    }
  }

  return { stmtIndex, statement, declarator };
}

function resolveCutoffStatement(
  j: JSCodeshift,
  hookScope: ASTPath<FunctionNode>,
  usage: ScopeContextUsage | undefined,
  fallbackCallPath: ASTPath
): {
  readonly stmtIndex: number;
  readonly declarator: VariableDeclarator | null;
} {
  if (!j.BlockStatement.check(hookScope.node.body)) {
    return { stmtIndex: -1, declarator: null };
  }

  if (usage?.earliestStatement) {
    const liveIndex = hookScope.node.body.body.indexOf(usage.earliestStatement);
    if (liveIndex !== -1) {
      return {
        stmtIndex: liveIndex,
        declarator: usage.earliestDeclarator,
      };
    }
  }

  const { stmtIndex, declarator } = locateInHookScopeBody(
    j,
    hookScope,
    fallbackCallPath
  );
  return { stmtIndex, declarator };
}

function findExistingUseContextDeclarator(
  ctx: TransformContext,
  hookScope: ASTPath<FunctionNode>,
  contextLocalName: string,
  cutoff: {
    readonly stmtIndex: number;
    readonly declarator: VariableDeclarator | null;
  },
  callPaths: readonly ASTPath[]
): {
  readonly varName: string;
  readonly declaration: VariableDeclaration;
  readonly declaratorPath: ASTPath;
} | null {
  const { j, root } = ctx;
  if (!j.BlockStatement.check(hookScope.node.body) || cutoff.stmtIndex === -1) {
    return null;
  }

  const useContextNames = new Set<string>(['useContext']);
  const reactNamespaces = new Set<string>();

  for (const importPath of root
    .find(j.ImportDeclaration, { source: { value: 'react' } })
    .paths()) {
    if (importPath.node.importKind === 'type') continue;
    for (const specifier of importPath.node.specifiers ?? []) {
      if (
        j.ImportNamespaceSpecifier.check(specifier) &&
        j.Identifier.check(specifier.local)
      ) {
        reactNamespaces.add(specifier.local.name);
      } else if (
        j.ImportDefaultSpecifier.check(specifier) &&
        j.Identifier.check(specifier.local)
      ) {
        reactNamespaces.add(specifier.local.name);
      } else if (
        j.ImportSpecifier.check(specifier) &&
        (specifier as { importKind?: string | null }).importKind !== 'type' &&
        j.Identifier.check(specifier.imported) &&
        specifier.imported.name === 'useContext'
      ) {
        useContextNames.add(
          j.Identifier.check(specifier.local)
            ? specifier.local.name
            : 'useContext'
        );
      }
    }
  }

  const bodyPath = hookScope.get('body', 'body') as ASTPath;
  const statements = hookScope.node.body.body;

  for (let stmtIndex = 0; stmtIndex <= cutoff.stmtIndex; stmtIndex++) {
    const statement = statements[stmtIndex];
    if (!j.VariableDeclaration.check(statement)) continue;

    const limitDeclIndex =
      stmtIndex === cutoff.stmtIndex && cutoff.declarator
        ? statement.declarations.indexOf(cutoff.declarator)
        : -1;

    for (
      let declIndex = 0;
      declIndex < statement.declarations.length;
      declIndex++
    ) {
      if (
        stmtIndex === cutoff.stmtIndex &&
        (limitDeclIndex === -1 || declIndex >= limitDeclIndex)
      ) {
        continue;
      }
      const declarator = statement.declarations[declIndex];
      if (
        !j.VariableDeclarator.check(declarator) ||
        !j.Identifier.check(declarator.id) ||
        !declarator.init
      ) {
        continue;
      }

      const init = unwrapExpression(j, declarator.init);
      if (!j.CallExpression.check(init) || init.arguments.length < 1) {
        continue;
      }

      const callee = unwrapExpression(j, init.callee);
      const isUseContextCall =
        (j.Identifier.check(callee) && useContextNames.has(callee.name)) ||
        (j.MemberExpression.check(callee) &&
          !callee.computed &&
          j.Identifier.check(callee.object) &&
          reactNamespaces.has(callee.object.name) &&
          j.Identifier.check(callee.property) &&
          callee.property.name === 'useContext');

      if (!isUseContextCall) continue;

      const arg0 = unwrapExpression(j, init.arguments[0]);
      if (j.Identifier.check(arg0) && arg0.name === contextLocalName) {
        const candidateName = declarator.id.name;
        const isCandidateShadowed = callPaths.some((callPath) =>
          isShadowed(j, callPath, {
            scope: hookScope,
            name: candidateName,
            declarator,
          })
        );
        if (isCandidateShadowed) {
          continue;
        }
        const declaratorPath = bodyPath.get(
          stmtIndex,
          'declarations',
          declIndex
        ) as ASTPath;
        return {
          varName: candidateName,
          declaration: statement,
          declaratorPath,
        };
      }
    }
  }

  return null;
}

function findExistingFactoryClientDeclarator(
  j: JSCodeshift,
  hookScope: ASTPath<FunctionNode>,
  factoryLocalName: string,
  optionsVarName: string,
  optionsArgIndex: 0 | 2,
  cutoff: {
    readonly stmtIndex: number;
    readonly declarator: VariableDeclarator | null;
  },
  callPaths: readonly ASTPath[]
): { readonly varName: string; readonly callNode: CallExpression } | null {
  if (!j.BlockStatement.check(hookScope.node.body) || cutoff.stmtIndex === -1) {
    return null;
  }

  const statements = hookScope.node.body.body;
  for (let stmtIndex = 0; stmtIndex <= cutoff.stmtIndex; stmtIndex++) {
    const statement = statements[stmtIndex];
    if (!j.VariableDeclaration.check(statement)) continue;

    const limitDeclIndex =
      stmtIndex === cutoff.stmtIndex && cutoff.declarator
        ? statement.declarations.indexOf(cutoff.declarator)
        : -1;

    for (
      let declIndex = 0;
      declIndex < statement.declarations.length;
      declIndex++
    ) {
      if (
        stmtIndex === cutoff.stmtIndex &&
        (limitDeclIndex === -1 || declIndex >= limitDeclIndex)
      ) {
        continue;
      }
      const declarator = statement.declarations[declIndex];
      if (
        !j.VariableDeclarator.check(declarator) ||
        !j.Identifier.check(declarator.id) ||
        !declarator.init
      ) {
        continue;
      }

      const init = unwrapUseMemoCallbackReturn(j, declarator.init);
      if (!init || !j.CallExpression.check(init)) continue;

      const callee = unwrapExpression(j, init.callee);
      if (!j.Identifier.check(callee) || callee.name !== factoryLocalName) {
        continue;
      }

      const targetArg = init.arguments[optionsArgIndex];
      if (!targetArg || !j.Node.check(targetArg)) continue;

      const unwrappedArg = unwrapExpression(j, targetArg);
      if (
        j.Identifier.check(unwrappedArg) &&
        unwrappedArg.name === optionsVarName
      ) {
        const candidateName = declarator.id.name;
        const isCandidateShadowed = callPaths.some((callPath) =>
          isShadowed(j, callPath, {
            scope: hookScope,
            name: candidateName,
            declarator,
          })
        );
        if (isCandidateShadowed) {
          continue;
        }
        return {
          varName: candidateName,
          callNode: init,
        };
      }
    }
  }

  return null;
}

function unwrapUseMemoCallbackReturn(
  j: JSCodeshift,
  node: unknown
): ASTNode | null {
  const unwrapped = unwrapExpression(j, node);
  if (!j.CallExpression.check(unwrapped)) {
    return unwrapped;
  }

  const callee = unwrapExpression(j, unwrapped.callee);
  const isUseMemo =
    (j.Identifier.check(callee) && callee.name === 'useMemo') ||
    (j.MemberExpression.check(callee) &&
      !callee.computed &&
      j.Identifier.check(callee.property) &&
      callee.property.name === 'useMemo');

  if (!isUseMemo || unwrapped.arguments.length < 1) {
    return unwrapped;
  }

  const callback = unwrapExpression(j, unwrapped.arguments[0]);
  if (
    !j.ArrowFunctionExpression.check(callback) &&
    !j.FunctionExpression.check(callback)
  ) {
    return unwrapped;
  }

  if (!j.BlockStatement.check(callback.body)) {
    return unwrapExpression(j, callback.body);
  }

  if (
    callback.body.body.length === 1 &&
    j.ReturnStatement.check(callback.body.body[0]) &&
    callback.body.body[0].argument
  ) {
    return unwrapExpression(j, callback.body.body[0].argument);
  }

  return unwrapped;
}

function buildContextFactoryCall(
  j: JSCodeshift,
  factoryName: string,
  factoryLocalName: string,
  optionsVarName: string,
  originalArgs: readonly [ExpressionKind, ExpressionKind] | null
): CallExpression | null {
  const nonNullOptions = j.tsNonNullExpression(j.identifier(optionsVarName));

  if (factoryName !== 'qraftReactAPIClient') {
    return j.callExpression(j.identifier(factoryLocalName), [nonNullOptions]);
  }

  if (!originalArgs) {
    return null;
  }

  return j.callExpression(j.identifier(factoryLocalName), [
    cloneAstNode(originalArgs[0]),
    cloneAstNode(originalArgs[1]),
    nonNullOptions,
  ]);
}

function extractQraftReactFactoryArgs(
  ctx: TransformContext,
  call: DetectedClientCall
): readonly [ExpressionKind, ExpressionKind] | null {
  const { j, analysis } = ctx;

  if (call.rootSource === 'inlineFactory') {
    let current = unwrapExpression(j, call.operationNode);
    while (
      j.MemberExpression.check(current) ||
      j.OptionalMemberExpression.check(current)
    ) {
      current = unwrapExpression(j, current.object);
    }
    if (
      (j.CallExpression.check(current) ||
        j.OptionalCallExpression.check(current)) &&
      current.arguments.length >= 2 &&
      !j.SpreadElement.check(current.arguments[0]) &&
      !j.SpreadElement.check(current.arguments[1])
    ) {
      return [
        current.arguments[0] as ExpressionKind,
        current.arguments[1] as ExpressionKind,
      ];
    }
    return null;
  }

  let currentBinding = call.binding;
  const visited = new Set<unknown>();

  while (currentBinding && !visited.has(currentBinding)) {
    visited.add(currentBinding);

    const declaratorPath = currentBinding.declaratorPath;
    if (declaratorPath && j.VariableDeclarator.check(declaratorPath.node)) {
      const initNode = declaratorPath.node.init
        ? unwrapUseMemoCallbackReturn(j, declaratorPath.node.init)
        : null;

      if (initNode) {
        let rootNode = initNode;
        while (
          j.MemberExpression.check(rootNode) ||
          j.OptionalMemberExpression.check(rootNode)
        ) {
          rootNode = unwrapExpression(j, rootNode.object);
        }

        if (
          (j.CallExpression.check(rootNode) ||
            j.OptionalCallExpression.check(rootNode)) &&
          rootNode.arguments.length >= 2 &&
          !j.SpreadElement.check(rootNode.arguments[0]) &&
          !j.SpreadElement.check(rootNode.arguments[1])
        ) {
          return [
            rootNode.arguments[0] as ExpressionKind,
            rootNode.arguments[1] as ExpressionKind,
          ];
        }

        if (j.Identifier.check(rootNode) && currentBinding.source === 'alias') {
          const nextBinding =
            analysis.bindings.find(
              (candidate) =>
                candidate.localName === rootNode.name &&
                isInside(declaratorPath, candidate.scope) &&
                candidate.declarator !== currentBinding?.declarator
            ) ?? null;
          currentBinding = nextBinding;
          continue;
        }
      }
    }

    break;
  }

  return null;
}

function buildMemberChainFromSegments(
  j: JSCodeshift,
  rootName: string,
  segments: readonly string[]
): ExpressionKind {
  let expr: ExpressionKind = j.identifier(rootName);
  for (const segment of segments) {
    if (isValidIdentifierName(segment)) {
      expr = j.memberExpression(expr, j.identifier(segment));
    } else {
      expr = j.memberExpression(expr, j.stringLiteral(segment), true);
    }
  }
  return expr;
}

function rewriteOperationChainRoot(
  j: JSCodeshift,
  operationNode: ExpressionKind,
  clientVarName: string
): ExpressionKind {
  const cloned = cloneAstNode(operationNode);
  const rootReplacement = j.identifier(clientVarName);

  let current: ASTNode = cloned;
  while (true) {
    if (
      j.TSNonNullExpression.check(current) ||
      j.ParenthesizedExpression.check(current)
    ) {
      const inner: ASTNode = unwrapExpression(j, current.expression);
      if (
        !j.MemberExpression.check(inner) &&
        !j.OptionalMemberExpression.check(inner)
      ) {
        return rootReplacement;
      }
      current = inner;
      continue;
    }

    if (
      j.MemberExpression.check(current) ||
      j.OptionalMemberExpression.check(current)
    ) {
      const objectUnwrapped: ASTNode = unwrapExpression(j, current.object);
      if (
        !j.MemberExpression.check(objectUnwrapped) &&
        !j.OptionalMemberExpression.check(objectUnwrapped)
      ) {
        current.object = rootReplacement;
        return cloned;
      }
      current = objectUnwrapped;
      continue;
    }

    return rootReplacement;
  }
}

function isValidIdentifierName(name: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name);
}
