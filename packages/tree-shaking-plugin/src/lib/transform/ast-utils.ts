import type { NodePath } from '@babel/traverse';
import type { FactoryCallbacksShape } from './types.js';
import * as t from '@babel/types';

export function findExportReexport(ast: t.File, exportName: string) {
  for (const statement of ast.program.body) {
    if (!t.isExportNamedDeclaration(statement) || !statement.source) continue;

    for (const specifier of statement.specifiers) {
      if (!t.isExportSpecifier(specifier)) continue;
      if (!t.isIdentifier(specifier.exported)) continue;
      if (specifier.exported.name !== exportName) continue;
      if (!t.isIdentifier(specifier.local)) continue;

      return {
        source: statement.source.value,
        localName: specifier.local.name,
      };
    }
  }

  return null;
}

export function getObjectPropertyKey(key: t.ObjectProperty['key']) {
  if (t.isIdentifier(key)) return key.name;
  if (t.isStringLiteral(key)) return key.value;
  return null;
}

export function getStaticMemberPath(
  node: t.Expression | t.V8IntrinsicIdentifier
): string[] | null {
  if (t.isCallExpression(node)) return [];
  if (t.isIdentifier(node)) return [node.name];
  if (!t.isMemberExpression(node)) {
    return null;
  }
  if (node.computed || !t.isIdentifier(node.property)) return null;

  const objectPath = getStaticMemberPath(node.object);
  if (!objectPath) return null;

  return [...objectPath, node.property.name];
}

export function getStaticMemberRoot(
  node: t.Expression | t.V8IntrinsicIdentifier
): t.Expression | t.V8IntrinsicIdentifier {
  if (t.isMemberExpression(node)) {
    return getStaticMemberRoot(node.object);
  }
  return node;
}

/**
 * Returns true when the member expression path is the direct callee of a call or optional call.
 */
export function isCallCallee(
  memberPath: NodePath<t.MemberExpression | t.OptionalMemberExpression>
): boolean {
  return (
    (memberPath.parentPath.isCallExpression() ||
      memberPath.parentPath.isOptionalCallExpression()) &&
    memberPath.parentPath.node.callee === memberPath.node
  );
}

/**
 * Returns true when a factory call has a supported argument count and argument kinds.
 */
export function isSupportedFactoryCallArity(
  call: t.CallExpression,
  factoryCallbacks?: FactoryCallbacksShape
): boolean {
  const args = call.arguments;
  if (args.length === 0) return true;
  if (args.length === 1) {
    return factoryCallbacks === 'partial'
      ? isRuntimeArgument(args[0])
      : isExpression(args[0]);
  }
  return (
    args.length === 2 &&
    factoryCallbacks === 'partial' &&
    isExpression(args[0]) &&
    isExpression(args[1])
  );
}

const PURE_UNARY_OPERATORS = new Set<t.UnaryExpression['operator']>([
  '-',
  '+',
  '!',
  '~',
  'void',
  'typeof',
]);

/**
 * Unwraps transparent TypeScript assertion/satisfies and parenthesized wrappers
 * around an expression node.
 */
