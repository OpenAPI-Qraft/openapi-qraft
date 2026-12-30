import type { CallbackFilterResolver } from '../lib/operationCallbacks.js';
import type { OverrideImportType } from './OverrideImportType.js';
import type {
  OperationParametersTypeOption,
  ServiceOperationSchemaNames,
} from './resolveServiceOperationVariableNames.js';
import { isReadOnlyOperation } from '@openapi-qraft/plugin/lib/isReadOnlyOperation';
import { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import camelCase from 'camelcase';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../lib/createOperationCommonTSDoc.js';
import { getOperationCallbackKind } from '../lib/operationCallbacks.js';
import { DeprecatedTanStackQueryMethod } from '../lib/resolveTanStackQueryVersion.js';
import {
  createObjectLiteralPropertyName,
  createPropertyName,
  isValidIdentifierName,
} from './createPropertyName.js';
import { filterUnusedTypes } from './filterUnusedTypes.js';
import {
  getAvailableQueryCallbackNameSet,
  OPERATION_INVOKE_CALLBACK_NAME,
} from './getCallbackNames.js';
import { getOverriddenImportDeclarationsFactory } from './getOverriddenImportDeclarationsFactory.js';
import {
  getModuleTypeImports,
  getOperationParametersWrapperImports,
  resolveServiceOperationSchemaNames,
  resolveServiceOperationVariableNames,
  shouldUseParametersWrapper,
} from './resolveServiceOperationVariableNames.js';
import {
  createServicesMutationOperationNodes,
  createServicesQueryOperationNodes,
} from './serviceOperationNodes.js';
import { createMultilineComment } from './tsdoc/createMultilineComment.js';
import { createOperationMethodTSDocExample } from './tsdoc/createOperationMethodTSDocExample.js';

const factory = ts.factory;

export type ServiceObjectExportsMode = 'deprecated' | 'true' | 'false';

export type ServiceFactoryOptions = {
  openapiTypesImportPath: string;
  queryableWriteOperations: boolean;
  operationParametersTypeWrapper: OperationParametersTypeOption | undefined;
  imperativeQuery?: boolean;
  deprecatedMethods?: ReadonlySet<DeprecatedTanStackQueryMethod>;
  exportServiceObject?: ServiceObjectExportsMode;
  isolatedDeclarations?: boolean;
  resolveIncludedCallbacks?: CallbackFilterResolver;
};

type Service = { name: string; typeName: string; variableName: string };

type ResolvedOperationCallbackConfig = {
  includedCallbacks: ReadonlySet<string> | undefined;
  useSeparateParameters: boolean;
};

export const getServiceFactory = (
  service: Service,
  operations: ServiceOperation[],
  options: ServiceFactoryOptions,
  serviceImportTypeOverrides:
    | OverrideImportType[keyof OverrideImportType]
    | undefined
): ts.Node[][] => {
  const allModuleTypeImports = getModuleTypeImports(operations, options);
  const availableQueryCallbacks: ReadonlySet<string> | undefined =
    options.queryableWriteOperations && options.resolveIncludedCallbacks
      ? getAvailableQueryCallbackNameSet({
          imperativeQuery: Boolean(options.imperativeQuery),
        })
      : undefined;
  const operationCallbackConfigs = new Map<
    ServiceOperation,
    ResolvedOperationCallbackConfig
  >(
    operations.map((operation) => {
      const includedCallbacks = options.resolveIncludedCallbacks?.(operation);
      return [
        operation,
        {
          includedCallbacks,
          useSeparateParameters: isSeparateParametersOperation(
            operation,
            includedCallbacks,
            options,
            availableQueryCallbacks
          ),
        },
      ];
    })
  );
  const operationVariableNames = resolveServiceOperationVariableNames(
    service,
    operations,
    options
  );
  const operationSchemaNames = resolveServiceOperationSchemaNames(
    service,
    operations,
    operationVariableNames,
    {
      ...options,
      reservedTypeNames: getReservedOperationTypeNames(
        operations,
        operationCallbackConfigs
      ),
    }
  );
  const operationsTypesResult = getOperationsTypes(
    operations,
    options,
    operationCallbackConfigs,
    operationSchemaNames
  );
  const operationVariableSections = operations.map((operation) =>
    getServiceOperationVariableFactory(
      service.typeName,
      operation,
      operationVariableNames.get(operation.name)!,
      operationSchemaNames.get(operation.name)!
    )
  );

  const exportServiceObject = options.exportServiceObject ?? 'deprecated';

  const serviceVariable =
    exportServiceObject === 'false'
      ? null
      : getServiceVariableFactory(
          service,
          operations,
          operationVariableNames,
          exportServiceObject,
          Boolean(options.isolatedDeclarations)
        );

  const mainSections: ts.Node[][] = [
    [
      getServiceInterfaceFactory(
        service,
        operations,
        options,
        operationCallbackConfigs,
        operationSchemaNames
      ),
    ],
    ...operationVariableSections,
    ...(serviceVariable ? [[serviceVariable]] : []),
    ...operationsTypesResult.sections,
  ];

  const moduleTypeImports = filterUnusedTypes(
    allModuleTypeImports,
    mainSections.flat()
  );

  // Add ParametersWrapper imports
  for (const [importPath, types] of Object.entries(
    operationsTypesResult.imports
  )) {
    if (!moduleTypeImports[importPath]) {
      moduleTypeImports[importPath] = [];
    }
    for (const type of types) {
      if (!moduleTypeImports[importPath].includes(type)) {
        moduleTypeImports[importPath].push(type);
      }
    }
  }

  if (operations.length > 0) {
    moduleTypeImports['@openapi-qraft/tanstack-query-react-types'] ??= [];
    if (
      !moduleTypeImports['@openapi-qraft/tanstack-query-react-types'].includes(
        'QraftServiceOperation'
      )
    ) {
      moduleTypeImports['@openapi-qraft/tanstack-query-react-types'].push(
        'QraftServiceOperation'
      );
    }
  }

  const importNodes = [
    getOpenAPISchemaImportsFactory(options.openapiTypesImportPath),
    ...getServiceOperationImportsFactory(
      moduleTypeImports,
      serviceImportTypeOverrides
    ),
  ];

  return [importNodes, ...mainSections];
};

const getOpenAPISchemaImportsFactory = (schemaTypesPath: string) => {
  const factory = ts.factory;

  return factory.createImportDeclaration(
    undefined,
    factory.createImportClause(
      true,
      undefined,
      factory.createNamedImports([
        factory.createImportSpecifier(
          false,
          undefined,
          factory.createIdentifier('paths')
        ),
      ])
    ),
    factory.createStringLiteral(schemaTypesPath)
  );
};

const getServiceOperationImportsFactory = (
  moduleImports: Record<string, string[]>,
  serviceImportTypeOverrides:
    | OverrideImportType[keyof OverrideImportType]
    | undefined
) => {
  const factory = ts.factory;

  const standardImports = Object.entries(moduleImports)
    .map(([moduleName, importSpecifierNames]) => {
      const filteredSpecifiers = serviceImportTypeOverrides?.[moduleName]
        ? importSpecifierNames.filter(
            (specifier) => !serviceImportTypeOverrides[moduleName][specifier]
          )
        : importSpecifierNames;

      if (!filteredSpecifiers.length) return null;

      return factory.createImportDeclaration(
        undefined,
        factory.createImportClause(
          true,
          undefined,
          factory.createNamedImports(
            filteredSpecifiers.map((specifier) =>
              factory.createImportSpecifier(
                false,
                undefined,
                factory.createIdentifier(specifier)
              )
            )
          )
        ),
        factory.createStringLiteral(moduleName)
      );
    })
    .filter((importDecl) => !!importDecl);

  const customImports = serviceImportTypeOverrides
    ? getOverriddenImportDeclarationsFactory(
        moduleImports,
        serviceImportTypeOverrides
      )
    : [];

  return [...standardImports, ...customImports];
};

const getServiceInterfaceFactory = (
  service: Service,
  operations: ServiceOperation[],
  options: Pick<
    ServiceFactoryOptions,
    'queryableWriteOperations' | 'imperativeQuery' | 'deprecatedMethods'
  >,
  operationCallbackConfigs: ReadonlyMap<
    ServiceOperation,
    ResolvedOperationCallbackConfig
  >,
  operationSchemaNames: ReadonlyMap<string, ServiceOperationSchemaNames>
) => {
  return factory.createInterfaceDeclaration(
    [factory.createToken(ts.SyntaxKind.ExportKeyword)],
    factory.createIdentifier(service.typeName),
    undefined,
    undefined,
    operations.map((operation) =>
      getServiceInterfaceOperationFactory(
        operation,
        service,
        options,
        operationCallbackConfigs.get(operation)!,
        operationSchemaNames.get(operation.name)!.typeName
      )
    )
  );
};

const getServiceInterfaceOperationFactory = (
  operation: ServiceOperation,
  service: Service,
  options: Pick<
    ServiceFactoryOptions,
    'queryableWriteOperations' | 'imperativeQuery' | 'deprecatedMethods'
  >,
  { includedCallbacks, useSeparateParameters }: ResolvedOperationCallbackConfig,
  operationSchemaTypeName: string
) => {
  const operationMethodNodes = filterOperationMethodNodes(
    getMethodSignatureNodes(getOperationNodes(operation, options)),
    includedCallbacks
  );

  operationMethodNodes.forEach((node) => {
    if (
      ts.isMethodSignature(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text
    ) {
      const operationCustomTSDoc = createOperationMethodTSDocExample(
        operation,
        {
          serviceVariableName: service.name,
          operationMethodName: node.name.text,
        },
        options
      );
      // Query and Mutation methods (hooks and QueryClient methods)
      ts.addSyntheticLeadingComment(
        node,
        ts.SyntaxKind.MultiLineCommentTrivia,
        createMultilineComment(
          operationCustomTSDoc
            ? operationCustomTSDoc
            : createOperationCommonTSDoc(operation)
        ),
        true
      );
    } else if (ts.isCallSignatureDeclaration(node)) {
      // Query and Mutation functions (invoke methods)
      ts.addSyntheticLeadingComment(
        node,
        ts.SyntaxKind.MultiLineCommentTrivia,
        createMultilineComment([...createOperationCommonTSDoc(operation)]),
        true
      );
    }
  });

  const node = factory.createPropertySignature(
    undefined,
    createPropertyName(operation.name),
    undefined,
    factory.createTypeLiteralNode([
      ...replaceGenericTypesWithOperationTypes(
        reduceAreAllOptionalConditionalTVariablesType(
          reduceAreAllOptionalConditionalTParamsType(
            operationMethodNodes,
            operation,
            options
          ),
          operation
        ),
        operation,
        useSeparateParameters,
        operationSchemaTypeName
      ),
      factory.createPropertySignature(
        undefined,
        factory.createIdentifier('schema'),
        undefined,
        factory.createTypeReferenceNode(operationSchemaTypeName, undefined)
      ),
      factory.createPropertySignature(
        undefined,
        factory.createIdentifier('types'),
        undefined,
        factory.createTypeLiteralNode(
          [
            factory.createPropertySignature(
              undefined,
              factory.createIdentifier('parameters'),
              undefined,
              factory.createTypeReferenceNode(
                getOperationParametersTypeName(
                  operation,
                  useSeparateParameters,
                  isReadOnlyOperation(operation) ? 'query' : 'mutation'
                ),
                undefined
              )
            ),
            factory.createPropertySignature(
              undefined,
              factory.createIdentifier('data'),
              undefined,
              factory.createTypeReferenceNode(
                getOperationDataTypeName(operation),
                undefined
              )
            ),
            factory.createPropertySignature(
              undefined,
              factory.createIdentifier('error'),
              undefined,
              factory.createTypeReferenceNode(
                getOperationErrorTypeName(operation),
                undefined
              )
            ),
            !isReadOnlyOperation(operation) || operation.requestBody
              ? factory.createPropertySignature(
                  undefined,
                  factory.createIdentifier('body'),
                  undefined,
                  factory.createTypeReferenceNode(
                    getOperationBodyTypeName(operation),
                    undefined
                  )
                )
              : undefined,
          ].filter((node) => !!node)
        )
      ),
    ])
  );

  addOperationTSDoc(node, operation);

  return node;
};

const getOperationResponseFactory = (
  operation: ServiceOperation,
  type: 'success' | 'errors'
) => {
  if (!operation[type])
    return factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);

  const responses = Object.entries(operation[type]);

  if (!responses.length)
    return factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);

  return factory.createUnionTypeNode(
    responses
      .map(([statusCode, mediaType]) => {
        if (mediaType === null)
          return factory.createLiteralTypeNode(factory.createNull());

        if (!mediaType)
          return factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);

        return mediaType.map((mediaTypeItem) =>
          factory.createIndexedAccessTypeNode(
            factory.createIndexedAccessTypeNode(
              factory.createIndexedAccessTypeNode(
                factory.createIndexedAccessTypeNode(
                  factory.createIndexedAccessTypeNode(
                    factory.createIndexedAccessTypeNode(
                      factory.createTypeReferenceNode(
                        factory.createIdentifier('paths'),
                        undefined
                      ),
                      factory.createLiteralTypeNode(
                        factory.createStringLiteral(operation.path)
                      )
                    ),
                    factory.createLiteralTypeNode(
                      factory.createStringLiteral(operation.method)
                    )
                  ),
                  factory.createLiteralTypeNode(
                    factory.createStringLiteral('responses')
                  )
                ),
                factory.createLiteralTypeNode(
                  factory.createStringLiteral(statusCode)
                )
              ),
              factory.createLiteralTypeNode(
                factory.createStringLiteral('content')
              )
            ),
            factory.createLiteralTypeNode(
              factory.createStringLiteral(mediaTypeItem)
            )
          )
        );
      })
      .flat()
  );
};

