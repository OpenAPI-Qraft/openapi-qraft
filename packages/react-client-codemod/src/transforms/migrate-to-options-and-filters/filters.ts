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
import { addTodo, staticKeyName, unwrapExpression } from '../../ast/codemod.js';
import {
  buildOperationMethodCall,
  buildQueryClientMethodCall,
  classifyQueryKeyExpression,
  getCallOptionalAndTypeParams,
  isUndefinedExpression,
  replaceCallNode,
} from '../../ast/expressions.js';
import {
  emitNativeHookCall,
  rejectSpreadArgument,
  resolveImperativeQueryClientOrReport,
  resolveOperationOrReport,
} from './callTarget.js';
import { isSpreadLike } from './optionsObject.js';
import { resolveCallHookScope } from './transformContext.js';

const QUERY_FILTER_METHODS: ReadonlySet<QraftOperationMethod> = new Set([
  'invalidateQueries',
  'cancelQueries',
  'removeQueries',
  'resetQueries',
  'refetchQueries',
  'isFetching',
]);

type StaticInfiniteState = 'absent' | 'true' | 'false' | 'dynamic';

interface InspectedFilterObject {
  readonly hasDynamicShape: boolean;
  readonly infiniteState: StaticInfiniteState;
  readonly queryKeyValue: ExpressionKind | 'dynamic' | undefined;
  readonly restProperties: ObjectExpression['properties'];
}

interface BuiltQueryFilterResult {
  readonly expression: ExpressionKind;
  readonly introducedCallback: 'queryFilter' | 'infiniteQueryFilter' | null;
}

/**
 * Migrates Qraft filter methods (`invalidateQueries`, `cancelQueries`,
 * `removeQueries`, `resetQueries`, `refetchQueries`, `isFetching`, `isMutating`)
 * and the `useIsFetching` hook onto native TanStack Query with `queryFilter`,
 * `infiniteQueryFilter`, `mutationFilter`, `[op.schema]`, or `qraftShimQueryFilter`.
 *
 * @returns `true` if the call was transformed, `false` if left untouched (with optional TODO).
 */
export function transformFilterCall(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  const { methodName } = call;
  const isUseIsFetching = methodName === 'useIsFetching';
  const isIsMutating = methodName === 'isMutating';
  const isQueryFilterMethod = QUERY_FILTER_METHODS.has(methodName);

  if (!isUseIsFetching && !isIsMutating && !isQueryFilterMethod) {
    return false;
  }

  if (rejectSpreadArgument(ctx, call)) {
    return false;
  }

  const { j } = ctx;
  const args = call.callPath.node.arguments;
  const arg0 = args[0];
  const callMeta = getCallOptionalAndTypeParams(j, call.callPath);

  if (isUseIsFetching) {
    return transformUseIsFetchingCall(ctx, call, callMeta);
  }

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

  const restArgs = args.slice(1);

  if (isIsMutating) {
    const filterArgs =
      arg0 && !isUndefinedExpression(j, arg0) ? [arg0 as ExpressionKind] : [];
    const mutFilterCall = buildOperationMethodCall(
      j,
      operationNode,
      'mutationFilter',
      filterArgs,
      {
        calleeOptional: callMeta.calleeOptional,
        callOptional: callMeta.callOptional,
        typeParameters: callMeta.typeParameters,
      }
    );
    const replacement = buildQueryClientMethodCall(
      j,
      queryClientExpr,
      'isMutating',
      [mutFilterCall, ...restArgs]
    );
    replaceCallNode(j, call.callPath, replacement);
    ctx.markModified();
    ctx.recordMigratedCall(call, ['mutationFilter']);
    return true;
  }

  const { expression: filterExpr, introducedCallback } =
    buildQueryFilterExpression(
      ctx,
      call,
      operationNode,
      arg0 as ExpressionKind | undefined,
      callMeta
    );
  const replacement = buildQueryClientMethodCall(
    j,
    queryClientExpr,
    methodName,
    [filterExpr, ...restArgs]
  );
  replaceCallNode(j, call.callPath, replacement);
  ctx.markModified();
  ctx.recordMigratedCall(call, introducedCallback ? [introducedCallback] : []);
  return true;
}

