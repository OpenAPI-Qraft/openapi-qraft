import type {
  DetectedClientCall,
  QraftOperationMethod,
} from '../../ast/clientDetector.js';
import type {
  ResolvedCodemodConfig,
  TransformGroup,
} from '../../config/types.js';
import type { TransformContext } from './transformContext.js';
import { addTodo } from '../../ast/codemod.js';
import { annotateUnmigratedCall, transformCacheCall } from './cacheMethods.js';
import { transformFetchCall } from './fetchMethods.js';
import { transformFilterCall } from './filters.js';
import { transformHookCall } from './hooks.js';

interface MethodTransformEntry {
  readonly group: TransformGroup;
  readonly requiresMarkUnmigratedTodo?: boolean;
  readonly transform: (
    ctx: TransformContext,
    call: DetectedClientCall
  ) => boolean;
}

const METHOD_REGISTRY: ReadonlyMap<QraftOperationMethod, MethodTransformEntry> =
  new Map([
    // Hooks group
    ['useQuery', { group: 'hooks', transform: transformHookCall }],
    ['useSuspenseQuery', { group: 'hooks', transform: transformHookCall }],
    ['useInfiniteQuery', { group: 'hooks', transform: transformHookCall }],
    [
      'useSuspenseInfiniteQuery',
      { group: 'hooks', transform: transformHookCall },
    ],
    ['useMutation', { group: 'hooks', transform: transformHookCall }],
    ['useQueries', { group: 'hooks', transform: transformHookCall }],
    ['useSuspenseQueries', { group: 'hooks', transform: transformHookCall }],
    ['useIsMutating', { group: 'hooks', transform: transformHookCall }],
    ['useMutationState', { group: 'hooks', transform: transformHookCall }],
    // Fetch group
    ['query', { group: 'fetch', transform: transformFetchCall }],
    ['fetchQuery', { group: 'fetch', transform: transformFetchCall }],
    ['prefetchQuery', { group: 'fetch', transform: transformFetchCall }],
    ['ensureQueryData', { group: 'fetch', transform: transformFetchCall }],
    ['infiniteQuery', { group: 'fetch', transform: transformFetchCall }],
    ['fetchInfiniteQuery', { group: 'fetch', transform: transformFetchCall }],
    [
      'prefetchInfiniteQuery',
      { group: 'fetch', transform: transformFetchCall },
    ],
    [
      'ensureInfiniteQueryData',
      { group: 'fetch', transform: transformFetchCall },
    ],
    // Filters group
    ['useIsFetching', { group: 'filters', transform: transformFilterCall }],
    ['invalidateQueries', { group: 'filters', transform: transformFilterCall }],
    ['cancelQueries', { group: 'filters', transform: transformFilterCall }],
    ['removeQueries', { group: 'filters', transform: transformFilterCall }],
    ['resetQueries', { group: 'filters', transform: transformFilterCall }],
    ['refetchQueries', { group: 'filters', transform: transformFilterCall }],
    ['isFetching', { group: 'filters', transform: transformFilterCall }],
    ['isMutating', { group: 'filters', transform: transformFilterCall }],
    // Cache group
    ['getQueryData', { group: 'cache', transform: transformCacheCall }],
    ['setQueryData', { group: 'cache', transform: transformCacheCall }],
    ['getQueryState', { group: 'cache', transform: transformCacheCall }],
    ['getInfiniteQueryData', { group: 'cache', transform: transformCacheCall }],
    ['setInfiniteQueryData', { group: 'cache', transform: transformCacheCall }],
    [
      'getInfiniteQueryState',
      { group: 'cache', transform: transformCacheCall },
    ],
    // Intentionally unmigrated methods annotated under `markUnmigratedTodo`
    [
      'getQueriesData',
      {
        group: 'cache',
        requiresMarkUnmigratedTodo: true,
        transform: annotateUnmigratedCall,
      },
    ],
    [
      'setQueriesData',
      {
        group: 'cache',
        requiresMarkUnmigratedTodo: true,
        transform: annotateUnmigratedCall,
      },
    ],
    [
      'getMutationCache',
      {
        group: 'cache',
        requiresMarkUnmigratedTodo: true,
        transform: annotateUnmigratedCall,
      },
    ],
  ]);

/**
 * Checks whether `call` is enabled by the active `transforms` and
 * `markUnmigratedTodo` configuration.
 *
 * @returns `true` if `call` should be dispatched in this run.
 */
export function isCallEnabled(
  call: DetectedClientCall,
  config: ResolvedCodemodConfig
): boolean {
  const entry = METHOD_REGISTRY.get(call.methodName);
  if (!entry) {
    return false;
  }
  if (!config.transforms.has(entry.group)) {
    return false;
  }
  if (entry.requiresMarkUnmigratedTodo && !config.markUnmigratedTodo) {
    return false;
  }
  return true;
}

/**
 * Dispatches a detected Qraft call to its registered transform handler.
 */
export function dispatchCallTransform(
  ctx: TransformContext,
  call: DetectedClientCall
): void {
  const entry = METHOD_REGISTRY.get(call.methodName);
  if (!entry) {
    return;
  }
  const transformed = entry.transform(ctx, call);
  if (transformed && call.isOptional && !entry.requiresMarkUnmigratedTodo) {
    addTodo(
      ctx.j,
      call.callPath,
      `migrated optional-chained ${call.methodName} call; verify whether optional chaining is still needed because the outer call no longer short-circuits`
    );
  }
}
