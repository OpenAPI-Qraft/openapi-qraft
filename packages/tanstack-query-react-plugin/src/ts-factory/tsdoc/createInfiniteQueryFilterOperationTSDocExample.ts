import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { ServiceFactoryOptions } from '../getServiceFactory.js';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../../lib/createOperationCommonTSDoc.js';
import { astToString } from '../astToString.js';
import { createOperationMethodBodyParametersExampleNode } from './lib/createOperationMethodBodyParametersExampleNode.js';
import { createOperationMethodCallExpressionExampleNode } from './lib/createOperationMethodCallExpressionExampleNode.js';
import { createOperationMethodParametersExampleNodes } from './lib/createOperationMethodParametersExampleNodes.js';

export function createInfiniteQueryFilterOperationTSDocExample(
  operation: ServiceOperation,
  serviceVariableName: string,
  {
    queryableWriteOperations,
  }: Pick<ServiceFactoryOptions, 'queryableWriteOperations'>
): string[] {
  const example: string[] = [
    'Creates type-safe TanStack Query filters (`queryKey` and filter options) for matching infinite queries of this operation in `queryClient` methods or hooks.',
    '',
    ...createOperationCommonTSDoc(operation),
    '@see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/infiniteQueryFilter|`infiniteQueryFilter(...)` documentation}',
    '@example Match all infinite queries for this operation',
    '```ts',
    ...(
      'await queryClient.invalidateQueries(' +
      astToString(
        createOperationMethodCallExpressionExampleNode(
          operation,
          {
            serviceVariableName,
            operationMethodName: 'infiniteQueryFilter',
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
      '@example Match infinite queries with specific parameters',
      '```ts',
      ...(
        'await queryClient.invalidateQueries(' +
        astToString(
          createOperationMethodCallExpressionExampleNode(
            operation,
            {
              serviceVariableName,
              operationMethodName: 'infiniteQueryFilter',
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
