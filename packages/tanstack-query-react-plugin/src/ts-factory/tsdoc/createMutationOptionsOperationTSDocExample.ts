import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../../lib/createOperationCommonTSDoc.js';
import { astToString } from '../astToString.js';
import { createOperationMethodCallExpressionExampleNode } from './lib/createOperationMethodCallExpressionExampleNode.js';
import { createOperationMethodParametersExampleNodes } from './lib/createOperationMethodParametersExampleNodes.js';

export function createMutationOptionsOperationTSDocExample(
  operation: ServiceOperation,
  serviceVariableName: string
): string[] {
  const factory = ts.factory;

  const example: string[] = [
    'Creates type-safe TanStack Query mutation options (`mutationKey` and `mutationFn`) for use with `useMutation`.',
    '',
    ...createOperationCommonTSDoc(operation),
    '@see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/mutationOptions|`mutationOptions(...)` documentation}',
    '@example Mutation options with predefined parameters, e.g., for updating',
    '```ts',
    ...(
      'const options = ' +
      astToString(
        createOperationMethodCallExpressionExampleNode(
          operation,
          {
            serviceVariableName,
            operationMethodName: 'mutationOptions',
          },
          [
            factory.createObjectLiteralExpression(
              createOperationMethodParametersExampleNodes(operation),
              true
            ),
          ]
        )
      ).trim() +
      ';'
    ).split('\n'),
    'const { mutate } = useMutation(options);',
    'mutate(body);',
    '```',
    '@example Mutation options without predefined parameters, e.g., for creating',
    '```ts',
    ...(
      'const options = ' +
      astToString(
        createOperationMethodCallExpressionExampleNode(
          operation,
          {
            serviceVariableName,
            operationMethodName: 'mutationOptions',
          },
          undefined
        )
      ).trim() +
      ';'
    ).split('\n'),
    'const { mutate } = useMutation(options);',
    ...astToString([
      factory.createExpressionStatement(
        factory.createCallExpression(
          factory.createIdentifier('mutate'),
          undefined,
          [
            factory.createObjectLiteralExpression(
              [
                factory.createPropertyAssignment(
                  factory.createIdentifier('body'),
                  factory.createIdentifier('bodyPayload')
                ),
                ...createOperationMethodParametersExampleNodes(operation),
              ],
              true
            ),
          ]
        )
      ),
    ])
      .trim()
      .split('\n'),
    '```',
  ];

  return example;
}
