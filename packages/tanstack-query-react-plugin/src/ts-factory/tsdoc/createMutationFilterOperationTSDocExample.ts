import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../../lib/createOperationCommonTSDoc.js';
import { astToString } from '../astToString.js';
import { createOperationMethodCallExpressionExampleNode } from './lib/createOperationMethodCallExpressionExampleNode.js';
import { createOperationMethodParametersExampleNodes } from './lib/createOperationMethodParametersExampleNodes.js';

export function createMutationFilterOperationTSDocExample(
  operation: ServiceOperation,
  serviceVariableName: string
): string[] {
  const example: string[] = [
    'Creates type-safe TanStack Query mutation filters (`mutationKey` and filter options) for matching mutations of this operation in `queryClient` methods or hooks.',
    '',
    ...createOperationCommonTSDoc(operation),
    '@see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationFilter|`mutationFilter(...)` documentation}',
    '@example Match all mutations for this operation',
    '```ts',
    ...(
      'const count = queryClient.isMutating(' +
      astToString(
        createOperationMethodCallExpressionExampleNode(
          operation,
          {
            serviceVariableName,
            operationMethodName: 'mutationFilter',
          },
          undefined
        )
      ).trim() +
      ');'
    ).split('\n'),
    '```',
  ];

  if (operation.parameters?.length) {
    const factory = ts.factory;

    example.push(
      '@example Match mutations with specific parameters',
      '```ts',
      ...(
        'const count = queryClient.isMutating(' +
        astToString(
          createOperationMethodCallExpressionExampleNode(
            operation,
            {
              serviceVariableName,
              operationMethodName: 'mutationFilter',
            },
            [
              factory.createObjectLiteralExpression(
                [
                  factory.createPropertyAssignment(
                    factory.createIdentifier('parameters'),
                    factory.createObjectLiteralExpression(
                      createOperationMethodParametersExampleNodes(operation),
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
