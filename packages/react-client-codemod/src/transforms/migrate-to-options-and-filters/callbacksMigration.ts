import type {
  ASTNode,
  ASTPath,
  CallExpression,
  Collection,
  Identifier,
  ImportDeclaration,
  JSCodeshift,
  ObjectExpression,
  ObjectProperty,
  OptionalCallExpression,
  Property,
  VariableDeclaration,
  VariableDeclarator,
} from 'jscodeshift';
import type {
  BuiltinFactoryOrigin,
  QraftOperationMethod,
} from '../../ast/clientDetector.js';
import type {
  BuiltinFactoryMigrationSummary,
  IntroducedCallbackMethod,
  TransformContext,
} from './transformContext.js';
import {
  getQraftMethodCategory,
  LEGACY_QRAFT_METHODS,
} from '../../ast/clientDetector.js';
import {
  addTodo,
  ensureNamedImport,
  getImportedName,
  isInside,
  isShadowed,
  isValueReference,
  paramBindings,
  staticKeyName,
  unwrapExpression,
} from '../../ast/codemod.js';
import { AST_METADATA_KEYS } from '../../ast/expressions.js';
import { isSpreadLike } from './optionsObject.js';
import { collectBuiltinFactoryMigrationSummaries } from './transformContext.js';

type CallbackPackagePrefix =
  | '@openapi-qraft/react'
  | '@openapi-qraft/react-client';

type ParsedCallbackImportSource =
  | {
      readonly kind: 'barrel';
      readonly packagePrefix: CallbackPackagePrefix;
      readonly extension: string;
      readonly rawSource: string;
    }
  | {
      readonly kind: 'subpath';
      readonly packagePrefix: CallbackPackagePrefix;
      readonly callbackName: string;
      readonly extension: string;
      readonly rawSource: string;
    };

type CallbackImportStyle =
  | {
      readonly kind: 'barrel';
      readonly source: string;
    }
  | {
      readonly kind: 'subpath';
      readonly packagePrefix: CallbackPackagePrefix;
      readonly extension: string;
    };

interface CallbackImportIndex {
  readonly valueSubpathImports: ReadonlyArray<{
    readonly packagePrefix: CallbackPackagePrefix;
    readonly extension: string;
    readonly rawSource: string;
  }>;
  readonly valueBarrelImports: ReadonlyArray<{
    readonly packagePrefix: CallbackPackagePrefix;
    readonly rawSource: string;
  }>;
  readonly callbackImportByLocalName: ReadonlyMap<
    string,
    ParsedCallbackImportSource
  >;
  readonly namespaceCallbackPackagePrefixes: readonly CallbackPackagePrefix[];
}

type ResolvedCallbacksArg =
  | { readonly kind: 'namespace' }
  | { readonly kind: 'externalImport'; readonly importSource: string }
  | { readonly kind: 'dynamic' }
  | { readonly kind: 'inlineObject' }
  | {
      readonly kind: 'localObject';
      readonly declaratorPath: ASTPath<VariableDeclarator>;
      readonly declaratorNode: VariableDeclarator;
      readonly declarationPath: ASTPath<VariableDeclaration>;
      readonly scopePath: ASTPath;
      readonly objectPath: ASTPath<ObjectExpression>;
      readonly objectNode: ObjectExpression;
      readonly localName: string;
    };

interface LocalObjectGroup {
  readonly declaratorPath: ASTPath<VariableDeclarator>;
  readonly declaratorNode: VariableDeclarator;
  readonly declarationPath: ASTPath<VariableDeclaration>;
  readonly scopePath: ASTPath;
  readonly objectPath: ASTPath<ObjectExpression>;
  readonly objectNode: ObjectExpression;
  readonly localName: string;
  readonly summaries: BuiltinFactoryMigrationSummary[];
  readonly introducedCallbacks: Set<IntroducedCallbackMethod>;
  readonly migratedOldMethods: Set<QraftOperationMethod>;
  readonly unmigratedMethods: Set<QraftOperationMethod>;
  readonly factoryImportSources: Set<string>;
  active: boolean;
}

interface InlineObjectTarget {
  readonly summary: BuiltinFactoryMigrationSummary;
  readonly liveCallPaths: readonly ASTPath<
    CallExpression | OptionalCallExpression
  >[];
  readonly introducedCallbacks: ReadonlySet<IntroducedCallbackMethod>;
}

interface PendingTodoBucket {
  readonly targetPath: ASTPath;
  readonly kind: 'externalImport' | 'dynamic';
  readonly subject: string;
  readonly callbacks: Set<IntroducedCallbackMethod>;
}

interface ClientUsageAudit {
  readonly escaped: boolean;
  readonly remainingLegacyMethods: ReadonlySet<QraftOperationMethod>;
}

const CALLBACK_IMPORT_SOURCE_RE =
  /^(@openapi-qraft\/react(?:-client)?)\/callbacks(?:\/([^/]+))?$/;
const CALLBACK_EXTENSION_RE = /^(.+?)(\.[cm]?js)?$/;

/**
 * Post-pass migrating the `callbacks` argument (2nd argument of built-in
 * `qraftAPIClient` / `qraftReactAPIClient` calls) and its corresponding
 * `@openapi-qraft/react*\/callbacks*` imports based on recorded call migrations.
 */
