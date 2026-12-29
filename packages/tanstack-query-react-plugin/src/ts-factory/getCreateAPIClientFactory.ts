import type { BrandedClientOptionsReference } from './getCreateAPIClientOptionsFactory.js';
import type { OverrideImportType } from './OverrideImportType.js';
import ts from 'typescript';
import { orderOperationCallbackNames } from './getCallbackNames.js';
import {
  getBrandedClientOptionsImportPath,
  getBrandedClientOptionsTypeNames,
} from './getCreateAPIClientOptionsFactory.js';
import { getOverriddenImportDeclarationsFactory } from './getOverriddenImportDeclarationsFactory.js';

type Options = {
  servicesDirName: string;
  explicitImportExtensions: '.js' | '.ts' | undefined;
  defaultClientCallbacks: string[] | ['all'] | ['none'] | undefined;
  defaultClientServices: string[] | ['all'] | ['none'] | undefined;
  createAPIClientFnName: string;
  createAPIClientFnImportTypeOverrides:
    | OverrideImportType[keyof OverrideImportType]
    | undefined;
  contextName: string | undefined;
  optionsFn?: BrandedClientOptionsReference | undefined;
  availableCallbacks: readonly string[];
  isolatedDeclarations?: boolean | undefined;
};

type ClientFactoryContext = {
  readonly options: Options;
  readonly brandedTypeNames:
    | ReturnType<typeof getBrandedClientOptionsTypeNames>
    | undefined;
  readonly shouldImportAllCallbacks: boolean;
  readonly shouldImportAllServices: boolean;
  readonly clientCallbacks: readonly string[];
  readonly availableCallbacks: readonly string[];
  readonly qraftClientFactoryName: 'qraftReactAPIClient' | 'qraftAPIClient';
  readonly basicQueryClientServicesTypeName:
    | 'APIBasicQueryClientMethodsServices'
    | 'APIBasicQueryClientServices';
  readonly basicClientServicesTypeName:
    | 'APIBasicClientMethodsServices'
    | 'APIBasicClientServices';
};

export const getCreateAPIClientFactory = (options: Options) => {
  const context = createClientFactoryContext(options);

  return [
    ...getOperationClientImportsFactory(context),
    getCallbacksObjectStatement(context),
    ...getCreateOperationClientFunctionFactory(context),
  ];
};

