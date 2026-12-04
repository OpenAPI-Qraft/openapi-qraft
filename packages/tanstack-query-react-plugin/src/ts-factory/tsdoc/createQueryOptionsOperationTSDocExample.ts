import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { ServiceFactoryOptions } from '../getServiceFactory.js';
import ts from 'typescript';
import { createOperationCommonTSDoc } from '../../lib/createOperationCommonTSDoc.js';
import { astToString } from '../astToString.js';
import { createOperationMethodBodyParametersExampleNode } from './lib/createOperationMethodBodyParametersExampleNode.js';
import { createOperationMethodCallExpressionExampleNode } from './lib/createOperationMethodCallExpressionExampleNode.js';
import { createOperationMethodParametersExampleNodes } from './lib/createOperationMethodParametersExampleNodes.js';

export function createQueryOptionsOperationTSDocExample(
  operation: ServiceOperation,
  serviceVariableName: string,
  {
    queryableWriteOperations,
  }: Pick<ServiceFactoryOptions, 'queryableWriteOperations'>
): string[] {
  const example: string[] = [
    'Creates type-safe TanStack Query options (`queryKey` and `queryFn`) for use with `useQuery`, `useSuspenseQuery`, `useQueries`, or `queryClient` methods.',
    '',
    ...createOperationCommonTSDoc(operation),
    '@see {@link https://openapi-qraft.github.io/openapi-qraft/docs/options-and-filters/queryOptions|`queryOptions(...)` documentation}',
  ];

  if (
    !operation.parameters?.some((parameter) => parameter.required) &&
    !(queryableWriteOperations && operation.requestBody?.required)
  ) {
    example.push(
      '@example Query options without parameters',
      '```ts',
      ...(
        'const options = ' +
        astToString(
          createOperationMethodCallExpressionExampleNode(
            operation,
            {
              serviceVariableName,
              operationMethodName: 'queryOptions',
            },
            undefined
          )
        ).trim() +
        ';'
      ).split('\n'),
      'const { data } = useQuery(options);',
      '```'
    );
  }

  if (
    operation.parameters?.length ||
    (queryableWriteOperations && operation.requestBody)
  ) {
    const factory = ts.factory;

    example.push(
      '@example Query options with parameters',
      '```ts',
      ...(
        'const options = ' +
        astToString(
          createOperationMethodCallExpressionExampleNode(
            operation,
            {
              serviceVariableName,
              operationMethodName: 'queryOptions',
            },
            [
              factory.createObjectLiteralExpression(
                [
                  queryableWriteOperations &&
                    createOperationMethodBodyParametersExampleNode(operation),
                  ...createOperationMethodParametersExampleNodes(operation),
                ].filter((node) => !!node),
                true
              ),
            ]
          )
        ).trim() +
        ';'
      ).split('\n'),
      'const { data } = useQuery(options);',
      '```'
    );
  }

  return example;
}
