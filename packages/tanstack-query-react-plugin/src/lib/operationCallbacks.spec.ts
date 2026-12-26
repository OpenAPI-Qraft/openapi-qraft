import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { describe, expect, it } from 'vitest';
import { resolveFilteredCallbacks } from './filterCallbacks.js';
import {
  collectGeneratedCallbackNames,
  createOperationCallbackSets,
  getOperationCallbackKind,
  getOperationSupportedCallbackSets,
  isCallbackSupportedByOperation,
} from './operationCallbacks.js';

function createMockOperation(
  method: ServiceOperation['method'],
  path: string
): ServiceOperation {
  return {
    method,
    path,
    name: `${method}_${path}`,
  } as ServiceOperation;
}

const getFilesOp = createMockOperation('get', '/files/{id}');
const postFilesOp = createMockOperation('post', '/files');
const getUsersOp = createMockOperation('get', '/users');
const defaultClientFns = [['createAPIClient', { callbacks: ['all'] }]] as const;

describe('operationCallbacks', () => {
  it('classifies operations into read-only, queryable-write, and mutation kinds', () => {
    expect(getOperationCallbackKind(getFilesOp, false)).toBe('read-only');
    expect(getOperationCallbackKind(getFilesOp, true)).toBe('read-only');
    expect(getOperationCallbackKind(postFilesOp, false)).toBe('mutation');
    expect(getOperationCallbackKind(postFilesOp, true)).toBe('queryable-write');
  });

  it('returns supported callback sets and checks callback support per operation kind', () => {
    const sets = createOperationCallbackSets(true);

    expect(getOperationSupportedCallbackSets(getFilesOp, sets, false)).toEqual([
      new Set(['operationInvokeFn']),
      sets.query,
    ]);
    expect(getOperationSupportedCallbackSets(postFilesOp, sets, false)).toEqual(
      [new Set(['operationInvokeFn']), sets.mutation]
    );
    expect(getOperationSupportedCallbackSets(postFilesOp, sets, true)).toEqual([
      new Set(['operationInvokeFn']),
      sets.query,
      sets.mutation,
    ]);

    expect(
      isCallbackSupportedByOperation(getFilesOp, 'queryOptions', sets, false)
    ).toBe(true);
    expect(
      isCallbackSupportedByOperation(getFilesOp, 'mutationOptions', sets, false)
    ).toBe(false);
    expect(
      isCallbackSupportedByOperation(postFilesOp, 'queryOptions', sets, false)
    ).toBe(false);
    expect(
      isCallbackSupportedByOperation(postFilesOp, 'queryOptions', sets, true)
    ).toBe(true);
    expect(
      isCallbackSupportedByOperation(
        postFilesOp,
        'operationInvokeFn',
        sets,
        false
      )
    ).toBe(true);
  });

  it('collects only callbacks emitted across generated operations', () => {
    const { resolveIncludedCallbacks: perOperationResolver } =
      resolveFilteredCallbacks({
        filterCallbacks: [
          'none',
          'get /files/** => queryOptions',
          'post /files/** => mutationOptions',
        ],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [getFilesOp, postFilesOp, getUsersOp],
      });

    expect(
      collectGeneratedCallbackNames({
        operations: [getFilesOp, postFilesOp, getUsersOp],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: perOperationResolver,
      })
    ).toEqual(['mutationOptions', 'queryOptions']);

    // Read-only operations omit mutation callbacks even without --filter-callbacks
    const readOnlyCallbacks = collectGeneratedCallbackNames({
      operations: [getFilesOp],
      imperativeQuery: false,
      queryableWriteOperations: false,
      resolveIncludedCallbacks: undefined,
    });
    expect(readOnlyCallbacks).toContain('operationInvokeFn');
    expect(readOnlyCallbacks).toContain('queryOptions');
    expect(readOnlyCallbacks).not.toContain('useMutation');
    expect(readOnlyCallbacks).not.toContain('mutationOptions');
    expect(readOnlyCallbacks).not.toContain('query');

    // --filter-callbacks none collects empty array
    const { resolveIncludedCallbacks: noneResolver } = resolveFilteredCallbacks(
      {
        filterCallbacks: ['none'],
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: defaultClientFns,
        operations: [getFilesOp, postFilesOp],
      }
    );
    expect(
      collectGeneratedCallbackNames({
        operations: [getFilesOp, postFilesOp],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: noneResolver,
      })
    ).toEqual([]);

    // queryableWriteOperations includes query callbacks on write-only operations
    const queryableWriteCallbacks = collectGeneratedCallbackNames({
      operations: [postFilesOp],
      imperativeQuery: true,
      queryableWriteOperations: true,
      resolveIncludedCallbacks: undefined,
    });
    expect(queryableWriteCallbacks).toContain('queryOptions');
    expect(queryableWriteCallbacks).toContain('mutationOptions');

    // Empty operation lists emit no callbacks regardless of filter resolver
    expect(
      collectGeneratedCallbackNames({
        operations: [],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: undefined,
      })
    ).toEqual([]);
    expect(
      collectGeneratedCallbackNames({
        operations: [],
        imperativeQuery: true,
        queryableWriteOperations: false,
        resolveIncludedCallbacks: noneResolver,
      })
    ).toEqual([]);
  });
});