const getOperationClientImportsFactory = ({
  options: {
    servicesDirName,
    explicitImportExtensions,
    createAPIClientFnImportTypeOverrides,
    contextName,
    optionsFn,
  },
  brandedTypeNames,
  shouldImportAllCallbacks,
  shouldImportAllServices,
  clientCallbacks,
  availableCallbacks,
  qraftClientFactoryName,
  basicQueryClientServicesTypeName,
  basicClientServicesTypeName,
}: ClientFactoryContext) => {
  const factory = ts.factory;
  const qraftImportTypeOverrides =
    createAPIClientFnImportTypeOverrides?.['@openapi-qraft/react'];

  const availableQraftImportedTypes = [
    basicClientServicesTypeName,
    basicQueryClientServicesTypeName,
    !contextName && 'APIDefaultQueryClientServices',
    contextName && 'APIQueryClientHooksServices',
    contextName && 'APIQueryClientMethodsServices',
    !contextName && !shouldImportAllCallbacks && 'APIQueryClientServices',
    !contextName && 'APIUtilityClientServices',
    !brandedTypeNames?.basicClientOptions && 'CreateAPIBasicClientOptions',
    !brandedTypeNames?.basicQueryClientOptions &&
      'CreateAPIBasicQueryClientOptions',
    !brandedTypeNames && 'CreateAPIClientOptions',
    !brandedTypeNames && 'CreateAPIQueryClientOptions',
    !shouldImportAllServices && 'UnionServiceOperationsDeclaration',
  ].filter((typeName) => typeof typeName === 'string');

  const imports: ts.Statement[] = [];

  const qraftTypesToImport = availableQraftImportedTypes.filter(
    (typeName) => !qraftImportTypeOverrides?.[typeName]
  );

  if (qraftTypesToImport.length) {
    imports.push(
      factory.createImportDeclaration(
        undefined,
        factory.createImportClause(
          true,
          undefined,
          factory.createNamedImports(
            qraftTypesToImport.map((name) =>
              factory.createImportSpecifier(
                false,
                undefined,
                factory.createIdentifier(name)
              )
            )
          )
        ),
        factory.createStringLiteral('@openapi-qraft/react'),
        undefined
      )
    );
  }

  if (qraftImportTypeOverrides) {
    imports.push(
      ...getOverriddenImportDeclarationsFactory(
        { '@openapi-qraft/react': availableQraftImportedTypes },
        createAPIClientFnImportTypeOverrides
      )
    );
  }

  if (optionsFn && brandedTypeNames) {
    imports.push(
      factory.createImportDeclaration(
        undefined,
        factory.createImportClause(
          true,
          undefined,
          factory.createNamedImports(
            [...brandedTypeNames.exportedInterfaceNames]
              .sort()
              .map((typeName) =>
                factory.createImportSpecifier(
                  false,
                  undefined,
                  factory.createIdentifier(typeName)
                )
              )
          )
        ),
        factory.createStringLiteral(
          getBrandedClientOptionsImportPath(
            optionsFn.filename,
            explicitImportExtensions
          )
        ),
        undefined
      )
    );
  }

  if (contextName) {
    imports.push(
      factory.createImportDeclaration(
        undefined,
        factory.createImportClause(
          false,
          undefined,
          factory.createNamedImports([
            factory.createImportSpecifier(
              false,
              undefined,
              factory.createIdentifier(contextName)
            ),
          ])
        ),
        factory.createStringLiteral(
          `./${contextName}${explicitImportExtensions ?? ''}`
        ),
        undefined
      )
    );
  }

  if (!shouldImportAllCallbacks) {
    const clientCallbackSet = new Set(clientCallbacks);
    const typeOnlyCallbacks = availableCallbacks.filter(
      (name) => !clientCallbackSet.has(name)
    );

    if (typeOnlyCallbacks.length) {
      imports.push(createCallbacksImportDeclaration(typeOnlyCallbacks, true));
    }
  }

  imports.push(
    factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        false,
        undefined,
        factory.createNamedImports([
          factory.createImportSpecifier(
            false,
            undefined,
            factory.createIdentifier(qraftClientFactoryName)
          ),
        ])
      ),
      factory.createStringLiteral(
        `@openapi-qraft/react/${qraftClientFactoryName}`
      ),
      undefined
    )
  );

  const importedCallbacks = shouldImportAllCallbacks
    ? availableCallbacks
    : clientCallbacks;

  if (importedCallbacks.length) {
    imports.push(
      ...importedCallbacks.map((callbackName) =>
        createDirectCallbackImportDeclaration(callbackName)
      )
    );
  }

  if (shouldImportAllServices) {
    imports.push(
      factory.createImportDeclaration(
        undefined,
        factory.createImportClause(
          false,
          undefined,
          factory.createNamedImports([
            factory.createImportSpecifier(
              false,
              undefined,
              factory.createIdentifier('services')
            ),
          ])
        ),
        factory.createStringLiteral(
          `./${servicesDirName}/index${explicitImportExtensions ?? ''}`
        ),
        undefined
      )
    );
  }

  return imports;
};

function getCallbacksObjectStatement({
  shouldImportAllCallbacks,
  clientCallbacks,
  availableCallbacks,
}: ClientFactoryContext): ts.VariableStatement {
  return shouldImportAllCallbacks
    ? createCallbacksObjectStatement('allCallbacks', availableCallbacks)
    : createCallbacksObjectStatement('defaultCallbacks', clientCallbacks);
}

