import type {
  ASTNode,
  ASTPath,
  CallExpression,
  JSCodeshift,
  OptionalCallExpression,
} from 'jscodeshift';
import type { QraftOperationMethod } from './clientDetector.js';
import type { ExpressionKind } from './codemod.js';
import { unwrapExpression } from './codemod.js';

/** Transient positional and comment metadata stripped when cloning AST nodes or walking children. */
export const AST_METADATA_KEYS: ReadonlySet<string> = new Set([
  'loc',
  'start',
  'end',
  'tokens',
  'original',
  'comments',
]);

/** Optional-chaining flags and TypeScript type arguments extracted from a call. */
export interface CallOptionalAndTypeParams {
  readonly calleeOptional: boolean;
  readonly callOptional: boolean;
  readonly typeParameters: unknown;
}

/**
 * Recursively clones an AST node or array, stripping positional and recast
 * metadata (`loc`, `start`, `end`, `tokens`, `original`, `comments`).
 *
 * @returns Deep structural clone safe to insert at multiple AST positions.
 */
export function cloneAstNode<T>(node: T): T {
  if (Array.isArray(node)) {
    return node.map((item) => cloneAstNode(item)) as T;
  }
  if (!node || typeof node !== 'object') {
    return node;
  }

  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (AST_METADATA_KEYS.has(key)) {
      continue;
    }
    copy[key] = cloneAstNode(value);
  }
  return copy as T;
}

/**
 * Builds `<operationNode>.<methodName>(...args)` preserving optional chaining
 * and optional call semantics as well as explicit TypeScript type arguments.
 *
 * @returns A `CallExpression` or `OptionalCallExpression` AST node.
 */
export function buildOperationMethodCall(
  j: JSCodeshift,
  operationNode: ExpressionKind,
  methodName: QraftOperationMethod,
  args: (CallExpression | OptionalCallExpression)['arguments'],
  options?: {
    readonly calleeOptional?: boolean;
    readonly callOptional?: boolean;
    readonly typeParameters?: unknown;
  }
): CallExpression | OptionalCallExpression {
  const useOptional =
    j.OptionalMemberExpression.check(operationNode) ||
    Boolean(options?.calleeOptional) ||
    Boolean(options?.callOptional);

  const callNode: CallExpression | OptionalCallExpression = useOptional
    ? j.optionalCallExpression(
        j.optionalMemberExpression(
          operationNode,
          j.identifier(methodName),
          false,
          Boolean(options?.calleeOptional)
        ),
        args,
        Boolean(options?.callOptional)
      )
    : j.callExpression(
        j.memberExpression(operationNode, j.identifier(methodName)),
        args
      );

  if (options?.typeParameters) {
    (callNode as { typeParameters?: unknown }).typeParameters =
      options.typeParameters;
  }

  return callNode;
}

/**
 * Builds `<queryClientExpr>.<methodName>(...args)`.
 *
 * @returns A `CallExpression` node invoking the native `QueryClient` method.
 */
export function buildQueryClientMethodCall(
  j: JSCodeshift,
  queryClientExpr: ExpressionKind,
  methodName: string,
  args: (CallExpression | OptionalCallExpression)['arguments']
): CallExpression {
  return j.callExpression(
    j.memberExpression(queryClientExpr, j.identifier(methodName)),
    args
  );
}

/**
 * Extracts optional-chaining flags and TypeScript type arguments from a detected call.
 *
 * @returns Call optionality flags and optional `typeParameters` node.
 */
export function getCallOptionalAndTypeParams(
  j: JSCodeshift,
  callPath: ASTPath<CallExpression | OptionalCallExpression>
): CallOptionalAndTypeParams {
  const callee = unwrapExpression(j, callPath.node.callee);
  const calleeOptional =
    j.OptionalMemberExpression.check(callee) && callee.optional === true;
  const callOptional =
    (callPath.node as { optional?: boolean }).optional === true;
  const typeParameters = (callPath.node as { typeParameters?: unknown })
    .typeParameters;

  return {
    calleeOptional,
    callOptional,
    typeParameters,
  };
}

/**
 * Replaces a detected `CallExpression` / `OptionalCallExpression` path safely,
 * handling the case where an enclosing concise arrow function was already converted
 * into a block body (`return <expr>`) by `bodyStatements`.
 */
export function replaceCallNode(
  j: JSCodeshift,
  callPath: ASTPath<CallExpression | OptionalCallExpression>,
  replacement: ExpressionKind
): void {
  const parentNode = callPath.parent?.node;
  if (
    callPath.name === 'body' &&
    j.ArrowFunctionExpression.check(parentNode) &&
    j.BlockStatement.check(parentNode.body)
  ) {
    const bodyPath = callPath.parent.get('body', 'body') as ASTPath;
    const statements = parentNode.body.body;
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      if (j.ReturnStatement.check(stmt) && stmt.argument === callPath.node) {
        j(bodyPath.get(i, 'argument') as ASTPath).replaceWith(replacement);
        return;
      }
    }
  }

  j(callPath).replaceWith(replacement);
}

