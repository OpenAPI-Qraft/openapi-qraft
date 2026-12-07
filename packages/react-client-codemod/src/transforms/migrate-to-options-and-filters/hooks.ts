import type {
  ArrowFunctionExpression,
  ASTNode,
  CallExpression,
  FunctionExpression,
  JSCodeshift,
  OptionalCallExpression,
  ReturnStatement,
} from 'jscodeshift';
import type {
  DetectedClientCall,
  QraftOperationMethod,
} from '../../ast/clientDetector.js';
import type { ExpressionKind } from '../../ast/codemod.js';
import type { StaticQueryOptionsSplit } from './optionsObject.js';
import type { TransformContext } from './transformContext.js';
import {
  addTodo,
  paramBindings,
  rootIdentifierName,
  unwrapExpression,
} from '../../ast/codemod.js';
import {
  AST_METADATA_KEYS,
  buildOperationMethodCall,
  cloneAstNode,
  getCallOptionalAndTypeParams,
  getMemberCallName,
  isUndefinedExpression,
  pickCollisionFreeParamName,
} from '../../ast/expressions.js';
import {
  emitNativeHookCall,
  rejectSpreadArgument,
  resolveOperationOrReport,
} from './callTarget.js';
import {
  buildQueryOptionsFactoryArgs,
  buildShimSplitFactoryCall,
  rewriteOptionProperty,
  splitStaticQueryOptionsObject,
} from './optionsObject.js';
import { resolveCallHookScope } from './transformContext.js';

interface DirectHookSpec {
  readonly nativeHook:
    | 'useQuery'
    | 'useSuspenseQuery'
    | 'useInfiniteQuery'
    | 'useSuspenseInfiniteQuery'
    | 'useMutation'
    | 'useIsMutating';
  readonly factoryMethod:
    | 'queryOptions'
    | 'infiniteQueryOptions'
    | 'mutationOptions'
    | 'mutationFilter';
}

const DIRECT_HOOK_SPECS = new Map<QraftOperationMethod, DirectHookSpec>([
  [
    'useQuery',
    {
      nativeHook: 'useQuery',
      factoryMethod: 'queryOptions',
    },
  ],
  [
    'useSuspenseQuery',
    {
      nativeHook: 'useSuspenseQuery',
      factoryMethod: 'queryOptions',
    },
  ],
  [
    'useInfiniteQuery',
    {
      nativeHook: 'useInfiniteQuery',
      factoryMethod: 'infiniteQueryOptions',
    },
  ],
  [
    'useSuspenseInfiniteQuery',
    {
      nativeHook: 'useSuspenseInfiniteQuery',
      factoryMethod: 'infiniteQueryOptions',
    },
  ],
  [
    'useMutation',
    {
      nativeHook: 'useMutation',
      factoryMethod: 'mutationOptions',
    },
  ],
  [
    'useIsMutating',
    {
      nativeHook: 'useIsMutating',
      factoryMethod: 'mutationFilter',
    },
  ],
]);

/**
 * Migrates a single Qraft React hook call (`useQuery`, `useSuspenseQuery`,
 * `useInfiniteQuery`, `useSuspenseInfiniteQuery`, `useMutation`, `useIsMutating`,
 * `useMutationState`, `useQueries`, or `useSuspenseQueries`) to native TanStack Query.
 *
 * @returns `true` if the call was transformed, `false` if left untouched (with optional TODO).
 */
export function transformHookCall(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  const directSpec = DIRECT_HOOK_SPECS.get(call.methodName);
  if (directSpec) {
    return transformDirectHookCall(ctx, call, directSpec);
  }
  if (call.methodName === 'useMutationState') {
    return transformUseMutationStateCall(ctx, call);
  }
  if (
    call.methodName === 'useQueries' ||
    call.methodName === 'useSuspenseQueries'
  ) {
    return transformUseQueriesCall(ctx, call, call.methodName);
  }
  return false;
}

function transformDirectHookCall(
  ctx: TransformContext,
  call: DetectedClientCall,
  spec: DirectHookSpec
): boolean {
  const { j } = ctx;
  const hookScope = resolveCallHookScope(j, call);
  const operationNode = resolveOperationOrReport(ctx, call, hookScope);
  if (!operationNode) {
    return false;
  }

  const transformed = emitNativeHookCall(ctx, call, hookScope, {
    nativeHook: spec.nativeHook,
    buildFirstArg: () => {
      const callMeta = getCallOptionalAndTypeParams(j, call.callPath);
      const factoryTypeParams = adaptTypeParametersForFactory(
        j,
        call,
        callMeta.typeParameters
      );

      return buildOperationMethodCall(
        j,
        operationNode,
        spec.factoryMethod,
        [...call.callPath.node.arguments],
        {
          calleeOptional: callMeta.calleeOptional,
          callOptional: callMeta.callOptional,
          typeParameters: factoryTypeParams,
        }
      );
    },
  });
  if (transformed) {
    ctx.recordMigratedCall(call, [spec.factoryMethod]);
  }
  return transformed;
}