const getCreateOperationClientFunctionFactory = ({
  options: { createAPIClientFnName, contextName, isolatedDeclarations },
  brandedTypeNames,
  shouldImportAllCallbacks,
  shouldImportAllServices,
  clientCallbacks,
  availableCallbacks,
  qraftClientFactoryName,
  basicQueryClientServicesTypeName,
  basicClientServicesTypeName,
}: ClientFactoryContext) => {
  const factory = ts.factory;
  const queryClientOptionsTypeName =
    brandedTypeNames?.queryClientOptions ?? 'CreateAPIQueryClientOptions';
  const basicQueryClientOptionsTypeName =
    brandedTypeNames?.basicQueryClientOptions ??
    'CreateAPIBasicQueryClientOptions';
  const basicClientOptionsTypeName =
    brandedTypeNames?.basicClientOptions ?? 'CreateAPIBasicClientOptions';
  const queryClientServicesTypeName = contextName
    ? 'APIQueryClientMethodsServices'
    : 'APIQueryClientServices';
  const callbacksReturnTypeName = shouldImportAllCallbacks
    ? 'AllCallbacks'
    : 'Callbacks';

  const createServicesTypeParam = () =>
    shouldImportAllServices
      ? null
      : factory.createTypeParameterDeclaration(
          undefined,
          factory.createIdentifier('Services'),
          factory.createTypeReferenceNode(
            factory.createIdentifier('UnionServiceOperationsDeclaration'),
            [
              factory.createTypeReferenceNode(
                factory.createIdentifier('Services'),
                undefined
              ),
            ]
          ),
          undefined
        );

  const createCallbacksTypeParam = () =>
    shouldImportAllCallbacks
      ? null
      : factory.createTypeParameterDeclaration(
          undefined,
          factory.createIdentifier('Callbacks'),
          factory.createTypeReferenceNode(factory.createIdentifier('Partial'), [
            factory.createTypeReferenceNode(
              factory.createIdentifier('AllCallbacks'),
              undefined
            ),
          ]),
          factory.createTypeReferenceNode(
            factory.createIdentifier('DefaultCallbacks'),
            undefined
          )
        );

  const createServicesParam = () =>
    shouldImportAllServices
      ? null
      : factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('services'),
          undefined,
          factory.createTypeReferenceNode(
            factory.createIdentifier('Services'),
            undefined
          ),
          undefined
        );

  const createCallbacksParam = ({
    typeName = 'Callbacks',
    optional = clientCallbacks.length > 0,
    initializer,
  }: {
    typeName?: 'AllCallbacks' | 'Callbacks';
    optional?: boolean;
    initializer?: ts.Expression;
  } = {}) =>
    shouldImportAllCallbacks
      ? null
      : factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('callbacks'),
          optional
            ? factory.createToken(ts.SyntaxKind.QuestionToken)
            : undefined,
          factory.createTypeReferenceNode(
            factory.createIdentifier(typeName),
            undefined
          ),
          initializer
        );

  const createServiceReturnType = (
    typeName: string,
    callbacksTypeName?: 'AllCallbacks' | 'Callbacks'
  ) =>
    factory.createTypeReferenceNode(
      factory.createIdentifier(typeName),
      [
        factory.createTypeReferenceNode(
          factory.createIdentifier('Services'),
          undefined
        ),
        callbacksTypeName
          ? factory.createTypeReferenceNode(
              factory.createIdentifier(callbacksTypeName),
              undefined
            )
          : null,
      ].filter(nonNullable)
    );

  return [
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [createServicesTypeParam()].filter(nonNullable),
      [
        createServicesParam(),
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('options'),
          undefined,
          factory.createTypeReferenceNode(
            factory.createIdentifier(queryClientOptionsTypeName),
            undefined
          ),
          undefined
        ),
        createCallbacksParam({
          typeName: 'AllCallbacks',
          optional: false,
        }),
      ].filter(nonNullable),
      contextName
        ? createServiceReturnType(
            'APIQueryClientMethodsServices',
            'AllCallbacks'
          )
        : createServiceReturnType('APIDefaultQueryClientServices'),
      undefined
    ),
    shouldImportAllCallbacks
      ? null
      : factory.createFunctionDeclaration(
          [factory.createToken(ts.SyntaxKind.ExportKeyword)],
          undefined,
          factory.createIdentifier(createAPIClientFnName),
          [createServicesTypeParam(), createCallbacksTypeParam()].filter(
            nonNullable
          ),
          [
            createServicesParam(),
            factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('options'),
              undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier(queryClientOptionsTypeName),
                undefined
              ),
              undefined
            ),
            createCallbacksParam(),
          ].filter(nonNullable),
          createServiceReturnType(queryClientServicesTypeName, 'Callbacks'),
          undefined
        ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [createServicesTypeParam(), createCallbacksTypeParam()].filter(
        nonNullable
      ),
      [
        createServicesParam(),
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('options'),
          undefined,
          createOverloadOptionsTypeNode(basicQueryClientOptionsTypeName, [
            'requestFn',
            'baseUrl',
          ]),
          undefined
        ),
        createCallbacksParam(),
      ].filter(nonNullable),
      createServiceReturnType(
        basicQueryClientServicesTypeName,
        callbacksReturnTypeName
      ),
      undefined
    ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [createServicesTypeParam(), createCallbacksTypeParam()].filter(
        nonNullable
      ),
      [
        createServicesParam(),
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('options'),
          undefined,
          createOverloadOptionsTypeNode(basicClientOptionsTypeName, [
            'queryClient',
          ]),
          undefined
        ),
        createCallbacksParam(),
      ].filter(nonNullable),
      createServiceReturnType(
        basicClientServicesTypeName,
        callbacksReturnTypeName
      ),
      undefined
    ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [createServicesTypeParam(), createCallbacksTypeParam()].filter(
        nonNullable
      ),
      [createServicesParam(), createCallbacksParam()].filter(nonNullable),
      createServiceReturnType(
        contextName
          ? 'APIQueryClientHooksServices'
          : 'APIUtilityClientServices',
        callbacksReturnTypeName
      ),
      undefined
    ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [createServicesTypeParam(), createCallbacksTypeParam()].filter(
        nonNullable
      ),
      [
        createServicesParam(),
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier(
            shouldImportAllCallbacks ? 'options' : 'callbacksOrOptions'
          ),
          shouldImportAllCallbacks || clientCallbacks.length
            ? factory.createToken(ts.SyntaxKind.QuestionToken)
            : undefined,
          factory.createUnionTypeNode(
            [
              ...(brandedTypeNames
                ? [
                    queryClientOptionsTypeName,
                    basicQueryClientOptionsTypeName,
                    basicClientOptionsTypeName,
                  ]
                : ['CreateAPIClientOptions']
              ).map((optionTypeName) =>
                factory.createTypeReferenceNode(
                  factory.createIdentifier(optionTypeName),
                  undefined
                )
              ),
              shouldImportAllCallbacks
                ? null
                : factory.createTypeReferenceNode(
                    factory.createIdentifier('Callbacks'),
                    undefined
                  ),
            ].filter(nonNullable)
          )
        ),
        createCallbacksParam({
          optional: false,
          initializer: factory.createAsExpression(
            factory.createIdentifier('defaultCallbacks'),
            factory.createTypeReferenceNode(
              factory.createIdentifier('Callbacks'),
              undefined
            )
          ),
        }),
      ].filter(nonNullable),
      factory.createUnionTypeNode(
        [
          contextName
            ? null
            : createServiceReturnType('APIDefaultQueryClientServices'),
          contextName && !shouldImportAllCallbacks
            ? createServiceReturnType(
                queryClientServicesTypeName,
                'AllCallbacks'
              )
            : null,
          shouldImportAllCallbacks && !contextName
            ? null
            : createServiceReturnType(
                queryClientServicesTypeName,
                callbacksReturnTypeName
              ),
          contextName
            ? createServiceReturnType(
                'APIQueryClientHooksServices',
                callbacksReturnTypeName
              )
            : null,
          createServiceReturnType(
            basicQueryClientServicesTypeName,
            callbacksReturnTypeName
          ),
          createServiceReturnType(
            basicClientServicesTypeName,
            callbacksReturnTypeName
          ),
          contextName
            ? null
            : createServiceReturnType(
                'APIUtilityClientServices',
                callbacksReturnTypeName
              ),
        ].filter(nonNullable)
      ),
      factory.createBlock(
        [
          factory.createIfStatement(
            factory.createIdentifier(
              shouldImportAllCallbacks ? 'options' : 'callbacksOrOptions'
            ),
            factory.createBlock(
              [
                factory.createIfStatement(
                  factory.createBinaryExpression(
                    factory.createStringLiteral('requestFn'),
                    factory.createToken(ts.SyntaxKind.InKeyword),
                    factory.createIdentifier(
                      shouldImportAllCallbacks
                        ? 'options'
                        : 'callbacksOrOptions'
                    )
                  ),
                  factory.createReturnStatement(
                    factory.createCallExpression(
                      factory.createIdentifier(qraftClientFactoryName),
                      undefined,
                      [
                        factory.createIdentifier('services'),
                        factory.createIdentifier(
                          shouldImportAllCallbacks
                            ? 'allCallbacks'
                            : 'callbacks'
                        ),
                        factory.createIdentifier(
                          shouldImportAllCallbacks
                            ? 'options'
                            : 'callbacksOrOptions'
                        ),
                      ]
                    )
                  ),
                  undefined
                ),
                factory.createIfStatement(
                  factory.createBinaryExpression(
                    factory.createStringLiteral('queryClient'),
                    factory.createToken(ts.SyntaxKind.InKeyword),
                    factory.createIdentifier(
                      shouldImportAllCallbacks
                        ? 'options'
                        : 'callbacksOrOptions'
                    )
                  ),
                  factory.createReturnStatement(
                    factory.createCallExpression(
                      factory.createIdentifier(qraftClientFactoryName),
                      undefined,
                      [
                        factory.createIdentifier('services'),
                        factory.createIdentifier(
                          shouldImportAllCallbacks
                            ? 'allCallbacks'
                            : 'callbacks'
                        ),
                        factory.createIdentifier(
                          shouldImportAllCallbacks
                            ? 'options'
                            : 'callbacksOrOptions'
                        ),
                      ]
                    )
                  ),
                  undefined
                ),
              ],
              true
            ),
            undefined
          ),
          factory.createReturnStatement(
            factory.createCallExpression(
              factory.createIdentifier(qraftClientFactoryName),
              undefined,
              [
                factory.createIdentifier('services'),
                shouldImportAllCallbacks
                  ? factory.createIdentifier('allCallbacks')
                  : factory.createBinaryExpression(
                      factory.createIdentifier('callbacksOrOptions'),
                      factory.createToken(ts.SyntaxKind.QuestionQuestionToken),
                      factory.createIdentifier('callbacks')
                    ),
                ...(contextName ? [factory.createIdentifier(contextName)] : []),
              ]
            )
          ),
        ],
        true
      )
    ),
    shouldImportAllCallbacks
      ? null
      : factory.createTypeAliasDeclaration(
          undefined,
          factory.createIdentifier('DefaultCallbacks'),
          undefined,
          isolatedDeclarations
            ? createCallbacksTypeLiteralNode(clientCallbacks, true)
            : factory.createTypeQueryNode(
                factory.createIdentifier('defaultCallbacks'),
                undefined
              )
        ),
    factory.createTypeAliasDeclaration(
      undefined,
      factory.createIdentifier('AllCallbacks'),
      undefined,
      isolatedDeclarations
        ? shouldImportAllCallbacks || availableCallbacks.length > 0
          ? createCallbacksTypeLiteralNode(availableCallbacks, true)
          : factory.createTypeReferenceNode(
              factory.createIdentifier('Record'),
              [
                factory.createKeywordTypeNode(ts.SyntaxKind.NeverKeyword),
                factory.createKeywordTypeNode(ts.SyntaxKind.NeverKeyword),
              ]
            )
        : shouldImportAllCallbacks
          ? factory.createTypeQueryNode(
              factory.createIdentifier('allCallbacks'),
              undefined
            )
          : availableCallbacks.length > 0
            ? createCallbacksTypeLiteralNode(availableCallbacks, false)
            : factory.createTypeReferenceNode(
                factory.createIdentifier('Record'),
                [
                  factory.createKeywordTypeNode(ts.SyntaxKind.NeverKeyword),
                  factory.createKeywordTypeNode(ts.SyntaxKind.NeverKeyword),
                ]
              )
    ),
    shouldImportAllServices
      ? factory.createTypeAliasDeclaration(
          undefined,
          factory.createIdentifier('Services'),
          undefined,
          factory.createTypeQueryNode(
            factory.createIdentifier('services'),
            undefined
          )
        )
      : null,
  ].filter(nonNullable);
};

