import type { Scope } from '@babel/traverse';
import type {
  GeneratedClientInfo,
  RuntimeLocalNames,
  WrapperHelperDeclaration,
  WrapperRuntimeKind,
} from './types.js';
import * as t from '@babel/types';
import { isUtilityOperationCallback } from './callbacks.js';
import {
  createProgramUniqueSuffixName,
  getAllImportLocalNames,
  getOrCreateImportLocalName,
} from './naming.js';

export const COMMON_WRAPPER_TYPES = [
  { key: 'createAPIClientOptions', importedName: 'CreateAPIClientOptions' },
  {
    key: 'createAPIQueryClientOptions',
    importedName: 'CreateAPIQueryClientOptions',
  },
  {
    key: 'createAPIBasicQueryClientOptions',
    importedName: 'CreateAPIBasicQueryClientOptions',
  },
  {
    key: 'createAPIBasicClientOptions',
    importedName: 'CreateAPIBasicClientOptions',
  },
] as const;

export const API_WRAPPER_TYPES = [
  { key: 'apiQueryClientServices', importedName: 'APIQueryClientServices' },
  {
    key: 'apiBasicQueryClientServices',
    importedName: 'APIBasicQueryClientServices',
  },
  { key: 'apiBasicClientServices', importedName: 'APIBasicClientServices' },
  {
    key: 'apiUtilityClientServices',
    importedName: 'APIUtilityClientServices',
  },
] as const;

export const REACT_WRAPPER_TYPES = [
  {
    key: 'apiQueryClientMethodsServices',
    importedName: 'APIQueryClientMethodsServices',
  },
  {
    key: 'apiBasicQueryClientMethodsServices',
    importedName: 'APIBasicQueryClientMethodsServices',
  },
  {
    key: 'apiBasicClientMethodsServices',
    importedName: 'APIBasicClientMethodsServices',
  },
  {
    key: 'apiQueryClientHooksServices',
    importedName: 'APIQueryClientHooksServices',
  },
] as const;

type CommonWrapperTypeKey = (typeof COMMON_WRAPPER_TYPES)[number]['key'];
type ApiWrapperTypeKey = (typeof API_WRAPPER_TYPES)[number]['key'];
type ReactWrapperTypeKey = (typeof REACT_WRAPPER_TYPES)[number]['key'];

export type WrapperTypeLocalNames = Record<
  CommonWrapperTypeKey | ApiWrapperTypeKey,
  string
> &
  Record<ReactWrapperTypeKey, string | null>;

export function selectWrapperRuntimeHelper(
  generatedInfo: GeneratedClientInfo | null
): WrapperRuntimeKind {
  return generatedInfo?.contextName && generatedInfo.contextImportPath
    ? 'react'
    : 'api';
}

export function registerWrapperHelperDeclaration(
  wrapperHelpers: WrapperHelperDeclaration[],
  wrapperHelper: WrapperHelperDeclaration
): void {
  const existing = wrapperHelpers.find(
    (candidate) => candidate.key === wrapperHelper.key
  );
  if (!existing) {
    wrapperHelpers.push(wrapperHelper);
    return;
  }

  if (wrapperHelper.runtimeKind === 'react') {
    existing.runtimeKind = 'react';
  }

  if (!existing.context && wrapperHelper.context) {
    existing.context = { ...wrapperHelper.context };
  } else if (
    existing.context &&
    !existing.context.localName &&
    wrapperHelper.context?.localName
  ) {
    existing.context.localName = wrapperHelper.context.localName;
  }

  if (!existing.callbacksTypeName && wrapperHelper.callbacksTypeName) {
    existing.callbacksTypeName = wrapperHelper.callbacksTypeName;
  }

  for (const callback of wrapperHelper.callbacks) {
    if (
      existing.callbacks.some(
        (candidate) => candidate.callbackName === callback.callbackName
      )
    ) {
      continue;
    }
    existing.callbacks.push(callback);
  }
}

export function resolveWrapperContextLocalNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[],
  programScope: Scope | null,
  fileBindingNames: Set<string>
): void {
  const reactContextWrappers = wrapperHelpers.filter(
    (wrapperHelper) =>
      wrapperHelper.runtimeKind === 'react' && wrapperHelper.context !== null
  );
  if (reactContextWrappers.length === 0) return;

  if (!programScope) {
    for (const wrapperHelper of reactContextWrappers) {
      if (wrapperHelper.context) {
        wrapperHelper.context.localName = wrapperHelper.context.importName;
      }
    }
    return;
  }

  const reservedImportLocalNames = getAllImportLocalNames(ast);
  const importLocalNames = new Map<string, string>();

  for (const wrapperHelper of reactContextWrappers) {
    const context = wrapperHelper.context;
    if (!context) continue;

    context.localName = getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: context.importPath,
      importedName: context.importName,
      preferredLocalName: context.importName,
      importKind: 'value',
    });
  }
}

export function resolveWrapperCallbacksTypeNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[],
  programScope: Scope | null,
  fileBindingNames: Set<string>
): void {
  if (!programScope) return;

  const reservedNames = new Set([
    ...fileBindingNames,
    ...getAllImportLocalNames(ast),
    ...wrapperHelpers.map(
      (wrapperHelper) => wrapperHelper.callbacksFunctionName
    ),
    ...wrapperHelpers.map((wrapperHelper) => wrapperHelper.clientFunctionName),
  ]);

  for (const wrapperHelper of dedupeWrapperHelpers(wrapperHelpers)) {
    wrapperHelper.callbacksTypeName = createProgramUniqueSuffixName(
      programScope,
      wrapperHelper.callbacksTypeName,
      fileBindingNames,
      reservedNames
    );
    reservedNames.add(wrapperHelper.callbacksTypeName);
  }
}

export function getWrapperTypeLocalNames(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[],
  programScope: Scope | null,
  fileBindingNames: Set<string>
): WrapperTypeLocalNames {
  if (!programScope) {
    return {
      createAPIClientOptions: 'CreateAPIClientOptions',
      createAPIQueryClientOptions: 'CreateAPIQueryClientOptions',
      createAPIBasicQueryClientOptions: 'CreateAPIBasicQueryClientOptions',
      createAPIBasicClientOptions: 'CreateAPIBasicClientOptions',
      apiQueryClientServices: 'APIQueryClientServices',
      apiBasicQueryClientServices: 'APIBasicQueryClientServices',
      apiBasicClientServices: 'APIBasicClientServices',
      apiUtilityClientServices: 'APIUtilityClientServices',
      apiQueryClientMethodsServices: 'APIQueryClientMethodsServices',
      apiBasicQueryClientMethodsServices: 'APIBasicQueryClientMethodsServices',
      apiBasicClientMethodsServices: 'APIBasicClientMethodsServices',
      apiQueryClientHooksServices: 'APIQueryClientHooksServices',
    };
  }

  const reservedImportLocalNames = getAllImportLocalNames(ast);
  const importLocalNames = new Map<string, string>();
  const hasReactWrappers = wrapperHelpers.some(
    (wrapperHelper) => wrapperHelper.runtimeKind === 'react'
  );

  const allocateTypeName = (importedName: string) =>
    getOrCreateImportLocalName({
      ast,
      importLocalNames,
      reservedImportLocalNames,
      fileBindingNames,
      programScope,
      source: '@openapi-qraft/react',
      importedName,
      preferredLocalName: importedName,
      importKind: 'type',
    });

  const result = {} as WrapperTypeLocalNames;
  for (const entry of COMMON_WRAPPER_TYPES) {
    result[entry.key] = allocateTypeName(entry.importedName);
  }
  for (const entry of API_WRAPPER_TYPES) {
    result[entry.key] = allocateTypeName(entry.importedName);
  }
  for (const entry of REACT_WRAPPER_TYPES) {
    result[entry.key] = hasReactWrappers
      ? allocateTypeName(entry.importedName)
      : null;
  }

  return result;
}

export function insertWrapperHelpers(
  ast: t.File,
  wrapperHelpers: WrapperHelperDeclaration[],
  wrapperTypeLocalNames: WrapperTypeLocalNames,
  runtimeLocalNames: RuntimeLocalNames
): void {
  const declarations = dedupeWrapperHelpers(wrapperHelpers).flatMap(
    (wrapperHelper) => [
      createCallbacksFunctionDeclaration(wrapperHelper),
      createCallbacksTypeAliasDeclaration(wrapperHelper),
      ...createClientFunctionDeclarations(
        wrapperHelper,
        wrapperTypeLocalNames,
        runtimeLocalNames
      ),
    ]
  );

  if (declarations.length === 0) return;

  ast.program.body.push(...declarations);
}

function dedupeWrapperHelpers(wrapperHelpers: WrapperHelperDeclaration[]) {
  return wrapperHelpers.filter(
    (wrapperHelper, index, all) =>
      all.findIndex((candidate) => candidate.key === wrapperHelper.key) ===
      index
  );
}

