import type {
  ASTPath,
  Collection,
  JSCodeshift,
  VariableDeclaration,
} from 'jscodeshift';
import type { DetectedClientCall } from '../../ast/clientDetector.js';
import type { ExpressionKind, FunctionNode } from '../../ast/codemod.js';
import type { ResolvedClientQueryClientConfig } from '../../config/types.js';
import type { TransformContext } from './transformContext.js';
import path from 'node:path';
import {
  canonicalModulePath,
  isRelativeOrAbsolutePath,
} from '../../ast/clientDetector.js';
import {
  addLeadingComment,
  addTodo,
  bodyStatements,
  ensureDefaultImport,
  ensureNamedImport,
  getImportedName,
  isInside,
  isShadowed,
  paramBindings,
  uniqueName,
  unwrapExpression,
} from '../../ast/codemod.js';
import {
  buildContextQueryClientExpression,
  ensureContextOptions,
} from './contextClient.js';
import { resolveCallHookScope } from './transformContext.js';

/** Result of resolving a `QueryClient` expression for an imperative call site. */
export type QueryClientResolution =
  | {
      readonly resolved: true;
      readonly expression: ExpressionKind;
      readonly source: 'scope' | 'contextApiOptions' | 'reactHook' | 'imported';
    }
  | {
      readonly resolved: false;
      readonly reason: 'noQueryClientConfigured';
    };

/**
 * Resolves an optional `QueryClient` expression to pass as the second argument
 * to native `@tanstack/react-query` hooks (`useQuery(..., queryClient)`).
 *
 * @returns The `QueryClient` AST expression when `clients[].queryClient.source` is `'context'`
 * or `passToHooks` is `true`, otherwise `null`.
 */
export function resolveQueryClientForHook(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null
): ExpressionKind | null {
  const queryClientConfig = call.queryClient;

  if (queryClientConfig.source === 'context') {
    return tryResolveContextQueryClient(ctx, call, hookScope);
  }

  if (!queryClientConfig.passToHooks) {
    return null;
  }

  const resolved = resolveStrategyQueryClient(ctx, call, hookScope);
  return resolved.resolved ? resolved.expression : null;
}

/**
 * Resolves a `QueryClient` expression for imperative non-hook Qraft calls
 * (`fetch*`, filter methods, and cache methods) inside or outside React scopes.
 *
 * @returns Discriminated {@link QueryClientResolution} describing either the resolved expression or why resolution failed.
 */
export function resolveQueryClientForImperative(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null = resolveCallHookScope(ctx.j, call)
): QueryClientResolution {
  const contextExpr = tryResolveContextQueryClient(ctx, call, hookScope);
  if (contextExpr) {
    return {
      resolved: true,
      expression: contextExpr,
      source: 'contextApiOptions',
    };
  }

  return resolveStrategyQueryClient(ctx, call, hookScope);
}

/**
 * Attaches the standardized TODO comment above an unmigrated imperative call
 * when no `QueryClient` can be resolved outside React.
 *
 * @returns `true` if a new comment was inserted, `false` if already present.
 */
export function addMissingQueryClientTodo(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  const added = addTodo(
    ctx.j,
    call.callPath,
    `configure clients[].queryClient.importFrom to migrate ${call.methodName}`
  );
  if (added) {
    ctx.markModified();
  }
  return added;
}

function tryResolveContextQueryClient(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null
): ExpressionKind | null {
  if (
    call.queryClient.source !== 'context' ||
    call.clientKind !== 'context' ||
    !hookScope
  ) {
    return null;
  }
  const optionsVarName = ensureContextOptions(ctx, call, hookScope);
  return buildContextQueryClientExpression(ctx.j, optionsVarName);
}

