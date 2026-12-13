import type {
  ASTNode,
  JSCodeshift,
  ObjectExpression,
  ObjectProperty,
  Property,
  RestProperty,
  SpreadElement,
  SpreadProperty,
} from 'jscodeshift';
import type { DetectedClientCall } from '../../ast/clientDetector.js';
import type { ExpressionKind } from '../../ast/codemod.js';
import type { CallOptionalAndTypeParams } from '../../ast/expressions.js';
import type { ShimName } from '../../shims/shimTemplate.js';
import type { TransformContext } from './transformContext.js';
import { staticKeyName, unwrapExpression } from '../../ast/codemod.js';
import {
  buildOperationMethodCall,
  cloneAstNode,
  isSimpleReusableExpression,
  isUndefinedExpression,
  pickCollisionFreeParamName,
} from '../../ast/expressions.js';

/** Result of splitting a static object literal passed to `useQueries` or fetch methods. */
export interface StaticQueryOptionsSplit {
  readonly firstArg: ExpressionKind | undefined;
  readonly restProperties: ObjectExpression['properties'];
}

interface InspectedObjectKeys {
  readonly spreadIndices: readonly number[];
  readonly lastSpreadIndex: number;
  readonly lastComputedIndex: number;
  readonly lastIndexByKey: ReadonlyMap<string, number>;
}

interface BindOnceIIFEOptions {
  readonly primaryParam: string;
  readonly astNodesToAvoid: readonly ASTNode[];
  readonly extraNamesToAvoid?: readonly string[];
  readonly fallbackBase?: string;
  readonly buildBody: (paramName: string) => ExpressionKind;
}

interface RewriteOptionPropertyOptions {
  readonly propertyName: string;
  readonly operationNode: ExpressionKind;
  readonly whenAbsent?: () => ExpressionKind;
  readonly transformStaticValue: (value: ExpressionKind) => ExpressionKind;
  readonly transformFromSource: (sourceExpr: ExpressionKind) => ExpressionKind;
}

interface ShimSplitFactoryCallOptions {
  readonly operationNode: ExpressionKind;
  readonly factoryMethod: 'queryOptions' | 'infiniteQueryOptions';
  readonly shimName: ShimName;
  readonly shimFnName?: string;
  readonly inputExpr: ExpressionKind;
  readonly callMeta: CallOptionalAndTypeParams;
  readonly includeTypeParameters?: boolean;
}

/**
 * Checks whether an object literal entry is a spread or rest property node.
 *
 * @returns `true` for `SpreadElement`, `SpreadProperty`, and `RestProperty`.
 */
export function isSpreadLike(
  j: JSCodeshift,
  prop: unknown
): prop is SpreadElement | SpreadProperty | RestProperty {
  return (
    j.SpreadElement.check(prop) ||
    j.SpreadProperty.check(prop) ||
    j.RestProperty.check(prop)
  );
}

/**
 * Inspects an `ObjectExpression`'s properties for spreads, computed keys, and
 * the last occurrence index of each requested static key name.
 *
 * @returns Inspection summary with spread, computed, and key index positions.
 */
export function inspectObjectKeys(
  j: JSCodeshift,
  objectExpr: ObjectExpression,
  targetKeys: readonly string[]
): InspectedObjectKeys {
  const targetSet = new Set(targetKeys);
  const spreadIndices: number[] = [];
  const lastIndexByKey = new Map<string, number>();
  let lastSpreadIndex = -1;
  let lastComputedIndex = -1;

  for (let i = 0; i < objectExpr.properties.length; i++) {
    const prop = objectExpr.properties[i];
    if (isSpreadLike(j, prop)) {
      spreadIndices.push(i);
      lastSpreadIndex = i;
      continue;
    }

    const keyName = staticKeyName(j, prop);
    if (keyName === null) {
      lastComputedIndex = i;
    } else if (targetSet.has(keyName)) {
      lastIndexByKey.set(keyName, i);
    }
  }

  return {
    spreadIndices,
    lastSpreadIndex,
    lastComputedIndex,
    lastIndexByKey,
  };
}