export function unwrapTransparentExpression(
  node: t.Node | null | undefined
): t.Node | null | undefined {
  let current = node;
  while (
    current &&
    (t.isTSAsExpression(current) ||
      t.isTSSatisfiesExpression(current) ||
      t.isTSNonNullExpression(current) ||
      t.isTSTypeAssertion(current) ||
      t.isParenthesizedExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * Returns true when an AST node is side-effect-free and idempotent enough to
 * duplicate across split calls or drop when unused (e.g. identifiers, literals,
 * pure unary expressions, function expressions, member chains, TS assertions,
 * and pure objects/arrays composed of them).
 *
 * `MemberExpression` and `OptionalMemberExpression` are treated as pure as a
 * pragmatic trade-off, assuming property access on client option objects is
 * side-effect-free.
 */
export function isPureArgumentExpression(
  node: t.Node | null | undefined
): boolean {
  if (!node) return false;

  if (
    t.isIdentifier(node) ||
    t.isThisExpression(node) ||
    t.isStringLiteral(node) ||
    t.isNumericLiteral(node) ||
    t.isBooleanLiteral(node) ||
    t.isNullLiteral(node) ||
    t.isBigIntLiteral(node) ||
    t.isArrowFunctionExpression(node) ||
    t.isFunctionExpression(node)
  ) {
    return true;
  }

  if (t.isUnaryExpression(node)) {
    return (
      PURE_UNARY_OPERATORS.has(node.operator) &&
      isPureArgumentExpression(node.argument)
    );
  }

  if (t.isTemplateLiteral(node)) {
    return node.expressions.every((expression) =>
      isPureArgumentExpression(expression)
    );
  }

  if (
    t.isTSNonNullExpression(node) ||
    t.isTSAsExpression(node) ||
    t.isTSSatisfiesExpression(node) ||
    t.isTSTypeAssertion(node) ||
    t.isParenthesizedExpression(node)
  ) {
    return isPureArgumentExpression(node.expression);
  }

  if (t.isSpreadElement(node)) {
    return isPureArgumentExpression(node.argument);
  }

  if (t.isMemberExpression(node) || t.isOptionalMemberExpression(node)) {
    if (!isPureArgumentExpression(node.object)) return false;
    return !node.computed || isPureArgumentExpression(node.property);
  }

  if (t.isObjectExpression(node)) {
    return node.properties.every((property) => {
      if (t.isSpreadElement(property)) {
        return isPureArgumentExpression(property.argument);
      }
      if (!t.isObjectProperty(property)) {
        return false;
      }
      return (
        (!property.computed || isPureArgumentExpression(property.key)) &&
        isPureArgumentExpression(property.value)
      );
    });
  }

  if (t.isArrayExpression(node)) {
    return node.elements.every(
      (element) => element === null || isPureArgumentExpression(element)
    );
  }

  return false;
}

/**
 * Returns true when a member expression (or a sub-property on it) is written to,
 * mutated, deleted, or used as a loop target.
 */
export function isMutationTarget(
  memberPath: NodePath<t.MemberExpression>
): boolean {
  let current: NodePath = memberPath;
  while (
    current.parentPath?.isMemberExpression() &&
    current.parentPath.node.object === current.node
  ) {
    current = current.parentPath;
  }

  const parentPath = current.parentPath;
  if (!parentPath) return false;

  if (
    parentPath.isAssignmentExpression() &&
    parentPath.node.left === current.node
  ) {
    return true;
  }
  if (
    parentPath.isUpdateExpression() &&
    parentPath.node.argument === current.node
  ) {
    return true;
  }
  if (
    parentPath.isUnaryExpression() &&
    parentPath.node.operator === 'delete' &&
    parentPath.node.argument === current.node
  ) {
    return true;
  }
  if (
    (parentPath.isForInStatement() || parentPath.isForOfStatement()) &&
    parentPath.node.left === current.node
  ) {
    return true;
  }

  // Handle destructuring assignment targets such as `[api.pets.getPets.schema] = values`.
  let patternCurrent: NodePath = current;
  while (patternCurrent.parentPath) {
    const patternParent = patternCurrent.parentPath;
    if (patternParent.isArrayPattern()) {
      patternCurrent = patternParent;
      continue;
    }
    if (
      patternParent.isObjectProperty() &&
      patternParent.node.value === patternCurrent.node &&
      patternParent.parentPath?.isObjectPattern()
    ) {
      patternCurrent = patternParent.parentPath;
      continue;
    }
    if (patternParent.isRestElement()) {
      patternCurrent = patternParent;
      continue;
    }
    if (
      patternParent.isAssignmentPattern() &&
      patternParent.node.left === patternCurrent.node
    ) {
      patternCurrent = patternParent;
      continue;
    }
    if (
      (patternParent.isAssignmentExpression() ||
        patternParent.isForInStatement() ||
        patternParent.isForOfStatement()) &&
      patternParent.node.left === patternCurrent.node
    ) {
      return true;
    }
    break;
  }

  return false;
}

export function getUsageScopeKey<T extends t.Node>(callPath: NodePath<T>) {
  const functionParent = callPath.getFunctionParent();
  if (!functionParent) {
    return 'program';
  }

  const { node } = functionParent;
  return [node.type, node.start ?? -1, node.end ?? -1].join(':');
}

export function isExpression(
  node: t.Node | t.SpreadElement | t.ArgumentPlaceholder
): node is t.Expression {
  return t.isExpression(node);
}

export function isRuntimeArgument(
  node: t.Node | t.SpreadElement | t.ArgumentPlaceholder
): node is t.Expression | t.SpreadElement {
  return t.isExpression(node) || t.isSpreadElement(node);
}
