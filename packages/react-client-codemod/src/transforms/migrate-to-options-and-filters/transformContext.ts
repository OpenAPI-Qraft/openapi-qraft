import type {
  ASTNode,
  ASTPath,
  BlockStatement,
  CallExpression,
  Collection,
  JSCodeshift,
  OptionalCallExpression,
  VariableDeclaration,
  VariableDeclarator,
} from 'jscodeshift';
import type {
  BuiltinFactoryOrigin,
  ClientAnalysis,
  DetectedClientCall,
  QraftOperationMethod,
} from '../../ast/clientDetector.js';
import type { FunctionNode } from '../../ast/codemod.js';
import type { ResolvedCodemodConfig } from '../../config/types.js';
import type { ShimName } from '../../shims/shimTemplate.js';
import path from 'node:path';
import {
  ensureNamedImport,
  findHookScope,
  isInside,
} from '../../ast/codemod.js';
import { resolveShimImportSpecifier } from '../../shims/writeShimFile.js';

/** Modern Qraft callback method names introduced when migrating legacy calls. */
export type IntroducedCallbackMethod =
  | 'queryOptions'
  | 'infiniteQueryOptions'
  | 'mutationOptions'
  | 'queryFilter'
  | 'infiniteQueryFilter'
  | 'mutationFilter'
  | 'getQueryKey'
  | 'getInfiniteQueryKey';

/** Per-factory summary of detected calls, migration outcomes, and introduced callbacks. */
export interface BuiltinFactoryMigrationSummary {
  readonly origin: BuiltinFactoryOrigin;
  readonly calls: readonly DetectedClientCall[];
  readonly migratedCalls: readonly DetectedClientCall[];
  readonly unmigratedCalls: readonly DetectedClientCall[];
  readonly introducedCallbacks: ReadonlySet<IntroducedCallbackMethod>;
}

/** Per-context declarations tracked within a single React component/hook scope. */
export interface ScopeContextHandle {
  readonly optionsVarName: string;
  readonly optionsDeclaration: VariableDeclaration;
  readonly optionsDeclaratorPath: ASTPath | null;
  clientVarName?: string;
  clientFactoryCallNode?: CallExpression;
}

/** Precomputed Context-client usage metadata within a React component/hook scope. */
export interface ScopeContextUsage {
  requiresApiClient: boolean;
  earliestStatement: BlockStatement['body'][number] | null;
  earliestDeclarator: VariableDeclarator | null;
  earliestStmtIndex: number;
  readonly callPaths: ASTPath[];
}

/** Tracked `useQueryClient()` binding injected in a React hook scope. */
export interface QueryClientHookScopeEntry {
  readonly varName: string;
  readonly declaration: VariableDeclaration;
}

/** Shared mutable transformation state for a single file pass. */
export interface TransformContext {
  readonly j: JSCodeshift;
  readonly root: Collection;
  readonly filePath: string;
  readonly config: ResolvedCodemodConfig;
  readonly analysis: ClientAnalysis;
  readonly usedShims: Set<ShimName>;
  readonly migratedCalls: ReadonlyMap<
    DetectedClientCall,
    ReadonlySet<IntroducedCallbackMethod>
  >;
  readonly clonedBuiltinFactoryCalls: ReadonlyMap<
    CallExpression | OptionalCallExpression,
    readonly (CallExpression | OptionalCallExpression)[]
  >;
  readonly reusedContextFactoryCalls: ReadonlyMap<
    DetectedClientCall,
    CallExpression
  >;
  readonly contextScopes: WeakMap<ASTNode, Map<string, ScopeContextHandle>>;
  readonly contextScopeUsages: WeakMap<ASTNode, Map<string, ScopeContextUsage>>;
  readonly queryClientHookScopes: WeakMap<ASTNode, QueryClientHookScopeEntry>;
  readonly reservedQueryClientNames: WeakMap<ASTNode, Set<string>>;
  readonly injectedQueryClientDeclarations: WeakSet<VariableDeclaration>;
  readonly injectedQueryClientImports: Set<string>;
  markModified(): void;
  isModified(): boolean;
  recordMigratedCall(
    call: DetectedClientCall,
    introducedCallbacks?: readonly IntroducedCallbackMethod[]
  ): void;
  recordClonedBuiltinFactoryCall(
    origin: BuiltinFactoryOrigin,
    clonedCallNode: CallExpression | OptionalCallExpression
  ): void;
  recordReusedContextFactoryCall(
    call: DetectedClientCall,
    targetCallNode: CallExpression
  ): void;
  ensureShimImport(shimName: ShimName, at?: ASTPath | null): string;
}