function createCallbacksFunctionDeclaration(
  wrapperHelper: WrapperHelperDeclaration
) {
  const callbacksObject = t.objectExpression(
    wrapperHelper.callbacks.map((callback) =>
      t.objectProperty(
        t.identifier(callback.callbackName),
        t.identifier(callback.callbackLocalName),
        false,
        true
      )
    )
  );

  return t.functionDeclaration(
    t.identifier(wrapperHelper.callbacksFunctionName),
    [],
    t.blockStatement([
      t.returnStatement(
        t.tsAsExpression(
          callbacksObject,
          t.tsTypeReference(t.identifier('const'))
        )
      ),
    ])
  );
}

function createCallbacksTypeAliasDeclaration(
  wrapperHelper: WrapperHelperDeclaration
) {
  return t.tsTypeAliasDeclaration(
    t.identifier(wrapperHelper.callbacksTypeName),
    null,
    t.tsTypeReference(
      t.identifier('ReturnType'),
      t.tsTypeParameterInstantiation([
        t.tsTypeQuery(t.identifier(wrapperHelper.callbacksFunctionName)),
      ])
    )
  );
}

function createClientFunctionDeclarations(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames,
  runtimeLocalNames: RuntimeLocalNames
) {
  const returnTypes = createWrapperReturnTypes(
    wrapperHelper,
    wrapperTypeLocalNames
  );
  const [
    queryClientReturnType,
    basicQueryClientReturnType,
    basicClientReturnType,
    fallbackReturnType,
  ] = returnTypes;

  if (returnTypes.length !== 4) {
    throw new Error(
      'Expected four generated partial factory wrapper return types.'
    );
  }

  const overloadDeclarations = [
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIQueryClientOptions
      ),
      t.cloneNode(queryClientReturnType, true)
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIBasicQueryClientOptions
      ),
      t.cloneNode(basicQueryClientReturnType, true)
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIBasicClientOptions
      ),
      t.cloneNode(basicClientReturnType, true)
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createTypedParameter(
        'options',
        wrapperTypeLocalNames.createAPIClientOptions
      ),
      t.tsUnionType([
        t.cloneNode(queryClientReturnType, true),
        t.cloneNode(basicQueryClientReturnType, true),
        t.cloneNode(basicClientReturnType, true),
      ])
    ),
    createClientFunctionOverloadDeclaration(
      wrapperHelper,
      createFallbackParameter(),
      t.cloneNode(fallbackReturnType, true)
    ),
  ];

  const callbacksOrOptionsIdentifier = createImplementationParameter(
    wrapperTypeLocalNames
  );
  const runtimeIdentifier = t.identifier(
    wrapperHelper.runtimeKind === 'api'
      ? runtimeLocalNames.api
      : runtimeLocalNames.react
  );

  const fallbackArgs: t.Expression[] = [
    t.identifier(wrapperHelper.operationLocalName),
  ];
  if (
    wrapperHelper.runtimeKind === 'react' &&
    wrapperHelper.context?.localName
  ) {
    fallbackArgs.push(
      t.callExpression(t.identifier(wrapperHelper.callbacksFunctionName), []),
      t.identifier(wrapperHelper.context.localName)
    );
  } else {
    fallbackArgs.push(
      t.tsAsExpression(
        t.callExpression(t.identifier(wrapperHelper.callbacksFunctionName), []),
        t.tsNeverKeyword()
      )
    );
  }

  const declaration = t.functionDeclaration(
    t.identifier(wrapperHelper.clientFunctionName),
    [callbacksOrOptionsIdentifier],
    t.blockStatement([
      t.returnStatement(
        t.tsAsExpression(
          t.conditionalExpression(
            createObjectPropertyCheck('requestFn'),
            t.callExpression(runtimeIdentifier, [
              t.identifier(wrapperHelper.operationLocalName),
              t.callExpression(
                t.identifier(wrapperHelper.callbacksFunctionName),
                []
              ),
              t.tsAsExpression(
                t.identifier('callbacksOrOptions'),
                t.tsNeverKeyword()
              ),
            ]),
            t.conditionalExpression(
              createObjectPropertyCheck('queryClient'),
              t.callExpression(runtimeIdentifier, [
                t.identifier(wrapperHelper.operationLocalName),
                t.callExpression(
                  t.identifier(wrapperHelper.callbacksFunctionName),
                  []
                ),
                t.tsAsExpression(
                  t.identifier('callbacksOrOptions'),
                  t.tsNeverKeyword()
                ),
              ]),
              t.callExpression(runtimeIdentifier, fallbackArgs)
            )
          ),
          t.tsNeverKeyword()
        )
      ),
    ])
  );
  declaration.returnType = t.tsTypeAnnotation(
    t.tsUnionType(
      returnTypes.map((returnType) => t.cloneNode(returnType, true))
    )
  );

  return [...overloadDeclarations, declaration];
}