const getOperationBodyFactory = (operation: ServiceOperation) => {
  if (!operation.requestBody?.content)
    return factory.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword);

  const mediaTypes = Object.keys(operation.requestBody.content);

  return factory.createUnionTypeNode([
    ...mediaTypes.map((mediaType) =>
      factory.createIndexedAccessTypeNode(
        factory.createIndexedAccessTypeNode(
          (() => {
            const requestBodyNode = factory.createIndexedAccessTypeNode(
              factory.createIndexedAccessTypeNode(
                factory.createIndexedAccessTypeNode(
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('paths'),
                    undefined
                  ),
                  factory.createLiteralTypeNode(
                    factory.createStringLiteral(operation.path)
                  )
                ),
                factory.createLiteralTypeNode(
                  factory.createStringLiteral(operation.method)
                )
              ),
              factory.createLiteralTypeNode(
                factory.createStringLiteral('requestBody')
              )
            );

            if (!operation.requestBody?.required) {
              return factory.createTypeReferenceNode(
                factory.createIdentifier('NonNullable'),
                [requestBodyNode]
              );
            }

            return requestBodyNode;
          })(),
          factory.createLiteralTypeNode(factory.createStringLiteral('content'))
        ),
        factory.createLiteralTypeNode(factory.createStringLiteral(mediaType))
      )
    ),
    ...(mediaTypes.some((mediaType) => mediaType.includes('/form-data'))
      ? [factory.createTypeReferenceNode(factory.createIdentifier('FormData'))]
      : []),
  ]);
};