/**
 * Wraps a complex expression in a single-evaluation `((param) => body)(argExpr)` IIFE
 * using a collision-free parameter name.
 *
 * @returns An immediately invoked arrow function call expression.
 */
export function buildBindOnceIIFE(
  j: JSCodeshift,
  argExpr: ExpressionKind,
  options: BindOnceIIFEOptions
): ExpressionKind {
  const paramName = pickCollisionFreeParamName(
    j,
    options.primaryParam,
    options.astNodesToAvoid,
    options.extraNamesToAvoid,
    options.fallbackBase
  );
  const paramId = j.identifier(paramName);
  const body = options.buildBody(paramName);
  const arrow = j.arrowFunctionExpression([paramId], body);
  return j.callExpression(j.parenthesizedExpression(arrow), [argExpr]);
}

/**
 * Rewrites a specific property on an options argument (handling plain object
 * literals, overriding spreads, simple reusable variables, and complex expressions via IIFE).
 *
 * @returns The rewritten options expression.
 */
export function rewriteOptionProperty(
  j: JSCodeshift,
  arg0: ExpressionKind,
  options: RewriteOptionPropertyOptions
): ExpressionKind {
  const {
    propertyName,
    operationNode,
    whenAbsent,
    transformStaticValue,
    transformFromSource,
  } = options;

  const unwrapped = unwrapExpression(j, arg0, { nonNull: false });
  const buildIIFE = () =>
    buildBindOnceIIFE(j, arg0, {
      primaryParam: 'options',
      astNodesToAvoid: [operationNode],
      buildBody: (paramName) => {
        const paramId = j.identifier(paramName);
        return j.objectExpression([
          j.spreadElement(paramId),
          j.objectProperty(
            j.identifier(propertyName),
            transformFromSource(j.identifier(paramName))
          ),
        ]);
      },
    });

  if (j.ObjectExpression.check(unwrapped)) {
    const props = unwrapped.properties;
    const inspected = inspectObjectKeys(j, unwrapped, [propertyName]);
    const lastKeyIndex = inspected.lastIndexByKey.get(propertyName) ?? -1;

    if (
      whenAbsent &&
      inspected.lastSpreadIndex === -1 &&
      inspected.lastComputedIndex === -1 &&
      lastKeyIndex === -1
    ) {
      return j.objectExpression([
        j.objectProperty(j.identifier(propertyName), whenAbsent()),
        ...props,
      ]);
    }

    if (
      lastKeyIndex > inspected.lastSpreadIndex &&
      lastKeyIndex > inspected.lastComputedIndex
    ) {
      const targetProp = props[lastKeyIndex];
      if (j.ObjectProperty.check(targetProp) || j.Property.check(targetProp)) {
        const nextProps = [...props];
        nextProps[lastKeyIndex] = j.objectProperty(
          j.identifier(propertyName),
          transformStaticValue(
            (targetProp as ObjectProperty | Property).value as ExpressionKind
          )
        );
        return j.objectExpression(nextProps);
      }
    }

    if (
      inspected.spreadIndices.length === 1 &&
      inspected.lastSpreadIndex === 0 &&
      lastKeyIndex === -1 &&
      inspected.lastComputedIndex === -1
    ) {
      const spreadArg = (props[0] as { readonly argument: unknown }).argument;
      if (isSimpleReusableExpression(j, spreadArg)) {
        return j.objectExpression([
          ...props,
          j.objectProperty(
            j.identifier(propertyName),
            transformFromSource(cloneAstNode(spreadArg as ExpressionKind))
          ),
        ]);
      }
    }

    return buildIIFE();
  }

  if (isSimpleReusableExpression(j, arg0)) {
    return j.objectExpression([
      j.spreadElement(arg0),
      j.objectProperty(
        j.identifier(propertyName),
        transformFromSource(cloneAstNode(unwrapped))
      ),
    ]);
  }

  return buildIIFE();
}