function createClientFactoryContext(options: Options): ClientFactoryContext {
  const brandedTypeNames = options.optionsFn
    ? getBrandedClientOptionsTypeNames(
        options.optionsFn.functionName,
        options.optionsFn.brand
      )
    : undefined;
  const shouldImportAllCallbacks = Boolean(
    options.defaultClientCallbacks?.some((name) => name === 'all')
  );
  const shouldImportAllServices = Boolean(
    options.defaultClientServices?.some((name) => name === 'all')
  );
  const clientCallbacks = [
    ...new Set(
      options.defaultClientCallbacks?.filter(
        (name) => name !== 'all' && name !== 'none'
      ) ?? []
    ),
  ];
  const availableCallbacks = resolveAvailableCallbacks(
    options.availableCallbacks,
    shouldImportAllCallbacks ? [] : clientCallbacks
  );

  return {
    options,
    brandedTypeNames,
    shouldImportAllCallbacks,
    shouldImportAllServices,
    clientCallbacks,
    availableCallbacks,
    qraftClientFactoryName: options.contextName
      ? 'qraftReactAPIClient'
      : 'qraftAPIClient',
    basicQueryClientServicesTypeName: options.contextName
      ? 'APIBasicQueryClientMethodsServices'
      : 'APIBasicQueryClientServices',
    basicClientServicesTypeName: options.contextName
      ? 'APIBasicClientMethodsServices'
      : 'APIBasicClientServices',
  };
}

