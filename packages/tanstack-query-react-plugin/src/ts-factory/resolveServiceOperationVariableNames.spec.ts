import type { ServiceOperation } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import { describe, expect, it } from 'vitest';
import {
  getModuleTypeImports,
  resolveServiceOperationSchemaNames,
  resolveServiceOperationVariableNames,
} from './resolveServiceOperationVariableNames.js';

function createMockOperation(
  method: ServiceOperation['method'],
  path: string,
  name = `${method}_${path}`
): ServiceOperation {
  return {
    method,
    path,
    name,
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

describe('resolveServiceOperationSchemaNames', () => {
  it('avoids collisions between local schema variables and other operation exports', () => {
    const service = { typeName: 'ItemsService', variableName: 'itemsService' };
    const operations = [
      createMockOperation('get', '/foo', 'foo'),
      createMockOperation('get', '/foo-schema', 'fooSchema'),
      createMockOperation('get', '/foo-schema-2', 'fooSchema2'),
    ];
    const operationVariableNames = resolveServiceOperationVariableNames(
      service,
      operations
    );

    const schemaNames = resolveServiceOperationSchemaNames(
      service,
      operations,
      operationVariableNames
    );

    expect(schemaNames.get('foo')).toEqual({
      variableName: 'fooSchema3',
      typeName: 'FooSchema',
    });
    expect(schemaNames.get('fooSchema')).toEqual({
      variableName: 'fooSchemaSchema',
      typeName: 'FooSchemaSchema',
    });
    expect(schemaNames.get('fooSchema2')).toEqual({
      variableName: 'fooSchema2Schema',
      typeName: 'FooSchema2Schema',
    });
  });

  it('disambiguates case and separator collisions between operations', () => {
    const service = { typeName: 'ItemsService', variableName: 'itemsService' };
    const operations = [
      createMockOperation('get', '/a', 'get_item'),
      createMockOperation('get', '/b', 'get-item'),
      createMockOperation('get', '/c', 'GetItem'),
    ];
    const operationVariableNames = resolveServiceOperationVariableNames(
      service,
      operations
    );

    const schemaNames = resolveServiceOperationSchemaNames(
      service,
      operations,
      operationVariableNames
    );

    expect(schemaNames.get('get_item')).toEqual({
      variableName: 'getItemSchema',
      typeName: 'GetItemSchema',
    });
    expect(schemaNames.get('get-item')).toEqual({
      variableName: 'getItemSchema2',
      typeName: 'GetItemSchema2',
    });
    expect(schemaNames.get('GetItem')).toEqual({
      variableName: 'getItemSchema3',
      typeName: 'GetItemSchema3',
    });
  });

  it('avoids collisions with service exports, service type, imported wrappers, and reserved type names', () => {
    const service = {
      typeName: 'GetItemSchema',
      variableName: 'getItemSchema',
    };
    const operations = [
      createMockOperation('get', '/item', 'getItem'),
      createMockOperation('get', '/other', 'other'),
    ];
    const options = {
      operationParametersTypeWrapper: {
        '/other': { type: 'OtherSchema', import: './wrapper.js' },
      },
    };
    const operationVariableNames = resolveServiceOperationVariableNames(
      service,
      operations,
      options
    );

    const schemaNames = resolveServiceOperationSchemaNames(
      service,
      operations,
      operationVariableNames,
      {
        ...options,
        reservedTypeNames: ['GetItemSchema2'],
      }
    );

    expect(schemaNames.get('getItem')).toEqual({
      variableName: 'getItemSchema2',
      typeName: 'GetItemSchema3',
    });
    expect(schemaNames.get('other')).toEqual({
      variableName: 'otherSchema',
      typeName: 'OtherSchema2',
    });
  });

  it('sanitizes leading digits, reserved words, and non-ASCII operation names', () => {
    const service = { typeName: 'ItemsService', variableName: 'itemsService' };
    const operations = [
      createMockOperation('delete', '/items', 'delete'),
      createMockOperation('get', '/123', '123'),
      createMockOperation('get', '/jp', '日本語'),
    ];
    const operationVariableNames = resolveServiceOperationVariableNames(
      service,
      operations
    );

    const schemaNames = resolveServiceOperationSchemaNames(
      service,
      operations,
      operationVariableNames
    );

    expect(schemaNames.get('delete')).toEqual({
      variableName: 'deleteSchema',
      typeName: 'DeleteSchema',
    });
    expect(schemaNames.get('123')).toEqual({
      variableName: '_123Schema',
      typeName: '_123Schema',
    });
    expect(schemaNames.get('日本語')).toEqual({
      variableName: 'operationSchema',
      typeName: 'OperationSchema',
    });
  });
});