export function migrateBuiltinFactoryCallbacks(ctx: TransformContext): void {
  const summaries = collectBuiltinFactoryMigrationSummaries(ctx);
  if (summaries.length === 0) {
    return;
  }

  const { j, root } = ctx;
  const programPath = (root.find(j.Program).paths()[0] ??
    root.paths()[0]) as ASTPath;
  const liveCallPathByNode = collectLiveCallPathIndex(j, root);
  const {
    allowedFactoryCallNodes,
    cloneToOriginNode,
    extraIntroducedByOriginNode,
  } = buildCloneAndReusedMaps(ctx);
  const importIndex = collectCallbackImportIndex(j, root);

  const localObjectGroups = new Map<VariableDeclarator, LocalObjectGroup>();
  const inlineObjectTargets: InlineObjectTarget[] = [];
  const pendingTodos = new Map<string, PendingTodoBucket>();

  for (const summary of summaries) {
    const liveOriginPath =
      liveCallPathByNode.get(summary.origin.callNode) ?? null;
    const clonedNodes =
      ctx.clonedBuiltinFactoryCalls.get(summary.origin.callNode) ?? [];
    const liveClonePaths = clonedNodes
      .map((node) => liveCallPathByNode.get(node))
      .filter(
        (
          candidate
        ): candidate is ASTPath<CallExpression | OptionalCallExpression> =>
          candidate !== undefined
      );
    const liveCallPaths = liveOriginPath
      ? [liveOriginPath, ...liveClonePaths]
      : liveClonePaths;
    const primaryCallPath = liveCallPaths[0] ?? summary.origin.callPath;

    const combinedIntroduced = new Set<IntroducedCallbackMethod>(
      summary.introducedCallbacks
    );
    const extra = extraIntroducedByOriginNode.get(summary.origin.callNode);
    if (extra) {
      for (const callbackName of extra) {
        combinedIntroduced.add(callbackName);
      }
    }

    const isActive =
      summary.migratedCalls.length > 0 || combinedIntroduced.size > 0;
    const resolved = resolveCallbacksArgument(j, root, primaryCallPath);

    if (resolved.kind === 'namespace') {
      continue;
    }

    if (resolved.kind === 'localObject') {
      let group = localObjectGroups.get(resolved.declaratorNode);
      if (!group) {
        group = {
          declaratorPath: resolved.declaratorPath,
          declaratorNode: resolved.declaratorNode,
          declarationPath: resolved.declarationPath,
          scopePath: resolved.scopePath,
          objectPath: resolved.objectPath,
          objectNode: resolved.objectNode,
          localName: resolved.localName,
          summaries: [],
          introducedCallbacks: new Set(),
          migratedOldMethods: new Set(),
          unmigratedMethods: new Set(),
          factoryImportSources: new Set(),
          active: false,
        };
        localObjectGroups.set(resolved.declaratorNode, group);
      }

      group.summaries.push(summary);
      if (summary.origin.importSource) {
        group.factoryImportSources.add(summary.origin.importSource);
      }
      if (liveCallPaths.length > 0) {
        for (const callbackName of combinedIntroduced) {
          group.introducedCallbacks.add(callbackName);
        }
      }
      for (const call of summary.migratedCalls) {
        if (LEGACY_QRAFT_METHODS.has(call.methodName)) {
          group.migratedOldMethods.add(call.methodName);
        }
      }
      for (const call of summary.unmigratedCalls) {
        group.unmigratedMethods.add(call.methodName);
      }
      if (isActive) {
        group.active = true;
      }
      continue;
    }

    if (resolved.kind === 'inlineObject') {
      if (isActive) {
        inlineObjectTargets.push({
          summary,
          liveCallPaths,
          introducedCallbacks: combinedIntroduced,
        });
      }
      continue;
    }

    if (!isActive || combinedIntroduced.size === 0) {
      continue;
    }

    const todoTargets = liveOriginPath ? [liveOriginPath] : liveClonePaths;
    const subject =
      resolved.kind === 'externalImport'
        ? resolved.importSource
        : summary.origin.factoryName;

    for (const targetPath of todoTargets) {
      enqueuePendingTodo(
        j,
        pendingTodos,
        targetPath,
        resolved.kind,
        subject,
        combinedIntroduced
      );
    }
  }

  // Phase 1: Add missing introduced callbacks and emit deduplicated TODOs
  for (const group of localObjectGroups.values()) {
    if (!group.active || group.introducedCallbacks.size === 0) {
      continue;
    }
    addMissingCallbacksToObject(
      ctx,
      group.objectPath,
      group.objectNode,
      group.introducedCallbacks,
      importIndex,
      group.factoryImportSources,
      programPath
    );
  }

  for (const target of inlineObjectTargets) {
    if (target.introducedCallbacks.size === 0) {
      continue;
    }
    const factoryImportSources = new Set<string>(
      target.summary.origin.importSource
        ? [target.summary.origin.importSource]
        : []
    );
    for (const callPath of target.liveCallPaths) {
      const objectPath = extractCallbacksObjectPath(j, callPath);
      if (!objectPath) {
        continue;
      }
      addMissingCallbacksToObject(
        ctx,
        objectPath,
        objectPath.node,
        target.introducedCallbacks,
        importIndex,
        factoryImportSources,
        programPath
      );
    }
  }

  emitPendingTodos(ctx, pendingTodos);

  // Phase 2: Conservatively remove migrated old callback properties
  const removedCallbackLocalNames = new Set<string>();

  for (const group of localObjectGroups.values()) {
    if (!group.active || group.migratedOldMethods.size === 0) {
      continue;
    }
    if (!isLocalCallbacksSafeToPrune(j, group, allowedFactoryCallNodes)) {
      continue;
    }

    const unmigratedMethods = new Set<QraftOperationMethod>(
      group.unmigratedMethods
    );
    let anyEscaped = false;
    for (const summary of group.summaries) {
      const audit = auditClientUsageForOrigin(
        j,
        ctx,
        summary.origin,
        liveCallPathByNode,
        cloneToOriginNode
      );
      if (audit.escaped) {
        anyEscaped = true;
        break;
      }
      for (const methodName of audit.remainingLegacyMethods) {
        unmigratedMethods.add(methodName);
      }
    }
    if (anyEscaped) {
      continue;
    }

    const removableMethods = computeRemovableMethods(
      group.migratedOldMethods,
      unmigratedMethods,
      group.introducedCallbacks
    );
    if (removableMethods.size === 0) {
      continue;
    }

    const removedAny = pruneObjectCallbacks(
      j,
      group.objectNode,
      group.objectPath,
      removableMethods,
      importIndex,
      programPath,
      removedCallbackLocalNames
    );
    if (removedAny) {
      ctx.markModified();
    }
  }

  for (const target of inlineObjectTargets) {
    const { summary, introducedCallbacks, liveCallPaths } = target;
    const migratedOldMethods = new Set<QraftOperationMethod>();
    for (const call of summary.migratedCalls) {
      if (LEGACY_QRAFT_METHODS.has(call.methodName)) {
        migratedOldMethods.add(call.methodName);
      }
    }
    if (migratedOldMethods.size === 0) {
      continue;
    }

    const audit = auditClientUsageForOrigin(
      j,
      ctx,
      summary.origin,
      liveCallPathByNode,
      cloneToOriginNode
    );
    if (audit.escaped) {
      continue;
    }

    const unmigratedMethods = new Set<QraftOperationMethod>(
      summary.unmigratedCalls.map((call) => call.methodName)
    );
    for (const methodName of audit.remainingLegacyMethods) {
      unmigratedMethods.add(methodName);
    }

    const removableMethods = computeRemovableMethods(
      migratedOldMethods,
      unmigratedMethods,
      introducedCallbacks
    );
    if (removableMethods.size === 0) {
      continue;
    }

    if (liveCallPaths.length > 0) {
      for (const callPath of liveCallPaths) {
        const objectPath = extractCallbacksObjectPath(j, callPath);
        if (!objectPath) {
          continue;
        }
        const removedAny = pruneObjectCallbacks(
          j,
          objectPath.node,
          objectPath,
          removableMethods,
          importIndex,
          programPath,
          removedCallbackLocalNames
        );
        if (removedAny) {
          ctx.markModified();
        }
      }
    } else {
      collectDetachedRemovedCallbackLocals(
        j,
        summary.origin.callNode,
        summary.origin.callPath,
        removableMethods,
        importIndex,
        programPath,
        removedCallbackLocalNames
      );
    }
  }

  // Phase 3: Remove unused old callback imports
  cleanupUnusedCallbackImports(ctx, programPath, removedCallbackLocalNames);
}

function collectLiveCallPathIndex(
  j: JSCodeshift,
  root: Collection
): Map<
  CallExpression | OptionalCallExpression,
  ASTPath<CallExpression | OptionalCallExpression>
> {
  const byNode = new Map<
    CallExpression | OptionalCallExpression,
    ASTPath<CallExpression | OptionalCallExpression>
  >();
  for (const callPath of root.find(j.CallExpression).paths()) {
    byNode.set(callPath.node, callPath);
  }
  for (const callPath of root.find(j.OptionalCallExpression).paths()) {
    if (!byNode.has(callPath.node)) {
      byNode.set(callPath.node, callPath);
    }
  }
  return byNode;
}

function buildCloneAndReusedMaps(ctx: TransformContext): {
  readonly allowedFactoryCallNodes: ReadonlySet<
    CallExpression | OptionalCallExpression
  >;
  readonly cloneToOriginNode: ReadonlyMap<
    CallExpression | OptionalCallExpression,
    CallExpression | OptionalCallExpression
  >;
  readonly extraIntroducedByOriginNode: ReadonlyMap<
    CallExpression | OptionalCallExpression,
    ReadonlySet<IntroducedCallbackMethod>
  >;
} {
  const allowedFactoryCallNodes = new Set<
    CallExpression | OptionalCallExpression
  >();
  const cloneToOriginNode = new Map<
    CallExpression | OptionalCallExpression,
    CallExpression | OptionalCallExpression
  >();

  for (const origin of ctx.analysis.builtinFactoryCalls) {
    allowedFactoryCallNodes.add(origin.callNode);
  }

  for (const [originNode, clonedNodes] of ctx.clonedBuiltinFactoryCalls) {
    for (const clonedNode of clonedNodes) {
      allowedFactoryCallNodes.add(clonedNode);
      cloneToOriginNode.set(clonedNode, originNode);
    }
  }

  const extraIntroducedByOriginNode = new Map<
    CallExpression | OptionalCallExpression,
    Set<IntroducedCallbackMethod>
  >();

  for (const [call, targetCallNode] of ctx.reusedContextFactoryCalls) {
    const introduced = ctx.migratedCalls.get(call);
    if (!introduced || introduced.size === 0) {
      continue;
    }

    const targetOriginNode =
      cloneToOriginNode.get(targetCallNode) ?? targetCallNode;
    if (targetOriginNode === call.builtinFactory?.callNode) {
      continue;
    }

    let bucket = extraIntroducedByOriginNode.get(targetOriginNode);
    if (!bucket) {
      bucket = new Set();
      extraIntroducedByOriginNode.set(targetOriginNode, bucket);
    }
    for (const callbackName of introduced) {
      bucket.add(callbackName);
    }
  }

  return {
    allowedFactoryCallNodes,
    cloneToOriginNode,
    extraIntroducedByOriginNode,
  };
}