function transformUseMutationStateCall(
  ctx: TransformContext,
  call: DetectedClientCall
): boolean {
  if (rejectSpreadArgument(ctx, call)) {
    return false;
  }

  const { j } = ctx;
  const hookScope = resolveCallHookScope(j, call);
  const operationNode = resolveOperationOrReport(ctx, call, hookScope);
  if (!operationNode) {
    return false;
  }

  const callMeta = getCallOptionalAndTypeParams(j, call.callPath);
  const { filterTypeParams, outerTypeParams } =
    splitMutationStateTypeParameters(j, callMeta.typeParameters);
  const args = call.callPath.node.arguments;
  const arg0 = args[0];

  const transformed = emitNativeHookCall(ctx, call, hookScope, {
    nativeHook: 'useMutationState',
    outerTypeParams,
    buildFirstArg: () => {
      const buildFilterCall = (
        filterArg?: ExpressionKind
      ): CallExpression | OptionalCallExpression =>
        buildOperationMethodCall(
          j,
          cloneOperationNodeForCall(ctx, call, operationNode),
          'mutationFilter',
          filterArg ? [filterArg] : [],
          {
            calleeOptional: callMeta.calleeOptional,
            callOptional: callMeta.callOptional,
            typeParameters: filterTypeParams,
          }
        );

      if (args.length === 0 || !arg0 || isUndefinedExpression(j, arg0)) {
        return j.objectExpression([
          j.objectProperty(j.identifier('filters'), buildFilterCall()),
        ]);
      }

      return rewriteOptionProperty(j, arg0 as ExpressionKind, {
        propertyName: 'filters',
        operationNode,
        whenAbsent: () => buildFilterCall(),
        transformStaticValue: (value) =>
          isUndefinedExpression(j, value)
            ? buildFilterCall()
            : buildFilterCall(value),
        transformFromSource: (sourceExpr) =>
          buildFilterCall(
            j.optionalMemberExpression(
              sourceExpr,
              j.identifier('filters'),
              false,
              true
            )
          ),
      });
    },
  });
  if (transformed) {
    ctx.recordMigratedCall(call, ['mutationFilter']);
  }
  return transformed;
}

