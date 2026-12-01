import type { BrandableOptionProperty } from '../lib/createApiClientOptionsFn.js';
import type { OverrideImportType } from './OverrideImportType.js';
import ts from 'typescript';
import { ALL_BRANDABLE_OPTION_PROPERTIES } from '../lib/createApiClientOptionsFn.js';
import { getOverriddenImportDeclarationsFactory } from './getOverriddenImportDeclarationsFactory.js';

export type CreateAPIClientOptionsFactoryOptions = {
  functionName: string;
  brand: readonly BrandableOptionProperty[];
  explicitImportExtensions?: '.js' | '.ts' | undefined;
  importTypeOverrides?:
    | OverrideImportType[keyof OverrideImportType]
    | undefined;
};

export type BrandedClientOptionsReference = {
  functionName: string;
  filename: string;
  brand: readonly BrandableOptionProperty[];
};

export type BrandedClientOptionsTypeNames = {
  queryClientOptions: string;
  basicQueryClientOptions: string | undefined;
  basicClientOptions: string | undefined;
  exportedInterfaceNames: string[];
};

type BaseQraftOptionsInterfaceName =
  | 'CreateAPIQueryClientOptions'
  | 'CreateAPIBasicQueryClientOptions'
  | 'CreateAPIBasicClientOptions';

type BrandedOptionVariant = {
  baseInterfaceName: BaseQraftOptionsInterfaceName;
  brandedInterfaceName: string;
  brandedProperties: BrandableOptionProperty[];
};

/**
 * Returns the private `unique symbol` identifier name for a branded option property.
 */
export function getBrandedOptionSymbolName(
  functionName: string,
  property: BrandableOptionProperty
): string {
  return `${functionName}${capitalizeFirst(property)}Brand`;
}

/**
 * Computes deterministic exported branded interface names for a given options helper and brand set.
 * The `Branded` infix ensures generated interface names never collide with `@openapi-qraft/react` types.
 */
export function getBrandedClientOptionsTypeNames(
  functionName: string,
  brand: readonly BrandableOptionProperty[]
): BrandedClientOptionsTypeNames {
  if (!functionName) {
    throw new Error('functionName must be a non-empty string.');
  }

  const normalizedBrand = normalizeBrandProperties(brand);
  const prefix = capitalizeFirst(functionName);
  const queryClientOptions = `${prefix}BrandedQueryClientOptions`;
  const hasQueryClient = normalizedBrand.includes('queryClient');
  const hasBasicClientProperty =
    normalizedBrand.includes('requestFn') ||
    normalizedBrand.includes('baseUrl');

  const basicQueryClientOptions = hasQueryClient
    ? `${prefix}BrandedBasicQueryClientOptions`
    : undefined;
  const basicClientOptions = hasBasicClientProperty
    ? `${prefix}BrandedBasicClientOptions`
    : undefined;

  const exportedInterfaceNames = [
    queryClientOptions,
    basicQueryClientOptions,
    basicClientOptions,
  ].filter((name): name is string => name !== undefined);

  return {
    queryClientOptions,
    basicQueryClientOptions,
    basicClientOptions,
    exportedInterfaceNames,
  };
}

/**
 * Builds the relative module import specifier for a generated options helper file.
 */
export function getBrandedClientOptionsImportPath(
  filename: string,
  explicitImportExtensions: '.js' | '.ts' | undefined
): string {
  return `./${filename}${explicitImportExtensions ?? ''}`;
}

/**
 * Builds TypeScript AST statements for a branded API client options helper module.
 */
export const getCreateAPIClientOptionsFactory = (
  options: CreateAPIClientOptionsFactoryOptions
): ts.Statement[] => {
  const { functionName, brand, importTypeOverrides } = options;

  if (!functionName) {
    throw new Error('functionName must be a non-empty string.');
  }

  const normalizedBrand = normalizeBrandProperties(brand);
  const variants = resolveBrandedOptionVariants(functionName, normalizedBrand);

  return [
    ...getCreateAPIClientOptionsImportsFactory(variants, importTypeOverrides),
    ...getBrandSymbolDeclarationsFactory(functionName, normalizedBrand),
    ...getBrandedInterfacesFactory(functionName, variants),
    ...getCreateAPIClientOptionsFunctionFactory(functionName, variants),
  ];
};