const OPTIONS_REQUIRING_METHODS: ReadonlySet<QraftOperationMethod> = new Set([
  'useQuery',
  'useSuspenseQuery',
  'useInfiniteQuery',
  'useSuspenseInfiniteQuery',
  'useMutation',
  'useQueries',
  'useSuspenseQueries',
  'query',
  'fetchQuery',
  'prefetchQuery',
  'ensureQueryData',
  'infiniteQuery',
  'fetchInfiniteQuery',
  'prefetchInfiniteQuery',
  'ensureInfiniteQueryData',
]);

/**
 * Creates a shared per-file {@link TransformContext} for coordinating imports,
 * Context-hooks client declarations, `QueryClient` injection, and shim tracking.
 *
 * @returns Initialized {@link TransformContext} instance.
 */
export function createTransformContext(params: {
  readonly j: JSCodeshift;
  readonly root: Collection;
  readonly filePath: string;
  readonly config: ResolvedCodemodConfig;
  readonly analysis: ClientAnalysis;
}): TransformContext {
  let modified = false;
  let cachedShimSpecifier: string | undefined;
  const usedShims = new Set<ShimName>();
  const migratedCalls = new Map<
    DetectedClientCall,
    Set<IntroducedCallbackMethod>
  >();
  const clonedBuiltinFactoryCalls = new Map<
    CallExpression | OptionalCallExpression,
    Array<CallExpression | OptionalCallExpression>
  >();
  const reusedContextFactoryCalls = new Map<
    DetectedClientCall,
    CallExpression
  >();

  return {
    j: params.j,
    root: params.root,
    filePath: params.filePath,
    config: params.config,
    analysis: params.analysis,
    usedShims,
    migratedCalls,
    clonedBuiltinFactoryCalls,
    reusedContextFactoryCalls,
    contextScopes: new WeakMap(),
    contextScopeUsages: new WeakMap(),
    queryClientHookScopes: new WeakMap(),
    reservedQueryClientNames: new WeakMap(),
    injectedQueryClientDeclarations: new WeakSet(),
    injectedQueryClientImports: new Set(),
    markModified() {
      modified = true;
    },
    isModified() {
      return modified;
    },
    recordMigratedCall(
      call: DetectedClientCall,
      introducedCallbacks: readonly IntroducedCallbackMethod[] = []
    ) {
      let recorded = migratedCalls.get(call);
      if (!recorded) {
        recorded = new Set();
        migratedCalls.set(call, recorded);
      }
      for (const callbackName of introducedCallbacks) {
        recorded.add(callbackName);
      }
    },
    recordClonedBuiltinFactoryCall(
      origin: BuiltinFactoryOrigin,
      clonedCallNode: CallExpression | OptionalCallExpression
    ) {
      let cloned = clonedBuiltinFactoryCalls.get(origin.callNode);
      if (!cloned) {
        cloned = [];
        clonedBuiltinFactoryCalls.set(origin.callNode, cloned);
      }
      if (!cloned.includes(clonedCallNode)) {
        cloned.push(clonedCallNode);
      }
    },
    recordReusedContextFactoryCall(
      call: DetectedClientCall,
      targetCallNode: CallExpression
    ) {
      reusedContextFactoryCalls.set(call, targetCallNode);
    },
    ensureShimImport(shimName: ShimName, at: ASTPath | null = null): string {
      usedShims.add(shimName);
      cachedShimSpecifier ??= resolveShimImportSpecifier({
        sourceFilePath: params.filePath
          ? path.resolve(params.filePath)
          : params.config.cwd,
        shim: params.config.shim,
        cwd: params.config.cwd,
      });
      return ensureNamedImport(
        { j: params.j, root: params.root },
        {
          source: cachedShimSpecifier,
          name: shimName,
          at,
        }
      );
    },
  };
}

/**
 * Aggregates all detected calls associated with each built-in `qraftAPIClient` or
 * `qraftReactAPIClient` call site into migrated vs unmigrated sets and the exact
 * modern callback methods introduced by migrated calls.
 *
 * @returns Source-ordered per-factory {@link BuiltinFactoryMigrationSummary} entries.
 */
