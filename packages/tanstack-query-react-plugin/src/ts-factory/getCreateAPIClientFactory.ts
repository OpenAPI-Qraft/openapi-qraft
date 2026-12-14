import type { BrandedClientOptionsReference } from './getCreateAPIClientOptionsFactory.js';
import type { OverrideImportType } from './OverrideImportType.js';
import ts from 'typescript';
import { getOperationCallbackNames } from './getCallbackNames.js';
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
  imperativeQuery?: boolean;
  availableCallbacks?: readonly string[] | undefined;
};

export const getCreateAPIClientFactory = (options: Options) => {
  return [
    ...getOperationClientImportsFactory(options),
    ...getCreateOperationClientFunctionFactory(options),
  ];
};

const getOperationClientImportsFactory = ({
  servicesDirName,
  explicitImportExtensions,
  defaultClientCallbacks,
  defaultClientServices,
  createAPIClientFnImportTypeOverrides,
  contextName,
  optionsFn,
  imperativeQuery = true,
  availableCallbacks: availableCallbacksOption,
}: Options) => {
  const factory = ts.factory;
  const brandedTypeNames = optionsFn
    ? getBrandedClientOptionsTypeNames(optionsFn.functionName, optionsFn.brand)
    : undefined;

  const shouldImportAllCallbacks = defaultClientCallbacks?.some(
    (name) => name === 'all'
  );
  const shouldImportAllServices = defaultClientServices?.some(
    (name) => name === 'all'
  );

  const clientCallbacks =
    defaultClientCallbacks?.filter(
      (name) => name !== 'all' && name !== 'none'
    ) || [];

  const qraftImportTypeOverrides =
    createAPIClientFnImportTypeOverrides?.['@openapi-qraft/react'];
  const qraftClientFactoryName = contextName
    ? 'qraftReactAPIClient'
    : 'qraftAPIClient';
  const basicQueryClientServicesTypeName = contextName
    ? 'APIBasicQueryClientMethodsServices'
    : 'APIBasicQueryClientServices';
  const basicClientServicesTypeName = contextName
    ? 'APIBasicClientMethodsServices'
    : 'APIBasicClientServices';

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

  const availableCallbacks = resolveAvailableCallbacks(
    availableCallbacksOption,
    imperativeQuery,
    shouldImportAllCallbacks ? [] : clientCallbacks
  );

  if (!shouldImportAllCallbacks) {
    const clientCallbackSet = new Set(clientCallbacks);
    const typeOnlyCallbacks = availableCallbacks.filter(
      (name) => !clientCallbackSet.has(name)
    );

    if (typeOnlyCallbacks.length) {
      imports.push(
        factory.createImportDeclaration(
          undefined,
          factory.createImportClause(
            true,
            undefined,
            factory.createNamedImports(
              typeOnlyCallbacks.map((name) =>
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
        )
      );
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
      factory.createStringLiteral('@openapi-qraft/react'),
      undefined
    )
  );

  const importedCallbacks = shouldImportAllCallbacks
    ? availableCallbacks
    : clientCallbacks;

  if (importedCallbacks.length) {
    imports.push(
      factory.createImportDeclaration(
        undefined,
        factory.createImportClause(
          false,
          undefined,
          factory.createNamedImports(
            importedCallbacks.map((name) =>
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
      )
    );
  }

  if (!shouldImportAllCallbacks) {
    imports.push(
      createCallbacksObjectStatement('defaultCallbacks', clientCallbacks)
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

  if (shouldImportAllCallbacks) {
    imports.push(
      createCallbacksObjectStatement('allCallbacks', importedCallbacks)
    );
  }

  return imports;
};

const getCreateOperationClientFunctionFactory = ({
  defaultClientCallbacks,
  defaultClientServices,
  createAPIClientFnName,
  contextName,
  optionsFn,
  imperativeQuery = true,
  availableCallbacks: availableCallbacksOption,
}: Options) => {
  const factory = ts.factory;
  const brandedTypeNames = optionsFn
    ? getBrandedClientOptionsTypeNames(optionsFn.functionName, optionsFn.brand)
    : undefined;
  const queryClientOptionsTypeName =
    brandedTypeNames?.queryClientOptions ?? 'CreateAPIQueryClientOptions';
  const basicQueryClientOptionsTypeName =
    brandedTypeNames?.basicQueryClientOptions ??
    'CreateAPIBasicQueryClientOptions';
  const basicClientOptionsTypeName =
    brandedTypeNames?.basicClientOptions ?? 'CreateAPIBasicClientOptions';
  const qraftClientFactoryName = contextName
    ? 'qraftReactAPIClient'
    : 'qraftAPIClient';
  const queryClientServicesTypeName = contextName
    ? 'APIQueryClientMethodsServices'
    : 'APIQueryClientServices';
  const basicQueryClientServicesTypeName = contextName
    ? 'APIBasicQueryClientMethodsServices'
    : 'APIBasicQueryClientServices';
  const basicClientServicesTypeName = contextName
    ? 'APIBasicClientMethodsServices'
    : 'APIBasicClientServices';

  const shouldImportAllCallbacks = defaultClientCallbacks?.some(
    (name) => name === 'all'
  );
  const shouldImportAllServices = defaultClientServices?.some(
    (name) => name === 'all'
  );

  const clientCallbacks =
    defaultClientCallbacks?.filter(
      (name) => name !== 'all' && name !== 'none'
    ) || [];

  return [
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [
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
            ),
      ].filter(nonNullable),
      [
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
            ),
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
        shouldImportAllCallbacks
          ? null
          : factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('callbacks'),
              shouldImportAllCallbacks
                ? factory.createToken(ts.SyntaxKind.QuestionToken)
                : undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier('AllCallbacks'),
                undefined
              ),
              undefined
            ),
      ].filter(nonNullable),
      contextName
        ? factory.createTypeReferenceNode(
            factory.createIdentifier('APIQueryClientMethodsServices'),
            [
              factory.createTypeReferenceNode(
                factory.createIdentifier('Services'),
                undefined
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier('AllCallbacks'),
                undefined
              ),
            ]
          )
        : factory.createTypeReferenceNode(
            factory.createIdentifier('APIDefaultQueryClientServices'),
            [
              factory.createTypeReferenceNode(
                factory.createIdentifier('Services'),
                undefined
              ),
            ]
          ),
      undefined
    ),
    shouldImportAllCallbacks
      ? null
      : factory.createFunctionDeclaration(
          [factory.createToken(ts.SyntaxKind.ExportKeyword)],
          undefined,
          factory.createIdentifier(createAPIClientFnName),
          [
            shouldImportAllServices
              ? null
              : factory.createTypeParameterDeclaration(
                  undefined,
                  factory.createIdentifier('Services'),
                  factory.createTypeReferenceNode(
                    factory.createIdentifier(
                      'UnionServiceOperationsDeclaration'
                    ),
                    [
                      factory.createTypeReferenceNode(
                        factory.createIdentifier('Services'),
                        undefined
                      ),
                    ]
                  ),
                  undefined
                ),
            factory.createTypeParameterDeclaration(
              undefined,
              factory.createIdentifier('Callbacks'),
              factory.createTypeReferenceNode(
                factory.createIdentifier('Partial'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('AllCallbacks'),
                    undefined
                  ),
                ]
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'DefaultCallbacks'
                ),
                undefined
              )
            ),
          ].filter(nonNullable),
          [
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
                ),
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
            factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('callbacks'),
              shouldImportAllCallbacks || clientCallbacks.length
                ? factory.createToken(ts.SyntaxKind.QuestionToken)
                : undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier('Callbacks'),
                undefined
              ),
              undefined
            ),
          ].filter(nonNullable),
          factory.createTypeReferenceNode(
            factory.createIdentifier(queryClientServicesTypeName),
            [
              factory.createTypeReferenceNode(
                factory.createIdentifier('Services'),
                undefined
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier('Callbacks'),
                undefined
              ),
            ]
          ),
          undefined
        ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [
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
            ),
        shouldImportAllCallbacks
          ? null
          : factory.createTypeParameterDeclaration(
              undefined,
              factory.createIdentifier('Callbacks'),
              factory.createTypeReferenceNode(
                factory.createIdentifier('Partial'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('AllCallbacks'),
                    undefined
                  ),
                ]
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'DefaultCallbacks'
                ),
                undefined
              )
            ),
      ].filter(nonNullable),
      [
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
            ),
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('options'),
          undefined,
          createOverloadOptionsTypeNode(
            basicQueryClientOptionsTypeName,
            optionsFn ? ['requestFn', 'baseUrl'] : undefined
          ),
          undefined
        ),
        shouldImportAllCallbacks
          ? null
          : factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('callbacks'),
              shouldImportAllCallbacks || clientCallbacks.length
                ? factory.createToken(ts.SyntaxKind.QuestionToken)
                : undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier('Callbacks'),
                undefined
              ),
              undefined
            ),
      ].filter(nonNullable),
      factory.createTypeReferenceNode(
        factory.createIdentifier(basicQueryClientServicesTypeName),
        [
          factory.createTypeReferenceNode(
            factory.createIdentifier('Services'),
            undefined
          ),
          factory.createTypeReferenceNode(
            factory.createIdentifier(
              shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
            ),
            undefined
          ),
        ]
      ),
      undefined
    ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [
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
            ),
        shouldImportAllCallbacks
          ? null
          : factory.createTypeParameterDeclaration(
              undefined,
              factory.createIdentifier('Callbacks'),
              factory.createTypeReferenceNode(
                factory.createIdentifier('Partial'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('AllCallbacks'),
                    undefined
                  ),
                ]
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'DefaultCallbacks'
                ),
                undefined
              )
            ),
      ].filter(nonNullable),
      [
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
            ),
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('options'),
          undefined,
          createOverloadOptionsTypeNode(
            basicClientOptionsTypeName,
            optionsFn ? ['queryClient'] : undefined
          ),
          undefined
        ),
        shouldImportAllCallbacks
          ? null
          : factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('callbacks'),
              shouldImportAllCallbacks || clientCallbacks.length
                ? factory.createToken(ts.SyntaxKind.QuestionToken)
                : undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier('Callbacks'),
                undefined
              ),
              undefined
            ),
      ].filter(nonNullable),
      factory.createTypeReferenceNode(
        factory.createIdentifier(basicClientServicesTypeName),
        [
          factory.createTypeReferenceNode(
            factory.createIdentifier('Services'),
            undefined
          ),
          factory.createTypeReferenceNode(
            factory.createIdentifier(
              shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
            ),
            undefined
          ),
        ]
      ),
      undefined
    ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [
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
            ),
        shouldImportAllCallbacks
          ? null
          : factory.createTypeParameterDeclaration(
              undefined,
              factory.createIdentifier('Callbacks'),
              factory.createTypeReferenceNode(
                factory.createIdentifier('Partial'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('AllCallbacks'),
                    undefined
                  ),
                ]
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'DefaultCallbacks'
                ),
                undefined
              )
            ),
      ].filter(nonNullable),
      [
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
            ),
        shouldImportAllCallbacks
          ? null
          : factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('callbacks'),
              shouldImportAllCallbacks || clientCallbacks.length
                ? factory.createToken(ts.SyntaxKind.QuestionToken)
                : undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier('Callbacks'),
                undefined
              ),
              undefined
            ),
      ].filter(nonNullable),
      factory.createTypeReferenceNode(
        factory.createIdentifier(
          contextName
            ? 'APIQueryClientHooksServices'
            : 'APIUtilityClientServices'
        ),
        [
          factory.createTypeReferenceNode(
            factory.createIdentifier('Services'),
            undefined
          ),
          factory.createTypeReferenceNode(
            factory.createIdentifier(
              shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
            ),
            undefined
          ),
        ]
      ),
      undefined
    ),
    factory.createFunctionDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      undefined,
      factory.createIdentifier(createAPIClientFnName),
      [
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
            ),
        shouldImportAllCallbacks
          ? null
          : factory.createTypeParameterDeclaration(
              undefined,
              factory.createIdentifier('Callbacks'),
              factory.createTypeReferenceNode(
                factory.createIdentifier('Partial'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('AllCallbacks'),
                    undefined
                  ),
                ]
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'DefaultCallbacks'
                ),
                undefined
              )
            ),
      ].filter(nonNullable),
      [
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
            ),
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
        shouldImportAllCallbacks
          ? null
          : factory.createParameterDeclaration(
              undefined,
              undefined,
              factory.createIdentifier('callbacks'),
              undefined,
              factory.createTypeReferenceNode(
                factory.createIdentifier('Callbacks'),
                undefined
              ),
              factory.createAsExpression(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'allCallbacks' : 'defaultCallbacks'
                ),
                factory.createTypeReferenceNode(
                  factory.createIdentifier('Callbacks'),
                  undefined
                )
              )
            ),
      ].filter(nonNullable),
      factory.createUnionTypeNode(
        [
          contextName
            ? null
            : factory.createTypeReferenceNode(
                factory.createIdentifier('APIDefaultQueryClientServices'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('Services'),
                    undefined
                  ),
                ]
              ),
          contextName && !shouldImportAllCallbacks
            ? factory.createTypeReferenceNode(
                factory.createIdentifier(queryClientServicesTypeName),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('Services'),
                    undefined
                  ),
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('AllCallbacks'),
                    undefined
                  ),
                ]
              )
            : null,
          shouldImportAllCallbacks && !contextName
            ? null
            : factory.createTypeReferenceNode(
                factory.createIdentifier(queryClientServicesTypeName),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('Services'),
                    undefined
                  ),
                  factory.createTypeReferenceNode(
                    factory.createIdentifier(
                      shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
                    ),
                    undefined
                  ),
                ]
              ),
          contextName
            ? factory.createTypeReferenceNode(
                factory.createIdentifier('APIQueryClientHooksServices'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('Services'),
                    undefined
                  ),
                  factory.createTypeReferenceNode(
                    factory.createIdentifier(
                      shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
                    ),
                    undefined
                  ),
                ]
              )
            : null,
          factory.createTypeReferenceNode(
            factory.createIdentifier(basicQueryClientServicesTypeName),
            [
              factory.createTypeReferenceNode(
                factory.createIdentifier('Services'),
                undefined
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
                ),
                undefined
              ),
            ]
          ),
          factory.createTypeReferenceNode(
            factory.createIdentifier(basicClientServicesTypeName),
            [
              factory.createTypeReferenceNode(
                factory.createIdentifier('Services'),
                undefined
              ),
              factory.createTypeReferenceNode(
                factory.createIdentifier(
                  shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
                ),
                undefined
              ),
            ]
          ),
          contextName
            ? null
            : factory.createTypeReferenceNode(
                factory.createIdentifier('APIUtilityClientServices'),
                [
                  factory.createTypeReferenceNode(
                    factory.createIdentifier('Services'),
                    undefined
                  ),
                  factory.createTypeReferenceNode(
                    factory.createIdentifier(
                      shouldImportAllCallbacks ? 'AllCallbacks' : 'Callbacks'
                    ),
                    undefined
                  ),
                ]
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
          factory.createTypeQueryNode(
            factory.createIdentifier('defaultCallbacks'),
            undefined
          )
        ),
    factory.createTypeAliasDeclaration(
      undefined,
      factory.createIdentifier('AllCallbacks'),
      undefined,
      shouldImportAllCallbacks
        ? factory.createTypeQueryNode(
            factory.createIdentifier('allCallbacks'),
            undefined
          )
        : factory.createTypeLiteralNode(
            resolveAvailableCallbacks(
              availableCallbacksOption,
              imperativeQuery,
              clientCallbacks
            ).map((name) =>
              factory.createPropertySignature(
                undefined,
                factory.createIdentifier(name),
                undefined,
                factory.createTypeQueryNode(
                  factory.createIdentifier(name),
                  undefined
                )
              )
            )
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

function createOverloadOptionsTypeNode(
  baseTypeName: string,
  disallowedProperties?: readonly string[]
): ts.TypeNode {
  const factory = ts.factory;
  const baseTypeNode = factory.createTypeReferenceNode(
    factory.createIdentifier(baseTypeName),
    undefined
  );

  if (!disallowedProperties?.length) {
    return baseTypeNode;
  }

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
  availableCallbacks: readonly string[] | undefined,
  imperativeQuery: boolean,
  requiredCallbacks: readonly string[]
): readonly string[] {
  const baseCallbacks =
    availableCallbacks ?? getOperationCallbackNames({ imperativeQuery });

  if (!requiredCallbacks.length) {
    return baseCallbacks;
  }

  const baseSet = new Set(baseCallbacks);
  const missingRequired = requiredCallbacks.filter(
    (name) => !baseSet.has(name)
  );
  return missingRequired.length
    ? [...baseCallbacks, ...missingRequired]
    : baseCallbacks;
}

function nonNullable<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}
