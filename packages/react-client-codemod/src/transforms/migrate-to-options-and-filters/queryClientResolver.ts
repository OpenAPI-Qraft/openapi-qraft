import type {
  ASTNode,
  ASTPath,
  Collection,
  JSCodeshift,
  VariableDeclaration,
  VariableDeclarator,
} from 'jscodeshift';
import type { DetectedClientCall } from '../../ast/clientDetector.js';
import type { ExpressionKind, FunctionNode } from '../../ast/codemod.js';
import type { ResolvedClientQueryClientConfig } from '../../config/types.js';
import type { TransformContext } from './transformContext.js';
import path from 'node:path';
import { canonicalModulePath } from '../../ast/clientDetector.js';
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
  const { j } = ctx;
  const queryClientConfig = call.queryClient;

  if (queryClientConfig.source === 'context') {
    if (call.clientKind !== 'context' || !hookScope || !call.context) {
      return null;
    }
    const optionsVarName = ensureContextOptions(ctx, call, hookScope);
    return optionsVarName
      ? buildContextQueryClientExpression(j, optionsVarName)
      : null;
  }

  if (!queryClientConfig.passToHooks) {
    return null;
  }

  const resolved = resolveReactQueryClient(
    ctx,
    call,
    hookScope,
    queryClientConfig
  );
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
  const queryClientConfig = call.queryClient;

  if (hookScope) {
    if (
      queryClientConfig.source === 'context' &&
      call.clientKind === 'context' &&
      call.context
    ) {
      const optionsVarName = ensureContextOptions(ctx, call, hookScope);
      if (optionsVarName) {
        return {
          resolved: true,
          expression: buildContextQueryClientExpression(ctx.j, optionsVarName),
          source: 'contextApiOptions',
        };
      }
    }

    return resolveReactQueryClient(ctx, call, hookScope, queryClientConfig);
  }

  const scopeMatch = findQueryClientInScope(
    ctx,
    call.callPath,
    null,
    queryClientConfig
  );
  if (scopeMatch) {
    return {
      resolved: true,
      expression: ctx.j.identifier(scopeMatch),
      source: 'scope',
    };
  }

  if (queryClientConfig.importFrom) {
    const importedName = importConfiguredQueryClient(
      ctx,
      call.callPath,
      queryClientConfig,
      queryClientConfig.importFrom
    );
    return {
      resolved: true,
      expression: ctx.j.identifier(importedName),
      source: 'imported',
    };
  }

  return { resolved: false, reason: 'noQueryClientConfigured' };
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