function capitalizeFirst(value: string): string {
  return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : '';
}

function normalizeBrandProperties(
  brand: readonly BrandableOptionProperty[]
): BrandableOptionProperty[] {
  const validProperties = new Set<string>(ALL_BRANDABLE_OPTION_PROPERTIES);

  for (const property of brand) {
    if (!validProperties.has(property)) {
      throw new Error(
        `Invalid brand property '${String(property)}'. Expected one of: ${ALL_BRANDABLE_OPTION_PROPERTIES.join(', ')}.`
      );
    }
  }

  const selected = new Set<BrandableOptionProperty>(brand);
  const normalized = ALL_BRANDABLE_OPTION_PROPERTIES.filter((property) =>
    selected.has(property)
  );

  if (normalized.length === 0) {
    throw new Error(
      'At least one brand property must be specified to generate branded API client options.'
    );
  }

  return normalized;
}

function resolveBrandedOptionVariants(
  functionName: string,
  normalizedBrand: readonly BrandableOptionProperty[]
): BrandedOptionVariant[] {
  const typeNames = getBrandedClientOptionsTypeNames(
    functionName,
    normalizedBrand
  );

  // Order most-specific `CreateAPIQueryClientOptions` first because it extends both basic option interfaces.
  const variants: BrandedOptionVariant[] = [
    {
      baseInterfaceName: 'CreateAPIQueryClientOptions',
      brandedInterfaceName: typeNames.queryClientOptions,
      brandedProperties: [...normalizedBrand],
    },
  ];

  if (typeNames.basicQueryClientOptions) {
    variants.push({
      baseInterfaceName: 'CreateAPIBasicQueryClientOptions',
      brandedInterfaceName: typeNames.basicQueryClientOptions,
      brandedProperties: ['queryClient'],
    });
  }

  if (typeNames.basicClientOptions) {
    variants.push({
      baseInterfaceName: 'CreateAPIBasicClientOptions',
      brandedInterfaceName: typeNames.basicClientOptions,
      brandedProperties: normalizedBrand.filter(
        (property): property is 'requestFn' | 'baseUrl' =>
          property === 'requestFn' || property === 'baseUrl'
      ),
    });
  }

  return variants;
}

function getCreateAPIClientOptionsImportsFactory(
  variants: readonly BrandedOptionVariant[],
  importTypeOverrides: OverrideImportType[keyof OverrideImportType] | undefined
): ts.Statement[] {
  const factory = ts.factory;
  const availableQraftImportedTypes = variants
    .map((variant) => variant.baseInterfaceName)
    .sort();
  const qraftImportTypeOverrides =
    importTypeOverrides?.['@openapi-qraft/react'];
  const qraftTypesToImport = availableQraftImportedTypes.filter(
    (typeName) => !qraftImportTypeOverrides?.[typeName]
  );

  const imports: ts.Statement[] = [];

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
        importTypeOverrides
      )
    );
  }

  return imports;
}

function getBrandSymbolDeclarationsFactory(
  functionName: string,
  normalizedBrand: readonly BrandableOptionProperty[]
): ts.Statement[] {
  const factory = ts.factory;

  return normalizedBrand.map((property) =>
    factory.createVariableStatement(
      [factory.createToken(ts.SyntaxKind.DeclareKeyword)],
      factory.createVariableDeclarationList(
        [
          factory.createVariableDeclaration(
            factory.createIdentifier(
              getBrandedOptionSymbolName(functionName, property)
            ),
            undefined,
            factory.createTypeOperatorNode(
              ts.SyntaxKind.UniqueKeyword,
              factory.createKeywordTypeNode(ts.SyntaxKind.SymbolKeyword)
            ),
            undefined
          ),
        ],
        ts.NodeFlags.Const
      )
    )
  );
}

