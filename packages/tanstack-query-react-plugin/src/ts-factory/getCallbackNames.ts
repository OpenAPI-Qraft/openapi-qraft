import ts from 'typescript';
import {
  createServicesMutationOperationNodes,
  createServicesQueryOperationNodes,
} from './serviceOperationNodes.js';

export const OPERATION_INVOKE_CALLBACK_NAME = 'operationInvokeFn';

let cachedQueryCallbacksImperative: readonly string[] | undefined;
let cachedQueryCallbacksNonImperative: readonly string[] | undefined;
let cachedMutationCallbacks: readonly string[] | undefined;
let cachedAllAvailableCallbacksImperative: readonly string[] | undefined;
let cachedAllAvailableCallbacksNonImperative: readonly string[] | undefined;
let cachedOperationCallbacksImperative: readonly string[] | undefined;
let cachedOperationCallbacksNonImperative: readonly string[] | undefined;

let cachedQueryCallbackSetImperative: ReadonlySet<string> | undefined;
let cachedQueryCallbackSetNonImperative: ReadonlySet<string> | undefined;
let cachedMutationCallbackSet: ReadonlySet<string> | undefined;
let cachedOperationCallbackSetImperative: ReadonlySet<string> | undefined;
let cachedOperationCallbackSetNonImperative: ReadonlySet<string> | undefined;

/**
 * Deduplicates and orders operation callback names canonically:
 * `'operationInvokeFn'` first (when present), followed by remaining names in lexicographical order.
 *
 * @returns Deduplicated, canonically ordered array of callback names.
 */
export function orderOperationCallbackNames(
  callbackNames: Iterable<string>
): string[] {
  const uniqueCallbacks = new Set(callbackNames);
  const ordered = [...uniqueCallbacks].sort();

  if (!uniqueCallbacks.has(OPERATION_INVOKE_CALLBACK_NAME)) {
    return ordered;
  }

  return [
    OPERATION_INVOKE_CALLBACK_NAME,
    ...ordered.filter((name) => name !== OPERATION_INVOKE_CALLBACK_NAME),
  ];
}

/**
 * Returns a list of all operation callback names, including `'operationInvokeFn'`.
 *
 * @returns Cached readonly array of operation callback names with `'operationInvokeFn'` first, followed by sorted query and mutation callback names.
 */
export function getOperationCallbackNames({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): readonly string[] {
  if (imperativeQuery) {
    cachedOperationCallbacksImperative ??= Object.freeze([
      OPERATION_INVOKE_CALLBACK_NAME,
      ...getAllAvailableCallbackNames({ imperativeQuery: true }),
    ]);
    return cachedOperationCallbacksImperative;
  }

  cachedOperationCallbacksNonImperative ??= Object.freeze([
    OPERATION_INVOKE_CALLBACK_NAME,
    ...getAllAvailableCallbackNames({ imperativeQuery: false }),
  ]);
  return cachedOperationCallbacksNonImperative;
}

/**
 * Returns a cached set of all operation callback names, including `'operationInvokeFn'`.
 *
 * @returns Cached readonly set of operation callback names.
 */
export function getOperationCallbackNameSet({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): ReadonlySet<string> {
  if (imperativeQuery) {
    cachedOperationCallbackSetImperative ??= new Set(
      getOperationCallbackNames({ imperativeQuery: true })
    );
    return cachedOperationCallbackSetImperative;
  }

  cachedOperationCallbackSetNonImperative ??= new Set(
    getOperationCallbackNames({ imperativeQuery: false })
  );
  return cachedOperationCallbackSetNonImperative;
}

/**
 * Returns a list of all available callback function names.
 *
 * @returns Cached sorted readonly array of unique query and mutation callback names.
 */
export function getAllAvailableCallbackNames({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): readonly string[] {
  if (imperativeQuery) {
    cachedAllAvailableCallbacksImperative ??= Object.freeze(
      [
        ...new Set([
          ...getAvailableQueryCallbackNames({ imperativeQuery: true }),
          ...getAvailableMutationCallbackNames(),
        ]),
      ].sort()
    );
    return cachedAllAvailableCallbacksImperative;
  }

  cachedAllAvailableCallbacksNonImperative ??= Object.freeze(
    [
      ...new Set([
        ...getAvailableQueryCallbackNames({ imperativeQuery: false }),
        ...getAvailableMutationCallbackNames(),
      ]),
    ].sort()
  );
  return cachedAllAvailableCallbacksNonImperative;
}

/**
 * Returns a list of available query callback method names.
 *
 * @returns Cached sorted readonly array of unique query callback names.
 */
export function getAvailableQueryCallbackNames({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): readonly string[] {
  if (imperativeQuery) {
    cachedQueryCallbacksImperative ??= Object.freeze(
      extractMethodNamesFromInterfaces(
        createServicesQueryOperationNodes({
          omitOperationQueryFnNodes: true,
          imperativeQuery: true,
        })
      ).sort()
    );
    return cachedQueryCallbacksImperative;
  }

  cachedQueryCallbacksNonImperative ??= Object.freeze(
    extractMethodNamesFromInterfaces(
      createServicesQueryOperationNodes({
        omitOperationQueryFnNodes: true,
        imperativeQuery: false,
      })
    ).sort()
  );
  return cachedQueryCallbacksNonImperative;
}

/**
 * Returns a cached set of available query callback method names.
 *
 * @returns Cached readonly set of unique query callback names.
 */
export function getAvailableQueryCallbackNameSet({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): ReadonlySet<string> {
  if (imperativeQuery) {
    cachedQueryCallbackSetImperative ??= new Set(
      getAvailableQueryCallbackNames({ imperativeQuery: true })
    );
    return cachedQueryCallbackSetImperative;
  }

  cachedQueryCallbackSetNonImperative ??= new Set(
    getAvailableQueryCallbackNames({ imperativeQuery: false })
  );
  return cachedQueryCallbackSetNonImperative;
}

/**
 * Returns a list of available mutation callback method names.
 *
 * @returns Cached sorted readonly array of unique mutation callback names.
 */
export function getAvailableMutationCallbackNames(): readonly string[] {
  cachedMutationCallbacks ??= Object.freeze(
    extractMethodNamesFromInterfaces(
      createServicesMutationOperationNodes()
    ).sort()
  );
  return cachedMutationCallbacks;
}

/**
 * Returns a cached set of available mutation callback method names.
 *
 * @returns Cached readonly set of unique mutation callback names.
 */
export function getAvailableMutationCallbackNameSet(): ReadonlySet<string> {
  cachedMutationCallbackSet ??= new Set(getAvailableMutationCallbackNames());
  return cachedMutationCallbackSet;
}

/**
 * Extracts method names from interfaces in AST nodes.
 */
function extractMethodNamesFromInterfaces(nodes: ts.Node[]): string[] {
  const methodNames: string[] = [];

  // Recursive traversal to find interfaces
  function visitNode(node: ts.Node) {
    if (ts.isInterfaceDeclaration(node)) {
      // Extract method names from interface members
      node.members.forEach((member) => {
        if (ts.isMethodSignature(member) && ts.isIdentifier(member.name)) {
          methodNames.push(member.name.text);
        }
      });
    }

    ts.forEachChild(node, visitNode);
  }

  nodes.forEach(visitNode);

  return [...new Set(methodNames)];
}