function transformUseIsFetchingCall(
  ctx: TransformContext,
  call: DetectedClientCall,
  callMeta: CallOptionalAndTypeParams
): boolean {
  const { j } = ctx;
  const hookScope = resolveCallHookScope(j, call);
  const operationNode = resolveOperationOrReport(ctx, call, hookScope);
  if (!operationNode) {
    return false;
  }

  const arg0 = call.callPath.node.arguments[0] as ExpressionKind | undefined;
  let introducedCallback: 'queryFilter' | 'infiniteQueryFilter' | null = null;
  const transformed = emitNativeHookCall(ctx, call, hookScope, {
    nativeHook: 'useIsFetching',
    buildFirstArg: () => {
      const result = buildQueryFilterExpression(
        ctx,
        call,
        operationNode,
        arg0,
        callMeta
      );
      introducedCallback = result.introducedCallback;
      return result.expression;
    },
  });
  if (transformed) {
    ctx.recordMigratedCall(
      call,
      introducedCallback ? [introducedCallback] : []
    );
  }
  return transformed;
}

function buildQueryFilterExpression(
  ctx: TransformContext,
  call: DetectedClientCall,
  operationNode: ExpressionKind,
  arg0: ExpressionKind | undefined,
  callMeta: CallOptionalAndTypeParams
): BuiltQueryFilterResult {
  const { j, config } = ctx;
  const factoryCallOptions = {
    calleeOptional: callMeta.calleeOptional,
    callOptional: callMeta.callOptional,
  };

  // Case 1: 0 arguments or `undefined` -> follow `unscopedFilterMode`
  if (!arg0 || isUndefinedExpression(j, arg0)) {
    const mode = config.unscopedFilterMode;
    if (mode === 'schema-todo') {
      addTodo(
        j,
        call.callPath,
        `${call.methodName}() matched both regular and infinite queries via [op.schema]; replace with queryFilter() or infiniteQueryFilter() if only one query type is needed`
      );
      return {
        expression: buildSchemaQueryKeyFilter(
          j,
          operationNode,
          callMeta.calleeOptional
        ),
        introducedCallback: null,
      };
    }
    if (mode === 'queryFilter-todo') {
      addTodo(
        j,
        call.callPath,
        `${call.methodName}() was migrated to queryFilter() which only matches regular queries (not infinite); use infiniteQueryFilter() or { queryKey: [op.schema] } if infinite queries should also match`
      );
      return {
        expression: buildOperationMethodCall(
          j,
          operationNode,
          'queryFilter',
          [],
          factoryCallOptions
        ),
        introducedCallback: 'queryFilter',
      };
    }
    if (mode === 'queryFilter') {
      return {
        expression: buildOperationMethodCall(
          j,
          operationNode,
          'queryFilter',
          [],
          factoryCallOptions
        ),
        introducedCallback: 'queryFilter',
      };
    }
    return {
      expression: buildSchemaQueryKeyFilter(
        j,
        operationNode,
        callMeta.calleeOptional
      ),
      introducedCallback: null,
    };
  }

  // Case 2: Static object literal without spreads or computed keys
  const unwrapped = unwrapExpression(j, arg0, { nonNull: false });
  if (j.ObjectExpression.check(unwrapped)) {
    const inspected = inspectFilterObjectLiteral(j, unwrapped);
    if (
      !inspected.hasDynamicShape &&
      inspected.infiniteState !== 'dynamic' &&
      inspected.queryKeyValue !== 'dynamic'
    ) {
      if (
        inspected.queryKeyValue &&
        !isUndefinedExpression(j, inspected.queryKeyValue)
      ) {
        const keyKind = classifyQueryKeyExpression(j, inspected.queryKeyValue);
        if (keyKind === 'regular') {
          return {
            expression: buildOperationMethodCall(
              j,
              operationNode,
              'queryFilter',
              [j.objectExpression(inspected.restProperties)],
              factoryCallOptions
            ),
            introducedCallback: 'queryFilter',
          };
        }
        if (keyKind === 'infinite') {
          return {
            expression: buildOperationMethodCall(
              j,
              operationNode,
              'infiniteQueryFilter',
              [j.objectExpression(inspected.restProperties)],
              factoryCallOptions
            ),
            introducedCallback: 'infiniteQueryFilter',
          };
        }
        if (inspected.infiniteState === 'true') {
          return {
            expression: buildOperationMethodCall(
              j,
              operationNode,
              'infiniteQueryFilter',
              [j.objectExpression(inspected.restProperties)],
              factoryCallOptions
            ),
            introducedCallback: 'infiniteQueryFilter',
          };
        }
        if (inspected.infiniteState === 'false') {
          return {
            expression: buildOperationMethodCall(
              j,
              operationNode,
              'queryFilter',
              [j.objectExpression(inspected.restProperties)],
              factoryCallOptions
            ),
            introducedCallback: 'queryFilter',
          };
        }
      } else {
        const factoryMethod =
          inspected.infiniteState === 'true'
            ? 'infiniteQueryFilter'
            : 'queryFilter';
        const filterArgs =
          inspected.restProperties.length > 0
            ? [j.objectExpression(inspected.restProperties)]
            : [];
        return {
          expression: buildOperationMethodCall(
            j,
            operationNode,
            factoryMethod,
            filterArgs,
            factoryCallOptions
          ),
          introducedCallback: factoryMethod,
        };
      }
    }
  }

  // Case 3: Variable, spread object, dynamic `infinite`, or arbitrary `queryKey`
  const shimFn = ctx.ensureShimImport('qraftShimQueryFilter', call.callPath);
  return {
    expression: j.callExpression(j.identifier(shimFn), [
      buildOperationSchemaAccess(j, operationNode, callMeta.calleeOptional),
      arg0,
    ]),
    introducedCallback: null,
  };
}

