import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { ServiceFactoryOptions } from '../getServiceFactory.js';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../../lib/createOperationCommonTSDoc.js';
import { astToString } from '../astToString.js';
import { createInfiniteQueryOptionsArgumentExamplePropertyAssignmentNodes } from './createUseInfiniteQueryOperationTSDocExample.js';
import { createOperationMethodBodyParametersExampleNode } from './lib/createOperationMethodBodyParametersExampleNode.js';
import { createOperationMethodCallExpressionExampleNode } from './lib/createOperationMethodCallExpressionExampleNode.js';
import { createOperationMethodParametersExampleNodes } from './lib/createOperationMethodParametersExampleNodes.js';

export function createInfiniteQueryOptionsOperationTSDocExample(
  operation: ServiceOperation,
  serviceVariableName: string,
  {
    queryableWriteOperations,
  }: Pick<ServiceFactoryOptions, 'queryableWriteOperations'>
): string[] {
  const factory = ts.factory;

  const commonTSDoc = [
    'Creates type-safe TanStack Query infinite query options (`queryKey` and `queryFn`) for use with `useInfiniteQuery`, `useSuspenseInfiniteQuery`, or `queryClient` methods.',
    '',
    ...createOperationCommonTSDoc(operation),
    '@see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/infiniteQueryOptions|`infiniteQueryOptions(...)` documentation}',
    '',
  ];

  const parameterProperties = [
    queryableWriteOperations &&
      createOperationMethodBodyParametersExampleNode(operation),
    ...createOperationMethodParametersExampleNodes({
      ...operation,
      parameters: operation.parameters?.filter((parameter) =>
        parameter.in === 'query' ? parameter.required : true
      ),
    }),
  ].filter((node) => !!node);

  const hasOperationParameters =
    Boolean(operation.parameters?.length) ||
    Boolean(queryableWriteOperations && operation.requestBody);

  const parametersArgumentNode =
    parameterProperties.length > 0
      ? factory.createObjectLiteralExpression(parameterProperties, true)
      : factory.createIdentifier('undefined');

  const infiniteQueryOptionProperties =
    createInfiniteQueryOptionsArgumentExamplePropertyAssignmentNodes(
      operation
    ).map((node) =>
      !hasOperationParameters &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'initialPageParam'
        ? factory.createPropertyAssignment(
            factory.createIdentifier('initialPageParam'),
            factory.createIdentifier('undefined')
          )
        : node
    );

  return [
    ...commonTSDoc,
    '@example Infinite query options',
    '```ts',
    ...(
      'const options = ' +
      astToString(
        createOperationMethodCallExpressionExampleNode(
          operation,
          {
            serviceVariableName,
            operationMethodName: 'infiniteQueryOptions',
          },
          [
            parametersArgumentNode,
            factory.createObjectLiteralExpression(
              infiniteQueryOptionProperties,
              true
            ),
          ]
        )
      ).trim() +
      ';'
    ).split('\n'),
    'const { data, fetchNextPage } = useInfiniteQuery(options);',
    '```',
  ];
}