function transformUseQueriesCall(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookName: 'useQueries' | 'useSuspenseQueries'
): boolean {
  if (
    rejectSpreadArgument(ctx, call, {
      requireFirstArg: true,
      message: `could not statically transform ${hookName} arguments`,
    })
  ) {
    return false;
  }

  const { j } = ctx;
  const hookScope = resolveCallHookScope(j, call);
  const operationNode = resolveOperationOrReport(ctx, call, hookScope);
  if (!operationNode) {
    return false;
  }

  const arg0 = call.callPath.node.arguments[0] as ExpressionKind;
  const callMeta = getCallOptionalAndTypeParams(j, call.callPath);
  let introducedQueryOptions = false;

  const transformed = emitNativeHookCall(ctx, call, hookScope, {
    nativeHook: hookName,
    buildFirstArg: () => {
      const buildSplitCall = (
        split: StaticQueryOptionsSplit
      ): ExpressionKind => {
        introducedQueryOptions = true;
        return buildOperationMethodCall(
          j,
          cloneOperationNodeForCall(ctx, call, operationNode),
          'queryOptions',
          buildQueryOptionsFactoryArgs(j, split.firstArg, split.restProperties),
          {
            calleeOptional: callMeta.calleeOptional,
            callOptional: callMeta.callOptional,
          }
        );
      };

      const buildShimmedCall = (
        itemExpr: ExpressionKind,
        shimFnName?: string
      ): ExpressionKind => {
        introducedQueryOptions = true;
        return buildShimSplitFactoryCall(ctx, call, {
          operationNode: cloneOperationNodeForCall(ctx, call, operationNode),
          factoryMethod: 'queryOptions',
          shimName: 'qraftShimSplitQueryOptions',
          shimFnName,
          inputExpr: itemExpr,
          callMeta,
          includeTypeParameters: false,
        });
      };

      const transformDynamicExpr = (expr: ExpressionKind): ExpressionKind => {
        const unwrappedExpr = unwrapExpression(j, expr, { nonNull: false });
        if (
          (j.CallExpression.check(unwrappedExpr) ||
            j.OptionalCallExpression.check(unwrappedExpr)) &&
          unwrappedExpr.arguments.length >= 1 &&
          getMemberCallName(j, unwrappedExpr) === 'map'
        ) {
          const callback = unwrapExpression(
            j,
            unwrappedExpr.arguments[0] as ExpressionKind,
            { nonNull: false }
          );
          if (
            (j.ArrowFunctionExpression.check(callback) ||
              j.FunctionExpression.check(callback)) &&
            !callbackShadowsOperationRoot(j, callback, operationNode)
          ) {
            if (tryTransformMapCallback(j, callback, buildSplitCall)) {
              return expr;
            }
          }
        }

        const shimFn = ctx.ensureShimImport(
          'qraftShimSplitQueryOptions',
          call.callPath
        );
        const paramName = pickCollisionFreeParamName(
          j,
          'item',
          [operationNode],
          [shimFn],
          'queryItem'
        );
        const paramId = j.identifier(paramName);
        const mappedCall = buildShimmedCall(paramId, shimFn);

        return j.callExpression(j.memberExpression(expr, j.identifier('map')), [
          j.arrowFunctionExpression([paramId], mappedCall),
        ]);
      };

      const transformQueriesProperty = (
        value: ExpressionKind
      ): ExpressionKind => {
        const unwrappedValue = unwrapExpression(j, value, { nonNull: false });
        if (j.ArrayExpression.check(unwrappedValue)) {
          const transformedElements = unwrappedValue.elements.map((element) => {
            if (element === null) return null;
            if (j.SpreadElement.check(element)) {
              return j.spreadElement(
                transformDynamicExpr(element.argument as ExpressionKind)
              );
            }
            const split = splitStaticQueryOptionsObject(j, element);
            if (split) {
              return buildSplitCall(split);
            }
            return buildShimmedCall(element as ExpressionKind);
          });
          return j.arrayExpression(transformedElements);
        }

        return transformDynamicExpr(value);
      };

      return rewriteOptionProperty(j, arg0, {
        propertyName: 'queries',
        operationNode,
        transformStaticValue: transformQueriesProperty,
        transformFromSource: (sourceExpr) =>
          transformDynamicExpr(
            j.memberExpression(sourceExpr, j.identifier('queries'))
          ),
      });
    },
  });
  if (transformed) {
    ctx.recordMigratedCall(
      call,
      introducedQueryOptions ? ['queryOptions'] : []
    );
  }
  return transformed;
}

function tryTransformMapCallback(
  j: JSCodeshift,
  callback: ArrowFunctionExpression | FunctionExpression,
  buildSplitCall: (split: StaticQueryOptionsSplit) => ExpressionKind
): boolean {
  if (!j.BlockStatement.check(callback.body)) {
    const split = splitStaticQueryOptionsObject(j, callback.body);
    if (!split) {
      return false;
    }
    callback.body = buildSplitCall(split);
    return true;
  }

  const directReturns = collectDirectReturnStatements(j, callback.body);
  if (directReturns.length === 0) {
    return false;
  }

  const splits: Array<{
    readonly node: ReturnStatement;
    readonly split: StaticQueryOptionsSplit;
  }> = [];

  for (const returnStmt of directReturns) {
    if (!returnStmt.argument) {
      return false;
    }
    const split = splitStaticQueryOptionsObject(j, returnStmt.argument);
    if (!split) {
      return false;
    }
    splits.push({ node: returnStmt, split });
  }

  for (const entry of splits) {
    entry.node.argument = buildSplitCall(entry.split);
  }
  return true;
}

function collectDirectReturnStatements(
  j: JSCodeshift,
  rootNode: ASTNode
): ReturnStatement[] {
  const results: ReturnStatement[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item);
      }
      return;
    }

    const astNode = node as ASTNode;
    if (astNode !== rootNode && isNestedScopeBoundary(j, astNode)) {
      return;
    }

    if (j.ReturnStatement.check(astNode)) {
      results.push(astNode);
      return;
    }

    for (const [key, value] of Object.entries(astNode)) {
      if (AST_METADATA_KEYS.has(key)) {
        continue;
      }
      visit(value);
    }
  };

  visit(rootNode);
  return results;
}

function callbackShadowsOperationRoot(
  j: JSCodeshift,
  callback: ArrowFunctionExpression | FunctionExpression,
  operationNode: ExpressionKind
): boolean {
  const rootName = rootIdentifierName(j, operationNode);
  if (!rootName) {
    return false;
  }
  if (paramBindings(j, callback.params).has(rootName)) {
    return true;
  }
  if (
    j.FunctionExpression.check(callback) &&
    j.Identifier.check(callback.id) &&
    callback.id.name === rootName
  ) {
    return true;
  }
  if (j.BlockStatement.check(callback.body)) {
    return blockBodyDeclaresName(j, callback.body, rootName);
  }
  return false;
}

