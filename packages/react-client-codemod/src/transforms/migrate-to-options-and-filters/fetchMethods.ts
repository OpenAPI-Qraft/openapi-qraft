import type {
  JSCodeshift,
  ObjectExpression,
  ObjectProperty,
  Property,
} from 'jscodeshift';
import type {
  DetectedClientCall,
  QraftOperationMethod,
} from '../../ast/clientDetector.js';
import type { ExpressionKind } from '../../ast/codemod.js';
import type { CallOptionalAndTypeParams } from '../../ast/expressions.js';
import type { TransformContext } from './transformContext.js';
import { staticKeyName, unwrapExpression } from '../../ast/codemod.js';
import {
  buildOperationMethodCall,
  buildQueryClientMethodCall,
  cloneAstNode,
  getCallOptionalAndTypeParams,
  isSimpleReusableExpression,
  isUndefinedExpression,
  replaceCallNode,
} from '../../ast/expressions.js';
import {
  rejectSpreadArgument,
  resolveImperativeQueryClientOrReport,
  resolveOperationOrReport,
} from './callTarget.js';
import {
  buildBindOnceIIFE,
  buildQueryOptionsFactoryArgs,
  buildShimSplitFactoryCall,
  inspectObjectKeys,
  isSpreadLike,
  splitStaticQueryOptionsObject,
} from './optionsObject.js';
import { resolveCallHookScope } from './transformContext.js';

const REGULAR_FETCH_METHODS: ReadonlySet<QraftOperationMethod> = new Set([
  'query',
  'fetchQuery',
  'prefetchQuery',
  'ensureQueryData',
]);

const INFINITE_FETCH_METHODS: ReadonlySet<QraftOperationMethod> = new Set([
  'infiniteQuery',
  'fetchInfiniteQuery',
  'prefetchInfiniteQuery',
  'ensureInfiniteQueryData',
]);

/**
 * Migrates an imperative Qraft fetch call (`query`, `fetchQuery`, `prefetchQuery`,
 * `ensureQueryData`, `infiniteQuery`, `fetchInfiniteQuery`, `prefetchInfiniteQuery`,
 * `ensureInfiniteQueryData`) onto `queryClient.<method>(op.[infinite]QueryOptions(...))`.
 *
 * @returns `true` if the call was transformed, `false` if left untouched (with optional TODO).
 */
