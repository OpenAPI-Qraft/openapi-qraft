import type { JSCodeshift, ObjectExpression } from 'jscodeshift';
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

type ObjectPropertyEntry = ObjectExpression['properties'][number];

type OuterFetchOptionKey = 'pages' | 'revalidateIfStale';

const OUTER_FETCH_OPTION_KEYS: Readonly<
  Partial<Record<QraftOperationMethod, readonly OuterFetchOptionKey[]>>
> = {
  ensureQueryData: ['revalidateIfStale'],
  infiniteQuery: ['pages'],
  fetchInfiniteQuery: ['pages'],
  prefetchInfiniteQuery: ['pages'],
  ensureInfiniteQueryData: ['pages', 'revalidateIfStale'],
};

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
  const outerKeys = OUTER_FETCH_OPTION_KEYS[call.methodName] ?? [];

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
    const { outerProps, innerProps } = splitOuterProperties(
      j,
      split.restProperties,
      outerKeys
    );
    const factoryArgs = buildQueryOptionsFactoryArgs(
      j,
      split.firstArg,
      innerProps
    );
    const factoryCall = buildOperationMethodCall(
      j,
      operationNode,
      factoryMethod,
      factoryArgs,
      callMeta
    );

    return wrapWithOuterProperties(j, factoryCall, outerProps);
  }

  // Case 3: Variable, arbitrary expression, or object literal with spreads/computed keys
  if (!isInfinite) {
    return buildDynamicRegularFetchOptions(
      ctx,
      call,
      operationNode,
      arg0,
      outerKeys,
      callMeta
    );
  }

  return buildDynamicInfiniteFetchOptions(
    ctx,
    call,
    operationNode,
    arg0,
    outerKeys,
    callMeta
  );
}

function buildDynamicRegularFetchOptions(
  ctx: TransformContext,
  call: DetectedClientCall,
  operationNode: ExpressionKind,
  arg0: ExpressionKind,
  outerKeys: readonly OuterFetchOptionKey[],
  callMeta: CallOptionalAndTypeParams
): ExpressionKind {
  const { j } = ctx;
  const unwrapped = unwrapExpression(j, arg0, { nonNull: false });

  if (outerKeys.length > 0 && j.ObjectExpression.check(unwrapped)) {
    const trailing = extractTrailingOuterProperties(j, unwrapped, outerKeys);
    if (trailing.hoistedKeys.size > 0) {
      const queryCall = buildShimSplitFactoryCall(ctx, call, {
        operationNode,
        factoryMethod: 'queryOptions',
        shimName: 'qraftShimSplitQueryOptions',
        inputExpr: trailing.remainingObjectExpr,
        callMeta,
      });
      return wrapWithOuterProperties(j, queryCall, trailing.outerProps);
    }
  }

  return buildShimSplitFactoryCall(ctx, call, {
    operationNode,
    factoryMethod: 'queryOptions',
    shimName: 'qraftShimSplitQueryOptions',
    inputExpr: arg0,
    callMeta,
  });
}

