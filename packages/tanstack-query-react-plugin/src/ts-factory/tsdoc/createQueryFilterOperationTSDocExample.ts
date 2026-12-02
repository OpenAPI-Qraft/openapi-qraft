import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { ServiceFactoryOptions } from '../getServiceFactory.js';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../../lib/createOperationCommonTSDoc.js';
import { astToString } from '../astToString.js';
import { createOperationMethodBodyParametersExampleNode } from './lib/createOperationMethodBodyParametersExampleNode.js';
import { createOperationMethodCallExpressionExampleNode } from './lib/createOperationMethodCallExpressionExampleNode.js';
import { createOperationMethodParametersExampleNodes } from './lib/createOperationMethodParametersExampleNodes.js';

type QueryFilterMethodName = 'queryFilter' | 'infiniteQueryFilter';

const QUERY_FILTER_QUERY_KIND: Record<QueryFilterMethodName, string> = {
  queryFilter: 'regular queries',
  infiniteQueryFilter: 'infinite queries',
};

/**
 * Generates TSDoc lines with examples for `queryFilter` and `infiniteQueryFilter` operation methods.
 *
 * @returns An array of TSDoc comment lines for the specified query filter method.
 */
export function createQueryFilterOperationTSDocExample(
  operation: ServiceOperation,
  serviceVariableName: string,
  {
    queryableWriteOperations,
    operationMethodName = 'queryFilter',
  }: Pick<ServiceFactoryOptions, 'queryableWriteOperations'> & {
    operationMethodName?: QueryFilterMethodName;
  }
): string[] {
  const queryKind = QUERY_FILTER_QUERY_KIND[operationMethodName];

  const example: string[] = [
    `Creates type-safe TanStack Query filters (\`queryKey\` and filter options) for matching ${queryKind} of this operation in \`queryClient\` methods or hooks.`,
    '',
    ...createOperationCommonTSDoc(operation),
    `@see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/${operationMethodName}|\`${operationMethodName}(...)\` documentation}`,
    `@example Match all ${queryKind} for this operation`,
    '```ts',
    ...(
      'await queryClient.invalidateQueries(' +
      astToString(
        createOperationMethodCallExpressionExampleNode(
          operation,
          {
            serviceVariableName,
            operationMethodName,
          },
          undefined
        )
      ).trim() +
      ');'
    ).split('\n'),
    '```',
  ];

  if (
    operation.parameters?.length ||
    (queryableWriteOperations && operation.requestBody)
  ) {
    const factory = ts.factory;

    example.push(
      `@example Match ${queryKind} with specific parameters`,
      '```ts',
      ...(
        'await queryClient.invalidateQueries(' +
        astToString(
          createOperationMethodCallExpressionExampleNode(
            operation,
            {
              serviceVariableName,
              operationMethodName,
            },
            [
              factory.createObjectLiteralExpression(
                [
                  factory.createPropertyAssignment(
                    factory.createIdentifier('parameters'),
                    factory.createObjectLiteralExpression(
                      [
                        queryableWriteOperations &&
                          createOperationMethodBodyParametersExampleNode(
                            operation
                          ),
                        ...createOperationMethodParametersExampleNodes(
                          operation
                        ),
                      ].filter((node) => !!node),
                      true
                    )
                  ),
                ],
                true
              ),
            ]
          )
        ).trim() +
        ');'
      ).split('\n'),
      '```'
    );
  }

  return example;
}
