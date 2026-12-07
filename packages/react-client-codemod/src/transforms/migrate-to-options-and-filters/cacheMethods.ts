import type { JSCodeshift } from 'jscodeshift';
import type {
  DetectedClientCall,
  QraftOperationMethod,
} from '../../ast/clientDetector.js';
import type { ExpressionKind } from '../../ast/codemod.js';
import type { CallOptionalAndTypeParams } from '../../ast/expressions.js';
import type { TransformContext } from './transformContext.js';
import { addTodo, unwrapExpression } from '../../ast/codemod.js';
import {
  buildOperationMethodCall,
  buildQueryClientMethodCall,
  classifyQueryKeyExpression,
  getCallOptionalAndTypeParams,
  isUndefinedExpression,
  replaceCallNode,
} from '../../ast/expressions.js';
import {
  rejectSpreadArgument,
  resolveImperativeQueryClientOrReport,
  resolveOperationOrReport,
} from './callTarget.js';
import { resolveCallHookScope } from './transformContext.js';

interface CacheMethodSpec {
  readonly nativeMethod: 'getQueryData' | 'setQueryData' | 'getQueryState';
  readonly keyMethod: 'getQueryKey' | 'getInfiniteQueryKey';
  readonly shimName: 'qraftShimQueryParams' | 'qraftShimInfiniteQueryParams';
}

interface BuiltCacheKeyResult {
  readonly expression: ExpressionKind;
  readonly introducedCallback: 'getQueryKey' | 'getInfiniteQueryKey' | null;
}

const CACHE_METHOD_SPECS = new Map<QraftOperationMethod, CacheMethodSpec>([
  [
    'getQueryData',
    {
      nativeMethod: 'getQueryData',
      keyMethod: 'getQueryKey',
      shimName: 'qraftShimQueryParams',
    },
  ],
  [
    'setQueryData',
    {
      nativeMethod: 'setQueryData',
      keyMethod: 'getQueryKey',
      shimName: 'qraftShimQueryParams',
    },
  ],
  [
    'getQueryState',
    {
      nativeMethod: 'getQueryState',
      keyMethod: 'getQueryKey',
      shimName: 'qraftShimQueryParams',
    },
  ],
  [
    'getInfiniteQueryData',
    {
      nativeMethod: 'getQueryData',
      keyMethod: 'getInfiniteQueryKey',
      shimName: 'qraftShimInfiniteQueryParams',
    },
  ],
  [
    'setInfiniteQueryData',
    {
      nativeMethod: 'setQueryData',
      keyMethod: 'getInfiniteQueryKey',
      shimName: 'qraftShimInfiniteQueryParams',
    },
  ],
  [
    'getInfiniteQueryState',
    {
      nativeMethod: 'getQueryState',
      keyMethod: 'getInfiniteQueryKey',
      shimName: 'qraftShimInfiniteQueryParams',
    },
  ],
]);

/**
 * Migrates Qraft cache methods (`getQueryData`, `setQueryData`, `getQueryState`,
 * `getInfiniteQueryData`, `setInfiniteQueryData`, `getInfiniteQueryState`) onto
 * native `QueryClient` methods with `DataTag`-typed query keys.
 *
 * @returns `true` if the call was transformed, `false` if left untouched (with optional TODO).
 */
export function transformCacheCall(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  const spec = CACHE_METHOD_SPECS.get(call.methodName);
  if (!spec) {
    return false;
  }

  if (rejectSpreadArgument(ctx, call)) {
    return false;
  }

  const { j } = ctx;
  const args = call.callPath.node.arguments;
  const arg0 = args[0];
  const hookScope = resolveCallHookScope(j, call);
  const explicitKey = arg0 !== undefined && isExplicitQueryKey(j, arg0);

  let operationNode = call.operationNode;
  if (!explicitKey) {
    const resolvedOp = resolveOperationOrReport(ctx, call, hookScope);
    if (!resolvedOp) {
      return false;
    }
    operationNode = resolvedOp;
  }

  const queryClientExpr = resolveImperativeQueryClientOrReport(
    ctx,
    call,
    hookScope
  );
  if (!queryClientExpr) {
    return false;
  }

  const callMeta = getCallOptionalAndTypeParams(j, call.callPath);
  const { expression: keyArg, introducedCallback } = buildCacheKeyArgument(
    ctx,
    call,
    spec,
    operationNode,
    arg0 as ExpressionKind | undefined,
    explicitKey,
    callMeta
  );

  const restArgs = args.slice(1);
  const replacement = buildQueryClientMethodCall(
    j,
    queryClientExpr,
    spec.nativeMethod,
    [keyArg, ...restArgs]
  );

  replaceCallNode(j, call.callPath, replacement);
  ctx.markModified();
  ctx.recordMigratedCall(call, introducedCallback ? [introducedCallback] : []);
  return true;
}

/**
 * Adds a deduplicated `TODO` comment above intentionally unmigrated methods
 * (`getQueriesData`, `setQueriesData`, `getMutationCache`) when
 * `markUnmigratedTodo` is enabled.
 *
 * @returns `true` if a new comment was inserted, `false` if already present.
 */
export function annotateUnmigratedCall(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  const added = addTodo(
    ctx.j,
    call.callPath,
    `${call.methodName} was kept intentionally to preserve Qraft type inference`
  );
  if (added) {
    ctx.markModified();
  }
  return added;
}

function buildCacheKeyArgument(
  ctx: TransformContext,
  call: DetectedClientCall,
  spec: CacheMethodSpec,
  operationNode: ExpressionKind,
  arg0: ExpressionKind | undefined,
  explicitKey: boolean,
  callMeta: CallOptionalAndTypeParams
): BuiltCacheKeyResult {
  const { j } = ctx;
  const callOptions = {
    calleeOptional: callMeta.calleeOptional,
    callOptional: callMeta.callOptional,
  };

  // Rule 1: 0 arguments or `undefined`
  if (!arg0 || isUndefinedExpression(j, arg0)) {
    return {
      expression: buildOperationMethodCall(
        j,
        operationNode,
        spec.keyMethod,
        [],
        callOptions
      ),
      introducedCallback: spec.keyMethod,
    };
  }

  // Rule 3: Explicit query key passthrough (`[...]`, `op.get[Infinite]QueryKey(...)`, `*.queryKey`)
  if (explicitKey) {
    return {
      expression: arg0,
      introducedCallback: null,
    };
  }

  // Rule 2: Static or spread object literal (parameters object)
  const inspected = unwrapExpression(j, arg0, { typeAssertions: true });
  if (j.ObjectExpression.check(inspected)) {
    return {
      expression: buildOperationMethodCall(
        j,
        operationNode,
        spec.keyMethod,
        [arg0],
        callOptions
      ),
      introducedCallback: spec.keyMethod,
    };
  }

  // Rule 4: Variable or dynamic expression -> unwrap QueryKey tuples via shim
  const shimFn = ctx.ensureShimImport(spec.shimName, call.callPath);
  return {
    expression: buildOperationMethodCall(
      j,
      operationNode,
      spec.keyMethod,
      [j.callExpression(j.identifier(shimFn), [arg0])],
      callOptions
    ),
    introducedCallback: spec.keyMethod,
  };
}

function isExplicitQueryKey(j: JSCodeshift, arg0: unknown): boolean {
  const inspected = unwrapExpression(j, arg0, { typeAssertions: true });

  if (j.ArrayExpression.check(inspected)) {
    return true;
  }

  return classifyQueryKeyExpression(j, arg0) !== 'unknown';
}
