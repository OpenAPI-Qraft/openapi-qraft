import { QraftCliError } from '@qraft/plugin';
import { ServiceOperation } from './open-api/OpenAPIService.js';
import { splitCommaSeparatedGlobs } from './splitCommaSeparatedGlobs.js';

export type OperationGlobMethods = ServiceOperation['method'];

export const supportedOperationMethods: readonly OperationGlobMethods[] =
  Object.freeze(
    Object.values({
      get: 'get',
      post: 'post',
      put: 'put',
      patch: 'patch',
      delete: 'delete',
      options: 'options',
      head: 'head',
      trace: 'trace',
    } satisfies { [Method in OperationGlobMethods]: Method })
  );

const supportedOperationMethodSet: ReadonlySet<string> = new Set(
  supportedOperationMethods
);

/**
 * Parses an operation glob expression into normalized HTTP methods and comma-separated path globs.
 *
 * @param operationFullGlobs - Operation pattern, e.g. `post /**`, `/**,/foo/bar`, or `!/internal/**`.
 * @returns Object containing `pathGlobs` and sorted `methods` (or `undefined` when no methods are specified).
 * @throws {Error} When any specified HTTP method is not a supported OpenAPI operation method.
 *
 * @example
 * ```ts
 * parseOperationGlobs('post /**');
 * parseOperationGlobs('patch,put /foo/bar');
 * ```
 */
export function parseOperationGlobs(operationFullGlobs: string): {
  methods: OperationGlobMethods[] | undefined;
  pathGlobs: string;
} {
  const pathStartIndex = Math.max(0, operationFullGlobs.search(/!?\//));
  const methodsGlobsRaw = operationFullGlobs.slice(0, pathStartIndex);

  const methodTokens = methodsGlobsRaw
    .split(',')
    .map((method) => method.trim().toLowerCase())
    .filter(Boolean);

  const methods: OperationGlobMethods[] = [];
  const invalidMethods: string[] = [];

  for (const methodToken of methodTokens) {
    if (isSupportedOperationMethod(methodToken)) {
      if (!methods.includes(methodToken)) {
        methods.push(methodToken);
      }
    } else if (!invalidMethods.includes(methodToken)) {
      invalidMethods.push(methodToken);
    }
  }

  if (invalidMethods.length > 0) {
    throw new QraftCliError(
      `Invalid HTTP method${invalidMethods.length > 1 ? 's' : ''}: ${invalidMethods.map((method) => `'${method}'`).join(', ')} in '${operationFullGlobs}'. Supported methods: ${supportedOperationMethods.join(', ')}.`,
      { code: 'ERR_INVALID_OPERATION_GLOB' }
    );
  }

  methods.sort(sortSupportedMethods);

  return {
    methods: methods.length ? methods : undefined,
    pathGlobs: splitCommaSeparatedGlobs(
      operationFullGlobs.slice(pathStartIndex)
    ).join(','),
  };
}

/**
 * Type guard checking whether a string is a supported OpenAPI HTTP operation method.
 *
 * @param operationRaw - Lowercase method candidate string.
 * @returns `true` if `operationRaw` is a supported {@link OperationGlobMethods}, otherwise `false`.
 */
function isSupportedOperationMethod(
  operationRaw: string
): operationRaw is OperationGlobMethods {
  return supportedOperationMethodSet.has(operationRaw);
}

function sortSupportedMethods(
  a: OperationGlobMethods,
  b: OperationGlobMethods
): number {
  return (
    supportedOperationMethods.indexOf(a) - supportedOperationMethods.indexOf(b)
  );
}