export function transformFetchCall(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  const isInfinite = INFINITE_FETCH_METHODS.has(call.methodName);
  if (!isInfinite && !REGULAR_FETCH_METHODS.has(call.methodName)) {
    return false;
  }

  if (rejectSpreadArgument(ctx, call)) {
    return false;
  }

  const { j } = ctx;
  const arg0 = call.callPath.node.arguments[0];
  const hookScope = resolveCallHookScope(j, call);
  const operationNode = resolveOperationOrReport(ctx, call, hookScope);
  if (!operationNode) {
    return false;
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
  const optionsArg = buildFetchOptionsArgument(
    ctx,
    call,
    operationNode,
    isInfinite,
    arg0 as ExpressionKind | undefined,
    callMeta
  );

  const replacement = buildQueryClientMethodCall(
    j,
    queryClientExpr,
    call.methodName,
    [optionsArg]
  );

  replaceCallNode(j, call.callPath, replacement);
  ctx.markModified();
  ctx.recordMigratedCall(call, [
    isInfinite ? 'infiniteQueryOptions' : 'queryOptions',
  ]);
  return true;
}

function buildFetchOptionsArgument(
  ctx: TransformContext,
  call: DetectedClientCall,
  operationNode: ExpressionKind,
  isInfinite: boolean,
  arg0: ExpressionKind | undefined,
  callMeta: CallOptionalAndTypeParams
): ExpressionKind {
  const { j } = ctx;
  const factoryMethod = isInfinite ? 'infiniteQueryOptions' : 'queryOptions';

  // Case 1: 0 arguments or `undefined`
  if (!arg0 || isUndefinedExpression(j, arg0)) {
    return buildOperationMethodCall(
      j,
      operationNode,
      factoryMethod,
      [],
      callMeta
    );
  }

  // Case 2: Static object literal without spreads or computed keys
  const split = splitStaticQueryOptionsObject(j, arg0);
  if (split) {
    if (!isInfinite) {
      const factoryArgs = buildQueryOptionsFactoryArgs(
        j,
        split.firstArg,
        split.restProperties
      );
      return buildOperationMethodCall(
        j,
        operationNode,
        'queryOptions',
        factoryArgs,
        callMeta
      );
    }

    const { pagesProp, restWithoutPages } = splitPagesProperty(
      j,
      split.restProperties
    );
    const factoryArgs = buildQueryOptionsFactoryArgs(
      j,
      split.firstArg,
      restWithoutPages
    );
    const infCall = buildOperationMethodCall(
      j,
      operationNode,
      'infiniteQueryOptions',
      factoryArgs,
      callMeta
    );

    if (pagesProp && !isUndefinedPropertyValue(j, pagesProp)) {
      return j.objectExpression([j.spreadElement(infCall), pagesProp]);
    }
    return infCall;
  }

  // Case 3: Variable, arbitrary expression, or object literal with spreads/computed keys
  if (!isInfinite) {
    return buildShimSplitFactoryCall(ctx, call, {
      operationNode,
      factoryMethod: 'queryOptions',
      shimName: 'qraftShimSplitQueryOptions',
      inputExpr: arg0,
      callMeta,
    });
  }

  return buildDynamicInfiniteFetchOptions(
    ctx,
    call,
    operationNode,
    arg0,
    callMeta
  );
}

function buildDynamicInfiniteFetchOptions(
  ctx: TransformContext,
  call: DetectedClientCall,
  operationNode: ExpressionKind,
  arg0: ExpressionKind,
  callMeta: CallOptionalAndTypeParams
): ExpressionKind {
  const { j } = ctx;
  const unwrapped = unwrapExpression(j, arg0, { nonNull: false });

  if (j.ObjectExpression.check(unwrapped)) {
    const inspection = inspectObjectKeys(j, unwrapped, ['pages']);
    const lastPagesIndex = inspection.lastIndexByKey.get('pages') ?? -1;

    // Explicit trailing `pages` in an object literal overrides earlier spreads,
    // so only `qraftShimSplitInfiniteQueryOptions` is needed.
    if (
      lastPagesIndex > inspection.lastSpreadIndex &&
      lastPagesIndex > inspection.lastComputedIndex
    ) {
      const pagesProp = unwrapped.properties[lastPagesIndex];
      const remainingProps = unwrapped.properties.filter(
        (prop) => isSpreadLike(j, prop) || staticKeyName(j, prop) !== 'pages'
      );
      const infCall = buildShimSplitFactoryCall(ctx, call, {
        operationNode,
        factoryMethod: 'infiniteQueryOptions',
        shimName: 'qraftShimSplitInfiniteQueryOptions',
        inputExpr: j.objectExpression(remainingProps),
        callMeta,
      });

      if (pagesProp && !isUndefinedPropertyValue(j, pagesProp)) {
        return j.objectExpression([j.spreadElement(infCall), pagesProp]);
      }
      return infCall;
    }

    // Plain object literal without `pages`, spreads, or computed keys (e.g. `{ queryKey, parameters }`):
    // `qraftShimSplitInfiniteQueryOptions` alone preserves `queryKey ?? parameters` without wrapping `pages`.
    if (
      inspection.spreadIndices.length === 0 &&
      lastPagesIndex === -1 &&
      inspection.lastComputedIndex === -1
    ) {
      return buildShimSplitFactoryCall(ctx, call, {
        operationNode,
        factoryMethod: 'infiniteQueryOptions',
        shimName: 'qraftShimSplitInfiniteQueryOptions',
        inputExpr: arg0,
        callMeta,
      });
    }

    // Single reusable spread without `pages` or computed keys (e.g. `{ ...base, staleTime: 5_000 }`):
    // pass the object literal directly to `qraftShimSplitInfiniteQueryOptions` so `const T`
    // literal inference is preserved, and read `pages` safely from the reusable spread source.
    if (
      inspection.spreadIndices.length === 1 &&
      lastPagesIndex === -1 &&
      inspection.lastComputedIndex === -1
    ) {
      const spreadProp = unwrapped.properties[inspection.spreadIndices[0]];
      const spreadArg = (spreadProp as { readonly argument: ExpressionKind })
        .argument;
      if (isSimpleReusableExpression(j, spreadArg)) {
        const splitShim = ctx.ensureShimImport(
          'qraftShimSplitInfiniteQueryOptions',
          call.callPath
        );
        const withPagesShim = ctx.ensureShimImport(
          'qraftShimWithInfinitePages',
          call.callPath
        );
        const infCall = buildShimSplitFactoryCall(ctx, call, {
          operationNode,
          factoryMethod: 'infiniteQueryOptions',
          shimName: 'qraftShimSplitInfiniteQueryOptions',
          shimFnName: splitShim,
          inputExpr: arg0,
          callMeta,
        });
        return j.callExpression(j.identifier(withPagesShim), [
          infCall,
          cloneAstNode(spreadArg),
        ]);
      }
    }
  }

  const splitShim = ctx.ensureShimImport(
    'qraftShimSplitInfiniteQueryOptions',
    call.callPath
  );
  const withPagesShim = ctx.ensureShimImport(
    'qraftShimWithInfinitePages',
    call.callPath
  );

  if (isSimpleReusableExpression(j, arg0)) {
    const infCall = buildShimSplitFactoryCall(ctx, call, {
      operationNode,
      factoryMethod: 'infiniteQueryOptions',
      shimName: 'qraftShimSplitInfiniteQueryOptions',
      shimFnName: splitShim,
      inputExpr: arg0,
      callMeta,
    });
    return j.callExpression(j.identifier(withPagesShim), [
      infCall,
      cloneAstNode(unwrapped),
    ]);
  }

  // Complex expression (e.g. `getOpts()` or `{ ...a, ...b }`): bind once in an IIFE
  // to avoid evaluating side effects or allocations twice.
  return buildBindOnceIIFE(j, arg0, {
    primaryParam: 'options',
    astNodesToAvoid: [operationNode],
    extraNamesToAvoid: [splitShim, withPagesShim],
    fallbackBase: 'fetchOptions',
    buildBody: (paramName) => {
      const infCall = buildShimSplitFactoryCall(ctx, call, {
        operationNode,
        factoryMethod: 'infiniteQueryOptions',
        shimName: 'qraftShimSplitInfiniteQueryOptions',
        shimFnName: splitShim,
        inputExpr: j.identifier(paramName),
        callMeta,
      });
      return j.callExpression(j.identifier(withPagesShim), [
        infCall,
        j.identifier(paramName),
      ]);
    },
  });
}

function splitPagesProperty(
  j: JSCodeshift,
  properties: ObjectExpression['properties']
): {
  readonly pagesProp: ObjectExpression['properties'][number] | undefined;
  readonly restWithoutPages: ObjectExpression['properties'];
} {
  let pagesProp: ObjectExpression['properties'][number] | undefined;
  const restWithoutPages: ObjectExpression['properties'] = [];

  for (const prop of properties) {
    if (!isSpreadLike(j, prop) && staticKeyName(j, prop) === 'pages') {
      pagesProp = prop;
    } else {
      restWithoutPages.push(prop);
    }
  }

  return { pagesProp, restWithoutPages };
}

function isUndefinedPropertyValue(
  j: JSCodeshift,
  prop: ObjectExpression['properties'][number]
): boolean {
  if (!j.ObjectProperty.check(prop) && !j.Property.check(prop)) {
    return false;
  }
  const typedProp = prop as ObjectProperty | Property;
  return isUndefinedExpression(j, typedProp.value);
}