function resolveStrategyQueryClient(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null
): QueryClientResolution {
  const { j } = ctx;
  const queryClientConfig = call.queryClient;

  if (queryClientConfig.source === 'import') {
    return resolveImportedQueryClient(
      ctx,
      call.callPath,
      hookScope,
      queryClientConfig,
      queryClientConfig.importFrom
    );
  }

  const scopeMatch = findQueryClientInScope(
    ctx,
    call.callPath,
    hookScope,
    queryClientConfig
  );
  if (scopeMatch) {
    return {
      resolved: true,
      expression: j.identifier(scopeMatch),
      source: 'scope',
    };
  }

  if (hookScope) {
    const hookVarName = ensureUseQueryClientInHookScope(
      ctx,
      hookScope,
      call.callPath,
      queryClientConfig
    );
    return {
      resolved: true,
      expression: j.identifier(hookVarName),
      source: 'reactHook',
    };
  }

  if (queryClientConfig.importFrom) {
    return resolveImportedQueryClient(
      ctx,
      call.callPath,
      hookScope,
      queryClientConfig,
      queryClientConfig.importFrom
    );
  }

  return { resolved: false, reason: 'noQueryClientConfigured' };
}

function resolveImportedQueryClient(
  ctx: TransformContext,
  at: ASTPath,
  hookScope: ASTPath<FunctionNode> | null,
  queryClientConfig: ResolvedClientQueryClientConfig,
  importFrom: string
): QueryClientResolution {
  const importedName = importConfiguredQueryClient(
    ctx,
    at,
    queryClientConfig,
    importFrom
  );
  if (hookScope) {
    let reserved = ctx.reservedQueryClientNames.get(hookScope.node);
    if (!reserved) {
      reserved = new Set<string>();
      ctx.reservedQueryClientNames.set(hookScope.node, reserved);
    }
    reserved.add(importedName);
  }
  return {
    resolved: true,
    expression: ctx.j.identifier(importedName),
    source: 'imported',
  };
}

function importConfiguredQueryClient(
  ctx: TransformContext,
  at: ASTPath,
  queryClientConfig: ResolvedClientQueryClientConfig,
  importFrom: string
): string {
  const { j, root } = ctx;
  const { comment } = queryClientConfig;

  const existingLocalName = findVisibleConfiguredImport(
    j,
    root,
    importFrom,
    queryClientConfig,
    at,
    ctx.config.configDir,
    ctx.filePath
  );

  const localName =
    existingLocalName ??
    insertConfiguredImport(ctx, at, queryClientConfig, importFrom);

  if (comment) {
    if (addLeadingComment(j, at, comment)) {
      ctx.markModified();
    }
  }

  return localName;
}

function insertConfiguredImport(
  ctx: TransformContext,
  at: ASTPath,
  queryClientConfig: ResolvedClientQueryClientConfig,
  importFrom: string
): string {
  const { j, root } = ctx;
  const { importName, isDefault } = queryClientConfig;
  const targetSource = resolveImportSourceForFile(
    j,
    root,
    importFrom,
    ctx.config.configDir,
    ctx.filePath
  );
  const localName = isDefault
    ? ensureDefaultImport(
        { j, root },
        {
          source: targetSource,
          preferredName: importName,
          at,
        }
      )
    : ensureNamedImport(
        { j, root },
        {
          source: targetSource,
          name: importName,
          at,
        }
      );
  ctx.injectedQueryClientImports.add(`${targetSource}\0${localName}`);
  return localName;
}

function resolveImportSourceForFile(
  j: JSCodeshift,
  root: Collection,
  importFrom: string,
  configDir: string,
  filePath: string
): string {
  for (const importPath of root.find(j.ImportDeclaration).paths()) {
    if (importPath.node.importKind === 'type') continue;
    const importedSource = importPath.node.source.value;
    if (typeof importedSource !== 'string') continue;
    if (
      moduleSpecifiersMatch(importedSource, importFrom, configDir, filePath)
    ) {
      return importedSource;
    }
  }

  if (isRelativeOrAbsolutePath(importFrom) && filePath) {
    const fromDir = path.dirname(path.resolve(filePath));
    const resolvedTarget = path.resolve(configDir, importFrom);
    const relativePath = path
      .relative(fromDir, resolvedTarget)
      .split(path.sep)
      .join('/');
    if (!relativePath) {
      return './';
    }
    return relativePath.startsWith('.') ? relativePath : `./${relativePath}`;
  }

  return importFrom;
}