function blockBodyDeclaresName(
  j: JSCodeshift,
  blockNode: ASTNode,
  name: string
): boolean {
  let found = false;
  const visit = (node: unknown) => {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item);
        if (found) return;
      }
      return;
    }

    const astNode = node as ASTNode;
    if (astNode !== blockNode && isNestedScopeBoundary(j, astNode)) {
      return;
    }

    if (j.VariableDeclaration.check(astNode)) {
      for (const declarator of astNode.declarations) {
        if (
          j.VariableDeclarator.check(declarator) &&
          paramBindings(j, [declarator.id]).has(name)
        ) {
          found = true;
          return;
        }
      }
    } else if (
      (j.FunctionDeclaration.check(astNode) ||
        j.ClassDeclaration.check(astNode)) &&
      j.Identifier.check(astNode.id) &&
      astNode.id.name === name
    ) {
      found = true;
      return;
    } else if (
      j.CatchClause.check(astNode) &&
      astNode.param &&
      paramBindings(j, [astNode.param]).has(name)
    ) {
      found = true;
      return;
    }

    for (const [key, value] of Object.entries(astNode)) {
      if (AST_METADATA_KEYS.has(key)) {
        continue;
      }
      visit(value);
      if (found) return;
    }
  };

  visit(blockNode);
  return found;
}

function isNestedScopeBoundary(j: JSCodeshift, node: ASTNode): boolean {
  return (
    j.FunctionDeclaration.check(node) ||
    j.FunctionExpression.check(node) ||
    j.ArrowFunctionExpression.check(node) ||
    j.ObjectMethod.check(node) ||
    j.ClassMethod.check(node) ||
    j.ClassPrivateMethod.check(node) ||
    j.ClassDeclaration.check(node) ||
    j.ClassExpression.check(node)
  );
}

function adaptTypeParametersForFactory(
  j: JSCodeshift,
  call: DetectedClientCall,
  typeParameters: unknown
): unknown {
  if (!typeParameters) {
    return undefined;
  }
  if (
    (call.methodName === 'useInfiniteQuery' ||
      call.methodName === 'useSuspenseInfiniteQuery') &&
    j.TSTypeParameterInstantiation.check(typeParameters)
  ) {
    if (typeParameters.params.length === 3) {
      return j.tsTypeParameterInstantiation([
        typeParameters.params[0],
        typeParameters.params[2],
      ]);
    }
    if (typeParameters.params.length === 2) {
      addTodo(
        j,
        call.callPath,
        `dropped 2nd type argument (TQueryFnData) when migrating ${call.methodName} to infiniteQueryOptions; infiniteQueryOptions accepts <TPageParam, TData>`
      );
      return j.tsTypeParameterInstantiation([typeParameters.params[0]]);
    }
  }
  return typeParameters;
}

function splitMutationStateTypeParameters(
  j: JSCodeshift,
  typeParameters: unknown
): {
  readonly filterTypeParams: unknown;
  readonly outerTypeParams: unknown;
} {
  if (
    !typeParameters ||
    !j.TSTypeParameterInstantiation.check(typeParameters)
  ) {
    return { filterTypeParams: undefined, outerTypeParams: undefined };
  }

  const params = typeParameters.params;
  if (params.length === 1) {
    return {
      filterTypeParams: j.tsTypeParameterInstantiation([params[0]]),
      outerTypeParams: undefined,
    };
  }
  if (params.length >= 2) {
    return {
      filterTypeParams: j.tsTypeParameterInstantiation([params[0]]),
      outerTypeParams: j.tsTypeParameterInstantiation([params[1]]),
    };
  }
  return { filterTypeParams: undefined, outerTypeParams: undefined };
}

function cloneOperationNodeForCall(
  ctx: TransformContext,
  call: DetectedClientCall,
  operationNode: ExpressionKind
): ExpressionKind {
  const cloned = cloneAstNode(operationNode);
  if (call.rootSource === 'inlineFactory' && call.builtinFactory) {
    const { j } = ctx;
    let current: ASTNode = unwrapExpression(j, cloned);
    while (
      j.MemberExpression.check(current) ||
      j.OptionalMemberExpression.check(current)
    ) {
      current = unwrapExpression(j, current.object);
    }
    if (
      j.CallExpression.check(current) ||
      j.OptionalCallExpression.check(current)
    ) {
      ctx.recordClonedBuiltinFactoryCall(call.builtinFactory, current);
    }
  }
  return cloned;
}
