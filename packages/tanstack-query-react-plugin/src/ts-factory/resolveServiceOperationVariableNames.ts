import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { createServicePathMatch } from '@openapi-qraft/plugin/lib/createServicePathMatch';
import { parseOperationGlobs } from '@openapi-qraft/plugin/lib/parseOperationGlobs';
import { splitCommaSeparatedGlobs } from '@openapi-qraft/plugin/lib/splitCommaSeparatedGlobs';
import camelCase from 'camelcase';
import ts from 'typescript';
import { getOperationCallbackKind } from '../lib/operationCallbacks.js';
import {
  getOperationVariableNames,
  reservedBindingNames,
} from './getOperationVariableNames.js';
import {
  createServicesMutationOperationNodes,
  createServicesQueryOperationNodes,
} from './serviceOperationNodes.js';

export type ParametersWrapperConfig = {
  type: string;
  import: string;
};

export type OperationParametersTypeOption = Record<
  string,
  ParametersWrapperConfig
>;

export type ResolveServiceOperationVariableNamesOptions = {
  queryableWriteOperations?: boolean;
  operationParametersTypeWrapper?: OperationParametersTypeOption;
  imperativeQuery?: boolean;
};

/**
 * Resolves safe exported variable names for every operation in a service,
 * avoiding collisions with JavaScript reserved words, service exports, schema
 * imports, and imported helper/wrapper types.
 */
export const resolveServiceOperationVariableNames = (
  service: { typeName: string; variableName: string },
  operations: ServiceOperation[],
  options: ResolveServiceOperationVariableNamesOptions = {}
): Map<string, string> => {
  const moduleTypeImports = getModuleTypeImports(operations, {
    queryableWriteOperations: Boolean(options.queryableWriteOperations),
    imperativeQuery: options.imperativeQuery,
  });
  const parameterWrapperImports = getOperationParametersWrapperImports(
    operations,
    options.operationParametersTypeWrapper
  );

  return getOperationVariableNames(
    operations.map((operation) => operation.name),
    [
      service.variableName,
      service.typeName,
      'paths',
      'QraftServiceOperation',
      ...Object.values(moduleTypeImports).flat(),
      ...Object.values(parameterWrapperImports).flat(),
    ]
  );
};

export type ServiceOperationSchemaNames = {
  variableName: string;
  typeName: string;
};

/**
 * Resolves guaranteed-unique local schema variable names (`<op>Schema`) and
 * non-exported schema type alias names (`<Op>Schema`) for every operation in a service,
 * avoiding collisions with reserved keywords, service exports, imported identifiers,
 * exported operation variable names, other operation type aliases, and other operations.
 *
 * @returns Map from operation name to resolved schema variable and type alias names.
 */
export function resolveServiceOperationSchemaNames(
  service: { typeName: string; variableName: string },
  operations: ServiceOperation[],
  operationVariableNames: ReadonlyMap<string, string>,
  options: ResolveServiceOperationVariableNamesOptions & {
    reservedTypeNames?: Iterable<string>;
  } = {}
): Map<string, ServiceOperationSchemaNames> {
  const moduleTypeImports = getModuleTypeImports(operations, {
    queryableWriteOperations: Boolean(options.queryableWriteOperations),
    imperativeQuery: options.imperativeQuery,
  });
  const parameterWrapperImports = getOperationParametersWrapperImports(
    operations,
    options.operationParametersTypeWrapper
  );

  const sharedReservedNames = [
    ...reservedBindingNames,
    service.variableName,
    service.typeName,
    'paths',
    'QraftServiceOperation',
    ...Object.values(moduleTypeImports).flat(),
    ...Object.values(parameterWrapperImports).flat(),
    ...operationVariableNames.values(),
  ];

  const baseVariableNames = operations.map((operation) =>
    toSafeSchemaIdentifier(operation.name, { pascalCase: false })
  );
  const baseTypeNames = operations.map((operation) =>
    toSafeSchemaIdentifier(operation.name, { pascalCase: true })
  );

  const resolvedVariableNames = allocateUniqueIdentifiers(
    baseVariableNames,
    sharedReservedNames
  );
  const resolvedTypeNames = allocateUniqueIdentifiers(baseTypeNames, [
    ...sharedReservedNames,
    ...(options.reservedTypeNames ?? []),
  ]);

  const result = new Map<string, ServiceOperationSchemaNames>();

  for (let i = 0; i < operations.length; i++) {
    result.set(operations[i].name, {
      variableName: resolvedVariableNames[i],
      typeName: resolvedTypeNames[i],
    });
  }

  return result;
}

function toSafeSchemaIdentifier(
  operationName: string,
  options: { pascalCase: boolean }
): string {
  const raw = camelCase(`${operationName}-Schema`, {
    pascalCase: options.pascalCase,
  });
  const sanitized = raw.replace(/[^a-zA-Z0-9_$]/g, '');
  const fallback = options.pascalCase ? 'OperationSchema' : 'operationSchema';

  if (!sanitized || sanitized === 'Schema' || sanitized === 'schema') {
    return fallback;
  }

  return /^[0-9]/.test(sanitized) ? `_${sanitized}` : sanitized;
}