/**
 * Checks whether an expression evaluates directly to `undefined` (`undefined` or `void ...`).
 *
 * @returns `true` if `node` is `undefined` or a `void` unary expression.
 */
export function isUndefinedExpression(j: JSCodeshift, node: unknown): boolean {
  const unwrapped = unwrapExpression(j, node);
  if (j.Identifier.check(unwrapped) && unwrapped.name === 'undefined') {
    return true;
  }
  return j.UnaryExpression.check(unwrapped) && unwrapped.operator === 'void';
}

/**
 * Checks whether an expression can be safely evaluated twice without duplicating
 * side effects (identifiers, `this`, or non-computed static member chains).
 *
 * @returns `true` when `node` is a side-effect-free identifier or static member chain.
 */
export function isSimpleReusableExpression(
  j: JSCodeshift,
  node: unknown
): boolean {
  let current = unwrapExpression(j, node);
  while (
    j.MemberExpression.check(current) ||
    j.OptionalMemberExpression.check(current)
  ) {
    if (current.computed) {
      return false;
    }
    current = unwrapExpression(j, current.object);
  }
  return j.Identifier.check(current) || j.ThisExpression.check(current);
}

/**
 * Picks a collision-free parameter name that does not shadow identifiers inside
 * `astNodesToAvoid` or conflict with `extraNamesToAvoid`.
 *
 * @returns A safe identifier name starting from `primary` or `fallbackBase`.
 */
export function pickCollisionFreeParamName(
  j: JSCodeshift,
  primary: string,
  astNodesToAvoid: readonly ASTNode[],
  extraNamesToAvoid: readonly string[] = [],
  fallbackBase = primary
): string {
  const used = new Set<string>(extraNamesToAvoid);
  for (const astNode of astNodesToAvoid) {
    if (j.Identifier.check(astNode)) {
      used.add(astNode.name);
    }
    for (const ident of j(astNode).find(j.Identifier).nodes()) {
      used.add(ident.name);
    }
  }

  if (!used.has(primary)) {
    return primary;
  }

  let candidate = fallbackBase;
  for (let i = 2; used.has(candidate); i++) {
    candidate = `${fallbackBase}${i}`;
  }
  return candidate;
}

/**
 * Extracts the invoked method name when `expr` is a non-computed member call
 * (`obj.method(...)` or `obj?.method(...)`).
 *
 * @returns The method identifier name, or `null` otherwise.
 */
export function getMemberCallName(
  j: JSCodeshift,
  expr: unknown
): string | null {
  const current = unwrapExpression(j, expr);
  if (
    !j.CallExpression.check(current) &&
    !j.OptionalCallExpression.check(current)
  ) {
    return null;
  }

  const callee = unwrapExpression(j, current.callee);
  if (
    (j.MemberExpression.check(callee) ||
      j.OptionalMemberExpression.check(callee)) &&
    !callee.computed &&
    j.Identifier.check(callee.property)
  ) {
    return callee.property.name;
  }

  return null;
}

/**
 * Classifies a `queryKey` expression into `'regular'`, `'infinite'`, or `'unknown'`
 * by recognizing `*.getQueryKey(...)`, `*.getInfiniteQueryKey(...)`,
 * `*.queryOptions(...).queryKey`, and `*.infiniteQueryOptions(...).queryKey`.
 *
 * @returns `'regular'`, `'infinite'`, or `'unknown'`.
 */
export function classifyQueryKeyExpression(
  j: JSCodeshift,
  expr: unknown
): 'regular' | 'infinite' | 'unknown' {
  const current = unwrapExpression(j, expr, { typeAssertions: true });

  const directCallName = getMemberCallName(j, current);
  if (directCallName === 'getQueryKey') {
    return 'regular';
  }
  if (directCallName === 'getInfiniteQueryKey') {
    return 'infinite';
  }

  if (
    (j.MemberExpression.check(current) ||
      j.OptionalMemberExpression.check(current)) &&
    !current.computed &&
    j.Identifier.check(current.property) &&
    current.property.name === 'queryKey'
  ) {
    const objectCallName = getMemberCallName(j, current.object);
    if (objectCallName === 'queryOptions') {
      return 'regular';
    }
    if (objectCallName === 'infiniteQueryOptions') {
      return 'infinite';
    }
  }

  return 'unknown';
}