function createDirectCallbackImportDeclaration(
  callbackName: string
): ts.ImportDeclaration {
  const factory = ts.factory;

  return factory.createImportDeclaration(
    undefined,
    factory.createImportClause(
      false,
      undefined,
      factory.createNamedImports([
        factory.createImportSpecifier(
          false,
          undefined,
          factory.createIdentifier(callbackName)
        ),
      ])
    ),
    factory.createStringLiteral(
      `@openapi-qraft/react/callbacks/${callbackName}`
    ),
    undefined
  );
}

function createCallbacksImportDeclaration(
  callbackNames: readonly string[],
  isTypeOnly: boolean
): ts.ImportDeclaration {
  const factory = ts.factory;

  return factory.createImportDeclaration(
    undefined,
    factory.createImportClause(
      isTypeOnly,
      undefined,
      factory.createNamedImports(
        callbackNames.map((name) =>
          factory.createImportSpecifier(
            false,
            undefined,
            factory.createIdentifier(name)
          )
        )
      )
    ),
    factory.createStringLiteral('@openapi-qraft/react/callbacks/index'),
    undefined
  );
}

function createOverloadOptionsTypeNode(
  baseTypeName: string,
  disallowedProperties: readonly string[]
): ts.TypeNode {
  const factory = ts.factory;
  const baseTypeNode = factory.createTypeReferenceNode(
    factory.createIdentifier(baseTypeName),
    undefined
  );

  return factory.createIntersectionTypeNode([
    baseTypeNode,
    factory.createTypeLiteralNode(
      disallowedProperties.map((property) =>
        factory.createPropertySignature(
          undefined,
          factory.createIdentifier(property),
          factory.createToken(ts.SyntaxKind.QuestionToken),
          factory.createKeywordTypeNode(ts.SyntaxKind.NeverKeyword)
        )
      )
    ),
  ]);
}