function collectCallbackImportIndex(
  j: JSCodeshift,
  root: Collection
): CallbackImportIndex {
  const valueSubpathImports: Array<{
    readonly packagePrefix: CallbackPackagePrefix;
    readonly extension: string;
    readonly rawSource: string;
  }> = [];
  const valueBarrelImports: Array<{
    readonly packagePrefix: CallbackPackagePrefix;
    readonly rawSource: string;
  }> = [];
  const callbackImportByLocalName = new Map<
    string,
    ParsedCallbackImportSource
  >();
  const namespaceCallbackPackagePrefixes: CallbackPackagePrefix[] = [];

  for (const importPath of root.find(j.ImportDeclaration).paths()) {
    if (importPath.node.importKind === 'type') {
      continue;
    }

    const sourceValue = importPath.node.source.value;
    if (typeof sourceValue !== 'string') {
      continue;
    }

    const parsed = parseCallbackImportSource(sourceValue);
    if (!parsed) {
      continue;
    }

    const specifiers = importPath.node.specifiers ?? [];
    let hasNamespaceSpecifier = false;
    let hasValueNamedSpecifier = false;

    for (const specifier of specifiers) {
      if (j.ImportNamespaceSpecifier.check(specifier)) {
        hasNamespaceSpecifier = true;
        if (!namespaceCallbackPackagePrefixes.includes(parsed.packagePrefix)) {
          namespaceCallbackPackagePrefixes.push(parsed.packagePrefix);
        }
        continue;
      }

      if (
        !j.ImportSpecifier.check(specifier) ||
        (specifier as { readonly importKind?: string | null }).importKind ===
          'type'
      ) {
        continue;
      }

      hasValueNamedSpecifier = true;
      const importedName = getImportedName(j, specifier);
      const localName = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : importedName;
      if (localName) {
        callbackImportByLocalName.set(localName, parsed);
      }
    }

    if (!hasValueNamedSpecifier) {
      continue;
    }

    if (parsed.kind === 'subpath') {
      valueSubpathImports.push({
        packagePrefix: parsed.packagePrefix,
        extension: parsed.extension,
        rawSource: parsed.rawSource,
      });
    } else if (!hasNamespaceSpecifier) {
      valueBarrelImports.push({
        packagePrefix: parsed.packagePrefix,
        rawSource: parsed.rawSource,
      });
    }
  }

  return {
    valueSubpathImports,
    valueBarrelImports,
    callbackImportByLocalName,
    namespaceCallbackPackagePrefixes,
  };
}

function parseCallbackImportSource(
  source: string
): ParsedCallbackImportSource | null {
  const match = CALLBACK_IMPORT_SOURCE_RE.exec(source);
  if (!match) {
    return null;
  }

  const packagePrefix = match[1] as CallbackPackagePrefix;
  const subpathSegment = match[2];
  if (!subpathSegment) {
    return {
      kind: 'barrel',
      packagePrefix,
      extension: '',
      rawSource: source,
    };
  }

  const extMatch = CALLBACK_EXTENSION_RE.exec(subpathSegment);
  const baseName = extMatch?.[1] ?? subpathSegment;
  const extension = extMatch?.[2] ?? '';

  if (baseName === 'index') {
    return {
      kind: 'barrel',
      packagePrefix,
      extension,
      rawSource: source,
    };
  }

  return {
    kind: 'subpath',
    packagePrefix,
    callbackName: baseName,
    extension,
    rawSource: source,
  };
}

function resolveCallbacksArgument(
  j: JSCodeshift,
  root: Collection,
  callPath: ASTPath<CallExpression | OptionalCallExpression>
): ResolvedCallbacksArg {
  const args = callPath.node.arguments;
  if (
    args.length < 2 ||
    j.SpreadElement.check(args[0]) ||
    j.SpreadElement.check(args[1])
  ) {
    return { kind: 'dynamic' };
  }

  const arg1Path = unwrapExpressionPath(j, callPath.get('arguments', 1), {
    typeAssertions: true,
  });

  if (j.ObjectExpression.check(arg1Path.node)) {
    return { kind: 'inlineObject' };
  }

  if (j.Identifier.check(arg1Path.node)) {
    return resolveCallbacksIdentifier(
      j,
      root,
      arg1Path as ASTPath<Identifier>,
      new Set()
    );
  }

  return { kind: 'dynamic' };
}

function extractCallbacksObjectPath(
  j: JSCodeshift,
  callPath: ASTPath<CallExpression | OptionalCallExpression>
): ASTPath<ObjectExpression> | null {
  const args = callPath.node.arguments;
  if (
    args.length < 2 ||
    j.SpreadElement.check(args[0]) ||
    j.SpreadElement.check(args[1])
  ) {
    return null;
  }

  const arg1Path = unwrapExpressionPath(j, callPath.get('arguments', 1), {
    typeAssertions: true,
  });
  return j.ObjectExpression.check(arg1Path.node)
    ? (arg1Path as ASTPath<ObjectExpression>)
    : null;
}

function resolveCallbacksIdentifier(
  j: JSCodeshift,
  root: Collection,
  identPath: ASTPath<Identifier>,
  visitedDeclarators: Set<VariableDeclarator>
): ResolvedCallbacksArg {
  const identName = identPath.node.name;

  for (
    let prev: ASTPath = identPath, current: ASTPath | null = identPath.parent;
    current;
    prev = current, current = current.parent
  ) {
    const node = current.node;

    if (
      j.CatchClause.check(node) &&
      node.param &&
      paramBindings(j, [node.param]).has(identName)
    ) {
      return { kind: 'dynamic' };
    }

    if (
      j.ForStatement.check(node) &&
      node.init &&
      statementDeclaresName(j, node.init, identName)
    ) {
      return { kind: 'dynamic' };
    }

    if (
      (j.ForInStatement.check(node) || j.ForOfStatement.check(node)) &&
      paramBindings(j, [node.left]).has(identName)
    ) {
      return { kind: 'dynamic' };
    }

    if (j.SwitchStatement.check(node) && prev.node !== node.discriminant) {
      const switchResolved = findSwitchDeclaration(
        j,
        root,
        current,
        identName,
        identPath,
        visitedDeclarators
      );
      if (switchResolved) {
        return switchResolved;
      }
    }

    if (j.BlockStatement.check(node)) {
      const blockResolved = findBlockDeclaration(
        j,
        root,
        current,
        identName,
        identPath,
        visitedDeclarators
      );
      if (blockResolved) {
        return blockResolved;
      }
    }

    if (
      j.FunctionDeclaration.check(node) ||
      j.FunctionExpression.check(node) ||
      j.ArrowFunctionExpression.check(node) ||
      j.ClassMethod.check(node) ||
      j.ClassPrivateMethod.check(node) ||
      j.ObjectMethod.check(node)
    ) {
      if (paramBindings(j, node.params).has(identName)) {
        return { kind: 'dynamic' };
      }
      if (
        j.FunctionExpression.check(node) &&
        j.Identifier.check(node.id) &&
        node.id.name === identName
      ) {
        return { kind: 'dynamic' };
      }
      if (hasHoistedVarOutsideDirectBlock(j, node.body, identName)) {
        return { kind: 'dynamic' };
      }
    }

    if (j.Program.check(node)) {
      return findProgramDeclarationOrImport(
        j,
        root,
        current,
        identName,
        identPath,
        visitedDeclarators
      );
    }
  }

  return { kind: 'dynamic' };
}

function findSwitchDeclaration(
  j: JSCodeshift,
  root: Collection,
  switchPath: ASTPath,
  identName: string,
  identPath: ASTPath<Identifier>,
  visitedDeclarators: Set<VariableDeclarator>
): ResolvedCallbacksArg | null {
  const casesPath = switchPath.get('cases') as ASTPath;
  const cases = (switchPath.node as { readonly cases: readonly unknown[] })
    .cases;

  for (let caseIdx = 0; caseIdx < cases.length; caseIdx++) {
    const switchCase = cases[caseIdx] as { readonly consequent: unknown[] };
    const caseConsequentPath = casesPath.get(caseIdx, 'consequent') as ASTPath;
    for (let stmtIdx = 0; stmtIdx < switchCase.consequent.length; stmtIdx++) {
      const resolved = checkStatementBinding(
        j,
        root,
        caseConsequentPath.get(stmtIdx) as ASTPath,
        switchCase.consequent[stmtIdx],
        switchPath,
        identName,
        identPath,
        visitedDeclarators
      );
      if (resolved) {
        return resolved;
      }
    }
  }

  return null;
}