export function collectBuiltinFactoryMigrationSummaries(
  ctx: TransformContext
): readonly BuiltinFactoryMigrationSummary[] {
  interface MutableSummary {
    readonly origin: BuiltinFactoryOrigin;
    readonly calls: DetectedClientCall[];
    readonly migratedCalls: DetectedClientCall[];
    readonly unmigratedCalls: DetectedClientCall[];
    readonly introducedCallbacks: Set<IntroducedCallbackMethod>;
  }

  const byNode = new Map<
    CallExpression | OptionalCallExpression,
    MutableSummary
  >();

  const getOrCreateSummary = (origin: BuiltinFactoryOrigin): MutableSummary => {
    const existing = byNode.get(origin.callNode);
    if (existing) {
      return existing;
    }
    const created: MutableSummary = {
      origin,
      calls: [],
      migratedCalls: [],
      unmigratedCalls: [],
      introducedCallbacks: new Set(),
    };
    byNode.set(origin.callNode, created);
    return created;
  };

  for (const origin of ctx.analysis.builtinFactoryCalls) {
    getOrCreateSummary(origin);
  }

  for (const call of ctx.analysis.calls) {
    if (!call.builtinFactory) {
      continue;
    }
    const bucket = getOrCreateSummary(call.builtinFactory);
    bucket.calls.push(call);

    const introduced = ctx.migratedCalls.get(call);
    if (introduced !== undefined) {
      bucket.migratedCalls.push(call);
      for (const callbackName of introduced) {
        bucket.introducedCallbacks.add(callbackName);
      }
    } else {
      bucket.unmigratedCalls.push(call);
    }
  }

  return Array.from(byNode.values());
}

/**
 * Checks whether migrating `methodName` requires a `*Options` method on the
 * Qraft client (unavailable on Context-hooks `createAPIClient()` clients).
 *
 * @returns `true` if `methodName` migrates to `*Options` or `*queryOptions`.
 */
export function isOptionsRequiringMethod(
  methodName: QraftOperationMethod
): boolean {
  return OPTIONS_REQUIRING_METHODS.has(methodName);
}

/**
 * Orders detected client calls so any call nested inside another call is
 * processed before its enclosing call, while preserving source order for siblings.
 *
 * @returns Topologically ordered array of {@link DetectedClientCall} items.
 * @remarks
 * Processing innermost calls first prevents replacing an outer call's AST node
 * from detaching nested call paths inside its arguments.
 */
export function orderCallsInnermostFirst(
  calls: readonly DetectedClientCall[]
): DetectedClientCall[] {
  const remaining = [...calls];
  const ordered: DetectedClientCall[] = [];
  const emitted = new Set<DetectedClientCall>();

  while (ordered.length < calls.length) {
    let pickedIndex = -1;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      if (!candidate || emitted.has(candidate)) continue;

      const hasNestedUnemittedChild = remaining.some(
        (other) =>
          other !== candidate &&
          !emitted.has(other) &&
          isInside(other.callPath, candidate.callPath)
      );
      if (!hasNestedUnemittedChild) {
        pickedIndex = i;
        break;
      }
    }

    if (pickedIndex === -1) {
      for (const fallback of remaining) {
        if (!emitted.has(fallback)) {
          emitted.add(fallback);
          ordered.push(fallback);
        }
      }
      break;
    }

    const picked = remaining[pickedIndex];
    if (picked) {
      emitted.add(picked);
      ordered.push(picked);
    }
  }

  return ordered;
}

/**
 * Finds the enclosing React component or custom hook scope suitable for
 * injecting top-level hooks, falling back to the nearest non-async enclosing
 * function for hook calls (such as anonymous components or `renderHook` callbacks).
 *
 * @returns The target {@link FunctionNode} path, or `null` if none applies.
 */
export function resolveCallHookScope(
  j: JSCodeshift,
  call: DetectedClientCall
): ASTPath<FunctionNode> | null {
  const detected = findHookScope(j, call.callPath);
  if (detected || call.category !== 'hook') {
    return detected;
  }

  for (let current = call.callPath.parent; current; current = current.parent) {
    if (
      j.FunctionDeclaration.check(current.node) ||
      j.FunctionExpression.check(current.node) ||
      j.ArrowFunctionExpression.check(current.node)
    ) {
      const fn = current as ASTPath<FunctionNode>;
      if (!fn.node.async) {
        return fn;
      }
    }
  }

  return null;
}