function createCallbacksTypeLiteralNode(
  callbackNames: readonly string[],
  readonly: boolean
): ts.TypeLiteralNode {
  const factory = ts.factory;
  const modifiers = readonly
    ? [factory.createToken(ts.SyntaxKind.ReadonlyKeyword)]
    : undefined;

  return factory.createTypeLiteralNode(
    callbackNames.map((name) =>
      factory.createPropertySignature(
        modifiers,
        factory.createIdentifier(name),
        undefined,
        factory.createTypeQueryNode(factory.createIdentifier(name), undefined)
      )
    )
  );
}

function createCallbacksObjectStatement(
  identifierName: string,
  callbackNames: readonly string[]
): ts.VariableStatement {
  const factory = ts.factory;

  return factory.createVariableStatement(
    undefined,
    factory.createVariableDeclarationList(
      [
        factory.createVariableDeclaration(
          factory.createIdentifier(identifierName),
          undefined,
          undefined,
          factory.createAsExpression(
            factory.createObjectLiteralExpression(
              callbackNames.map((name) =>
                factory.createShorthandPropertyAssignment(
                  factory.createIdentifier(name),
                  undefined
                )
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
}

function resolveAvailableCallbacks(
  availableCallbacks: readonly string[],
  requiredCallbacks: readonly string[]
): readonly string[] {
  return orderOperationCallbackNames([
    ...availableCallbacks,
    ...requiredCallbacks,
  ]);
}

function nonNullable<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}
