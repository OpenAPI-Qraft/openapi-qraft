import ts from 'typescript';
import {
  createServicesMutationOperationNodes,
  createServicesQueryOperationNodes,
} from './serviceOperationNodes.js';

let cachedQueryCallbacksImperative: readonly string[] | undefined;
let cachedQueryCallbacksNonImperative: readonly string[] | undefined;
let cachedMutationCallbacks: readonly string[] | undefined;
let cachedOperationCallbacksImperative: readonly string[] | undefined;
let cachedOperationCallbacksNonImperative: readonly string[] | undefined;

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
      'operationInvokeFn',
      ...getAllAvailableCallbackNames({ imperativeQuery: true }),
    ]);
    return cachedOperationCallbacksImperative;
  }

  cachedOperationCallbacksNonImperative ??= Object.freeze([
    'operationInvokeFn',
    ...getAllAvailableCallbackNames({ imperativeQuery: false }),
  ]);
  return cachedOperationCallbacksNonImperative;
}

/**
 * Returns a list of all available callback function names.
 *
 * @returns Sorted array of unique query and mutation callback names.
 */
export function getAllAvailableCallbackNames({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): string[] {
  const queryMethodNames = getAvailableQueryCallbackNames({ imperativeQuery });
  const mutationMethodNames = getAvailableMutationCallbackNames();

  return [...new Set([...queryMethodNames, ...mutationMethodNames])].sort();
}

/**
 * Returns a list of available query callback method names.
 *
 * @returns Sorted array of unique query callback names.
 */
export function getAvailableQueryCallbackNames({
  imperativeQuery = true,
}: {
  imperativeQuery?: boolean;
} = {}): string[] {
  if (imperativeQuery) {
    cachedQueryCallbacksImperative ??= extractMethodNamesFromInterfaces(
      createServicesQueryOperationNodes({
        omitOperationQueryFnNodes: true,
        imperativeQuery: true,
      })
    ).sort();
    return [...cachedQueryCallbacksImperative];
  }

  cachedQueryCallbacksNonImperative ??= extractMethodNamesFromInterfaces(
    createServicesQueryOperationNodes({
      omitOperationQueryFnNodes: true,
      imperativeQuery: false,
    })
  ).sort();
  return [...cachedQueryCallbacksNonImperative];
}

/**
 * Returns a list of available mutation callback method names.
 *
 * @returns Sorted array of unique mutation callback names.
 */
export function getAvailableMutationCallbackNames(): string[] {
  cachedMutationCallbacks ??= extractMethodNamesFromInterfaces(
    createServicesMutationOperationNodes()
  ).sort();
  return [...cachedMutationCallbacks];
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