const createOperationParametersFactory = (
  operation: ServiceOperation,
  withRequestBody: boolean
) => {
  if (isReadOnlyOperation(operation) && !operation.parameters?.length) {
    return factory.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword);
  }

  const parametersNodes = operation.parameters?.length
    ? factory.createIndexedAccessTypeNode(
        factory.createIndexedAccessTypeNode(
          factory.createIndexedAccessTypeNode(
            factory.createTypeReferenceNode(
              factory.createIdentifier('paths'),
              undefined
            ),
            factory.createLiteralTypeNode(
              factory.createStringLiteral(operation.path)
            )
          ),
          factory.createLiteralTypeNode(
            factory.createStringLiteral(operation.method)
          )
        ),
        factory.createLiteralTypeNode(factory.createStringLiteral('parameters'))
      )
    : factory.createTypeLiteralNode(
        ['query', 'header', 'path'].map((name) =>
          factory.createPropertySignature(
            undefined,
            factory.createIdentifier(name),
            factory.createToken(ts.SyntaxKind.QuestionToken),
            factory.createKeywordTypeNode(ts.SyntaxKind.NeverKeyword)
          )
        )
      );

  if (!withRequestBody || !operation.requestBody) {
    return parametersNodes;
  }

  return factory.createIntersectionTypeNode([
    parametersNodes,
    factory.createTypeLiteralNode([
      factory.createPropertySignature(
        undefined,
        factory.createIdentifier('body'),
        operation.requestBody.required
          ? undefined
          : factory.createToken(ts.SyntaxKind.QuestionToken),
        factory.createTypeReferenceNode(
          factory.createIdentifier(getOperationBodyTypeName(operation)),
          undefined
        )
      ),
    ]),
  ]);
};