function allocateUniqueIdentifiers(
  baseNames: string[],
  reservedNames: Iterable<string>
): string[] {
  const allBaseNames = new Set(baseNames);
  const usedNames = new Set(reservedNames);

  return baseNames.map((baseName) => {
    let candidate = baseName;

    if (usedNames.has(candidate)) {
      let suffix = 2;
      do {
        candidate = `${baseName}${suffix++}`;
      } while (usedNames.has(candidate) || allBaseNames.has(candidate));
    }

    usedNames.add(candidate);
    return candidate;
  });
}

/**
 * @private
 * Checks if an operation matches the operationParametersTypeWrapper patterns.
 * @param operation - The operation to check
 * @param operationParametersTypeWrapper - An object with pattern -> config mapping
 * @returns ParametersWrapperConfig if the operation should use ParametersWrapper, null otherwise
 */
export const shouldUseParametersWrapper = (
  operation: ServiceOperation,
  operationParametersTypeWrapper: OperationParametersTypeOption | undefined
): ParametersWrapperConfig | null => {
  if (!operationParametersTypeWrapper) return null;

  for (const [pattern, config] of Object.entries(
    operationParametersTypeWrapper
  )) {
    const { pathGlobs, methods } = parseOperationGlobs(pattern);

    // Check if method matches
    if (methods && !methods.includes(operation.method)) continue;

    // Check if path matches
    const pathGlobsArray = splitCommaSeparatedGlobs(pathGlobs);
    const isPathMatch = createServicePathMatch(pathGlobsArray);
    if (!isPathMatch(operation.path)) continue;

    // Operation matches this pattern
    return config;
  }

  return null;
};

/**
 * Collects custom parameter wrapper type imports referenced by the given operations.
 */
export const getOperationParametersWrapperImports = (
  operations: ServiceOperation[],
  operationParametersTypeWrapper: OperationParametersTypeOption | undefined
): Record<string, string[]> => {
  const importsMap: Record<string, string[]> = {};
  if (!operationParametersTypeWrapper) return importsMap;

  for (const operation of operations) {
    const wrapperConfig = shouldUseParametersWrapper(
      operation,
      operationParametersTypeWrapper
    );

    // Collect imports if wrapper config is provided and has import path
    if (wrapperConfig?.import) {
      importsMap[wrapperConfig.import] ??= [];
      if (!importsMap[wrapperConfig.import].includes(wrapperConfig.type)) {
        importsMap[wrapperConfig.import].push(wrapperConfig.type);
      }
    }
  }

  return importsMap;
};

const moduleTypeImportsCache = new Map<string, Record<string, string[]>>();

const cloneModuleTypeImports = (
  imports: Record<string, string[]>
): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(imports).map(([moduleName, specifiers]) => [
      moduleName,
      [...specifiers],
    ])
  );

/**
 * Returns a list of all the modules that are imported by the operations.
 * @param operations The list of service operations to analyze
 * @param options Options for controlling module imports generation.
 * @returns Record<moduleName, importSpecifierNames[]>
 */
export const getModuleTypeImports = (
  operations: ServiceOperation[],
  options: Pick<
    ResolveServiceOperationVariableNamesOptions,
    'queryableWriteOperations' | 'imperativeQuery'
  >
): Record<string, string[]> => {
  let hasReadOnly = false;
  let hasQueryableWrite = false;
  let hasMutation = false;
  const queryableWriteOperations = Boolean(options.queryableWriteOperations);

  for (const operation of operations) {
    switch (getOperationCallbackKind(operation, queryableWriteOperations)) {
      case 'read-only':
        hasReadOnly = true;
        break;
      case 'queryable-write':
        hasQueryableWrite = true;
        break;
      case 'mutation':
        hasMutation = true;
        break;
    }
  }

  const cacheKey = `${hasReadOnly}:${hasQueryableWrite}:${hasMutation}:${Boolean(options.imperativeQuery)}`;
  const cached = moduleTypeImportsCache.get(cacheKey);

  if (cached) {
    return cloneModuleTypeImports(cached);
  }

  const nodes = [];

  if (hasReadOnly || hasQueryableWrite) {
    nodes.push(
      ...createServicesQueryOperationNodes({
        omitOperationQueryFnNodes: !hasReadOnly,
        imperativeQuery: options.imperativeQuery,
      })
    );
  }

  if (hasQueryableWrite || hasMutation) {
    nodes.push(...createServicesMutationOperationNodes());
  }

  const result = nodes
    .map((node) =>
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.importClause?.isTypeOnly &&
      node.importClause.namedBindings &&
      ts.isNamedImports(node.importClause.namedBindings)
        ? {
            module: node.moduleSpecifier.text,
            imports: node.importClause.namedBindings.elements
              .filter(ts.isImportSpecifier)
              .map((specifier) => specifier.name.text),
          }
        : undefined
    )
    .reduce<Record<string, string[]>>((acc, item) => {
      if (!item) return acc;
      if (!acc[item.module])
        acc[item.module] = item.imports.filter(arrayFilterUniqueCallback);
      else
        acc[item.module] = [...acc[item.module], ...item.imports].filter(
          arrayFilterUniqueCallback
        );

      acc[item.module].sort();

      return acc;
    }, {});

  moduleTypeImportsCache.set(cacheKey, result);

  return cloneModuleTypeImports(result);
};

function arrayFilterUniqueCallback<T>(value: T, index: number, self: T[]) {
  return self.indexOf(value) === index;
}