function resolveReactQueryClient(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null,
  queryClientConfig: ResolvedClientQueryClientConfig
): QueryClientResolution {
  const { j } = ctx;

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

  if (queryClientConfig.source === 'import') {
    const importedName = importConfiguredQueryClient(
      ctx,
      call.callPath,
      queryClientConfig,
      queryClientConfig.importFrom
    );
    return {
      resolved: true,
      expression: j.identifier(importedName),
      source: 'imported',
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
    const importedName = importConfiguredQueryClient(
      ctx,
      call.callPath,
      queryClientConfig,
      queryClientConfig.importFrom
    );
    return {
      resolved: true,
      expression: j.identifier(importedName),
      source: 'imported',
    };
  }

  return { resolved: false, reason: 'noQueryClientConfigured' };
}

function importConfiguredQueryClient(
  ctx: TransformContext,
  at: ASTPath,
  queryClientConfig: ResolvedClientQueryClientConfig,
  importFrom: string
): string {
  const { j, root } = ctx;
  const { importName, isDefault, comment } = queryClientConfig;

  const hadExistingImport = hasVisibleConfiguredImport(
    j,
    root,
    importFrom,
    queryClientConfig,
    at
  );

  const localName = isDefault
    ? ensureDefaultImport(
        { j, root },
        {
          source: importFrom,
          preferredName: importName,
          at,
        }
      )
    : ensureNamedImport(
        { j, root },
        {
          source: importFrom,
          name: importName,
          at,
        }
      );

  if (!hadExistingImport) {
    ctx.injectedQueryClientImports.add(`${importFrom}\0${localName}`);
  }

  if (comment) {
    if (addLeadingComment(j, at, comment)) {
      ctx.markModified();
    }
  }

  return localName;
}

function hasVisibleConfiguredImport(
  j: JSCodeshift,
  root: Collection,
  source: string,
  queryClientConfig: ResolvedClientQueryClientConfig,
  at: ASTPath
): boolean {
  const fileScope = root.paths()[0] as ASTPath | undefined;
  const declarations = root.find(j.ImportDeclaration, {
    source: { value: source },
  });

  for (const importPath of declarations.paths()) {
    if (importPath.node.importKind === 'type') continue;
    for (const specifier of importPath.node.specifiers ?? []) {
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
        return true;
      }
    }
  }

  return false;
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
    if (queryClientConfig.comment && cached.declaration) {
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
    ctx.queryClientHookScopes.set(hookScope.node, { varName: existingVar });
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
  const varName = uniqueName(j, hookScope, 'queryClient');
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
      const found = checkBlockStatementsForQueryClient(
        ctx,
        current,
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

function checkBlockStatementsForQueryClient(
  ctx: TransformContext,
  blockPath: ASTPath,
  callPath: ASTPath,
  candidateNames: readonly string[],
  blockedNames: Set<string>,
  crossedFunctionBoundary: boolean
): string | null {
  const blockNode = blockPath.node as { readonly body: readonly unknown[] };
  return checkStatementListForQueryClient(
    ctx,
    blockNode.body,
    blockPath.get('body') as ASTPath,
    callPath,
    candidateNames,
    blockedNames,
    crossedFunctionBoundary
  );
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
      if (
        stmtIndex === callStmtIndex &&
        j.VariableDeclaration.check(statement)
      ) {
        const declarationsPath = statementsPath.get(
          stmtIndex,
          'declarations'
        ) as ASTPath;
        const callDeclIndex = findDeclaratorIndexContaining(
          statement,
          callPath,
          declarationsPath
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
            const match = pickUnblockedCandidate(
              names,
              candidateNames,
              blockedNames
            );
            if (match) {
              found = match;
            }
          }
        }
        continue;
      }

      if (j.VariableDeclaration.check(statement) && statement.kind !== 'var') {
        for (const declarator of statement.declarations) {
          if (j.VariableDeclarator.check(declarator)) {
            paramBindings(j, [declarator.id]).forEach((n) =>
              blockedNames.add(n)
            );
          }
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

      const isConfiguredImportSource =
        queryClientConfig.importFrom !== undefined &&
        moduleSpecifiersMatch(
          source,
          queryClientConfig.importFrom,
          config.cwd,
          ctx.filePath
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
          isConfiguredImportSource &&
          matchesConfiguredSpecifier(j, specifier, queryClientConfig)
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
      if (stmtIndex === callStmtIndex) {
        const declarationsPath = statementsPath.get(
          stmtIndex,
          'declarations'
        ) as ASTPath;
        const callDeclIndex = findDeclaratorIndexContaining(
          statement,
          callPath,
          declarationsPath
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
            const match = pickUnblockedCandidate(
              names,
              candidateNames,
              blockedNames
            );
            if (match) {
              return match;
            }
          }
        }
      } else if (statement.kind !== 'var') {
        for (const declarator of statement.declarations) {
          if (j.VariableDeclarator.check(declarator)) {
            paramBindings(j, [declarator.id]).forEach((n) =>
              blockedNames.add(n)
            );
          }
        }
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

function matchesConfiguredSpecifier(
  j: JSCodeshift,
  specifier: unknown,
  queryClientConfig: ResolvedClientQueryClientConfig
): boolean {
  if (queryClientConfig.isDefault) {
    if (j.ImportDefaultSpecifier.check(specifier)) return true;
    if (j.ImportSpecifier.check(specifier)) {
      const imported = getImportedName(
        j,
        specifier as { readonly imported: ASTNode }
      );
      return imported === 'default';
    }
    return false;
  }

  if (j.ImportSpecifier.check(specifier)) {
    const imported = getImportedName(
      j,
      specifier as { readonly imported: ASTNode }
    );
    return imported === queryClientConfig.importName;
  }

  return false;
}

function moduleSpecifiersMatch(
  importedSource: string,
  configuredSource: string,
  cwd: string,
  filePath: string
): boolean {
  if (importedSource === configuredSource) {
    return true;
  }
  const baseDir = filePath ? path.dirname(path.resolve(filePath)) : cwd;
  const resolvedImported = isRelativeOrAbsolute(importedSource)
    ? canonicalModulePath(path.resolve(baseDir, importedSource))
    : canonicalModulePath(importedSource);
  const resolvedConfigured = isRelativeOrAbsolute(configuredSource)
    ? canonicalModulePath(path.resolve(cwd, configuredSource))
    : canonicalModulePath(configuredSource);
  return resolvedImported === resolvedConfigured;
}

function isRelativeOrAbsolute(specifier: string): boolean {
  return (
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.startsWith('\\')
  );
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
  declaration: VariableDeclaration,
  callPath: ASTPath,
  declarationsPath: ASTPath
): number {
  for (let i = 0; i < declaration.declarations.length; i++) {
    const declarator = declaration.declarations[i] as VariableDeclarator;
    if (!jContainsDeclarator(declarator)) continue;
    const declaratorPath = declarationsPath.get(i) as ASTPath;
    if (isInside(callPath, declaratorPath)) {
      return i;
    }
  }
  return -1;
}

function jContainsDeclarator(node: unknown): node is VariableDeclarator {
  return typeof node === 'object' && node !== null && 'id' in node;
}
