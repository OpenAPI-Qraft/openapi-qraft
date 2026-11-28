import type { BrandedClientOptionsReference } from './getCreateAPIClientOptionsFactory.js';
import ts from 'typescript';
import {
  getBrandedClientOptionsImportPath,
  getBrandedClientOptionsTypeNames,
} from './getCreateAPIClientOptionsFactory.js';

type Options = {
  contextName: string;
  explicitImportExtensions?: '.js' | '.ts' | undefined;
  optionsFn?: BrandedClientOptionsReference | undefined;
};

export const getContextFactory = ({
  contextName,
  explicitImportExtensions,
  optionsFn,
}: Options) => {
  const factory = ts.factory;
  const queryClientOptionsTypeName = optionsFn
    ? getBrandedClientOptionsTypeNames(optionsFn.functionName, optionsFn.brand)
        .queryClientOptions
    : 'CreateAPIQueryClientOptions';
  const queryClientOptionsImportPath = optionsFn
    ? getBrandedClientOptionsImportPath(
        optionsFn.filename,
        explicitImportExtensions
      )
    : '@openapi-qraft/react';

  return [
    factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        true,
        undefined,
        factory.createNamedImports([
          factory.createImportSpecifier(
            false,
            undefined,
            factory.createIdentifier(queryClientOptionsTypeName)
          ),
        ])
      ),
      factory.createStringLiteral(queryClientOptionsImportPath),
      undefined
    ),
    factory.createImportDeclaration(
      undefined,
      factory.createImportClause(
        false,
        undefined,
        factory.createNamedImports([
          factory.createImportSpecifier(
            false,
            undefined,
            factory.createIdentifier('createContext')
          ),
        ])
      ),
      factory.createStringLiteral('react'),
      undefined
    ),
    factory.createVariableStatement(
      [factory.createToken(ts.SyntaxKind.ExportKeyword)],
      factory.createVariableDeclarationList(
        [
          factory.createVariableDeclaration(
            factory.createIdentifier(contextName),
            undefined,
            undefined,
            factory.createCallExpression(
              factory.createIdentifier('createContext'),
              [
                factory.createUnionTypeNode([
                  factory.createTypeReferenceNode(
                    factory.createIdentifier(queryClientOptionsTypeName),
                    undefined
                  ),
                  factory.createKeywordTypeNode(ts.SyntaxKind.UndefinedKeyword),
                ]),
              ],
              [factory.createIdentifier('undefined')]
            )
          ),
        ],
        ts.NodeFlags.Const
      )
    ),
  ];
};