function findBlockDeclaration(
  j: JSCodeshift,
  root: Collection,
  blockPath: ASTPath,
  identName: string,
  identPath: ASTPath<Identifier>,
  visitedDeclarators: Set<VariableDeclarator>
): ResolvedCallbacksArg | null {
  const bodyPath = blockPath.get('body') as ASTPath;
  const statements = (blockPath.node as { readonly body: readonly unknown[] })
    .body;

  for (let i = 0; i < statements.length; i++) {
    const resolved = checkStatementBinding(
      j,
      root,
      bodyPath.get(i) as ASTPath,
      statements[i],
      blockPath,
      identName,
      identPath,
      visitedDeclarators
    );
    if (resolved) {
      return resolved;
    }
  }

  return null;
}

function findProgramDeclarationOrImport(
  j: JSCodeshift,
  root: Collection,
  programPath: ASTPath,
  identName: string,
  identPath: ASTPath<Identifier>,
  visitedDeclarators: Set<VariableDeclarator>
): ResolvedCallbacksArg {
  const bodyPath = programPath.get('body') as ASTPath;
  const statements = (programPath.node as { readonly body: readonly unknown[] })
    .body;

  for (let i = 0; i < statements.length; i++) {
    const rawStatement = statements[i];
    const rawStmtPath = bodyPath.get(i) as ASTPath;
    const isExported =
      (j.ExportNamedDeclaration.check(rawStatement) ||
        j.ExportDefaultDeclaration.check(rawStatement)) &&
      rawStatement.declaration != null;
    const declarationNode = isExported
      ? (rawStatement as { readonly declaration: unknown }).declaration
      : rawStatement;
    const declarationPath = isExported
      ? (rawStmtPath.get('declaration') as ASTPath)
      : rawStmtPath;

    const resolved = checkStatementBinding(
      j,
      root,
      declarationPath,
      declarationNode,
      programPath,
      identName,
      identPath,
      visitedDeclarators
    );
    if (resolved) {
      return resolved;
    }
  }

  if (hasHoistedVarOutsideDirectBlock(j, programPath.node, identName)) {
    return { kind: 'dynamic' };
  }

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    if (!j.ImportDeclaration.check(stmt) || stmt.importKind === 'type') {
      continue;
    }
    const importSource = stmt.source.value;
    if (typeof importSource !== 'string') {
      continue;
    }

    for (const specifier of stmt.specifiers ?? []) {
      if (j.ImportNamespaceSpecifier.check(specifier)) {
        if (
          j.Identifier.check(specifier.local) &&
          specifier.local.name === identName
        ) {
          return { kind: 'namespace' };
        }
        continue;
      }

      if (j.ImportDefaultSpecifier.check(specifier)) {
        if (
          j.Identifier.check(specifier.local) &&
          specifier.local.name === identName
        ) {
          return { kind: 'externalImport', importSource };
        }
        continue;
      }

      if (
        j.ImportSpecifier.check(specifier) &&
        (specifier as { readonly importKind?: string | null }).importKind !==
          'type'
      ) {
        const local = j.Identifier.check(specifier.local)
          ? specifier.local.name
          : getImportedName(j, specifier);
        if (local === identName) {
          return { kind: 'externalImport', importSource };
        }
      }
    }
  }

  return { kind: 'dynamic' };
}

function checkStatementBinding(
  j: JSCodeshift,
  root: Collection,
  statementPath: ASTPath,
  statementNode: unknown,
  scopePath: ASTPath,
  identName: string,
  identPath: ASTPath<Identifier>,
  visitedDeclarators: Set<VariableDeclarator>
): ResolvedCallbacksArg | null {
  if (
    (j.FunctionDeclaration.check(statementNode) ||
      j.ClassDeclaration.check(statementNode) ||
      j.TSEnumDeclaration.check(statementNode)) &&
    j.Identifier.check(statementNode.id) &&
    statementNode.id.name === identName
  ) {
    return { kind: 'dynamic' };
  }

  if (!j.VariableDeclaration.check(statementNode)) {
    return null;
  }

  const declarationsPath = statementPath.get('declarations') as ASTPath;
  for (let idx = 0; idx < statementNode.declarations.length; idx++) {
    const declarator = statementNode.declarations[idx];
    if (!j.VariableDeclarator.check(declarator)) {
      continue;
    }
    if (!paramBindings(j, [declarator.id]).has(identName)) {
      continue;
    }

    const declaratorPath = declarationsPath.get(
      idx
    ) as ASTPath<VariableDeclarator>;
    if (isInside(identPath, declaratorPath)) {
      return { kind: 'dynamic' };
    }

    return resolveDeclaratorBinding(
      j,
      root,
      declaratorPath,
      statementPath as ASTPath<VariableDeclaration>,
      scopePath,
      identName,
      visitedDeclarators
    );
  }

  return null;
}

function resolveDeclaratorBinding(
  j: JSCodeshift,
  root: Collection,
  declaratorPath: ASTPath<VariableDeclarator>,
  declarationPath: ASTPath<VariableDeclaration>,
  scopePath: ASTPath,
  identName: string,
  visitedDeclarators: Set<VariableDeclarator>
): ResolvedCallbacksArg {
  const declarator = declaratorPath.node;
  if (!j.Identifier.check(declarator.id) || !declarator.init) {
    return { kind: 'dynamic' };
  }
  if (visitedDeclarators.has(declarator)) {
    return { kind: 'dynamic' };
  }
  if (
    declarationPath.node.kind !== 'const' &&
    isReassignedInScope(j, scopePath, identName, declaratorPath)
  ) {
    return { kind: 'dynamic' };
  }

  visitedDeclarators.add(declarator);
  const unwrappedInitPath = unwrapInitializerPath(
    j,
    declaratorPath.get('init') as ASTPath
  );
  if (!unwrappedInitPath) {
    return { kind: 'dynamic' };
  }

  if (j.ObjectExpression.check(unwrappedInitPath.node)) {
    return {
      kind: 'localObject',
      declaratorPath,
      declaratorNode: declarator,
      declarationPath,
      scopePath,
      objectPath: unwrappedInitPath as ASTPath<ObjectExpression>,
      objectNode: unwrappedInitPath.node,
      localName: identName,
    };
  }

  if (j.Identifier.check(unwrappedInitPath.node)) {
    return resolveCallbacksIdentifier(
      j,
      root,
      unwrappedInitPath as ASTPath<Identifier>,
      visitedDeclarators
    );
  }

  return { kind: 'dynamic' };
}

function unwrapInitializerPath(
  j: JSCodeshift,
  initPath: ASTPath
): ASTPath | null {
  const unwrapped = unwrapExpressionPath(j, initPath, { typeAssertions: true });
  const node = unwrapped.node;

  if (j.CallExpression.check(node)) {
    const callee = unwrapExpression(j, node.callee);
    const isUseMemo =
      (j.Identifier.check(callee) && callee.name === 'useMemo') ||
      (j.MemberExpression.check(callee) &&
        !callee.computed &&
        j.Identifier.check(callee.property) &&
        callee.property.name === 'useMemo');

    if (isUseMemo && node.arguments.length >= 1) {
      const callbackPath = unwrapExpressionPath(
        j,
        unwrapped.get('arguments', 0),
        { typeAssertions: true }
      );
      const cb = callbackPath.node;
      if (
        j.ArrowFunctionExpression.check(cb) ||
        j.FunctionExpression.check(cb)
      ) {
        if (!j.BlockStatement.check(cb.body)) {
          return unwrapExpressionPath(j, callbackPath.get('body') as ASTPath, {
            typeAssertions: true,
          });
        }
        if (
          cb.body.body.length === 1 &&
          j.ReturnStatement.check(cb.body.body[0]) &&
          cb.body.body[0].argument
        ) {
          return unwrapExpressionPath(
            j,
            callbackPath.get('body', 'body', 0, 'argument') as ASTPath,
            { typeAssertions: true }
          );
        }
      }
    }
  }

  return unwrapped;
}