function buildSchemaQueryKeyFilter(
  j: JSCodeshift,
  operationNode: ExpressionKind,
  calleeOptional: boolean
): ExpressionKind {
  return j.objectExpression([
    j.objectProperty(
      j.identifier('queryKey'),
      j.arrayExpression([
        buildOperationSchemaAccess(j, operationNode, calleeOptional),
      ])
    ),
  ]);
}

function buildOperationSchemaAccess(
  j: JSCodeshift,
  operationNode: ExpressionKind,
  calleeOptional: boolean
): ExpressionKind {
  const useOptional =
    j.OptionalMemberExpression.check(operationNode) || calleeOptional;
  return useOptional
    ? j.optionalMemberExpression(
        operationNode,
        j.identifier('schema'),
        false,
        calleeOptional
      )
    : j.memberExpression(operationNode, j.identifier('schema'));
}

function inspectFilterObjectLiteral(
  j: JSCodeshift,
  objectExpr: ObjectExpression
): InspectedFilterObject {
  let lastInfiniteIndex = -1;
  let lastQueryKeyIndex = -1;
  let infiniteState: StaticInfiniteState = 'absent';
  let queryKeyValue: ExpressionKind | 'dynamic' | undefined;

  for (let i = 0; i < objectExpr.properties.length; i++) {
    const prop = objectExpr.properties[i];
    if (isSpreadLike(j, prop)) {
      return {
        hasDynamicShape: true,
        infiniteState: 'dynamic',
        queryKeyValue: 'dynamic',
        restProperties: [],
      };
    }

    const keyName = staticKeyName(j, prop);
    if (!keyName) {
      return {
        hasDynamicShape: true,
        infiniteState: 'dynamic',
        queryKeyValue: 'dynamic',
        restProperties: [],
      };
    }

    if (keyName === 'infinite') {
      lastInfiniteIndex = i;
      infiniteState = classifyStaticInfiniteProperty(j, prop);
    } else if (keyName === 'queryKey') {
      lastQueryKeyIndex = i;
      queryKeyValue =
        j.ObjectProperty.check(prop) || j.Property.check(prop)
          ? ((prop as ObjectProperty | Property).value as ExpressionKind)
          : 'dynamic';
    }
  }

  const isQueryKeyUndefined =
    queryKeyValue !== undefined &&
    queryKeyValue !== 'dynamic' &&
    isUndefinedExpression(j, queryKeyValue);

  const restProperties: ObjectExpression['properties'] = [];
  for (let i = 0; i < objectExpr.properties.length; i++) {
    const prop = objectExpr.properties[i];
    if (isSpreadLike(j, prop)) {
      restProperties.push(prop);
      continue;
    }
    const keyName = staticKeyName(j, prop);
    if (keyName === 'infinite') {
      if (i !== lastInfiniteIndex) continue;
      continue;
    }
    if (keyName === 'queryKey') {
      if (i !== lastQueryKeyIndex || isQueryKeyUndefined) {
        continue;
      }
    }
    restProperties.push(prop);
  }

  return {
    hasDynamicShape: false,
    infiniteState,
    queryKeyValue,
    restProperties,
  };
}

function classifyStaticInfiniteProperty(
  j: JSCodeshift,
  prop: ObjectExpression['properties'][number]
): StaticInfiniteState {
  if (!j.ObjectProperty.check(prop) && !j.Property.check(prop)) {
    return 'dynamic';
  }
  const value = unwrapExpression(j, (prop as ObjectProperty | Property).value);
  if (j.BooleanLiteral.check(value)) {
    return value.value ? 'true' : 'false';
  }
  if (j.Literal.check(value) && typeof value.value === 'boolean') {
    return value.value ? 'true' : 'false';
  }
  if (isUndefinedExpression(j, value)) {
    return 'false';
  }
  return 'dynamic';
}