function createObjectPropertyCheck(propertyName: string) {
  return t.logicalExpression(
    '&&',
    t.logicalExpression(
      '&&',
      t.binaryExpression(
        '===',
        t.unaryExpression('typeof', t.identifier('callbacksOrOptions')),
        t.stringLiteral('object')
      ),
      t.binaryExpression(
        '!==',
        t.identifier('callbacksOrOptions'),
        t.nullLiteral()
      )
    ),
    t.binaryExpression(
      'in',
      t.stringLiteral(propertyName),
      t.identifier('callbacksOrOptions')
    )
  );
}

function createServiceReturnType(
  serviceTypeName: string,
  wrapperHelper: WrapperHelperDeclaration
) {
  return t.tsTypeReference(
    t.identifier(serviceTypeName),
    t.tsTypeParameterInstantiation([
      t.tsTypeQuery(t.identifier(wrapperHelper.operationLocalName)),
      t.tsTypeReference(t.identifier(wrapperHelper.callbacksTypeName)),
    ])
  );
}

function createApiWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  const hasUtilityCallback = wrapperHelper.callbacks.some((callback) =>
    isUtilityOperationCallback(callback.callbackName)
  );

  return [
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicQueryClientServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicClientServices,
      wrapperHelper
    ),
    hasUtilityCallback
      ? createServiceReturnType(
          wrapperTypeLocalNames.apiUtilityClientServices,
          wrapperHelper
        )
      : t.tsTypeReference(
          t.identifier(wrapperTypeLocalNames.apiUtilityClientServices),
          t.tsTypeParameterInstantiation([
            t.tsTypeQuery(t.identifier(wrapperHelper.operationLocalName)),
            t.tsTypeLiteral([]),
          ])
        ),
  ];
}

function createReactWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  if (
    !wrapperTypeLocalNames.apiQueryClientMethodsServices ||
    !wrapperTypeLocalNames.apiBasicQueryClientMethodsServices ||
    !wrapperTypeLocalNames.apiBasicClientMethodsServices ||
    !wrapperTypeLocalNames.apiQueryClientHooksServices
  ) {
    throw new Error(
      'Missing React wrapper service type local names for generated partial factory wrapper.'
    );
  }

  return [
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicQueryClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiBasicClientMethodsServices,
      wrapperHelper
    ),
    createServiceReturnType(
      wrapperTypeLocalNames.apiQueryClientHooksServices,
      wrapperHelper
    ),
  ];
}

function createWrapperReturnTypes(
  wrapperHelper: WrapperHelperDeclaration,
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  return wrapperHelper.runtimeKind === 'react'
    ? createReactWrapperReturnTypes(wrapperHelper, wrapperTypeLocalNames)
    : createApiWrapperReturnTypes(wrapperHelper, wrapperTypeLocalNames);
}

function createTypedParameter(name: string, typeName: string) {
  const parameter = t.identifier(name);
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsTypeReference(t.identifier(typeName))
  );
  return parameter;
}

function createFallbackParameter() {
  const parameter = t.identifier('callbacksOrOptions');
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeLiteral([]),
      t.tsNullKeyword(),
      t.tsUndefinedKeyword(),
    ])
  );
  return parameter;
}

function createImplementationParameter(
  wrapperTypeLocalNames: WrapperTypeLocalNames
) {
  const parameter = t.identifier('callbacksOrOptions');
  parameter.typeAnnotation = t.tsTypeAnnotation(
    t.tsUnionType([
      t.tsTypeReference(
        t.identifier(wrapperTypeLocalNames.createAPIClientOptions)
      ),
      t.tsTypeLiteral([]),
      t.tsNullKeyword(),
      t.tsUndefinedKeyword(),
    ])
  );
  return parameter;
}

function createClientFunctionOverloadDeclaration(
  wrapperHelper: WrapperHelperDeclaration,
  parameter: t.Identifier,
  returnType: t.TSType
) {
  return t.tsDeclareFunction(
    t.identifier(wrapperHelper.clientFunctionName),
    null,
    [parameter],
    t.tsTypeAnnotation(returnType)
  );
}