const createParametersWrapperTypeFactory = (
  operation: ServiceOperation,
  wrapperTypeName: string,
  operationSchemaTypeName: string
) => {
  return factory.createTypeReferenceNode(
    factory.createIdentifier(wrapperTypeName),
    [
      factory.createTypeReferenceNode(
        factory.createIdentifier(operationSchemaTypeName),
        undefined
      ),
      factory.createIndexedAccessTypeNode(
        factory.createIndexedAccessTypeNode(
          factory.createTypeReferenceNode(
            factory.createIdentifier('paths'),
            undefined
          ),
          factory.createLiteralTypeNode(
            factory.createStringLiteral(operation.path)
          )
        ),
        factory.createLiteralTypeNode(
          factory.createStringLiteral(operation.method)
        )
      ),
      factory.createTypeReferenceNode(
        factory.createIdentifier(getOperationDataTypeName(operation)),
        undefined
      ),
      factory.createTypeReferenceNode(
        factory.createIdentifier(getOperationErrorTypeName(operation)),
        undefined
      ),
    ]
  );
};

const getServiceVariableFactory = (
  service: Service,
  operations: ServiceOperation[],
  operationVariableNames: Map<string, string>,
  exportServiceObject: Exclude<ServiceObjectExportsMode, 'false'>,
  isolatedDeclarations: boolean
) => {
  const serviceTypeAnnotation = isolatedDeclarations
    ? factory.createTypeLiteralNode(
        operations.map((operation) => {
          const variableName = operationVariableNames.get(operation.name)!;

          return factory.createPropertySignature(
            [factory.createToken(ts.SyntaxKind.ReadonlyKeyword)],
            createPropertyName(operation.name),
            undefined,
            factory.createTypeQueryNode(
              factory.createIdentifier(variableName),
              undefined
            )
          );
        })
      )
    : undefined;

  const variableNode = factory.createVariableStatement(
    [factory.createToken(ts.SyntaxKind.ExportKeyword)],
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          factory.createIdentifier(service.variableName),
          undefined,
          serviceTypeAnnotation,
          factory.createAsExpression(
            factory.createObjectLiteralExpression(
              operations.map((operation) => {
                const variableName = operationVariableNames.get(
                  operation.name
                )!;

                return variableName === operation.name &&
                  operation.name !== '__proto__' &&
                  isValidIdentifierName(operation.name)
                  ? factory.createShorthandPropertyAssignment(operation.name)
                  : factory.createPropertyAssignment(
                      createObjectLiteralPropertyName(operation.name),
                      factory.createIdentifier(variableName)
                    );
              }),
              true
            ),
            factory.createTypeReferenceNode(
              factory.createIdentifier('const'),
              undefined
            )
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  );

  if (exportServiceObject === 'deprecated') {
    ts.addSyntheticLeadingComment(
      variableNode,
      ts.SyntaxKind.MultiLineCommentTrivia,
      createMultilineComment([
        '@deprecated Import individual operations directly from this module instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings.',
      ]),
      true
    );
  }

  return variableNode;
};

const getOperationsTypes = (
  operations: ServiceOperation[],
  options: Pick<ServiceFactoryOptions, 'operationParametersTypeWrapper'>,
  operationCallbackConfigs: ReadonlyMap<
    ServiceOperation,
    ResolvedOperationCallbackConfig
  >,
  operationSchemaNames: ReadonlyMap<string, ServiceOperationSchemaNames>
): { sections: ts.Node[][]; imports: Record<string, string[]> } => {
  const importsMap = getOperationParametersWrapperImports(
    operations,
    options.operationParametersTypeWrapper
  );

  const sections = operations.map((operation) => {
    const { useSeparateParameters } = operationCallbackConfigs.get(operation)!;
    const operationSchemaTypeName = operationSchemaNames.get(
      operation.name
    )!.typeName;
    const typeNames = getOperationNonSchemaTypeNames(
      operation,
      useSeparateParameters
    );
    const wrapperConfig = shouldUseParametersWrapper(
      operation,
      options.operationParametersTypeWrapper
    );

    const nodes = [
      ...typeNames.parameters.map(({ name, withRequestBody }) =>
        factory.createTypeAliasDeclaration(
          undefined,
          factory.createIdentifier(name),
          undefined,
          wrapperConfig
            ? createParametersWrapperTypeFactory(
                operation,
                wrapperConfig.type,
                operationSchemaTypeName
              )
            : createOperationParametersFactory(operation, withRequestBody)
        )
      ),
      factory.createTypeAliasDeclaration(
        undefined,
        factory.createIdentifier(typeNames.data),
        undefined,
        getOperationResponseFactory(operation, 'success')
      ),
      factory.createTypeAliasDeclaration(
        undefined,
        factory.createIdentifier(typeNames.error),
        undefined,
        getOperationResponseFactory(operation, 'errors')
      ),
    ];

    if (typeNames.body) {
      nodes.push(
        factory.createTypeAliasDeclaration(
          undefined,
          factory.createIdentifier(typeNames.body),
          undefined,
          getOperationBodyFactory(operation)
        )
      );
    }

    return nodes;
  });

  return { sections, imports: importsMap };
};

type OperationNonSchemaTypeNames = {
  parameters: { name: string; withRequestBody: boolean }[];
  data: string;
  error: string;
  body?: string;
};

function getOperationNonSchemaTypeNames(
  operation: ServiceOperation,
  useSeparateParameters: boolean
): OperationNonSchemaTypeNames {
  const parameters = useSeparateParameters
    ? [
        {
          name: getOperationParametersTypeName(
            operation,
            useSeparateParameters,
            'query'
          ),
          withRequestBody: true,
        },
        {
          name: getOperationParametersTypeName(
            operation,
            useSeparateParameters,
            'mutation'
          ),
          withRequestBody: false,
        },
      ]
    : [
        {
          name: getOperationParametersTypeName(
            operation,
            useSeparateParameters,
            isReadOnlyOperation(operation) ? 'query' : 'mutation'
          ),
          withRequestBody: false,
        },
      ];

  return {
    parameters,
    data: getOperationDataTypeName(operation),
    error: getOperationErrorTypeName(operation),
    body:
      !isReadOnlyOperation(operation) || operation.requestBody
        ? getOperationBodyTypeName(operation)
        : undefined,
  };
}

function getReservedOperationTypeNames(
  operations: ServiceOperation[],
  operationCallbackConfigs: ReadonlyMap<
    ServiceOperation,
    ResolvedOperationCallbackConfig
  >
): string[] {
  return operations.flatMap((operation) => {
    const { useSeparateParameters } = operationCallbackConfigs.get(operation)!;
    const typeNames = getOperationNonSchemaTypeNames(
      operation,
      useSeparateParameters
    );

    return [
      ...typeNames.parameters.map(({ name }) => name),
      typeNames.data,
      typeNames.error,
      ...(typeNames.body ? [typeNames.body] : []),
    ];
  });
}

const getOperationParametersTypeName = (
  operation: ServiceOperation,
  useSeparateParameters: boolean,
  desiredPrefix: 'query' | 'mutation'
) => {
  const operationPurpose = useSeparateParameters ? `-${desiredPrefix}` : '';

  return camelCase(`${operation.name}${operationPurpose}-Parameters`, {
    pascalCase: true,
  });
};

const hasIncludedQueryMethods = (
  includedCallbacks: ReadonlySet<string> | undefined,
  availableQueryCallbacks: ReadonlySet<string> | undefined
) => {
  if (!includedCallbacks || !availableQueryCallbacks) {
    return true;
  }

  if (includedCallbacks.has(OPERATION_INVOKE_CALLBACK_NAME)) {
    return true;
  }

  for (const callbackName of availableQueryCallbacks) {
    if (includedCallbacks.has(callbackName)) {
      return true;
    }
  }

  return false;
};

const getOperationNodes = (
  operation: ServiceOperation,
  options: Pick<
    ServiceFactoryOptions,
    'queryableWriteOperations' | 'imperativeQuery'
  >
): ts.Node[] => {
  switch (
    getOperationCallbackKind(operation, options.queryableWriteOperations)
  ) {
    case 'read-only':
      return createServicesQueryOperationNodes({
        omitOperationQueryFnNodes: false,
        imperativeQuery: options.imperativeQuery,
      });
    case 'queryable-write':
      return [
        ...createServicesQueryOperationNodes({
          omitOperationQueryFnNodes: true,
          imperativeQuery: options.imperativeQuery,
        }),
        ...createServicesMutationOperationNodes({
          queryableWriteOperations: true,
        }),
      ];
    case 'mutation':
      return createServicesMutationOperationNodes();
  }
};

const isSeparateParametersOperation = (
  operation: ServiceOperation,
  includedCallbacks: ReadonlySet<string> | undefined,
  options: Pick<ServiceFactoryOptions, 'queryableWriteOperations'>,
  availableQueryCallbacks: ReadonlySet<string> | undefined
) =>
  Boolean(
    getOperationCallbackKind(operation, options.queryableWriteOperations) ===
      'queryable-write' &&
    operation.requestBody &&
    hasIncludedQueryMethods(includedCallbacks, availableQueryCallbacks)
  );

const getOperationDataTypeName = (operation: ServiceOperation) =>
  camelCase(`${operation.name}-Data`, { pascalCase: true });

const getOperationErrorTypeName = (operation: ServiceOperation) =>
  camelCase(`${operation.name}-Error`, { pascalCase: true });

const getOperationBodyTypeName = (operation: ServiceOperation) =>
  camelCase(`${operation.name}-Body`, { pascalCase: true });

const getServiceOperationVariableFactory = (
  serviceName: string,
  operation: ServiceOperation,
  variableName: string,
  schemaNames: ServiceOperationSchemaNames
): ts.Node[] => {
  const schemaVariableNode = factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          factory.createIdentifier(schemaNames.variableName),
          undefined,
          undefined,
          factory.createAsExpression(
            factory.createObjectLiteralExpression(
              [
                factory.createPropertyAssignment(
                  factory.createIdentifier('method'),
                  factory.createStringLiteral(operation.method)
                ),
                factory.createPropertyAssignment(
                  factory.createIdentifier('url'),
                  factory.createStringLiteral(operation.path)
                ),
                operation.requestBody?.content
                  ? factory.createPropertyAssignment(
                      factory.createIdentifier('mediaType'),
                      factory.createArrayLiteralExpression(
                        Object.keys(operation.requestBody.content).map(
                          (mediaType) => factory.createStringLiteral(mediaType)
                        )
                      )
                    )
                  : null,

                operation.security
                  ? factory.createPropertyAssignment(
                      factory.createIdentifier('security'),
                      factory.createArrayLiteralExpression(
                        getOperationSecuritySchemas(operation.security).map(
                          (securitySchemaName) =>
                            factory.createStringLiteral(securitySchemaName)
                        )
                      )
                    )
                  : null,
              ].filter((node): node is NonNullable<typeof node> =>
                Boolean(node)
              ),
              true
            ),
            factory.createTypeReferenceNode(
              factory.createIdentifier('const'),
              undefined
            )
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  );

  const schemaTypeAliasNode = factory.createTypeAliasDeclaration(
    undefined,
    factory.createIdentifier(schemaNames.typeName),
    undefined,
    factory.createTypeQueryNode(
      factory.createIdentifier(schemaNames.variableName),
      undefined
    )
  );

  const variableNode = factory.createVariableStatement(
    [factory.createToken(ts.SyntaxKind.ExportKeyword)],
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          factory.createIdentifier(variableName),
          undefined,
          undefined,
          factory.createAsExpression(
            factory.createObjectLiteralExpression(
              [
                factory.createPropertyAssignment(
                  factory.createIdentifier('schema'),
                  factory.createIdentifier(schemaNames.variableName)
                ),
              ],
              true
            ),
            factory.createTypeReferenceNode(
              factory.createIdentifier('QraftServiceOperation'),
              [
                factory.createTypeReferenceNode(
                  factory.createIdentifier(schemaNames.typeName),
                  undefined
                ),
                factory.createTypeReferenceNode(
                  factory.createIdentifier(serviceName),
                  undefined
                ),
                factory.createLiteralTypeNode(
                  factory.createStringLiteral(operation.name)
                ),
              ]
            )
          )
        ),
      ],
      ts.NodeFlags.Const
    )
  );

  addOperationTSDoc(variableNode, operation);

  return [schemaVariableNode, schemaTypeAliasNode, variableNode];
};