function isReassignedInScope(
  j: JSCodeshift,
  scopePath: ASTPath,
  name: string,
  declaratorPath: ASTPath<VariableDeclarator>
): boolean {
  const declarator = declaratorPath.node;
  return j(scopePath)
    .find(j.Identifier, { name })
    .paths()
    .some((candidatePath) => {
      if (isInside(candidatePath, declaratorPath)) {
        return false;
      }
      if (!isWriteTargetPath(j, candidatePath)) {
        return false;
      }
      return !isShadowed(j, candidatePath, {
        scope: scopePath,
        name,
        declarator,
      });
    });
}

function isWriteTargetPath(j: JSCodeshift, exprPath: ASTPath): boolean {
  let currentPath: ASTPath = exprPath;
  let crossedPattern = false;

  while (currentPath.parent?.node) {
    const parentPath: ASTPath = currentPath.parent;
    const parent = parentPath.node;

    if (
      j.AssignmentExpression.check(parent) &&
      parent.left === currentPath.node
    ) {
      return true;
    }
    if (
      !crossedPattern &&
      j.UpdateExpression.check(parent) &&
      parent.argument === currentPath.node
    ) {
      return true;
    }
    if (
      (j.ForInStatement.check(parent) || j.ForOfStatement.check(parent)) &&
      parent.left === currentPath.node
    ) {
      return true;
    }

    if (
      j.ParenthesizedExpression.check(parent) ||
      j.TSNonNullExpression.check(parent)
    ) {
      currentPath = parentPath;
      continue;
    }
    if (
      (j.ObjectProperty.check(parent) || j.Property.check(parent)) &&
      parent.value === currentPath.node
    ) {
      crossedPattern = true;
      currentPath = parentPath;
      continue;
    }
    if (j.AssignmentPattern.check(parent) && parent.left === currentPath.node) {
      crossedPattern = true;
      currentPath = parentPath;
      continue;
    }
    if (j.RestElement.check(parent) && parent.argument === currentPath.node) {
      crossedPattern = true;
      currentPath = parentPath;
      continue;
    }
    if (j.ObjectPattern.check(parent) || j.ArrayPattern.check(parent)) {
      crossedPattern = true;
      currentPath = parentPath;
      continue;
    }

    return false;
  }

  return false;
}

function statementDeclaresName(
  j: JSCodeshift,
  statement: unknown,
  name: string
): boolean {
  if (!j.VariableDeclaration.check(statement)) {
    return false;
  }
  return statement.declarations.some(
    (declarator) =>
      j.VariableDeclarator.check(declarator) &&
      paramBindings(j, [declarator.id]).has(name)
  );
}

function hasHoistedVarOutsideDirectBlock(
  j: JSCodeshift,
  bodyNode: unknown,
  name: string
): boolean {
  if (!bodyNode || typeof bodyNode !== 'object') {
    return false;
  }

  const statements = j.BlockStatement.check(bodyNode)
    ? bodyNode.body
    : j.Program.check(bodyNode)
      ? bodyNode.body
      : null;

  if (!statements) {
    return containsNestedVar(j, bodyNode, name);
  }

  // Skip direct top-level VariableDeclarations in this block/program because
  // they were already resolved by findBlockDeclaration / findProgramDeclarationOrImport.
  return statements.some(
    (stmt) =>
      !j.VariableDeclaration.check(stmt) && containsNestedVar(j, stmt, name)
  );
}

function containsNestedVar(
  j: JSCodeshift,
  node: unknown,
  name: string
): boolean {
  if (!node || typeof node !== 'object') {
    return false;
  }
  if (
    j.FunctionDeclaration.check(node) ||
    j.FunctionExpression.check(node) ||
    j.ArrowFunctionExpression.check(node) ||
    j.ClassDeclaration.check(node) ||
    j.ClassExpression.check(node)
  ) {
    return false;
  }
  if (j.VariableDeclaration.check(node)) {
    return (
      node.kind === 'var' &&
      node.declarations.some(
        (declarator) =>
          j.VariableDeclarator.check(declarator) &&
          paramBindings(j, [declarator.id]).has(name)
      )
    );
  }
  if (Array.isArray(node)) {
    return node.some((item) => containsNestedVar(j, item, name));
  }
  for (const [key, value] of Object.entries(node)) {
    if (AST_METADATA_KEYS.has(key)) {
      continue;
    }
    if (containsNestedVar(j, value, name)) {
      return true;
    }
  }
  return false;
}

function unwrapExpressionPath(
  j: JSCodeshift,
  targetPath: ASTPath,
  options?: { readonly typeAssertions?: boolean }
): ASTPath {
  const unwrapTypeAssertions = options?.typeAssertions ?? false;
  let current = targetPath;
  while (
    j.ParenthesizedExpression.check(current.node) ||
    j.TSNonNullExpression.check(current.node) ||
    (unwrapTypeAssertions &&
      (j.TSAsExpression.check(current.node) ||
        j.TSSatisfiesExpression.check(current.node)))
  ) {
    current = current.get('expression') as ASTPath;
  }
  return current;
}

function addMissingCallbacksToObject(
  ctx: TransformContext,
  objectPath: ASTPath<ObjectExpression>,
  objectNode: ObjectExpression,
  introducedCallbacks: ReadonlySet<IntroducedCallbackMethod>,
  importIndex: CallbackImportIndex,
  factoryImportSources: ReadonlySet<string>,
  programPath: ASTPath
): void {
  const { j } = ctx;
  const style = resolveCallbackImportStyle(
    j,
    objectNode,
    objectPath,
    importIndex,
    factoryImportSources,
    programPath
  );

  for (const callbackName of introducedCallbacks) {
    if (hasStaticObjectKey(j, objectNode, callbackName)) {
      continue;
    }

    const localName = ensureCallbackImport(
      ctx,
      callbackName,
      objectPath,
      style,
      programPath
    );
    objectNode.properties.push(
      j.objectProperty.from({
        key: j.identifier(callbackName),
        value: j.identifier(localName),
        shorthand: localName === callbackName,
      })
    );
    ctx.markModified();
  }
}

function resolveCallbackImportStyle(
  j: JSCodeshift,
  objectNode: ObjectExpression,
  objectPath: ASTPath<ObjectExpression>,
  importIndex: CallbackImportIndex,
  factoryImportSources: ReadonlySet<string>,
  programPath: ASTPath
): CallbackImportStyle {
  for (const prop of objectNode.properties) {
    if (
      isSpreadLike(j, prop) ||
      (!j.ObjectProperty.check(prop) && !j.Property.check(prop))
    ) {
      continue;
    }
    const value = unwrapExpression(j, prop.value, { typeAssertions: true });
    if (!j.Identifier.check(value)) {
      continue;
    }
    if (
      isShadowed(j, objectPath, {
        scope: programPath,
        name: value.name,
        declarator: null,
      })
    ) {
      continue;
    }

    const parsed = importIndex.callbackImportByLocalName.get(value.name);
    if (!parsed) {
      continue;
    }
    return parsed.kind === 'barrel'
      ? { kind: 'barrel', source: parsed.rawSource }
      : {
          kind: 'subpath',
          packagePrefix: parsed.packagePrefix,
          extension: parsed.extension,
        };
  }

  const preferredPrefix = inferPackagePrefixFromSources(factoryImportSources);

  if (importIndex.valueSubpathImports.length > 0) {
    const matched =
      (preferredPrefix
        ? importIndex.valueSubpathImports.find(
            (entry) => entry.packagePrefix === preferredPrefix
          )
        : undefined) ?? importIndex.valueSubpathImports[0];
    return {
      kind: 'subpath',
      packagePrefix: matched.packagePrefix,
      extension: matched.extension,
    };
  }

  if (importIndex.valueBarrelImports.length > 0) {
    const matched =
      (preferredPrefix
        ? importIndex.valueBarrelImports.find(
            (entry) => entry.packagePrefix === preferredPrefix
          )
        : undefined) ?? importIndex.valueBarrelImports[0];
    return {
      kind: 'barrel',
      source: matched.rawSource,
    };
  }

  return {
    kind: 'subpath',
    packagePrefix:
      preferredPrefix ??
      importIndex.namespaceCallbackPackagePrefixes[0] ??
      '@openapi-qraft/react',
    extension: '',
  };
}