function getBrandedInterfacesFactory(
  functionName: string,
  variants: readonly BrandedOptionVariant[]
): ts.Statement[] {
  const factory = ts.factory;

  return variants.map((variant) =>
    factory.createInterfaceDeclaration(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      factory.createIdentifier(variant.brandedInterfaceName),
      undefined,
      [
        factory.createHeritageClause(ts.SyntaxKind.ExtendsKeyword, [
          factory.createExpressionWithTypeArguments(
            factory.createIdentifier(variant.baseInterfaceName),
            undefined
          ),
        ]),
      ],
      variant.brandedProperties.map((property) =>
        factory.createPropertySignature(
          [factory.createToken(ts.SyntaxKind.ReadonlyKeyword)],
          factory.createIdentifier(property),
          undefined,
          factory.createIntersectionTypeNode([
            factory.createIndexedAccessTypeNode(
              factory.createTypeReferenceNode(
                factory.createIdentifier(variant.baseInterfaceName),
                undefined
              ),
              factory.createLiteralTypeNode(
                factory.createStringLiteral(property)
              )
            ),
            factory.createTypeLiteralNode([
              factory.createPropertySignature(
                [factory.createToken(ts.SyntaxKind.ReadonlyKeyword)],
                factory.createComputedPropertyName(
                  factory.createIdentifier(
                    getBrandedOptionSymbolName(functionName, property)
                  )
                ),
                undefined,
                factory.createLiteralTypeNode(factory.createTrue())
              ),
            ]),
          ])
        )
      )
    )
  );
}

function getCreateAPIClientOptionsFunctionFactory(
  functionName: string,
  variants: readonly BrandedOptionVariant[]
): ts.Statement[] {
  const factory = ts.factory;
  const exportModifier = [factory.createToken(ts.SyntaxKind.ExportKeyword)];

  const overloadDeclarations = variants.map((variant) =>
    factory.createFunctionDeclaration(
      exportModifier,
      undefined,
      factory.createIdentifier(functionName),
      undefined,
      [
        factory.createParameterDeclaration(
          undefined,
          undefined,
          factory.createIdentifier('options'),
          undefined,
          factory.createTypeReferenceNode(
            factory.createIdentifier(variant.baseInterfaceName),
            undefined
          ),
          undefined
        ),
      ],
      factory.createTypeReferenceNode(
        factory.createIdentifier(variant.brandedInterfaceName),
        undefined
      ),
      undefined
    )
  );

  const baseTypeNames = variants.map((variant) => variant.baseInterfaceName);
  const brandedTypeNames = variants.map(
    (variant) => variant.brandedInterfaceName
  );

  const implementationDeclaration = factory.createFunctionDeclaration(
    exportModifier,
    undefined,
    factory.createIdentifier(functionName),
    undefined,
    [
      factory.createParameterDeclaration(
        undefined,
        undefined,
        factory.createIdentifier('options'),
        undefined,
        createUnionOrSingleTypeReference(baseTypeNames),
        undefined
      ),
    ],
    createUnionOrSingleTypeReference(brandedTypeNames),
    factory.createBlock(
      [
        factory.createReturnStatement(
          factory.createAsExpression(
            factory.createIdentifier('options'),
            createUnionOrSingleTypeReference(brandedTypeNames)
          )
        ),
      ],
      true
    )
  );

  return [...overloadDeclarations, implementationDeclaration];
}

function createUnionOrSingleTypeReference(
  typeNames: readonly string[]
): ts.TypeNode {
  const factory = ts.factory;
  const typeNodes = typeNames.map((typeName) =>
    factory.createTypeReferenceNode(
      factory.createIdentifier(typeName),
      undefined
    )
  );

  return typeNodes.length === 1
    ? typeNodes[0]
    : factory.createUnionTypeNode(typeNodes);
}