function findVisibleConfiguredImport(
  j: JSCodeshift,
  root: Collection,
  source: string,
  queryClientConfig: ResolvedClientQueryClientConfig,
  at: ASTPath,
  configDir: string,
  filePath: string
): string | null {
  const fileScope = root.paths()[0] as ASTPath | undefined;

  for (const importPath of root.find(j.ImportDeclaration).paths()) {
    if (importPath.node.importKind === 'type') continue;
    const importedSource = importPath.node.source.value;
    if (typeof importedSource !== 'string') continue;
    if (!moduleSpecifiersMatch(importedSource, source, configDir, filePath)) {
      continue;
    }

    for (const specifier of importPath.node.specifiers ?? []) {
      if (
        j.ImportSpecifier.check(specifier) &&
        (specifier as { importKind?: string | null }).importKind === 'type'
      ) {
        continue;
      }
      if (!matchesConfiguredSpecifier(j, specifier, queryClientConfig)) {
        continue;
      }
      const localName = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : queryClientConfig.importName;
      if (
        !fileScope ||
        !isShadowed(j, at, {
          scope: fileScope,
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

function ensureUseQueryClientInHookScope(
  ctx: TransformContext,
  hookScope: ASTPath<FunctionNode>,
  callPath: ASTPath,
  queryClientConfig: ResolvedClientQueryClientConfig
): string {
  const { j, root } = ctx;
  const cached = ctx.queryClientHookScopes.get(hookScope.node);
  if (cached) {
    if (queryClientConfig.comment) {
      if (addLeadingComment(j, cached.declaration, queryClientConfig.comment)) {
        ctx.markModified();
      }
    }
    return cached.varName;
  }

  const existingVar = findExistingUseQueryClientDeclarator(
    ctx,
    hookScope,
    callPath
  );
  if (existingVar) {
    return existingVar;
  }

  const bodyPath = hookScope.get('body') as ASTPath;
  const useQueryClientLocal = ensureNamedImport(
    { j, root },
    {
      source: '@tanstack/react-query',
      name: 'useQueryClient',
      at: bodyPath,
    }
  );
  const varName = pickHookQueryClientVarName(
    j,
    hookScope,
    ctx.reservedQueryClientNames.get(hookScope.node)
  );
  const declaration = j.variableDeclaration('const', [
    j.variableDeclarator(
      j.identifier(varName),
      j.callExpression(j.identifier(useQueryClientLocal), [])
    ),
  ]);

  if (queryClientConfig.comment) {
    addLeadingComment(j, declaration, queryClientConfig.comment);
  }

  const body = bodyStatements(j, hookScope);
  body.unshift(declaration);
  ctx.injectedQueryClientDeclarations.add(declaration);
  ctx.queryClientHookScopes.set(hookScope.node, { varName, declaration });
  ctx.markModified();
  return varName;
}

function pickHookQueryClientVarName(
  j: JSCodeshift,
  hookScope: ASTPath<FunctionNode>,
  reserved: ReadonlySet<string> | undefined
): string {
  const baseName = uniqueName(j, hookScope, 'queryClient');
  if (!reserved?.has(baseName)) {
    return baseName;
  }
  const fnCollection = j(hookScope);
  const used = new Set<string>([
    ...reserved,
    ...fnCollection
      .find(j.Identifier)
      .nodes()
      .map((node) => node.name),
    ...fnCollection
      .find(j.JSXIdentifier)
      .nodes()
      .map((node) => node.name),
  ]);
  let index = 2;
  while (used.has(`queryClient${index}`)) {
    index++;
  }
  return `queryClient${index}`;
}

function findExistingUseQueryClientDeclarator(
  ctx: TransformContext,
  hookScope: ASTPath<FunctionNode>,
  callPath: ASTPath
): string | null {
  const { j, root } = ctx;
  if (!j.BlockStatement.check(hookScope.node.body)) {
    return null;
  }

  const useQueryClientNames = new Set<string>(['useQueryClient']);
  const tanstackNamespaces = new Set<string>();

  for (const importPath of root
    .find(j.ImportDeclaration, {
      source: { value: '@tanstack/react-query' },
    })
    .paths()) {
    if (importPath.node.importKind === 'type') continue;
    for (const specifier of importPath.node.specifiers ?? []) {
      if (
        j.ImportNamespaceSpecifier.check(specifier) &&
        j.Identifier.check(specifier.local)
      ) {
        tanstackNamespaces.add(specifier.local.name);
      } else if (
        j.ImportSpecifier.check(specifier) &&
        (specifier as { importKind?: string | null }).importKind !== 'type' &&
        j.Identifier.check(specifier.imported) &&
        specifier.imported.name === 'useQueryClient'
      ) {
        useQueryClientNames.add(
          j.Identifier.check(specifier.local)
            ? specifier.local.name
            : 'useQueryClient'
        );
      }
    }
  }

  const statements = hookScope.node.body.body;
  const bodyPath = hookScope.get('body', 'body') as ASTPath;
  const callStmtIndex = statements.findIndex((_, index) =>
    isInside(callPath, bodyPath.get(index) as ASTPath)
  );
  if (callStmtIndex === -1) {
    return null;
  }

  for (let stmtIndex = 0; stmtIndex <= callStmtIndex; stmtIndex++) {
    const statement = statements[stmtIndex];
    if (!j.VariableDeclaration.check(statement)) continue;
    if (ctx.injectedQueryClientDeclarations.has(statement)) continue;

    for (
      let declIndex = 0;
      declIndex < statement.declarations.length;
      declIndex++
    ) {
      const declarator = statement.declarations[declIndex];
      if (
        !j.VariableDeclarator.check(declarator) ||
        !j.Identifier.check(declarator.id) ||
        !declarator.init
      ) {
        continue;
      }

      const declaratorPath = bodyPath.get(
        stmtIndex,
        'declarations',
        declIndex
      ) as ASTPath;
      if (stmtIndex === callStmtIndex) {
        const callDeclIndex = findDeclaratorIndexContaining(
          j,
          statement,
          callPath,
          bodyPath.get(stmtIndex, 'declarations') as ASTPath
        );
        if (callDeclIndex === -1 || declIndex >= callDeclIndex) {
          continue;
        }
      }

      const init = unwrapExpression(j, declarator.init);
      if (!j.CallExpression.check(init) || init.arguments.length > 1) {
        continue;
      }

      const callee = unwrapExpression(j, init.callee);
      const isHookCall =
        (j.Identifier.check(callee) && useQueryClientNames.has(callee.name)) ||
        (j.MemberExpression.check(callee) &&
          !callee.computed &&
          j.Identifier.check(callee.object) &&
          tanstackNamespaces.has(callee.object.name) &&
          j.Identifier.check(callee.property) &&
          callee.property.name === 'useQueryClient');

      if (!isHookCall) continue;

      const candidateName = declarator.id.name;
      if (
        !isShadowed(j, callPath, {
          scope: hookScope,
          name: candidateName,
          declarator: declaratorPath.node,
        })
      ) {
        return candidateName;
      }
    }
  }

  return null;
}

function findQueryClientInScope(
  ctx: TransformContext,
  callPath: ASTPath,
  hookScope: ASTPath<FunctionNode> | null,
  queryClientConfig: ResolvedClientQueryClientConfig
): string | null {
  const { j } = ctx;
  const candidateNames = getCandidateQueryClientNames(
    queryClientConfig.importName
  );
  const blockedNames = new Set<string>();
  let crossedFunctionBoundary = false;

  for (
    let current: ASTPath | null = callPath.parent;
    current;
    current = current.parent
  ) {
    const node = current.node;

    if (j.BlockStatement.check(node)) {
      const enforceDeclarationOrder =
        hookScope !== null && isInside(current, hookScope);
      const found = checkStatementListForQueryClient(
        ctx,
        node.body,
        current.get('body') as ASTPath,
        callPath,
        candidateNames,
        blockedNames,
        enforceDeclarationOrder ? false : crossedFunctionBoundary
      );
      if (found) {
        return found;
      }
      continue;
    }

    if (j.SwitchCase.check(node)) {
      const consequentPath = current.get('consequent') as ASTPath;
      const enforceDeclarationOrder =
        hookScope !== null && isInside(current, hookScope);
      const found = checkStatementListForQueryClient(
        ctx,
        node.consequent,
        consequentPath,
        callPath,
        candidateNames,
        blockedNames,
        enforceDeclarationOrder ? false : crossedFunctionBoundary
      );
      if (found) {
        return found;
      }
      continue;
    }

    if (
      j.ForStatement.check(node) &&
      j.VariableDeclaration.check(node.init) &&
      !isInside(callPath, current.get('init') as ASTPath)
    ) {
      const bound = findDeclaredCandidate(
        j,
        node.init,
        candidateNames,
        blockedNames
      );
      if (bound) {
        return bound;
      }
      continue;
    }

    if (
      (j.ForInStatement.check(node) || j.ForOfStatement.check(node)) &&
      j.VariableDeclaration.check(node.left) &&
      !isInside(callPath, current.get('left') as ASTPath)
    ) {
      const bound = findDeclaredCandidate(
        j,
        node.left,
        candidateNames,
        blockedNames
      );
      if (bound) {
        return bound;
      }
      continue;
    }

    if (j.CatchClause.check(node) && node.param) {
      const params = paramBindings(j, [node.param]);
      const match = pickUnblockedCandidate(
        params,
        candidateNames,
        blockedNames
      );
      if (match) {
        return match;
      }
      continue;
    }

    if (
      j.FunctionDeclaration.check(node) ||
      j.FunctionExpression.check(node) ||
      j.ArrowFunctionExpression.check(node)
    ) {
      const fnParams = paramBindings(j, node.params);
      const paramMatch = pickUnblockedCandidate(
        fnParams,
        candidateNames,
        blockedNames
      );
      if (paramMatch) {
        return paramMatch;
      }
      if (
        j.FunctionExpression.check(node) &&
        j.Identifier.check(node.id) &&
        candidateNames.includes(node.id.name) &&
        !blockedNames.has(node.id.name)
      ) {
        return node.id.name;
      }
      crossedFunctionBoundary = true;
      continue;
    }

    if (
      j.ObjectMethod.check(node) ||
      j.ClassMethod.check(node) ||
      j.ClassPrivateMethod.check(node)
    ) {
      const methodParams = paramBindings(j, node.params);
      const methodMatch = pickUnblockedCandidate(
        methodParams,
        candidateNames,
        blockedNames
      );
      if (methodMatch) {
        return methodMatch;
      }
      crossedFunctionBoundary = true;
      continue;
    }

    if (j.Program.check(node)) {
      const bodyPath = current.get('body') as ASTPath;
      const found = checkProgramStatementsForQueryClient(
        ctx,
        node.body,
        bodyPath,
        callPath,
        candidateNames,
        blockedNames,
        crossedFunctionBoundary,
        queryClientConfig
      );
      if (found) {
        return found;
      }
    }
  }

  return null;
}

function getCandidateQueryClientNames(configuredImportName: string): string[] {
  if (!configuredImportName || configuredImportName === 'queryClient') {
    return ['queryClient'];
  }
  return ['queryClient', configuredImportName];
}

function checkStatementListForQueryClient(
  ctx: TransformContext,
  statements: readonly unknown[],
  statementsPath: ASTPath,
  callPath: ASTPath,
  candidateNames: readonly string[],
  blockedNames: Set<string>,
  crossedFunctionBoundary: boolean
): string | null {
  const { j } = ctx;
  const callStmtIndex = statements.findIndex((_, index) =>
    isInside(callPath, statementsPath.get(index) as ASTPath)
  );

  let found: string | null = null;

  for (let stmtIndex = 0; stmtIndex < statements.length; stmtIndex++) {
    const statement = statements[stmtIndex];

    // Skip `useQueryClient()` declarations synthesized for another client in the same scope
    if (
      j.VariableDeclaration.check(statement) &&
      ctx.injectedQueryClientDeclarations.has(statement)
    ) {
      continue;
    }

    if (
      !crossedFunctionBoundary &&
      callStmtIndex !== -1 &&
      stmtIndex >= callStmtIndex
    ) {
      if (j.VariableDeclaration.check(statement)) {
        const match = processPostCallVariableDeclaration(
          j,
          statement,
          stmtIndex === callStmtIndex
            ? {
                declarationsPath: statementsPath.get(
                  stmtIndex,
                  'declarations'
                ) as ASTPath,
                callPath,
              }
            : null,
          candidateNames,
          blockedNames
        );
        if (match) {
          found = match;
        }
        continue;
      }

      if (
        j.FunctionDeclaration.check(statement) &&
        j.Identifier.check(statement.id) &&
        candidateNames.includes(statement.id.name) &&
        !blockedNames.has(statement.id.name)
      ) {
        found = statement.id.name;
      }
      continue;
    }

    const declared = findDeclaredCandidate(
      j,
      statement,
      candidateNames,
      blockedNames
    );
    if (declared) {
      found = declared;
    }
  }

  return found;
}

function checkProgramStatementsForQueryClient(
  ctx: TransformContext,
  statements: readonly unknown[],
  statementsPath: ASTPath,
  callPath: ASTPath,
  candidateNames: readonly string[],
  blockedNames: Set<string>,
  crossedFunctionBoundary: boolean,
  queryClientConfig: ResolvedClientQueryClientConfig
): string | null {
  const { j, config } = ctx;
  const callStmtIndex = statements.findIndex((_, index) =>
    isInside(callPath, statementsPath.get(index) as ASTPath)
  );

  for (let stmtIndex = 0; stmtIndex < statements.length; stmtIndex++) {
    const rawStatement = statements[stmtIndex];
    const statement =
      (j.ExportNamedDeclaration.check(rawStatement) ||
        j.ExportDefaultDeclaration.check(rawStatement)) &&
      rawStatement.declaration
        ? rawStatement.declaration
        : rawStatement;

    if (j.ImportDeclaration.check(statement)) {
      if (statement.importKind === 'type') continue;
      const source = statement.source.value;
      if (typeof source !== 'string') continue;

      const configuredQueryClients = [
        queryClientConfig,
        ...config.clients.map((client) => client.queryClient),
      ].filter(
        (clientQc) =>
          clientQc.importFrom !== undefined &&
          moduleSpecifiersMatch(
            source,
            clientQc.importFrom,
            config.configDir,
            ctx.filePath
          )
      );

      for (const specifier of statement.specifiers ?? []) {
        if (
          j.ImportSpecifier.check(specifier) &&
          (specifier as { importKind?: string | null }).importKind === 'type'
        ) {
          continue;
        }
        if (!j.Identifier.check(specifier.local)) continue;
        const localName = specifier.local.name;
        if (
          !candidateNames.includes(localName) ||
          blockedNames.has(localName)
        ) {
          continue;
        }

        if (ctx.injectedQueryClientImports.has(`${source}\0${localName}`)) {
          continue;
        }

        if (
          configuredQueryClients.some((clientQc) =>
            matchesConfiguredSpecifier(j, specifier, clientQc)
          )
        ) {
          continue;
        }

        return localName;
      }
      continue;
    }

    const isAfterSyncCall =
      !crossedFunctionBoundary &&
      callStmtIndex !== -1 &&
      stmtIndex >= callStmtIndex;

    if (isAfterSyncCall && j.VariableDeclaration.check(statement)) {
      let sameStatement: {
        readonly declarationsPath: ASTPath;
        readonly callPath: ASTPath;
      } | null = null;
      if (stmtIndex === callStmtIndex) {
        const rawPath = statementsPath.get(stmtIndex) as ASTPath;
        sameStatement = {
          declarationsPath: (rawStatement !== statement
            ? rawPath.get('declaration', 'declarations')
            : rawPath.get('declarations')) as ASTPath,
          callPath,
        };
      }
      const match = processPostCallVariableDeclaration(
        j,
        statement,
        sameStatement,
        candidateNames,
        blockedNames
      );
      if (match) {
        return match;
      }
      continue;
    }

    const declared = findDeclaredCandidate(
      j,
      statement,
      candidateNames,
      blockedNames
    );
    if (declared) {
      return declared;
    }
  }

  return null;
}

function processPostCallVariableDeclaration(
  j: JSCodeshift,
  statement: VariableDeclaration,
  sameStatement: {
    readonly declarationsPath: ASTPath;
    readonly callPath: ASTPath;
  } | null,
  candidateNames: readonly string[],
  blockedNames: Set<string>
): string | null {
  if (!sameStatement) {
    if (statement.kind !== 'var') {
      for (const declarator of statement.declarations) {
        if (j.VariableDeclarator.check(declarator)) {
          paramBindings(j, [declarator.id]).forEach((n) => blockedNames.add(n));
        }
      }
    }
    return null;
  }

  let found: string | null = null;
  const callDeclIndex = findDeclaratorIndexContaining(
    j,
    statement,
    sameStatement.callPath,
    sameStatement.declarationsPath
  );
  for (let i = 0; i < statement.declarations.length; i++) {
    const declarator = statement.declarations[i];
    if (!j.VariableDeclarator.check(declarator)) continue;
    const names = paramBindings(j, [declarator.id]);
    if (callDeclIndex === -1 || i >= callDeclIndex) {
      if (statement.kind !== 'var') {
        names.forEach((n) => blockedNames.add(n));
      }
    } else {
      const match = pickUnblockedCandidate(names, candidateNames, blockedNames);
      if (match) {
        found = match;
      }
    }
  }
  return found;
}

function matchesConfiguredSpecifier(
  j: JSCodeshift,
  specifier: unknown,
  queryClientConfig: ResolvedClientQueryClientConfig
): boolean {
  if (queryClientConfig.isDefault) {
    if (j.ImportDefaultSpecifier.check(specifier)) return true;
    if (j.ImportSpecifier.check(specifier)) {
      return getImportedName(j, specifier) === 'default';
    }
    return false;
  }

  if (j.ImportSpecifier.check(specifier)) {
    return getImportedName(j, specifier) === queryClientConfig.importName;
  }

  return false;
}

function moduleSpecifiersMatch(
  importedSource: string,
  configuredSource: string,
  configDir: string,
  filePath: string
): boolean {
  if (importedSource === configuredSource) {
    return true;
  }
  const baseDir = filePath ? path.dirname(path.resolve(filePath)) : configDir;
  const resolvedImported = isRelativeOrAbsolutePath(importedSource)
    ? canonicalModulePath(path.resolve(baseDir, importedSource))
    : canonicalModulePath(importedSource);
  const resolvedConfigured = isRelativeOrAbsolutePath(configuredSource)
    ? canonicalModulePath(path.resolve(configDir, configuredSource))
    : canonicalModulePath(configuredSource);
  return resolvedImported === resolvedConfigured;
}

function findDeclaredCandidate(
  j: JSCodeshift,
  statement: unknown,
  candidateNames: readonly string[],
  blockedNames: ReadonlySet<string>
): string | null {
  if (
    (j.FunctionDeclaration.check(statement) ||
      j.ClassDeclaration.check(statement)) &&
    j.Identifier.check(statement.id) &&
    candidateNames.includes(statement.id.name) &&
    !blockedNames.has(statement.id.name)
  ) {
    return statement.id.name;
  }

  if (j.VariableDeclaration.check(statement)) {
    for (const declarator of statement.declarations) {
      if (!j.VariableDeclarator.check(declarator)) continue;
      const names = paramBindings(j, [declarator.id]);
      const match = pickUnblockedCandidate(names, candidateNames, blockedNames);
      if (match) {
        return match;
      }
    }
  }

  return null;
}

function pickUnblockedCandidate(
  boundNames: ReadonlySet<string>,
  candidateNames: readonly string[],
  blockedNames: ReadonlySet<string>
): string | null {
  for (const candidate of candidateNames) {
    if (boundNames.has(candidate) && !blockedNames.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

function findDeclaratorIndexContaining(
  j: JSCodeshift,
  declaration: VariableDeclaration,
  callPath: ASTPath,
  declarationsPath: ASTPath
): number {
  for (let i = 0; i < declaration.declarations.length; i++) {
    const declarator = declaration.declarations[i];
    if (!j.VariableDeclarator.check(declarator)) continue;
    const declaratorPath = declarationsPath.get(i) as ASTPath;
    if (isInside(callPath, declaratorPath)) {
      return i;
    }
  }
  return -1;
}