const addOperationTSDoc = (node: ts.Node, operation: ServiceOperation) => {
  const comment = createMultilineComment(createOperationCommonTSDoc(operation));

  if (comment)
    ts.addSyntheticLeadingComment(
      node,
      ts.SyntaxKind.MultiLineCommentTrivia,
      comment,
      true
    );
};

const getOperationSecuritySchemas = (
  security: NonNullable<ServiceOperation['security']>
) =>
  security.flatMap((security) =>
    Object.keys(security).map((securitySchemaName) => securitySchemaName)
  );

const getMethodSignatureNodes = (
  nodes: ts.Node[]
): (ts.MethodSignature | ts.CallSignatureDeclaration)[] => {
  return nodes.flatMap((node) =>
    ts.isInterfaceDeclaration(node)
      ? node.members.filter(
          (node) =>
            ts.isMethodSignature(node) || ts.isCallSignatureDeclaration(node)
        )
      : []
  );
};

const filterOperationMethodNodes = (
  nodes: (ts.MethodSignature | ts.CallSignatureDeclaration)[],
  includedCallbacks: ReadonlySet<string> | undefined
): (ts.MethodSignature | ts.CallSignatureDeclaration)[] => {
  if (!includedCallbacks) return nodes;

  return nodes.filter((node) => {
    if (ts.isCallSignatureDeclaration(node)) {
      return includedCallbacks.has('operationInvokeFn');
    }
    if (ts.isMethodSignature(node) && ts.isIdentifier(node.name)) {
      return includedCallbacks.has(node.name.text);
    }
    return false;
  });
};