/**
 * Splits a static object literal without spreads or computed keys into its
 * `queryKey`/`parameters` argument and the remaining option properties.
 *
 * @returns Split parts when statically safe, or `null` if a shim is required.
 */
export function splitStaticQueryOptionsObject(
  j: JSCodeshift,
  node: unknown
): StaticQueryOptionsSplit | null {
  const current = unwrapExpression(j, node, { nonNull: false });
  if (!j.ObjectExpression.check(current)) {
    return null;
  }

  let queryKeyExpr: ExpressionKind | undefined;
  let parametersExpr: ExpressionKind | undefined;
  const restProperties: ObjectExpression['properties'] = [];

  for (const property of current.properties) {
    if (isSpreadLike(j, property)) {
      return null;
    }

    if (j.ObjectMethod.check(property)) {
      const keyName = staticKeyName(j, property);
      if (!keyName || keyName === 'queryKey' || keyName === 'parameters') {
        return null;
      }
      restProperties.push(property);
      continue;
    }

    if (!j.ObjectProperty.check(property) && !j.Property.check(property)) {
      return null;
    }

    const keyName = staticKeyName(j, property);
    if (!keyName) {
      return null;
    }

    if (keyName === 'queryKey') {
      queryKeyExpr = property.value as ExpressionKind;
    } else if (keyName === 'parameters') {
      parametersExpr = property.value as ExpressionKind;
    } else {
      restProperties.push(property);
    }
  }

  const hasDefinedQueryKey =
    queryKeyExpr !== undefined && !isUndefinedExpression(j, queryKeyExpr);
  const hasDefinedParameters =
    parametersExpr !== undefined && !isUndefinedExpression(j, parametersExpr);

  if (hasDefinedQueryKey && hasDefinedParameters) {
    return null;
  }

  const firstArg = hasDefinedQueryKey ? queryKeyExpr : parametersExpr;

  return {
    firstArg,
    restProperties,
  };
}

/**
 * Builds the positional arguments array `[parametersOrKey?, optionsObject?]` for
 * `queryOptions(...)` or `infiniteQueryOptions(...)`.
 *
 * @returns Normalized argument list omitting trailing `undefined` arguments.
 */
export function buildQueryOptionsFactoryArgs(
  j: JSCodeshift,
  firstArg: ExpressionKind | undefined,
  restProperties: ObjectExpression['properties']
): ExpressionKind[] {
  const hasDefinedFirstArg =
    firstArg !== undefined && !isUndefinedExpression(j, firstArg);

  if (restProperties.length > 0) {
    return [
      hasDefinedFirstArg ? firstArg : j.identifier('undefined'),
      j.objectExpression(restProperties),
    ];
  }

  return hasDefinedFirstArg ? [firstArg] : [];
}

/**
 * Builds `<operationNode>.<factoryMethod>(...<shimFn>(inputExpr))` for dynamic
 * query options splitting.
 *
 * @returns An operation factory call node with spread shim output.
 */
export function buildShimSplitFactoryCall(
  ctx: TransformContext,
  call: DetectedClientCall,
  options: ShimSplitFactoryCallOptions
): ExpressionKind {
  const { j } = ctx;
  const shimFn =
    options.shimFnName ?? ctx.ensureShimImport(options.shimName, call.callPath);

  return buildOperationMethodCall(
    j,
    options.operationNode,
    options.factoryMethod,
    [
      j.spreadElement(
        j.callExpression(j.identifier(shimFn), [options.inputExpr])
      ),
    ],
    {
      calleeOptional: options.callMeta.calleeOptional,
      callOptional: options.callMeta.callOptional,
      ...(options.includeTypeParameters !== false &&
      options.callMeta.typeParameters
        ? { typeParameters: options.callMeta.typeParameters }
        : {}),
    }
  );
}
