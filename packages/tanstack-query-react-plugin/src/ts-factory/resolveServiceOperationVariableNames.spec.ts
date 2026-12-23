import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { describe, expect, it } from 'vitest';
import { getModuleTypeImports } from './resolveServiceOperationVariableNames.js';

function createMockOperation(
  method: ServiceOperation['method'],
  path: string
): ServiceOperation {
  return {
    method,
    path,
    name: `${method}_${path}`,
  } as ServiceOperation;
}

describe('getModuleTypeImports', () => {
  it('returns no module type imports for empty operations even when queryableWriteOperations is true', () => {
    expect(
      getModuleTypeImports([], {
        queryableWriteOperations: false,
        imperativeQuery: true,
      })
    ).toEqual({});

    expect(
      getModuleTypeImports([], {
        queryableWriteOperations: true,
        imperativeQuery: true,
      })
    ).toEqual({});
  });

  it('includes query imports for write operations only when queryableWriteOperations is enabled', () => {
    const postOp = createMockOperation('post', '/items');

    const mutationOnlyImports = getModuleTypeImports([postOp], {
      queryableWriteOperations: false,
      imperativeQuery: true,
    });
    const queryableWriteImports = getModuleTypeImports([postOp], {
      queryableWriteOperations: true,
      imperativeQuery: true,
    });

    const mutationOnlySpecifiers = Object.values(mutationOnlyImports).flat();
    const queryableWriteSpecifiers = Object.values(
      queryableWriteImports
    ).flat();

    expect(mutationOnlySpecifiers).toContain('UseMutationResult');
    expect(mutationOnlySpecifiers).not.toContain('UseQueryResult');
    expect(queryableWriteSpecifiers).toContain('UseMutationResult');
    expect(queryableWriteSpecifiers).toContain('UseQueryResult');
  });
});