function inferPackagePrefixFromSources(
  sources: ReadonlySet<string>
): CallbackPackagePrefix | undefined {
  for (const source of sources) {
    if (
      source === '@openapi-qraft/react-client' ||
      source.startsWith('@openapi-qraft/react-client/')
    ) {
      return '@openapi-qraft/react-client';
    }
  }
  for (const source of sources) {
    if (
      source === '@openapi-qraft/react' ||
      source.startsWith('@openapi-qraft/react/')
    ) {
      return '@openapi-qraft/react';
    }
  }
  return undefined;
}

function ensureCallbackImport(
  ctx: TransformContext,
  callbackName: IntroducedCallbackMethod,
  at: ASTPath,
  style: CallbackImportStyle,
  programPath: ASTPath
): string {
  const { j, root } = ctx;

  // Reuse an existing live callback import for `callbackName` if unshadowed at `at`.
  for (const importPath of root.find(j.ImportDeclaration).paths()) {
    if (importPath.node.importKind === 'type') {
      continue;
    }
    const sourceValue = importPath.node.source.value;
    if (typeof sourceValue !== 'string') {
      continue;
    }
    if (!parseCallbackImportSource(sourceValue)) {
      continue;
    }

    for (const specifier of importPath.node.specifiers ?? []) {
      if (
        !j.ImportSpecifier.check(specifier) ||
        (specifier as { readonly importKind?: string | null }).importKind ===
          'type'
      ) {
        continue;
      }
      if (getImportedName(j, specifier) !== callbackName) {
        continue;
      }
      const localName = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : callbackName;
      if (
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

  const targetSource =
    style.kind === 'barrel'
      ? style.source
      : `${style.packagePrefix}/callbacks/${callbackName}${style.extension}`;

  const localName = ensureNamedImport(
    { j, root },
    {
      source: targetSource,
      name: callbackName,
      at,
    }
  );
  ctx.markModified();
  return localName;
}

function hasStaticObjectKey(
  j: JSCodeshift,
  objectNode: ObjectExpression,
  keyName: string
): boolean {
  return objectNode.properties.some(
    (prop) => !isSpreadLike(j, prop) && staticKeyName(j, prop) === keyName
  );
}

function enqueuePendingTodo(
  j: JSCodeshift,
  pendingTodos: Map<string, PendingTodoBucket>,
  targetPath: ASTPath,
  kind: 'externalImport' | 'dynamic',
  subject: string,
  callbacks: ReadonlySet<IntroducedCallbackMethod>
): void {
  const anchorNode = resolveTodoAnchorNode(j, targetPath);
  let bucket: PendingTodoBucket | undefined;
  for (const existing of pendingTodos.values()) {
    if (
      resolveTodoAnchorNode(j, existing.targetPath) === anchorNode &&
      existing.kind === kind &&
      existing.subject === subject
    ) {
      bucket = existing;
      break;
    }
  }

  if (!bucket) {
    bucket = {
      targetPath,
      kind,
      subject,
      callbacks: new Set(),
    };
    pendingTodos.set(`${pendingTodos.size}:${kind}:${subject}`, bucket);
  }

  for (const callbackName of callbacks) {
    bucket.callbacks.add(callbackName);
  }
}

function emitPendingTodos(
  ctx: TransformContext,
  pendingTodos: ReadonlyMap<string, PendingTodoBucket>
): void {
  const { j } = ctx;
  for (const bucket of pendingTodos.values()) {
    if (bucket.callbacks.size === 0) {
      continue;
    }
    const sortedNames = Array.from(bucket.callbacks).sort().join(', ');
    const message =
      bucket.kind === 'externalImport'
        ? `ensure callbacks imported from '${bucket.subject}' includes: ${sortedNames}`
        : `ensure callbacks passed to ${bucket.subject} includes: ${sortedNames}`;

    if (addTodo(j, bucket.targetPath, message)) {
      ctx.markModified();
    }
  }
}

function resolveTodoAnchorNode(j: JSCodeshift, path: ASTPath): ASTNode {
  let statement: ASTPath | null = path;
  while (
    statement &&
    !j.Statement.check(statement.node) &&
    !j.ExportNamedDeclaration.check(statement.node) &&
    !j.ExportDefaultDeclaration.check(statement.node)
  ) {
    statement = statement.parent;
  }
  if (
    statement?.parent &&
    (j.ExportNamedDeclaration.check(statement.parent.node) ||
      j.ExportDefaultDeclaration.check(statement.parent.node))
  ) {
    statement = statement.parent;
  }
  return (statement ?? path).node;
}

function isLocalCallbacksSafeToPrune(
  j: JSCodeshift,
  group: LocalObjectGroup,
  allowedFactoryCallNodes: ReadonlySet<CallExpression | OptionalCallExpression>
): boolean {
  const declarationParent = group.declarationPath.parent?.node;
  if (
    j.ExportNamedDeclaration.check(declarationParent) ||
    j.ExportDefaultDeclaration.check(declarationParent)
  ) {
    return false;
  }

  const references = j(group.scopePath)
    .find(j.Identifier, { name: group.localName })
    .paths()
    .filter((identPath) => {
      if (isInside(identPath, group.declaratorPath)) {
        return false;
      }
      if (!isValueReference(j, identPath)) {
        return false;
      }
      return !isShadowed(j, identPath, {
        scope: group.scopePath,
        name: group.localName,
        declarator: group.declaratorNode,
      });
    });

  for (const refPath of references) {
    const enclosingCall = findFactoryCallForCallbacksArg(j, refPath);
    if (!enclosingCall || !allowedFactoryCallNodes.has(enclosingCall)) {
      return false;
    }
  }

  return true;
}

function findFactoryCallForCallbacksArg(
  j: JSCodeshift,
  identPath: ASTPath<Identifier>
): CallExpression | OptionalCallExpression | null {
  let current: ASTPath = identPath;
  while (
    current.parent &&
    (j.ParenthesizedExpression.check(current.parent.node) ||
      j.TSNonNullExpression.check(current.parent.node) ||
      j.TSAsExpression.check(current.parent.node) ||
      j.TSSatisfiesExpression.check(current.parent.node))
  ) {
    current = current.parent;
  }

  const parentNode = current.parent?.node;
  if (
    !parentNode ||
    (!j.CallExpression.check(parentNode) &&
      !j.OptionalCallExpression.check(parentNode))
  ) {
    return null;
  }

  const args = parentNode.arguments;
  if (
    args.length < 2 ||
    j.SpreadElement.check(args[0]) ||
    args[1] !== current.node
  ) {
    return null;
  }

  return parentNode;
}

function auditClientUsageForOrigin(
  j: JSCodeshift,
  ctx: TransformContext,
  origin: BuiltinFactoryOrigin,
  liveCallPathByNode: ReadonlyMap<
    CallExpression | OptionalCallExpression,
    ASTPath<CallExpression | OptionalCallExpression>
  >,
  cloneToOriginNode: ReadonlyMap<
    CallExpression | OptionalCallExpression,
    CallExpression | OptionalCallExpression
  >
): ClientUsageAudit {
  const remainingLegacyMethods = new Set<QraftOperationMethod>();
  const originBindings = ctx.analysis.bindings.filter(
    (binding) => binding.builtinFactory?.callNode === origin.callNode
  );
  const factoryBindings = originBindings.filter(
    (binding) => binding.source === 'factory'
  );
  const trackedAliasDeclarators = new Set<VariableDeclarator>(
    originBindings
      .filter((binding) => binding.source === 'alias' && binding.declarator)
      .map((binding) => binding.declarator as VariableDeclarator)
  );

  for (const binding of originBindings) {
    if (!binding.declarator) {
      return { escaped: true, remainingLegacyMethods };
    }

    const declaratorPath = j(binding.scope)
      .find(j.VariableDeclarator)
      .paths()
      .find((candidate) => candidate.node === binding.declarator);

    if (!declaratorPath) {
      // Removed by cleanupUnusedContextClients; no live binding remains.
      continue;
    }

    const declParent = declaratorPath.parent?.parent?.node;
    if (
      j.ExportNamedDeclaration.check(declParent) ||
      j.ExportDefaultDeclaration.check(declParent)
    ) {
      return { escaped: true, remainingLegacyMethods };
    }

    if (binding.source === 'factory') {
      const rhsSegments = countDeclaratorRhsMemberSegments(
        j,
        declaratorPath.node
      );
      const patternDepth = Math.max(0, 2 - rhsSegments);
      if (
        !isFullyTrackedAliasPattern(j, declaratorPath.node.id, patternDepth)
      ) {
        return { escaped: true, remainingLegacyMethods };
      }
    }

    const refs = j(binding.scope)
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

    for (const refPath of refs) {
      const usage = classifyClientExpressionUsage(
        j,
        refPath,
        binding.maxRemainingSegments,
        trackedAliasDeclarators
      );
      if (usage.kind === 'escaped') {
        return { escaped: true, remainingLegacyMethods };
      }
      if (usage.kind === 'legacyCall') {
        remainingLegacyMethods.add(usage.methodName);
      }
    }
  }

  if (factoryBindings.length === 0) {
    const inlinePaths: ASTPath<CallExpression | OptionalCallExpression>[] = [];
    const liveOriginPath = liveCallPathByNode.get(origin.callNode);
    if (liveOriginPath) {
      inlinePaths.push(liveOriginPath);
    }
    for (const [cloneNode, mappedOrigin] of cloneToOriginNode) {
      if (mappedOrigin !== origin.callNode) {
        continue;
      }
      const liveClonePath = liveCallPathByNode.get(cloneNode);
      if (
        liveClonePath &&
        !j.VariableDeclarator.check(liveClonePath.parent?.node)
      ) {
        inlinePaths.push(liveClonePath);
      }
    }

    for (const inlinePath of inlinePaths) {
      const usage = classifyClientExpressionUsage(
        j,
        inlinePath,
        2,
        trackedAliasDeclarators
      );
      if (usage.kind === 'escaped') {
        return { escaped: true, remainingLegacyMethods };
      }
      if (usage.kind === 'legacyCall') {
        remainingLegacyMethods.add(usage.methodName);
      }
    }
  }

  return { escaped: false, remainingLegacyMethods };
}

function countDeclaratorRhsMemberSegments(
  j: JSCodeshift,
  declarator: VariableDeclarator
): number {
  if (!declarator.init) {
    return 0;
  }
  let current: ASTNode = unwrapExpression(j, declarator.init);
  if (j.CallExpression.check(current)) {
    const callee = unwrapExpression(j, current.callee);
    const isUseMemo =
      (j.Identifier.check(callee) && callee.name === 'useMemo') ||
      (j.MemberExpression.check(callee) &&
        !callee.computed &&
        j.Identifier.check(callee.property) &&
        callee.property.name === 'useMemo');
    if (isUseMemo && current.arguments.length >= 1) {
      const cb = unwrapExpression(j, current.arguments[0]);
      if (
        j.ArrowFunctionExpression.check(cb) ||
        j.FunctionExpression.check(cb)
      ) {
        if (!j.BlockStatement.check(cb.body)) {
          current = unwrapExpression(j, cb.body);
        } else if (
          cb.body.body.length === 1 &&
          j.ReturnStatement.check(cb.body.body[0]) &&
          cb.body.body[0].argument
        ) {
          current = unwrapExpression(j, cb.body.body[0].argument);
        }
      }
    }
  }

  let segments = 0;
  while (
    j.MemberExpression.check(current) ||
    j.OptionalMemberExpression.check(current)
  ) {
    segments++;
    current = unwrapExpression(j, current.object);
  }
  return segments;
}

function classifyClientExpressionUsage(
  j: JSCodeshift,
  startPath: ASTPath,
  maxRemainingSegments: 0 | 1 | 2,
  trackedAliasDeclarators: ReadonlySet<VariableDeclarator>
):
  | { readonly kind: 'ok' }
  | { readonly kind: 'legacyCall'; readonly methodName: QraftOperationMethod }
  | { readonly kind: 'escaped' } {
  let currentPath: ASTPath = startPath;
  const segments: string[] = [];

  while (currentPath.parent) {
    const parentNode = currentPath.parent.node;
    if (
      j.ParenthesizedExpression.check(parentNode) ||
      j.TSNonNullExpression.check(parentNode)
    ) {
      currentPath = currentPath.parent;
      continue;
    }

    if (
      (j.MemberExpression.check(parentNode) ||
        j.OptionalMemberExpression.check(parentNode)) &&
      parentNode.object === currentPath.node
    ) {
      const key = staticKeyName(j, {
        key: parentNode.property,
        computed: parentNode.computed,
      });
      if (!key) {
        return { kind: 'escaped' };
      }
      segments.push(key);
      currentPath = currentPath.parent;
      continue;
    }

    break;
  }

  const parentNode = currentPath.parent?.node;
  if (
    parentNode &&
    (j.CallExpression.check(parentNode) ||
      j.OptionalCallExpression.check(parentNode)) &&
    parentNode.callee === currentPath.node &&
    segments.length >= 1 &&
    segments.length - 1 <= maxRemainingSegments
  ) {
    const methodName = segments[segments.length - 1];
    const category = getQraftMethodCategory(methodName);
    if (category === 'modern') {
      return { kind: 'ok' };
    }
    if (category !== null) {
      return {
        kind: 'legacyCall',
        methodName: methodName as QraftOperationMethod,
      };
    }
    return { kind: 'escaped' };
  }

  if (
    segments.length >= 1 &&
    segments[segments.length - 1] === 'schema' &&
    segments.length - 1 <= maxRemainingSegments &&
    !isWriteTargetPath(j, currentPath)
  ) {
    return { kind: 'ok' };
  }

  if (segments.length <= maxRemainingSegments) {
    const aliasDeclarator = findEnclosingTrackedAliasDeclarator(
      j,
      currentPath,
      trackedAliasDeclarators
    );
    if (
      aliasDeclarator &&
      isFullyTrackedAliasPattern(
        j,
        aliasDeclarator.id,
        maxRemainingSegments - segments.length
      )
    ) {
      return { kind: 'ok' };
    }
  }

  return { kind: 'escaped' };
}

function findEnclosingTrackedAliasDeclarator(
  j: JSCodeshift,
  exprPath: ASTPath,
  trackedAliasDeclarators: ReadonlySet<VariableDeclarator>
): VariableDeclarator | null {
  const climbWrappers = (start: ASTPath): ASTPath => {
    let cur = start;
    while (
      cur.parent &&
      (j.ParenthesizedExpression.check(cur.parent.node) ||
        j.TSNonNullExpression.check(cur.parent.node))
    ) {
      cur = cur.parent;
    }
    return cur;
  };

  const directParent = exprPath.parent?.node;
  if (
    j.VariableDeclarator.check(directParent) &&
    directParent.init === exprPath.node &&
    trackedAliasDeclarators.has(directParent)
  ) {
    return directParent;
  }

  // Check `useMemo(() => expr, deps)` / `useMemo(() => { return expr; }, deps)`
  let fnPath: ASTPath | null = null;
  if (
    j.ArrowFunctionExpression.check(directParent) &&
    directParent.body === exprPath.node
  ) {
    fnPath = exprPath.parent;
  } else if (
    j.ReturnStatement.check(directParent) &&
    directParent.argument === exprPath.node &&
    j.BlockStatement.check(exprPath.parent?.parent?.node) &&
    exprPath.parent.parent.node.body.length === 1
  ) {
    const candidateFn = exprPath.parent.parent.parent;
    if (
      candidateFn &&
      (j.ArrowFunctionExpression.check(candidateFn.node) ||
        j.FunctionExpression.check(candidateFn.node))
    ) {
      fnPath = candidateFn;
    }
  }

  if (!fnPath) {
    return null;
  }

  const wrappedFn = climbWrappers(fnPath);
  const memoCall = wrappedFn.parent?.node;
  if (
    !j.CallExpression.check(memoCall) ||
    memoCall.arguments[0] !== wrappedFn.node
  ) {
    return null;
  }

  const callee = unwrapExpression(j, memoCall.callee);
  const isUseMemo =
    (j.Identifier.check(callee) && callee.name === 'useMemo') ||
    (j.MemberExpression.check(callee) &&
      !callee.computed &&
      j.Identifier.check(callee.property) &&
      callee.property.name === 'useMemo');
  if (!isUseMemo) {
    return null;
  }

  const wrappedMemo = climbWrappers(wrappedFn.parent);
  const decl = wrappedMemo.parent?.node;
  if (
    j.VariableDeclarator.check(decl) &&
    decl.init === wrappedMemo.node &&
    trackedAliasDeclarators.has(decl)
  ) {
    return decl;
  }

  return null;
}

function isFullyTrackedAliasPattern(
  j: JSCodeshift,
  pattern: ASTNode,
  remainingDepth: number
): boolean {
  if (j.Identifier.check(pattern)) {
    return true;
  }
  if (j.AssignmentPattern.check(pattern)) {
    return isFullyTrackedAliasPattern(
      j,
      pattern.left as ASTNode,
      remainingDepth
    );
  }
  if (j.ObjectPattern.check(pattern)) {
    if (remainingDepth <= 0) {
      return false;
    }
    for (const property of pattern.properties) {
      if (!j.ObjectProperty.check(property) && !j.Property.check(property)) {
        return false;
      }
      if (staticKeyName(j, property) === null) {
        return false;
      }
      if (
        !isFullyTrackedAliasPattern(
          j,
          property.value as ASTNode,
          remainingDepth - 1
        )
      ) {
        return false;
      }
    }
    return true;
  }
  return false;
}

function computeRemovableMethods(
  migratedOldMethods: ReadonlySet<QraftOperationMethod>,
  unmigratedMethods: ReadonlySet<QraftOperationMethod>,
  introducedCallbacks: ReadonlySet<IntroducedCallbackMethod>
): Set<string> {
  const removable = new Set<string>();
  for (const methodName of migratedOldMethods) {
    if (
      !unmigratedMethods.has(methodName) &&
      !introducedCallbacks.has(methodName as IntroducedCallbackMethod)
    ) {
      removable.add(methodName);
    }
  }
  return removable;
}

function pruneObjectCallbacks(
  j: JSCodeshift,
  objectNode: ObjectExpression,
  objectPath: ASTPath<ObjectExpression>,
  removableMethods: ReadonlySet<string>,
  importIndex: CallbackImportIndex,
  programPath: ASTPath,
  removedCallbackLocalNames: Set<string>
): boolean {
  let removedAny = false;
  const nextProperties: ObjectExpression['properties'] = [];

  for (const prop of objectNode.properties) {
    if (isSpreadLike(j, prop)) {
      nextProperties.push(prop);
      continue;
    }

    const keyName = staticKeyName(j, prop);
    if (!keyName || !removableMethods.has(keyName)) {
      nextProperties.push(prop);
      continue;
    }

    if (j.ObjectProperty.check(prop) || j.Property.check(prop)) {
      const value = unwrapExpression(
        j,
        (prop as ObjectProperty | Property).value,
        { typeAssertions: true }
      );
      if (
        j.Identifier.check(value) &&
        importIndex.callbackImportByLocalName.has(value.name) &&
        !isShadowed(j, objectPath, {
          scope: programPath,
          name: value.name,
          declarator: null,
        })
      ) {
        removedCallbackLocalNames.add(value.name);
      }
    }

    removedAny = true;
  }

  if (removedAny) {
    objectNode.properties = nextProperties;
  }

  return removedAny;
}

function collectDetachedRemovedCallbackLocals(
  j: JSCodeshift,
  callNode: CallExpression | OptionalCallExpression,
  callPath: ASTPath<CallExpression | OptionalCallExpression>,
  removableMethods: ReadonlySet<string>,
  importIndex: CallbackImportIndex,
  programPath: ASTPath,
  removedCallbackLocalNames: Set<string>
): void {
  const args = callNode.arguments;
  if (
    args.length < 2 ||
    j.SpreadElement.check(args[0]) ||
    j.SpreadElement.check(args[1])
  ) {
    return;
  }

  const arg1 = unwrapExpression(j, args[1], { typeAssertions: true });
  if (!j.ObjectExpression.check(arg1)) {
    return;
  }

  for (const prop of arg1.properties) {
    if (
      isSpreadLike(j, prop) ||
      (!j.ObjectProperty.check(prop) && !j.Property.check(prop))
    ) {
      continue;
    }
    const keyName = staticKeyName(j, prop);
    if (!keyName || !removableMethods.has(keyName)) {
      continue;
    }
    const value = unwrapExpression(j, prop.value, { typeAssertions: true });
    if (
      j.Identifier.check(value) &&
      importIndex.callbackImportByLocalName.has(value.name) &&
      !isShadowed(j, callPath, {
        scope: programPath,
        name: value.name,
        declarator: null,
      })
    ) {
      removedCallbackLocalNames.add(value.name);
    }
  }
}

function cleanupUnusedCallbackImports(
  ctx: TransformContext,
  programPath: ASTPath,
  removedCallbackLocalNames: ReadonlySet<string>
): void {
  if (removedCallbackLocalNames.size === 0) {
    return;
  }

  const { j, root } = ctx;
  const programNode = programPath.node as { body: ASTNode[] };

  for (const localName of removedCallbackLocalNames) {
    if (hasRemainingIdentifierReference(j, root, programPath, localName)) {
      continue;
    }

    for (const importPath of root.find(j.ImportDeclaration).paths()) {
      if (importPath.node.importKind === 'type') {
        continue;
      }
      const sourceValue = importPath.node.source.value;
      if (
        typeof sourceValue !== 'string' ||
        !parseCallbackImportSource(sourceValue)
      ) {
        continue;
      }

      const specifiers = importPath.node.specifiers ?? [];
      const nextSpecifiers = specifiers.filter((specifier) => {
        if (
          !j.ImportSpecifier.check(specifier) ||
          (specifier as { readonly importKind?: string | null }).importKind ===
            'type'
        ) {
          return true;
        }
        const local = j.Identifier.check(specifier.local)
          ? specifier.local.name
          : getImportedName(j, specifier);
        return local !== localName;
      });

      if (nextSpecifiers.length === specifiers.length) {
        continue;
      }

      if (nextSpecifiers.length === 0) {
        preserveLeadingCommentsOnRemoval(importPath.node, programNode.body);
        j(importPath).remove();
      } else {
        importPath.node.specifiers = nextSpecifiers;
      }
      ctx.markModified();
    }
  }
}

function hasRemainingIdentifierReference(
  j: JSCodeshift,
  root: Collection,
  programPath: ASTPath,
  localName: string
): boolean {
  const hasValueIdentRef = root
    .find(j.Identifier, { name: localName })
    .paths()
    .some((identPath) => {
      if (!isValueReference(j, identPath)) {
        return false;
      }
      return !isShadowed(j, identPath, {
        scope: programPath,
        name: localName,
        declarator: null,
      });
    });

  if (hasValueIdentRef) {
    return true;
  }

  return root
    .find(j.JSXIdentifier, { name: localName })
    .paths()
    .some((jsxPath) => {
      const parent = jsxPath.parent?.node;
      if (!parent) {
        return false;
      }
      const isTagRoot =
        (j.JSXOpeningElement.check(parent) && parent.name === jsxPath.node) ||
        (j.JSXClosingElement.check(parent) && parent.name === jsxPath.node) ||
        (j.JSXMemberExpression.check(parent) && parent.object === jsxPath.node);
      if (!isTagRoot) {
        return false;
      }
      return !isShadowed(j, jsxPath, {
        scope: programPath,
        name: localName,
        declarator: null,
      });
    });
}

function preserveLeadingCommentsOnRemoval(
  removedNode: ImportDeclaration,
  body: ASTNode[]
): void {
  const comments = removedNode.comments;
  if (!comments || comments.length === 0) {
    return;
  }
  const leadingComments = comments.filter((comment) => !comment.trailing);
  if (leadingComments.length === 0) {
    return;
  }
  if (body[0] !== removedNode || body.length < 2) {
    return;
  }
  const nextNode = body[1] as { comments?: typeof comments };
  nextNode.comments = [...leadingComments, ...(nextNode.comments ?? [])];
}