function buildDynamicInfiniteFetchOptions(
  ctx: TransformContext,
  call: DetectedClientCall,
  operationNode: ExpressionKind,
  arg0: ExpressionKind,
  outerKeys: readonly OuterFetchOptionKey[],
  callMeta: CallOptionalAndTypeParams
): ExpressionKind {
  const { j } = ctx;
  const unwrapped = unwrapExpression(j, arg0, { nonNull: false });
  let inputExpr: ExpressionKind = arg0;
  let outerProps: ObjectPropertyEntry[] = [];

  if (j.ObjectExpression.check(unwrapped)) {
    const trailing = extractTrailingOuterProperties(j, unwrapped, outerKeys);
    const { inspection, hoistedKeys } = trailing;
    const lastPagesIndex = inspection.lastIndexByKey.get('pages') ?? -1;

    if (hoistedKeys.size > 0) {
      inputExpr = trailing.remainingObjectExpr;
      outerProps = trailing.outerProps;
    }

    // Explicit trailing `pages` in an object literal overrides earlier spreads,
    // so only `qraftShimSplitInfiniteQueryOptions` is needed.
    if (hoistedKeys.has('pages')) {
      const infCall = buildShimSplitFactoryCall(ctx, call, {
        operationNode,
        factoryMethod: 'infiniteQueryOptions',
        shimName: 'qraftShimSplitInfiniteQueryOptions',
        inputExpr,
        callMeta,
      });
      return wrapWithOuterProperties(j, infCall, outerProps);
    }

    // Plain object literal without `pages`, spreads, or computed keys (e.g. `{ queryKey, parameters }`):
    // `qraftShimSplitInfiniteQueryOptions` alone preserves `queryKey ?? parameters` without wrapping `pages`.
    if (
      inspection.spreadIndices.length === 0 &&
      lastPagesIndex === -1 &&
      inspection.lastComputedIndex === -1
    ) {
      const infCall = buildShimSplitFactoryCall(ctx, call, {
        operationNode,
        factoryMethod: 'infiniteQueryOptions',
        shimName: 'qraftShimSplitInfiniteQueryOptions',
        inputExpr,
        callMeta,
      });
      return wrapWithOuterProperties(j, infCall, outerProps);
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
      if (
        (j.SpreadElement.check(spreadProp) ||
          j.SpreadProperty.check(spreadProp)) &&
        isSimpleReusableExpression(j, spreadProp.argument)
      ) {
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
          inputExpr,
          callMeta,
        });
        const withPagesCall = j.callExpression(j.identifier(withPagesShim), [
          infCall,
          cloneAstNode(spreadProp.argument),
        ]);
        return wrapWithOuterProperties(j, withPagesCall, outerProps);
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

  if (isSimpleReusableExpression(j, inputExpr)) {
    const infCall = buildShimSplitFactoryCall(ctx, call, {
      operationNode,
      factoryMethod: 'infiniteQueryOptions',
      shimName: 'qraftShimSplitInfiniteQueryOptions',
      shimFnName: splitShim,
      inputExpr,
      callMeta,
    });
    const withPagesCall = j.callExpression(j.identifier(withPagesShim), [
      infCall,
      cloneAstNode(unwrapExpression(j, inputExpr, { nonNull: false })),
    ]);
    return wrapWithOuterProperties(j, withPagesCall, outerProps);
  }

  // Complex expression (e.g. `getOpts()` or `{ ...a, ...b }`): bind once in an IIFE
  // to avoid evaluating side effects or allocations twice.
  const iifeCall = buildBindOnceIIFE(j, inputExpr, {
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
  return wrapWithOuterProperties(j, iifeCall, outerProps);
}

function splitOuterProperties(
  j: JSCodeshift,
  properties: ObjectExpression['properties'],
  outerKeys: readonly OuterFetchOptionKey[]
): {
  readonly outerProps: ObjectPropertyEntry[];
  readonly innerProps: ObjectExpression['properties'];
} {
  if (outerKeys.length === 0) {
    return { outerProps: [], innerProps: properties };
  }

  const outerKeySet = new Set<string>(outerKeys);
  const outerPropByKey = new Map<string, ObjectPropertyEntry>();
  const innerProps: ObjectExpression['properties'] = [];

  for (const prop of properties) {
    const keyName = !isSpreadLike(j, prop) ? staticKeyName(j, prop) : null;
    if (keyName !== null && outerKeySet.has(keyName)) {
      // Delete before setting so duplicate keys keep both the last value and last-seen order.
      outerPropByKey.delete(keyName);
      outerPropByKey.set(keyName, prop);
    } else {
      innerProps.push(prop);
    }
  }

  const outerProps = [...outerPropByKey.values()].filter(
    (prop) => !isUndefinedPropertyValue(j, prop)
  );
  return { outerProps, innerProps };
}

function extractTrailingOuterProperties(
  j: JSCodeshift,
  objectExpr: ObjectExpression,
  outerKeys: readonly OuterFetchOptionKey[]
): {
  readonly inspection: ReturnType<typeof inspectObjectKeys>;
  readonly hoistedKeys: ReadonlySet<string>;
  readonly outerProps: ObjectPropertyEntry[];
  readonly remainingObjectExpr: ObjectExpression;
} {
  const inspection = inspectObjectKeys(j, objectExpr, outerKeys);
  const trailingEntries: Array<{
    readonly key: OuterFetchOptionKey;
    readonly index: number;
  }> = [];

  for (const key of outerKeys) {
    const lastIndex = inspection.lastIndexByKey.get(key) ?? -1;
    if (
      lastIndex > inspection.lastSpreadIndex &&
      lastIndex > inspection.lastComputedIndex
    ) {
      trailingEntries.push({ key, index: lastIndex });
    }
  }

  if (trailingEntries.length === 0) {
    return {
      inspection,
      hoistedKeys: new Set<string>(),
      outerProps: [],
      remainingObjectExpr: objectExpr,
    };
  }

  trailingEntries.sort((a, b) => a.index - b.index);
  const hoistedKeys: ReadonlySet<string> = new Set(
    trailingEntries.map((entry) => entry.key)
  );
  const hasPrecedingDynamicKey =
    inspection.lastSpreadIndex !== -1 || inspection.lastComputedIndex !== -1;
  // `qraftShimSplitInfiniteQueryOptions` strips `pages` at runtime, so omitting trailing
  // `pages: undefined` is always safe. Neither split shim strips `revalidateIfStale`, so
  // keep trailing `revalidateIfStale: undefined` when a spread or computed key precedes it
  // to preserve the runtime override.
  const outerProps = trailingEntries.flatMap((entry) => {
    const prop = objectExpr.properties[entry.index];
    if (prop === undefined) {
      return [];
    }
    if (
      isUndefinedPropertyValue(j, prop) &&
      (entry.key === 'pages' || !hasPrecedingDynamicKey)
    ) {
      return [];
    }
    return [prop];
  });
  const remainingProps = objectExpr.properties.filter((prop) => {
    if (isSpreadLike(j, prop)) {
      return true;
    }
    const keyName = staticKeyName(j, prop);
    return keyName === null || !hoistedKeys.has(keyName);
  });

  return {
    inspection,
    hoistedKeys,
    outerProps,
    remainingObjectExpr: j.objectExpression(remainingProps),
  };
}

function wrapWithOuterProperties(
  j: JSCodeshift,
  optionsExpr: ExpressionKind,
  outerProps: readonly ObjectPropertyEntry[]
): ExpressionKind {
  if (outerProps.length === 0) {
    return optionsExpr;
  }
  return j.objectExpression([j.spreadElement(optionsExpr), ...outerProps]);
}

function isUndefinedPropertyValue(
  j: JSCodeshift,
  prop: ObjectPropertyEntry
): boolean {
  if (j.ObjectProperty.check(prop) || j.Property.check(prop)) {
    return isUndefinedExpression(j, prop.value);
  }
  return false;
}