/**
 * Replaces generic types with operation types with named types.
 *
 * For example, replaces `TQueryParams` and `TQueryFnData` will be
 * replaced with `GetEntitiesSchemaParameters` and `GetEntitiesSchemaData`.
 */
function replaceGenericTypesWithOperationTypes<T extends ts.Node>(
  node: T[],
  operation: ServiceOperation,
  useSeparateParameters: boolean,
  operationSchemaTypeName: string
): T[] {
  const transformer =
    (context: ts.TransformationContext) => (rootNode: ts.Node) => {
      function visit(node: ts.Node): ts.Node {
        if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
          let newTypeName;

          if (node.typeName.text === 'TSchema')
            newTypeName = operationSchemaTypeName;
          else if (node.typeName.text === 'TQueryParams')
            newTypeName = getOperationParametersTypeName(
              operation,
              useSeparateParameters,
              'query'
            );
          else if (node.typeName.text === 'TMutationParams')
            newTypeName = getOperationParametersTypeName(
              operation,
              useSeparateParameters,
              'mutation'
            );
          else if (
            node.typeName.text === 'TOperationQueryFnData' ||
            node.typeName.text === 'TMutationData'
          )
            newTypeName = getOperationDataTypeName(operation);
          else if (node.typeName.text === 'TError')
            newTypeName = getOperationErrorTypeName(operation);
          else if (node.typeName.text === 'TBody')
            newTypeName = getOperationBodyTypeName(operation);

          if (newTypeName) {
            return ts.factory.createTypeReferenceNode(
              ts.factory.createIdentifier(newTypeName),
              node.typeArguments
            );
          }
        }
        return ts.visitEachChild(node, visit, context);
      }
      return ts.visitNode(rootNode, visit);
    };

  const result = ts.transform(node, [transformer]);

  return result.transformed as T[];
}

