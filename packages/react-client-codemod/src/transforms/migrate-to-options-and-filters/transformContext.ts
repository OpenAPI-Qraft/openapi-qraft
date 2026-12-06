import type {
  ASTNode,
  ASTPath,
  BlockStatement,
  Collection,
  JSCodeshift,
  VariableDeclaration,
  VariableDeclarator,
} from 'jscodeshift';
import type {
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

/** Per-context declarations tracked within a single React component/hook scope. */
export interface ScopeContextHandle {
  readonly optionsVarName: string;
  readonly optionsDeclaration: VariableDeclaration;
  readonly optionsDeclaratorPath: ASTPath | null;
  clientVarName?: string;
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
  readonly contextScopes: WeakMap<ASTNode, Map<string, ScopeContextHandle>>;
  readonly contextScopeUsages: WeakMap<ASTNode, Map<string, ScopeContextUsage>>;
  readonly queryClientHookScopes: WeakMap<ASTNode, QueryClientHookScopeEntry>;
  readonly reservedQueryClientNames: WeakMap<ASTNode, Set<string>>;
  readonly injectedQueryClientDeclarations: WeakSet<VariableDeclaration>;
  readonly injectedQueryClientImports: Set<string>;
  markModified(): void;
  isModified(): boolean;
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

  return {
    j: params.j,
    root: params.root,
    filePath: params.filePath,
    config: params.config,
    analysis: params.analysis,
    usedShims,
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
