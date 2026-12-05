import type { ASTPath } from 'jscodeshift';
import type { DetectedClientCall } from '../../ast/clientDetector.js';
import type { ExpressionKind, FunctionNode } from '../../ast/codemod.js';
import type { TransformContext } from './transformContext.js';
import { addTodo, ensureNamedImport } from '../../ast/codemod.js';
import { replaceCallNode } from '../../ast/expressions.js';
import { resolveOperationExpression } from './contextClient.js';
import {
  addMissingQueryClientTodo,
  resolveQueryClientForHook,
  resolveQueryClientForImperative,
} from './queryClientResolver.js';

interface RejectSpreadArgumentOptions {
  /** Reject calls that omit the first argument as well as spread calls. */
  readonly requireFirstArg?: boolean;
  /** Custom TODO message replacing the default spread-argument notice. */
  readonly message?: string;
}

interface EmitNativeHookCallOptions {
  readonly nativeHook: string;
  readonly buildFirstArg: () => ExpressionKind;
  readonly outerTypeParams?: unknown;
}

/**
 * Attaches an idempotent TODO comment explaining why an operation call could
 * not be migrated (e.g., Context client outside React or missing Context metadata).
 */
export function reportOperationFailure(
  ctx: TransformContext,
  call: DetectedClientCall,
  reason: 'missingHookScope' | 'missingContextMetadata'
): void {
  const message =
    reason === 'missingHookScope'
      ? `cannot inject useContext(${call.context?.contextName ?? 'APIClientContext'}) for ${call.methodName} outside a React component or custom hook`
      : `cannot resolve Context client metadata for ${call.methodName}; configure contextClients or clientFactories with contextName and factory arguments`;

  if (addTodo(ctx.j, call.callPath, message)) {
    ctx.markModified();
  }
}

/**
 * Resolves the effective receiver expression for `call`, reporting an idempotent
 * TODO comment when Context client injection is not possible in this scope.
 *
 * @returns The resolved operation expression, or `null` if migration must abort.
 */
export function resolveOperationOrReport(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null
): ExpressionKind | null {
  const opResult = resolveOperationExpression(ctx, call, hookScope);
  if (!opResult.ok) {
    reportOperationFailure(ctx, call, opResult.reason);
    return null;
  }
  return opResult.operationNode;
}

/**
 * Resolves a `QueryClient` expression for an imperative call, attaching the
 * standardized missing-`QueryClient` TODO comment when none can be resolved.
 *
 * @returns The `QueryClient` expression, or `null` if migration must abort.
 */
export function resolveImperativeQueryClientOrReport(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null
): ExpressionKind | null {
  const qcResult = resolveQueryClientForImperative(ctx, call, hookScope);
  if (!qcResult.resolved) {
    addMissingQueryClientTodo(ctx, call);
    return null;
  }
  return qcResult.expression;
}

/**
 * Checks whether a call passes a spread argument (or lacks a required first
 * argument), attaches an idempotent TODO comment when rejected, and returns `true`.
 *
 * @returns `true` if the call was rejected and left unmigrated, `false` otherwise.
 */
export function rejectSpreadArgument(
  ctx: TransformContext,
  call: DetectedClientCall,
  options?: RejectSpreadArgumentOptions
): boolean {
  const { j } = ctx;
  const arg0 = call.callPath.node.arguments[0];
  const isMissingRequired = options?.requireFirstArg === true && !arg0;
  const isSpread = arg0 !== undefined && j.SpreadElement.check(arg0);

  if (!isMissingRequired && !isSpread) {
    return false;
  }

  const message =
    options?.message ??
    `could not transform spread arguments passed to ${call.methodName}`;
  if (addTodo(j, call.callPath, message)) {
    ctx.markModified();
  }
  return true;
}

/**
 * Emits a native `@tanstack/react-query` hook call (`useQuery`, `useMutation`,
 * `useQueries`, `useMutationState`, `useIsFetching`, etc.), preserving import order
 * and optional `QueryClient` argument injection.
 *
 * @returns Always `true`.
 */
export function emitNativeHookCall(
  ctx: TransformContext,
  call: DetectedClientCall,
  hookScope: ASTPath<FunctionNode> | null,
  options: EmitNativeHookCallOptions
): boolean {
  const { j, root } = ctx;
  const queryClientExpr = resolveQueryClientForHook(ctx, call, hookScope);
  const nativeHookLocal = ensureNamedImport(
    { j, root },
    {
      source: '@tanstack/react-query',
      name: options.nativeHook,
      at: call.callPath,
    }
  );

  const firstArg = options.buildFirstArg();
  const outerArgs: ExpressionKind[] = queryClientExpr
    ? [firstArg, queryClientExpr]
    : [firstArg];

  const outerCall = j.callExpression(j.identifier(nativeHookLocal), outerArgs);
  if (options.outerTypeParams) {
    (outerCall as { typeParameters?: unknown }).typeParameters =
      options.outerTypeParams;
  }

  replaceCallNode(j, call.callPath, outerCall);
  ctx.markModified();
  return true;
}