/**
 * Replaces `AreAllOptional<TQueryParams>` with `TQueryParams | void` if `TQueryParams` is optional,
 * and with `TQueryParams` when at least one parameter or `body` (when --queryable-write-operations enabled) is required.
 */
function reduceAreAllOptionalConditionalTParamsType<T extends ts.Node>(
  node: T[],
  operation: ServiceOperation,
  options: Pick<ServiceFactoryOptions, 'queryableWriteOperations'>
): T[] {
  const transformer =
    (context: ts.TransformationContext) => (rootNode: ts.Node) => {
      function visit(node: ts.Node): ts.Node {
        if (
          ts.isConditionalTypeNode(node) &&
          ts.isTypeReferenceNode(node.checkType) &&
          ts.isIdentifier(node.checkType.typeName) &&
          node.checkType.typeName.text === 'AreAllOptional' &&
          node.checkType.typeArguments?.every((node) => {
            return (
              ts.isTypeReferenceNode(node) &&
              ts.isIdentifier(node.typeName) &&
              node.typeName.text === 'TQueryParams'
            );
          })
        ) {
          if (
            operation.parameters?.some((parameter) => parameter.required) ||
            (options.queryableWriteOperations &&
              operation.requestBody?.required)
          ) {
            return node.falseType;
          } else {
            return node.trueType;
          }
        }
        return ts.visitEachChild(node, visit, context);
      }
      return ts.visitNode(rootNode, visit);
    };

  const result = ts.transform(node, [transformer]);

  return result.transformed as T[];
}

/**
 * Replaces `AreAllOptional<TVariables>` with `TVariables | void` if `TVariables` is optional,
 * and with `TVariables` when `body` is required.
 */
function reduceAreAllOptionalConditionalTVariablesType<T extends ts.Node>(
  node: T[],
  operation: ServiceOperation
): T[] {
  const transformer =
    (context: ts.TransformationContext) => (rootNode: ts.Node) => {
      function visit(node: ts.Node): ts.Node {
        if (
          ts.isConditionalTypeNode(node) &&
          ts.isTypeReferenceNode(node.checkType) &&
          ts.isIdentifier(node.checkType.typeName) &&
          node.checkType.typeName.text === 'AreAllOptional' &&
          node.checkType.typeArguments?.every((node) => {
            return (
              ts.isTypeReferenceNode(node) &&
              ts.isIdentifier(node.typeName) &&
              node.typeName.text === 'TVariables'
            );
          })
        ) {
          if (operation.requestBody?.required) {
            return node.falseType;
          } else {
            return node.trueType;
          }
        }
        return ts.visitEachChild(node, visit, context);
      }
      return ts.visitNode(rootNode, visit);
    };

  const result = ts.transform(node, [transformer]);

  return result.transformed as T[];
}
