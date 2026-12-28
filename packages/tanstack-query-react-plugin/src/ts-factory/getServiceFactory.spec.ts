import type { OpenAPISchemaType } from '@openapi-qraft/plugin/lib/open-api/OpenAPISchemaType';
import type { OpenAPIService } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { ServiceFactoryOptions } from './getServiceFactory.js';
import { getServices } from '@openapi-qraft/plugin/lib/open-api/getServices';
import {
  parseOperationNameModifier,
  processOperationNameModifierOption,
} from '@openapi-qraft/plugin/lib/processOperationNameModifierOption';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { resolveFilteredCallbacks } from '../lib/filterCallbacks.js';
import { collectGeneratedCallbackNames } from '../lib/operationCallbacks.js';
import { resolveTanStackQueryCapabilities } from '../lib/resolveTanStackQueryVersion.js';
import { astSectionsToString, astToString } from './astToString.js';
import { getCreateAPIClientFactory } from './getCreateAPIClientFactory.js';
import { getServiceFactory } from './getServiceFactory.js';
import { getServiceIndexFactory } from './getServiceIndexFactory.js';

describe('service operation variable names', () => {
  it('allocates safe variable names for reserved words while preserving public operation names', () => {
    const reservedWords = [
      'arguments',
      'await',
      'break',
      'case',
      'catch',
      'class',
      'const',
      'continue',
      'debugger',
      'default',
      'delete',
      'do',
      'else',
      'enum',
      'eval',
      'export',
      'extends',
      'false',
      'finally',
      'for',
      'function',
      'if',
      'implements',
      'import',
      'in',
      'instanceof',
      'interface',
      'let',
      'new',
      'null',
      'package',
      'private',
      'protected',
      'public',
      'return',
      'static',
      'super',
      'switch',
      'this',
      'throw',
      'true',
      'try',
      'typeof',
      'var',
      'void',
      'while',
      'with',
      'yield',
    ] as const;
    const service = createService([...reservedWords]);
    const source = generateService(service);

    for (const keyword of reservedWords) {
      expect(source).toContain(`export const ${keyword}Operation =`);
      expect(source).toContain(`${keyword}: ${keyword}Operation`);
    }
    expect(source).not.toContain('export default');
  });

  it('preserves ordinary operation exports and service shorthand properties', () => {
    const service = createService(['listItems']);
    const source = generateService(service);

    expect(source).toContain('export const listItems =');
    expect(source).toContain('export const itemsService = {\n    listItems\n}');
  });

  it('emits explicit readonly type annotations when isolatedDeclarations is true', () => {
    const baseService = createService(['listItems', 'delete', '__proto__']);
    const service: OpenAPIService = {
      ...baseService,
      operations: baseService.operations.map((operation) =>
        operation.path === '/items/__proto__'
          ? { ...operation, name: '__proto__' }
          : operation
      ),
    };
    const extractServiceObjectExport = (source: string) => {
      const start = source.indexOf('export const itemsService');
      const end = source.indexOf('} as const;', start);
      expect(start).toBeGreaterThan(-1);
      expect(end).toBeGreaterThan(start);
      return source.slice(start, end + '} as const;'.length);
    };

    const source = generateService(service, {
      openapiTypesImportPath: './openapi.js',
      isolatedDeclarations: true,
    });
    expect(extractServiceObjectExport(source)).toMatchInlineSnapshot(`
      "export const itemsService: {
          readonly listItems: typeof listItems;
          readonly delete: typeof deleteOperation;
          readonly __proto__: typeof __proto__;
      } = {
          listItems,
          delete: deleteOperation,
          ["__proto__"]: __proto__
      } as const;"
    `);

    const defaultSource = generateService(service, {
      openapiTypesImportPath: './openapi.js',
      isolatedDeclarations: false,
    });
    expect(extractServiceObjectExport(defaultSource)).toMatchInlineSnapshot(`
      "export const itemsService = {
          listItems,
          delete: deleteOperation,
          ["__proto__"]: __proto__
      } as const;"
    `);
  });

  it('avoids existing operation names when allocating safe variable names', () => {
    const service = createService([
      'delete',
      'deleteOperation',
      'deleteOperation2',
    ]);
    const source = generateService(service);

    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('export const deleteOperation2 =');
    expect(source).toContain('export const deleteOperation3 =');
    expect(source).toContain('delete: deleteOperation3');

    const deleteOperation3Start = source.indexOf(
      'export const deleteOperation3 ='
    );
    const nextExportAfterDelete3 = source.indexOf(
      '\nexport ',
      deleteOperation3Start + 1
    );
    const deleteOperation3Block = source.slice(
      deleteOperation3Start,
      nextExportAfterDelete3 === -1 ? undefined : nextExportAfterDelete3
    );
    expect(deleteOperation3Block).toContain('schema: deleteSchema');
    expect(deleteOperation3Block).toContain(
      'as QraftServiceOperation<DeleteSchema, ItemsService, "delete">'
    );
    expect(source).toContain('const deleteSchema = {');
    expect(source).toContain('url: "/items/delete"');
  });

  it('reserves operation names regardless of their position in the document', () => {
    const service = createService(['deleteOperation', 'delete']);
    const source = generateService(service);

    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('export const deleteOperation2 =');
    expect(source).toContain('delete: deleteOperation2');
  });

  it('avoids collisions with the service variable and schema imports', () => {
    const service = createService(['itemsService', 'paths']);
    const source = generateService(service);

    expect(source).toContain('export const itemsServiceOperation =');
    expect(source).toContain('export const pathsOperation =');
    expect(source).toContain('itemsService: itemsServiceOperation');
    expect(source).toContain('paths: pathsOperation');
  });

  it('allocates safe names after operation name modifiers', () => {
    const { items: modifiers } = parseOperationNameModifier([
      '/items/listItems:^listItems$ ==> delete',
    ]);
    const { services, errors } = processOperationNameModifierOption(modifiers, [
      createService(['listItems']),
    ]);

    expect(errors).toEqual([]);
    const source = generateService(services[0]);
    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('delete: deleteOperation');
    expect(source).toContain('url: "/items/listItems"');
  });

  it('reserves custom parameter wrapper imports when allocating variable names', () => {
    const service = createService(['wrapper', 'delete']);
    const source = generateService(service, {
      operationParametersTypeWrapper: {
        '/items/wrapper': { type: 'wrapper', import: './wrapper' },
        '/items/delete': { type: 'deleteOperation', import: './wrapper' },
      },
    });

    expect(source).toContain('export const wrapperOperation =');
    expect(source).toContain('export const deleteOperation2 =');
    expect(source).toContain('wrapper: wrapperOperation');
    expect(source).toContain('delete: deleteOperation2');
    expect(source).toContain('from "./wrapper"');
  });

  it('uses a computed property key for __proto__ operations in the service object', () => {
    const baseService = createService(['protoOp', 'listItems']);
    const service: OpenAPIService = {
      ...baseService,
      operations: baseService.operations.map((operation, index) =>
        index === 0 ? { ...operation, name: '__proto__' } : operation
      ),
    };
    const source = generateService(service);

    expect(source).toContain('export const __proto__ =');
    expect(source).toContain('["__proto__"]: __proto__,');
    expect(source).not.toContain('__proto__: __proto__');
    expect(source).not.toMatch(
      /export const itemsService = \{[^}]*(?:\{|,)\s*__proto__\s*(?:,|\})/s
    );

    const sourceWithoutServiceObject = generateService(service, {
      exportServiceObject: 'false',
    });
    expect(sourceWithoutServiceObject).toContain('export const __proto__ =');
    expect(sourceWithoutServiceObject).toContain(
      'export interface ItemsService {'
    );
    expect(sourceWithoutServiceObject).not.toContain(
      'export const itemsService ='
    );
  });
});

describe('imperativeQuery and deprecatedMethods codegen', () => {
  it('generates query and infiniteQuery when imperativeQuery is enabled', () => {
    const optionalService = createService(['listItems']);
    const optionalSource = generateService(optionalService, {
      imperativeQuery: true,
    });

    expect(optionalSource).toContain(
      'from "@openapi-qraft/tanstack-query-react-types/imperative-query"'
    );
    expect(optionalSource).toContain('query<TData = ListItemsData>(');
    expect(optionalSource).toContain(
      'ServiceOperationImperativeQueryOptions<ListItemsSchema, ListItemsData, ListItemsParameters, OperationError<ListItemsError>, TData> | void'
    );
    expect(optionalSource).toContain('infiniteQuery<TPageParam extends');
  });

  it('generates infiniteQuery with OperationInfiniteData default TData for optional query parameters', () => {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Optional params', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items': {
          get: {
            operationId: 'listPagedItems',
            parameters: [
              {
                name: 'cursor',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Successful response',
                content: {
                  'application/json': { schema: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    };
    const service = getServices(schema)[0];
    const source = generateService(service, { imperativeQuery: true });

    expect(source).toContain(
      'TData = OperationInfiniteData<ListPagedItemsData, ListPagedItemsParameters>'
    );
    expect(source).toContain('ServiceOperationImperativeInfiniteQueryOptions<');
    expect(source).toContain('NoInfer<TPageParam>');
  });

  it('requires options for query when parameters are required', () => {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Required params', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items/{itemId}': {
          get: {
            operationId: 'getItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Successful response',
                content: {
                  'application/json': { schema: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    };
    const service = getServices(schema)[0];
    const source = generateService(service, { imperativeQuery: true });

    const querySignatureStart = source.indexOf('query<TData = GetItemData>(');
    expect(querySignatureStart).toBeGreaterThan(-1);
    const querySignature = source.slice(
      querySignatureStart,
      source.indexOf('): Promise<TData>;', querySignatureStart)
    );
    expect(querySignature).toContain(
      'ServiceOperationImperativeQueryOptions<GetItemSchema, GetItemData, GetItemParameters, OperationError<GetItemError>, TData>'
    );
    expect(querySignature).not.toContain('| void');
  });

  it('omits imperative query methods and subpath imports when imperativeQuery is disabled', () => {
    const service = createService(['listItems']);
    const source = generateService(service, { imperativeQuery: false });

    expect(source).not.toContain('imperative-query');
    expect(source).not.toContain('query<');
    expect(source).not.toContain('infiniteQuery<');
  });

  it('emits merged @deprecated TSDoc without duplicate @deprecated tags', () => {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Deprecated ops', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items/old': {
          get: {
            operationId: 'getOldItems',
            deprecated: true,
            summary: 'Legacy endpoint',
            responses: {
              200: {
                description: 'Successful response',
                content: {
                  'application/json': { schema: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    };
    const service = getServices(schema)[0];
    const capabilities = resolveTanStackQueryCapabilities({
      kind: 'semver',
      major: 5,
      minor: 108,
      patch: 1,
    });
    const source = generateService(service, {
      imperativeQuery: capabilities.imperativeQuery,
      deprecatedMethods: capabilities.deprecatedMethods,
    });

    expect(source).toContain(
      '@deprecated This operation is deprecated. Use `query(...)` instead.'
    );
    expect(source).toContain(
      "@deprecated This operation is deprecated. Use `query({ ...options, staleTime: 'static' })` instead."
    );
    expect(source).toContain(
      '@deprecated This operation is deprecated. Use `infiniteQuery(...)` instead.'
    );

    const fetchQuerySignatureIndex = source.indexOf('fetchQuery(options:');
    const fetchQueryBlock = source.slice(
      source.lastIndexOf('/**', fetchQuerySignatureIndex),
      fetchQuerySignatureIndex
    );
    expect(fetchQueryBlock).toContain(
      '@deprecated This operation is deprecated. Use `query(...)` instead.'
    );
    expect(fetchQueryBlock.match(/@deprecated/g)).toHaveLength(1);
  });
});

describe('shared service operation option aliases', () => {
  const queryOptionAliases = [
    'ServiceOperationQueryOptionsDefinedInput',
    'ServiceOperationQueryOptionsUnusedSkipTokenInput',
    'ServiceOperationQueryOptionsUndefinedInput',
    'ServiceOperationInfiniteQueryOptionsDefinedInput',
    'ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput',
    'ServiceOperationInfiniteQueryOptionsUndefinedInput',
    'ServiceOperationRegularQueryFilterInput',
    'ServiceOperationInfiniteQueryFilterInput',
    'ServiceOperationQueryFilterResult',
    'ServiceOperationTaggedQueryKey',
    'ServiceOperationTaggedInfiniteQueryKey',
    'ServiceOperationUseQueryDefinedOptions',
    'ServiceOperationUseQueryUndefinedOptions',
    'ServiceOperationUseSuspenseQueryOptions',
    'ServiceOperationUseInfiniteQueryDefinedOptions',
    'ServiceOperationUseInfiniteQueryUndefinedOptions',
    'ServiceOperationUseSuspenseInfiniteQueryOptions',
  ] as const;

  const queryTanStackTypes = [
    'DefinedInitialDataOptions',
    'UnusedSkipTokenOptions',
    'UndefinedInitialDataOptions',
    'DefinedInitialDataInfiniteOptions',
    'UnusedSkipTokenInfiniteOptions',
    'UndefinedInitialDataInfiniteOptions',
    'QueryFunction',
  ] as const;

  const mutationOptionAliases = [
    'ServiceOperationMutationCacheBase',
    'ServiceOperationMutationOptionsInput',
    'ServiceOperationMutationFilterResult',
  ] as const;

  const removedTanStackTypes = [
    'UseSuspenseQueryOptions',
    'UseSuspenseInfiniteQueryOptions',
    'InfiniteQueryPageParamsOptions',
    'MutationCache',
    'SkipToken',
  ] as const;

  function getImportedSpecifiersByModule(
    source: string
  ): Record<string, string[]> {
    const sourceFile = ts.createSourceFile(
      'service.ts',
      source,
      ts.ScriptTarget.Latest,
      true
    );
    const imports: Record<string, string[]> = {};

    for (const statement of sourceFile.statements) {
      if (
        ts.isImportDeclaration(statement) &&
        ts.isStringLiteral(statement.moduleSpecifier) &&
        statement.importClause?.namedBindings &&
        ts.isNamedImports(statement.importClause.namedBindings)
      ) {
        imports[statement.moduleSpecifier.text] =
          statement.importClause.namedBindings.elements.map(
            (element) => element.name.text
          );
      }
    }

    return imports;
  }

  function createQueryAndMutationService(): OpenAPIService {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Query and mutation ops', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items': {
          get: {
            operationId: 'listItems',
            parameters: [
              {
                name: 'cursor',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Successful response',
                content: { 'application/json': { schema: { type: 'string' } } },
              },
              400: {
                description: 'Bad request',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { message: { type: 'string' } },
                      required: ['message'],
                    },
                  },
                },
              },
            },
          },
        },
        '/items/{itemId}': {
          delete: {
            operationId: 'deleteItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Deleted',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { deleted: { type: 'boolean' } },
                      required: ['deleted'],
                    },
                  },
                },
              },
              404: {
                description: 'Not found',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { error: { type: 'string' } },
                      required: ['error'],
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    return getServices(schema)[0];
  }

  function createMutationOnlyService(): OpenAPIService {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Mutation only ops', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items/{itemId}': {
          delete: {
            operationId: 'deleteItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Deleted',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { deleted: { type: 'boolean' } },
                      required: ['deleted'],
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    return getServices(schema)[0];
  }

  it('emits shared option aliases and omits unused inline Omit types and TanStack Query imports', () => {
    const queryOnlySource = generateService(createService(['listItems']));
    const queryOnlyImports = getImportedSpecifiersByModule(queryOnlySource);
    expect(queryOnlySource).not.toContain('Omit<');
    expect(queryOnlySource).not.toContain('@tanstack/query-core');
    expect(queryOnlyImports['@tanstack/query-core']).toBeUndefined();
    for (const typeName of removedTanStackTypes) {
      expect(queryOnlyImports['@tanstack/react-query']).not.toContain(typeName);
    }
    expect(queryOnlyImports['@tanstack/react-query']).toEqual(
      expect.arrayContaining([...queryTanStackTypes])
    );
    expect(queryOnlyImports['@tanstack/react-query']).not.toContain(
      'UseMutationOptions'
    );
    expect(
      queryOnlyImports['@openapi-qraft/tanstack-query-react-types']
    ).toEqual(expect.arrayContaining([...queryOptionAliases]));
    expect(
      queryOnlyImports['@openapi-qraft/tanstack-query-react-types']
    ).not.toContain('AreAllOptional');
    for (const typeName of mutationOptionAliases) {
      expect(
        queryOnlyImports['@openapi-qraft/tanstack-query-react-types']
      ).not.toContain(typeName);
    }

    const mutationOnlySource = generateService(createMutationOnlyService());
    const mutationOnlyImports =
      getImportedSpecifiersByModule(mutationOnlySource);
    expect(mutationOnlySource).not.toContain('Omit<');
    expect(mutationOnlySource).not.toContain('@tanstack/query-core');
    expect(mutationOnlyImports['@tanstack/query-core']).toBeUndefined();
    expect(mutationOnlyImports['@tanstack/react-query']).toContain(
      'UseMutationOptions'
    );
    for (const typeName of queryTanStackTypes) {
      expect(mutationOnlyImports['@tanstack/react-query']).not.toContain(
        typeName
      );
    }
    expect(
      mutationOnlyImports['@openapi-qraft/tanstack-query-react-types']
    ).toEqual(expect.arrayContaining([...mutationOptionAliases]));
    expect(
      mutationOnlyImports['@openapi-qraft/tanstack-query-react-types']
    ).not.toContain('PartialParameters');
    for (const typeName of queryOptionAliases) {
      expect(
        mutationOnlyImports['@openapi-qraft/tanstack-query-react-types']
      ).not.toContain(typeName);
    }

    const mixedSource = generateService(createQueryAndMutationService());
    const mixedImports = getImportedSpecifiersByModule(mixedSource);
    expect(mixedSource).not.toContain('Omit<');
    expect(mixedSource).not.toContain('@tanstack/query-core');
    expect(mixedImports['@tanstack/query-core']).toBeUndefined();
    for (const typeName of removedTanStackTypes) {
      expect(mixedImports['@tanstack/react-query']).not.toContain(typeName);
    }
    expect(mixedImports['@tanstack/react-query']).toEqual(
      expect.arrayContaining([...queryTanStackTypes, 'UseMutationOptions'])
    );
    expect(mixedImports['@openapi-qraft/tanstack-query-react-types']).toEqual(
      expect.arrayContaining([...queryOptionAliases, ...mutationOptionAliases])
    );
  });

  it('does not double-wrap TPageParam with DeepReadonly in generated infinite query signatures', () => {
    const service = createQueryAndMutationService();
    const sourceWithoutImperative = generateService(service, {
      imperativeQuery: false,
    });
    const sourceWithImperative = generateService(service, {
      imperativeQuery: true,
    });

    const sharedInfiniteOptionTypePattern =
      /ServiceOperation(?:Fetch|Ensure|Imperative|Use|UseSuspense)?InfiniteQuery\w*Options\w*<[^>]*DeepReadonly<[^>]*TPageParam>/;

    for (const source of [sourceWithoutImperative, sourceWithImperative]) {
      expect(source).not.toMatch(sharedInfiniteOptionTypePattern);
      expect(source).toContain('ServiceOperationFetchInfiniteQueryOptions<');
      expect(source).toContain(
        'ServiceOperationEnsureInfiniteQueryDataOptions<'
      );
    }

    expect(sourceWithImperative).toContain(
      'ServiceOperationImperativeInfiniteQueryOptions<'
    );
    expect(sourceWithImperative).toContain('NoInfer<TPageParam>');
  });
});

describe('queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, mutationFilter, and DataTag codegen', () => {
  function createOptionsAndFiltersService(): OpenAPIService {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Options and filters', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items': {
          get: {
            operationId: 'listItems',
            parameters: [
              {
                name: 'cursor',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Successful response',
                content: {
                  'application/json': { schema: { type: 'string' } },
                },
              },
              400: {
                description: 'Bad request',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { message: { type: 'string' } },
                      required: ['message'],
                    },
                  },
                },
              },
            },
          },
          post: {
            operationId: 'createItem',
            parameters: [
              {
                name: 'workspaceId',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { title: { type: 'string' } },
                    required: ['title'],
                  },
                },
              },
            },
            responses: {
              201: {
                description: 'Created',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { id: { type: 'string' } },
                      required: ['id'],
                    },
                  },
                },
              },
              422: {
                description: 'Validation error',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { detail: { type: 'string' } },
                      required: ['detail'],
                    },
                  },
                },
              },
            },
          },
        },
        '/items/{itemId}': {
          get: {
            operationId: 'getItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Single item',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { id: { type: 'string' } },
                      required: ['id'],
                    },
                  },
                },
              },
            },
          },
          delete: {
            operationId: 'deleteItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Deleted',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { deleted: { type: 'boolean' } },
                      required: ['deleted'],
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    return getServices(schema)[0];
  }

  it('generates type-safe queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, mutationFilter, and DataTag keys', () => {
    const service = createOptionsAndFiltersService();
    const source = generateService(service);

    expect(source).not.toContain('@tanstack/query-core');
    expect(source).toContain('ServiceOperationTaggedQueryKey<');
    expect(source).toContain('ServiceOperationTaggedInfiniteQueryKey<');
    expect(source).toContain('queryOptions<TData = ListItemsData>(');
    expect(source).toContain('infiniteQueryOptions<TPageParam extends');
    expect(source).toContain(
      'queryFilter(filters?: ServiceOperationRegularQueryFilterInput<'
    );
    expect(source).toContain(
      'infiniteQueryFilter(filters?: ServiceOperationInfiniteQueryFilterInput<'
    );
    const queryFilterSignatureIndex = source.indexOf(
      'queryFilter(filters?: ServiceOperationRegularQueryFilterInput<'
    );
    const queryFilterBlock = source.slice(
      source.lastIndexOf('/**', queryFilterSignatureIndex),
      queryFilterSignatureIndex
    );
    expect(queryFilterBlock).toContain(
      'Match all regular queries for this operation'
    );
    expect(queryFilterBlock).not.toContain('infinite:');

    const infiniteQueryFilterSignatureIndex = source.indexOf(
      'infiniteQueryFilter(filters?: ServiceOperationInfiniteQueryFilterInput<'
    );
    const infiniteQueryFilterBlock = source.slice(
      source.lastIndexOf('/**', infiniteQueryFilterSignatureIndex),
      infiniteQueryFilterSignatureIndex
    );
    expect(infiniteQueryFilterBlock).toContain(
      'Match all infinite queries for this operation'
    );
    expect(infiniteQueryFilterBlock).not.toContain('infinite:');
    expect(source).toContain(
      'mutationOptions<TVariables extends CreateItemBody'
    );
    expect(source).toContain('mutationFilter<TContext = unknown>(');
  });

  it('includes queryOptions, infiniteQueryOptions, queryFilter, and infiniteQueryFilter on write operations when queryableWriteOperations is enabled', () => {
    const service = createOptionsAndFiltersService();
    const source = generateService(service, {
      queryableWriteOperations: true,
    });

    expect(source).not.toContain('@tanstack/query-core');
    expect(source).toContain('CreateItemQueryParameters');
    expect(source).toContain('CreateItemMutationParameters');

    const createItemBlock = getOperationBlock(source, 'createItem');
    expect(createItemBlock).toContain('queryOptions<TData = CreateItemData>(');
    expect(createItemBlock).toContain(
      'infiniteQueryOptions<TPageParam extends CreateItemQueryParameters'
    );
    expect(createItemBlock).toContain(
      'queryFilter(filters?: ServiceOperationRegularQueryFilterInput<CreateItemSchema, CreateItemData, CreateItemQueryParameters'
    );
    expect(createItemBlock).toContain(
      'infiniteQueryFilter(filters?: ServiceOperationInfiniteQueryFilterInput<CreateItemSchema, CreateItemData, CreateItemQueryParameters'
    );
    expect(createItemBlock).toContain(
      'mutationOptions<TVariables extends CreateItemBody'
    );
    expect(createItemBlock).toContain('mutationFilter<TContext = unknown>(');
  });

  it('emits optional parameter signatures for all-optional and parameterless operations and required signatures for required parameters', () => {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Optional initialPageParam', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items': {
          get: {
            operationId: 'listItems',
            parameters: [
              {
                name: 'cursor',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Items',
                content: {
                  'application/json': { schema: { type: 'string' } },
                },
              },
            },
          },
        },
        '/items/health': {
          get: {
            operationId: 'getHealth',
            responses: {
              200: {
                description: 'Health status',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { ok: { type: 'boolean' } },
                      required: ['ok'],
                    },
                  },
                },
              },
            },
          },
        },
        '/items/{itemId}': {
          get: {
            operationId: 'getItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Single item',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { id: { type: 'string' } },
                      required: ['id'],
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    const service = getServices(schema)[0];
    const source = generateService(service);

    expect(source).toContain('type GetHealthParameters = undefined;');

    const listItemsBlock = getOperationBlock(source, 'listItems');
    const getHealthBlock = getOperationBlock(source, 'getHealth');
    const getItemBlock = getOperationBlock(source, 'getItem');

    for (const [block, paramType] of [
      [listItemsBlock, 'ListItemsParameters'],
      [getHealthBlock, 'GetHealthParameters'],
    ] as const) {
      expect(block).toContain(`DeepReadonly<${paramType}> | void`);
      expect(block).toContain(
        `ServiceOperationInfiniteQueryOptionsDefinedInput<`
      );
      expect(block).toContain(
        `ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput<`
      );
      expect(block).toContain(
        `ServiceOperationInfiniteQueryOptionsUndefinedInput<`
      );
      expect(block).toContain(
        `ServiceOperationUseInfiniteQueryDefinedOptions<`
      );
      expect(block).toContain(
        `ServiceOperationUseInfiniteQueryUndefinedOptions<`
      );
      expect(block).toContain(
        `ServiceOperationUseSuspenseInfiniteQueryOptions<`
      );
      expect(block).toContain(`${paramType}, NoInfer<TPageParam>`);
    }

    expect(getItemBlock).not.toContain(
      'DeepReadonly<GetItemParameters> | void'
    );
    expect(getItemBlock).toContain('DeepReadonly<GetItemParameters>');
    expect(getItemBlock).toContain(
      'ServiceOperationInfiniteQueryOptionsDefinedInput<'
    );
    expect(getItemBlock).toContain(
      'ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput<'
    );
    expect(getItemBlock).toContain(
      'ServiceOperationInfiniteQueryOptionsUndefinedInput<'
    );
    expect(getItemBlock).toContain(
      'ServiceOperationUseInfiniteQueryDefinedOptions<'
    );
    expect(getItemBlock).toContain(
      'ServiceOperationUseInfiniteQueryUndefinedOptions<'
    );
    expect(getItemBlock).toContain(
      'ServiceOperationUseSuspenseInfiniteQueryOptions<'
    );
    expect(getItemBlock).toContain('GetItemParameters, NoInfer<TPageParam>');
  });
});

describe('service object exports', () => {
  it('marks the aggregating service object export as @deprecated by default and when exportServiceObject is deprecated', () => {
    const service = createService(['listItems']);
    const defaultSource = generateService(service);
    const deprecatedSource = generateService(service, {
      exportServiceObject: 'deprecated',
    });

    const expectedExport = [
      '/** @deprecated Import individual operations directly from this module instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings. */',
      'export const itemsService = {',
    ].join('\n');

    expect(defaultSource).toContain(expectedExport);
    expect(deprecatedSource).toContain(expectedExport);
  });

  it('emits the aggregating service object export without @deprecated JSDoc when exportServiceObject is true', () => {
    const service = createService(['listItems']);
    const source = generateService(service, { exportServiceObject: 'true' });

    expect(source).toContain('export const itemsService = {\n    listItems\n}');
    expect(source).not.toContain(
      '@deprecated Import individual operations directly from this module instead.'
    );
  });

  it('omits the aggregating service object export when exportServiceObject is false while preserving types and variable names', () => {
    const service = createService(['listItems', 'delete', 'itemsService']);
    const source = generateService(service, { exportServiceObject: 'false' });
    const servicesIndexSource = astToString(
      getServiceIndexFactory([service], {
        explicitImportExtensions: undefined,
        exportServiceObject: 'false',
      })
    );

    expect(source).not.toContain('export const itemsService =');
    expect(source).toContain('export interface ItemsService {');
    expect(source).toContain('export const listItems =');
    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('export const itemsServiceOperation =');
    expect(servicesIndexSource).toContain(
      'import { listItems as items_listItems, deleteOperation as items_delete, itemsServiceOperation as items_itemsService } from "./ItemsService";'
    );
    expect(servicesIndexSource).not.toContain('type ItemsService');
    expect(servicesIndexSource).not.toContain('export type Services');
    expect(servicesIndexSource).toContain('listItems: items_listItems');
    expect(servicesIndexSource).toContain('delete: items_delete');
    expect(servicesIndexSource).toContain('itemsService: items_itemsService');
  });

  it('generates setQueryData and setInfiniteQueryData updaters without NoInfer wrappers', () => {
    const service = createService(['listItems']);
    const source = generateService(service);

    expect(source).toContain(
      'updater: Updater<ListItemsData | undefined, DeepReadonly<ListItemsData> | undefined>'
    );
    expect(source).toContain(
      'updater: Updater<OperationInfiniteData<ListItemsData, ListItemsParameters> | undefined, DeepReadonly<OperationInfiniteData<ListItemsData, ListItemsParameters>> | undefined>'
    );
    expect(source).not.toContain('NoInfer<ListItemsData>');
    expect(source).not.toContain('NoInfer<DeepReadonly<ListItemsData>>');
    expect(source).not.toContain('NoInfer<OperationInfiniteData<');
  });
});

describe('--filter-callbacks codegen and type pruning', () => {
  function getImportedSpecifiersByModule(
    source: string
  ): Record<string, string[]> {
    const sourceFile = ts.createSourceFile(
      'service.ts',
      source,
      ts.ScriptTarget.Latest,
      true
    );
    const imports: Record<string, string[]> = {};

    for (const statement of sourceFile.statements) {
      if (
        ts.isImportDeclaration(statement) &&
        ts.isStringLiteral(statement.moduleSpecifier) &&
        statement.importClause?.namedBindings &&
        ts.isNamedImports(statement.importClause.namedBindings)
      ) {
        imports[statement.moduleSpecifier.text] =
          statement.importClause.namedBindings.elements.map(
            (element) => element.name.text
          );
      }
    }

    return imports;
  }

  function createMixedService(): OpenAPIService {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Filtered callbacks API', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items': {
          get: {
            operationId: 'listItems',
            parameters: [
              {
                name: 'cursor',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Items',
                content: { 'application/json': { schema: { type: 'string' } } },
              },
              400: {
                description: 'Bad request',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { message: { type: 'string' } },
                      required: ['message'],
                    },
                  },
                },
              },
            },
          },
          post: {
            operationId: 'createItem',
            parameters: [
              {
                name: 'workspaceId',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { title: { type: 'string' } },
                    required: ['title'],
                  },
                },
              },
            },
            responses: {
              201: {
                description: 'Created',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { id: { type: 'string' } },
                      required: ['id'],
                    },
                  },
                },
              },
              422: {
                description: 'Validation error',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { detail: { type: 'string' } },
                      required: ['detail'],
                    },
                  },
                },
              },
            },
          },
        },
        '/items/{itemId}': {
          delete: {
            operationId: 'deleteItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Deleted',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: { deleted: { type: 'boolean' } },
                      required: ['deleted'],
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    return getServices(schema)[0];
  }

  function createMutationOnlyService(): OpenAPIService {
    const schema: OpenAPISchemaType = {
      openapi: '3.1.0',
      info: { title: 'Mutation only', version: '1.0.0' },
      components: { parameters: undefined },
      paths: {
        '/items/{itemId}': {
          delete: {
            operationId: 'deleteItem',
            parameters: [
              {
                name: 'itemId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            responses: {
              200: {
                description: 'Deleted',
                content: {
                  'application/json': { schema: { type: 'boolean' } },
                },
              },
            },
          },
        },
      },
    };

    return getServices(schema)[0];
  }

  function getLocalTypeAliasNames(source: string): string[] {
    const sourceFile = ts.createSourceFile(
      'service.ts',
      source,
      ts.ScriptTarget.Latest,
      true
    );
    const typeAliases: string[] = [];

    for (const statement of sourceFile.statements) {
      if (ts.isTypeAliasDeclaration(statement)) {
        typeAliases.push(statement.name.text);
      }
    }

    return typeAliases;
  }

  it('imports QraftServiceOperation in "none" mode and omits all @tanstack/react-query imports', () => {
    const service = createMixedService();
    const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
      filterCallbacks: 'none',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: [['createAPIClient', { callbacks: ['all'] }]],
      operations: service.operations,
    });

    const source = generateService(service, {
      imperativeQuery: true,
      resolveIncludedCallbacks,
    });
    const imports = getImportedSpecifiersByModule(source);

    expect(source).toContain('schema: ListItemsSchema;');
    expect(source).toContain('schema: CreateItemSchema;');
    expect(source).toContain('types: {');
    expect(imports['@tanstack/react-query']).toBeUndefined();
    expect(
      imports['@openapi-qraft/tanstack-query-react-types/imperative-query']
    ).toBeUndefined();
    expect(imports['@openapi-qraft/tanstack-query-react-types']).toEqual([
      'QraftServiceOperation',
    ]);
  });

  it('keeps call signatures and required types for operationInvokeFn-only filtering', () => {
    const service = createMixedService();
    const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
      filterCallbacks: 'operationInvokeFn',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: [['createAPIClient', { callbacks: ['all'] }]],
      operations: service.operations,
    });

    const source = generateService(service, {
      imperativeQuery: true,
      resolveIncludedCallbacks,
    });
    const imports = getImportedSpecifiersByModule(source);

    expect(source).not.toContain('useQuery<');
    expect(source).not.toContain('useMutation<');
    expect(source).not.toContain('queryOptions<');
    expect(source).not.toContain('mutationOptions<');
    expect(imports['@tanstack/react-query']).toBeUndefined();
    expect(imports['@openapi-qraft/tanstack-query-react-types']).toEqual(
      expect.arrayContaining([
        'OperationError',
        'RequestFnResponse',
        'QraftServiceOperation',
      ])
    );
  });

  it('always imports QraftServiceOperation when service has incompatible callbacks only', () => {
    const queryOnlyService = createService(['listItems']);
    const { resolveIncludedCallbacks: mutationOnlyResolver } =
      resolveFilteredCallbacks({
        filterCallbacks: 'mutationOptions',
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['all'] }]],
        operations: queryOnlyService.operations,
      });
    const queryOnlySource = generateService(queryOnlyService, {
      imperativeQuery: true,
      resolveIncludedCallbacks: mutationOnlyResolver,
    });
    expect(
      getImportedSpecifiersByModule(queryOnlySource)[
        '@openapi-qraft/tanstack-query-react-types'
      ]
    ).toEqual(['QraftServiceOperation']);

    const mutationOnlyService = createMutationOnlyService();
    const { resolveIncludedCallbacks: queryOnlyResolver } =
      resolveFilteredCallbacks({
        filterCallbacks: 'queryOptions',
        imperativeQuery: true,
        queryableWriteOperations: false,
        clientFns: [['createAPIClient', { callbacks: ['all'] }]],
        operations: mutationOnlyService.operations,
      });
    const mutationOnlySource = generateService(mutationOnlyService, {
      imperativeQuery: true,
      resolveIncludedCallbacks: queryOnlyResolver,
    });
    expect(
      getImportedSpecifiersByModule(mutationOnlySource)[
        '@openapi-qraft/tanstack-query-react-types'
      ]
    ).toEqual(['QraftServiceOperation']);
  });

  it('prunes unused QueryParameters type aliases on queryableWriteOperations when query callbacks are filtered out', () => {
    const service = createMixedService();

    const mutationOnlySource = generateService(service, {
      queryableWriteOperations: true,
      imperativeQuery: true,
      resolveIncludedCallbacks: resolveFilteredCallbacks({
        filterCallbacks: 'mutationOptions',
        imperativeQuery: true,
        queryableWriteOperations: true,
        clientFns: [['createAPIClient', { callbacks: ['all'] }]],
        operations: service.operations,
      }).resolveIncludedCallbacks,
    });
    expect(mutationOnlySource).not.toContain('CreateItemQueryParameters');
    expect(mutationOnlySource).toContain('type CreateItemParameters =');

    const invokeOnlySource = generateService(service, {
      queryableWriteOperations: true,
      imperativeQuery: true,
      resolveIncludedCallbacks: resolveFilteredCallbacks({
        filterCallbacks: 'operationInvokeFn',
        imperativeQuery: true,
        queryableWriteOperations: true,
        clientFns: [['createAPIClient', { callbacks: ['all'] }]],
        operations: service.operations,
      }).resolveIncludedCallbacks,
    });
    expect(invokeOnlySource).not.toContain('CreateItemQueryParameters');

    const withQueryOptionsSource = generateService(service, {
      queryableWriteOperations: true,
      imperativeQuery: true,
      resolveIncludedCallbacks: resolveFilteredCallbacks({
        filterCallbacks: 'queryOptions',
        imperativeQuery: true,
        queryableWriteOperations: true,
        clientFns: [['createAPIClient', { callbacks: ['all'] }]],
        operations: service.operations,
      }).resolveIncludedCallbacks,
    });
    expect(withQueryOptionsSource).toContain('CreateItemQueryParameters');
    expect(withQueryOptionsSource).toContain('CreateItemMutationParameters');
  });

  it('omits imperative-query imports when imperativeQuery is false with callback filtering', () => {
    const service = createMixedService();
    const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
      filterCallbacks: '*,!use*',
      imperativeQuery: false,
      queryableWriteOperations: false,
      clientFns: [['createAPIClient', { callbacks: ['all'] }]],
      operations: service.operations,
    });

    const source = generateService(service, {
      imperativeQuery: false,
      resolveIncludedCallbacks,
    });
    const imports = getImportedSpecifiersByModule(source);

    expect(
      imports['@openapi-qraft/tanstack-query-react-types/imperative-query']
    ).toBeUndefined();
    expect(source).not.toContain('query<');
    expect(source).not.toContain('useQuery<');
    expect(source).toContain('queryOptions<');
  });

  it('emits only used imports and local type aliases across --filter-callbacks combinations', () => {
    const service = createMixedService();
    const filterCases: Array<{
      label: string;
      filterCallbacks: string | string[];
      queryableWriteOperations?: boolean;
      imperativeQuery?: boolean;
    }> = [
      { label: 'all', filterCallbacks: 'all' },
      { label: 'none', filterCallbacks: 'none' },
      { label: 'operationInvokeFn', filterCallbacks: 'operationInvokeFn' },
      { label: 'queryOptions', filterCallbacks: 'queryOptions' },
      { label: 'mutationOptions', filterCallbacks: 'mutationOptions' },
      {
        label: 'queryableWriteOperations + mutationOptions',
        filterCallbacks: 'mutationOptions',
        queryableWriteOperations: true,
      },
      {
        label: 'queryableWriteOperations + queryOptions',
        filterCallbacks: 'queryOptions',
        queryableWriteOperations: true,
      },
      {
        label: 'per-operation',
        filterCallbacks: [
          'none',
          'get /items:queryOptions,infiniteQueryOptions',
          'post /items:mutationOptions,operationInvokeFn',
        ],
      },
      {
        label: 'imperativeQuery=false + !use*',
        filterCallbacks: '!use*',
        imperativeQuery: false,
      },
    ];

    const summary = Object.fromEntries(
      filterCases.map((testCase) => {
        const imperativeQuery = testCase.imperativeQuery ?? true;
        const queryableWriteOperations =
          testCase.queryableWriteOperations ?? false;
        const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
          filterCallbacks: testCase.filterCallbacks,
          imperativeQuery,
          queryableWriteOperations,
          clientFns: [['createAPIClient', { callbacks: ['all'] }]],
          operations: service.operations,
        });

        const source = generateService(service, {
          openapiTypesImportPath: '../openapi.js',
          imperativeQuery,
          queryableWriteOperations,
          resolveIncludedCallbacks,
        });

        return [
          testCase.label,
          {
            imports: getImportedSpecifiersByModule(source),
            localTypes: getLocalTypeAliasNames(source),
          },
        ];
      })
    );

    expect(summary).toMatchInlineSnapshot(`
      {
        "all": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "InvalidateQueryFilters",
              "IsFetchingQueryFilters",
              "IsMutatingMutationFilters",
              "MutationFiltersByMutationKey",
              "MutationFiltersByParameters",
              "MutationVariables",
              "OperationError",
              "OperationInfiniteData",
              "PartialParameters",
              "QueryFiltersByParameters",
              "QueryFiltersByQueryKey",
              "QueryFnOptions",
              "QueryFnOptionsByParameters",
              "QueryFnOptionsByQueryKey",
              "RequestFnResponse",
              "ServiceOperationEnsureInfiniteQueryDataOptions",
              "ServiceOperationEnsureQueryDataOptions",
              "ServiceOperationFetchInfiniteQueryOptions",
              "ServiceOperationFetchInfiniteQueryVoidOption",
              "ServiceOperationFetchQueryOptions",
              "ServiceOperationInfiniteQueryFilterInput",
              "ServiceOperationInfiniteQueryKey",
              "ServiceOperationInfiniteQueryOptionsDefinedInput",
              "ServiceOperationInfiniteQueryOptionsUndefinedInput",
              "ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationMutationCacheBase",
              "ServiceOperationMutationFilterResult",
              "ServiceOperationMutationFnOptions",
              "ServiceOperationMutationKey",
              "ServiceOperationMutationOptionsInput",
              "ServiceOperationQueryFilterResult",
              "ServiceOperationQueryKey",
              "ServiceOperationQueryOptionsDefinedInput",
              "ServiceOperationQueryOptionsUndefinedInput",
              "ServiceOperationQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationRegularQueryFilterInput",
              "ServiceOperationTaggedInfiniteQueryKey",
              "ServiceOperationTaggedQueryKey",
              "ServiceOperationUseInfiniteQueryDefinedOptions",
              "ServiceOperationUseInfiniteQueryUndefinedOptions",
              "ServiceOperationUseMutationOptions",
              "ServiceOperationUseQueryDefinedOptions",
              "ServiceOperationUseQueryUndefinedOptions",
              "ServiceOperationUseSuspenseInfiniteQueryOptions",
              "ServiceOperationUseSuspenseQueryOptions",
              "UseQueryOptionsForUseQueries",
              "UseQueryOptionsForUseSuspenseQuery",
              "QraftServiceOperation",
            ],
            "@openapi-qraft/tanstack-query-react-types/imperative-query": [
              "ServiceOperationImperativeInfiniteQueryOptions",
              "ServiceOperationImperativeQueryOptions",
            ],
            "@tanstack/react-query": [
              "CancelOptions",
              "DefinedInitialDataInfiniteOptions",
              "DefinedInitialDataOptions",
              "DefinedUseInfiniteQueryResult",
              "DefinedUseQueryResult",
              "InvalidateOptions",
              "Mutation",
              "MutationState",
              "QueryFunction",
              "QueryState",
              "RefetchOptions",
              "ResetOptions",
              "SetDataOptions",
              "UndefinedInitialDataInfiniteOptions",
              "UndefinedInitialDataOptions",
              "UnusedSkipTokenInfiniteOptions",
              "UnusedSkipTokenOptions",
              "Updater",
              "UseInfiniteQueryResult",
              "UseMutationOptions",
              "UseMutationResult",
              "UseQueryResult",
              "UseSuspenseInfiniteQueryResult",
              "UseSuspenseQueryResult",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "imperativeQuery=false + !use*": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "InvalidateQueryFilters",
              "IsFetchingQueryFilters",
              "IsMutatingMutationFilters",
              "MutationFiltersByMutationKey",
              "MutationFiltersByParameters",
              "MutationVariables",
              "OperationError",
              "OperationInfiniteData",
              "PartialParameters",
              "QueryFiltersByParameters",
              "QueryFiltersByQueryKey",
              "QueryFnOptions",
              "QueryFnOptionsByParameters",
              "QueryFnOptionsByQueryKey",
              "RequestFnResponse",
              "ServiceOperationEnsureInfiniteQueryDataOptions",
              "ServiceOperationEnsureQueryDataOptions",
              "ServiceOperationFetchInfiniteQueryOptions",
              "ServiceOperationFetchInfiniteQueryVoidOption",
              "ServiceOperationFetchQueryOptions",
              "ServiceOperationInfiniteQueryFilterInput",
              "ServiceOperationInfiniteQueryKey",
              "ServiceOperationInfiniteQueryOptionsDefinedInput",
              "ServiceOperationInfiniteQueryOptionsUndefinedInput",
              "ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationMutationCacheBase",
              "ServiceOperationMutationFilterResult",
              "ServiceOperationMutationFnOptions",
              "ServiceOperationMutationKey",
              "ServiceOperationMutationOptionsInput",
              "ServiceOperationQueryFilterResult",
              "ServiceOperationQueryKey",
              "ServiceOperationQueryOptionsDefinedInput",
              "ServiceOperationQueryOptionsUndefinedInput",
              "ServiceOperationQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationRegularQueryFilterInput",
              "ServiceOperationTaggedInfiniteQueryKey",
              "ServiceOperationTaggedQueryKey",
              "QraftServiceOperation",
            ],
            "@tanstack/react-query": [
              "CancelOptions",
              "DefinedInitialDataInfiniteOptions",
              "DefinedInitialDataOptions",
              "InvalidateOptions",
              "Mutation",
              "QueryFunction",
              "QueryState",
              "RefetchOptions",
              "ResetOptions",
              "SetDataOptions",
              "UndefinedInitialDataInfiniteOptions",
              "UndefinedInitialDataOptions",
              "UnusedSkipTokenInfiniteOptions",
              "UnusedSkipTokenOptions",
              "Updater",
              "UseMutationOptions",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "mutationOptions": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "MutationVariables",
              "OperationError",
              "ServiceOperationMutationKey",
              "ServiceOperationMutationOptionsInput",
              "QraftServiceOperation",
            ],
            "@tanstack/react-query": [
              "UseMutationOptions",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "none": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "QraftServiceOperation",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "operationInvokeFn": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "OperationError",
              "QueryFnOptions",
              "QueryFnOptionsByParameters",
              "QueryFnOptionsByQueryKey",
              "RequestFnResponse",
              "ServiceOperationMutationFnOptions",
              "QraftServiceOperation",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "per-operation": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "MutationVariables",
              "OperationError",
              "OperationInfiniteData",
              "PartialParameters",
              "RequestFnResponse",
              "ServiceOperationInfiniteQueryKey",
              "ServiceOperationInfiniteQueryOptionsDefinedInput",
              "ServiceOperationInfiniteQueryOptionsUndefinedInput",
              "ServiceOperationInfiniteQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationMutationFnOptions",
              "ServiceOperationMutationKey",
              "ServiceOperationMutationOptionsInput",
              "ServiceOperationQueryKey",
              "ServiceOperationQueryOptionsDefinedInput",
              "ServiceOperationQueryOptionsUndefinedInput",
              "ServiceOperationQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationTaggedInfiniteQueryKey",
              "ServiceOperationTaggedQueryKey",
              "QraftServiceOperation",
            ],
            "@tanstack/react-query": [
              "DefinedInitialDataInfiniteOptions",
              "DefinedInitialDataOptions",
              "QueryFunction",
              "UndefinedInitialDataInfiniteOptions",
              "UndefinedInitialDataOptions",
              "UnusedSkipTokenInfiniteOptions",
              "UnusedSkipTokenOptions",
              "UseMutationOptions",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "queryOptions": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "OperationError",
              "ServiceOperationQueryKey",
              "ServiceOperationQueryOptionsDefinedInput",
              "ServiceOperationQueryOptionsUndefinedInput",
              "ServiceOperationQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationTaggedQueryKey",
              "QraftServiceOperation",
            ],
            "@tanstack/react-query": [
              "DefinedInitialDataOptions",
              "UndefinedInitialDataOptions",
              "UnusedSkipTokenOptions",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "queryableWriteOperations + mutationOptions": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "MutationVariables",
              "OperationError",
              "ServiceOperationMutationKey",
              "ServiceOperationMutationOptionsInput",
              "QraftServiceOperation",
            ],
            "@tanstack/react-query": [
              "UseMutationOptions",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
        "queryableWriteOperations + queryOptions": {
          "imports": {
            "../openapi.js": [
              "paths",
            ],
            "@openapi-qraft/tanstack-query-react-types": [
              "DeepReadonly",
              "OperationError",
              "ServiceOperationQueryKey",
              "ServiceOperationQueryOptionsDefinedInput",
              "ServiceOperationQueryOptionsUndefinedInput",
              "ServiceOperationQueryOptionsUnusedSkipTokenInput",
              "ServiceOperationTaggedQueryKey",
              "QraftServiceOperation",
            ],
            "@tanstack/react-query": [
              "DefinedInitialDataOptions",
              "UndefinedInitialDataOptions",
              "UnusedSkipTokenOptions",
            ],
          },
          "localTypes": [
            "ListItemsSchema",
            "CreateItemSchema",
            "DeleteItemSchema",
            "ListItemsParameters",
            "ListItemsData",
            "ListItemsError",
            "CreateItemQueryParameters",
            "CreateItemMutationParameters",
            "CreateItemData",
            "CreateItemError",
            "CreateItemBody",
            "DeleteItemParameters",
            "DeleteItemData",
            "DeleteItemError",
            "DeleteItemBody",
          ],
        },
      }
    `);
  });

  it.each([
    {
      name: 'all (imperativeQuery=true)',
      filterCallbacks: 'all',
      imperativeQuery: true,
      queryableWriteOperations: false,
    },
    {
      name: 'all (imperativeQuery=false)',
      filterCallbacks: 'all',
      imperativeQuery: false,
      queryableWriteOperations: false,
    },
    {
      name: 'none',
      filterCallbacks: 'none',
      imperativeQuery: true,
      queryableWriteOperations: false,
    },
    {
      name: 'queryOptions',
      filterCallbacks: 'queryOptions',
      imperativeQuery: true,
      queryableWriteOperations: false,
    },
    {
      name: 'queryableWriteOperations + queryOptions',
      filterCallbacks: 'queryOptions',
      imperativeQuery: false,
      queryableWriteOperations: true,
    },
    {
      name: 'per-operation filter',
      filterCallbacks: ['none', 'get /items => queryOptions,operationInvokeFn'],
      imperativeQuery: true,
      queryableWriteOperations: false,
    },
  ])(
    'matches collectGeneratedCallbackNames with emitted service operation callbacks ($name)',
    ({ filterCallbacks, imperativeQuery, queryableWriteOperations }) => {
      const service = createMixedService();
      const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
        filterCallbacks,
        imperativeQuery,
        queryableWriteOperations,
        clientFns: [['createAPIClient', { callbacks: ['all'] }]],
        operations: service.operations,
      });

      const collected = collectGeneratedCallbackNames({
        operations: service.operations,
        imperativeQuery,
        queryableWriteOperations,
        resolveIncludedCallbacks,
      });
      const source = generateService(service, {
        imperativeQuery,
        queryableWriteOperations,
        resolveIncludedCallbacks,
      });
      const emitted = extractEmittedOperationCallbacks(source);

      expect([...collected].sort()).toEqual([...emitted].sort());
    }
  );

  it('emits create-api-client files with pruned callback imports for --filter-callbacks none', () => {
    const service = createMixedService();
    const clientCallbacksList = [['all'], ['none']] as const;
    const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
      filterCallbacks: 'none',
      imperativeQuery: true,
      queryableWriteOperations: false,
      clientFns: clientCallbacksList.map((callbacks, index) => [
        `createAPIClient${index}`,
        { callbacks: [...callbacks] },
      ]),
      operations: service.operations,
    });
    const availableCallbacks = collectGeneratedCallbackNames({
      operations: service.operations,
      imperativeQuery: true,
      queryableWriteOperations: false,
      resolveIncludedCallbacks,
    });

    const [allClientSource, noneClientSource] = clientCallbacksList.map(
      (defaultClientCallbacks, index) =>
        astToString(
          getCreateAPIClientFactory({
            servicesDirName: 'services',
            explicitImportExtensions: '.js',
            defaultClientCallbacks: [...defaultClientCallbacks],
            defaultClientServices: ['all'],
            createAPIClientFnName: `createAPIClient${index}`,
            createAPIClientFnImportTypeOverrides: undefined,
            contextName: undefined,
            availableCallbacks,
          })
        )
    );

    expect(allClientSource).toMatchInlineSnapshot(`
      "import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { services } from "./services/index.js";
      const allCallbacks = {} as const;
      export function createAPIClient0(options: CreateAPIQueryClientOptions): APIDefaultQueryClientServices<Services>;
      export function createAPIClient0(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }): APIBasicQueryClientServices<Services, AllCallbacks>;
      export function createAPIClient0(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }): APIBasicClientServices<Services, AllCallbacks>;
      export function createAPIClient0(): APIUtilityClientServices<Services, AllCallbacks>;
      export function createAPIClient0(options?: CreateAPIClientOptions): APIDefaultQueryClientServices<Services> | APIBasicQueryClientServices<Services, AllCallbacks> | APIBasicClientServices<Services, AllCallbacks> | APIUtilityClientServices<Services, AllCallbacks> {
          if (options) {
              if ("requestFn" in options)
                  return qraftAPIClient(services, allCallbacks, options);
              if ("queryClient" in options)
                  return qraftAPIClient(services, allCallbacks, options);
          }
          return qraftAPIClient(services, allCallbacks);
      }
      type AllCallbacks = typeof allCallbacks;
      type Services = typeof services;
      "
    `);
    expect(noneClientSource).toMatchInlineSnapshot(`
      "import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { services } from "./services/index.js";
      const defaultCallbacks = {} as const;
      export function createAPIClient1(options: CreateAPIQueryClientOptions, callbacks: AllCallbacks): APIDefaultQueryClientServices<Services>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIQueryClientOptions, callbacks: Callbacks): APIQueryClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }, callbacks: Callbacks): APIBasicQueryClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }, callbacks: Callbacks): APIBasicClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacks: Callbacks): APIUtilityClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacksOrOptions: CreateAPIClientOptions | Callbacks, callbacks: Callbacks = defaultCallbacks as Callbacks): APIDefaultQueryClientServices<Services> | APIQueryClientServices<Services, Callbacks> | APIBasicQueryClientServices<Services, Callbacks> | APIBasicClientServices<Services, Callbacks> | APIUtilityClientServices<Services, Callbacks> {
          if (callbacksOrOptions) {
              if ("requestFn" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
              if ("queryClient" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
          }
          return qraftAPIClient(services, callbacksOrOptions ?? callbacks);
      }
      type DefaultCallbacks = typeof defaultCallbacks;
      type AllCallbacks = Record<never, never>;
      type Services = typeof services;
      "
    `);
  });

  it('emits create-api-client files with pruned callback imports for --filter-callbacks queryOptions,mutationOptions', () => {
    const service = createMixedService();
    const clientCallbacksList = [['all'], ['queryOptions'], ['none']] as const;
    const { resolveIncludedCallbacks } = resolveFilteredCallbacks({
      filterCallbacks: 'queryOptions,mutationOptions',
      imperativeQuery: false,
      queryableWriteOperations: false,
      clientFns: clientCallbacksList.map((callbacks, index) => [
        `createAPIClient${index}`,
        { callbacks: [...callbacks] },
      ]),
      operations: service.operations,
    });
    const availableCallbacks = collectGeneratedCallbackNames({
      operations: service.operations,
      imperativeQuery: false,
      queryableWriteOperations: false,
      resolveIncludedCallbacks,
    });

    const [allClientSource, queryOptionsClientSource, noneClientSource] =
      clientCallbacksList.map((defaultClientCallbacks, index) =>
        astToString(
          getCreateAPIClientFactory({
            servicesDirName: 'services',
            explicitImportExtensions: '.js',
            defaultClientCallbacks: [...defaultClientCallbacks],
            defaultClientServices: ['all'],
            createAPIClientFnName: `createAPIClient${index}`,
            createAPIClientFnImportTypeOverrides: undefined,
            contextName: undefined,
            availableCallbacks,
          })
        )
      );

    expect(allClientSource).toMatchInlineSnapshot(`
      "import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { mutationOptions, queryOptions } from "@openapi-qraft/react/callbacks/index";
      import { services } from "./services/index.js";
      const allCallbacks = {
          mutationOptions,
          queryOptions
      } as const;
      export function createAPIClient0(options: CreateAPIQueryClientOptions): APIDefaultQueryClientServices<Services>;
      export function createAPIClient0(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }): APIBasicQueryClientServices<Services, AllCallbacks>;
      export function createAPIClient0(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }): APIBasicClientServices<Services, AllCallbacks>;
      export function createAPIClient0(): APIUtilityClientServices<Services, AllCallbacks>;
      export function createAPIClient0(options?: CreateAPIClientOptions): APIDefaultQueryClientServices<Services> | APIBasicQueryClientServices<Services, AllCallbacks> | APIBasicClientServices<Services, AllCallbacks> | APIUtilityClientServices<Services, AllCallbacks> {
          if (options) {
              if ("requestFn" in options)
                  return qraftAPIClient(services, allCallbacks, options);
              if ("queryClient" in options)
                  return qraftAPIClient(services, allCallbacks, options);
          }
          return qraftAPIClient(services, allCallbacks);
      }
      type AllCallbacks = typeof allCallbacks;
      type Services = typeof services;
      "
    `);
    expect(queryOptionsClientSource).toMatchInlineSnapshot(`
      "import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import type { mutationOptions } from "@openapi-qraft/react/callbacks/index";
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { queryOptions } from "@openapi-qraft/react/callbacks/index";
      import { services } from "./services/index.js";
      const defaultCallbacks = {
          queryOptions
      } as const;
      export function createAPIClient1(options: CreateAPIQueryClientOptions, callbacks: AllCallbacks): APIDefaultQueryClientServices<Services>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIQueryClientOptions, callbacks?: Callbacks): APIQueryClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }, callbacks?: Callbacks): APIBasicQueryClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }, callbacks?: Callbacks): APIBasicClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacks?: Callbacks): APIUtilityClientServices<Services, Callbacks>;
      export function createAPIClient1<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacksOrOptions?: CreateAPIClientOptions | Callbacks, callbacks: Callbacks = defaultCallbacks as Callbacks): APIDefaultQueryClientServices<Services> | APIQueryClientServices<Services, Callbacks> | APIBasicQueryClientServices<Services, Callbacks> | APIBasicClientServices<Services, Callbacks> | APIUtilityClientServices<Services, Callbacks> {
          if (callbacksOrOptions) {
              if ("requestFn" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
              if ("queryClient" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
          }
          return qraftAPIClient(services, callbacksOrOptions ?? callbacks);
      }
      type DefaultCallbacks = typeof defaultCallbacks;
      type AllCallbacks = {
          mutationOptions: typeof mutationOptions;
          queryOptions: typeof queryOptions;
      };
      type Services = typeof services;
      "
    `);
    expect(noneClientSource).toMatchInlineSnapshot(`
      "import type { APIBasicClientServices, APIBasicQueryClientServices, APIDefaultQueryClientServices, APIQueryClientServices, APIUtilityClientServices, CreateAPIBasicClientOptions, CreateAPIBasicQueryClientOptions, CreateAPIClientOptions, CreateAPIQueryClientOptions } from "@openapi-qraft/react";
      import type { mutationOptions, queryOptions } from "@openapi-qraft/react/callbacks/index";
      import { qraftAPIClient } from "@openapi-qraft/react";
      import { services } from "./services/index.js";
      const defaultCallbacks = {} as const;
      export function createAPIClient2(options: CreateAPIQueryClientOptions, callbacks: AllCallbacks): APIDefaultQueryClientServices<Services>;
      export function createAPIClient2<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIQueryClientOptions, callbacks: Callbacks): APIQueryClientServices<Services, Callbacks>;
      export function createAPIClient2<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicQueryClientOptions & {
          requestFn?: never;
          baseUrl?: never;
      }, callbacks: Callbacks): APIBasicQueryClientServices<Services, Callbacks>;
      export function createAPIClient2<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(options: CreateAPIBasicClientOptions & {
          queryClient?: never;
      }, callbacks: Callbacks): APIBasicClientServices<Services, Callbacks>;
      export function createAPIClient2<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacks: Callbacks): APIUtilityClientServices<Services, Callbacks>;
      export function createAPIClient2<Callbacks extends Partial<AllCallbacks> = DefaultCallbacks>(callbacksOrOptions: CreateAPIClientOptions | Callbacks, callbacks: Callbacks = defaultCallbacks as Callbacks): APIDefaultQueryClientServices<Services> | APIQueryClientServices<Services, Callbacks> | APIBasicQueryClientServices<Services, Callbacks> | APIBasicClientServices<Services, Callbacks> | APIUtilityClientServices<Services, Callbacks> {
          if (callbacksOrOptions) {
              if ("requestFn" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
              if ("queryClient" in callbacksOrOptions)
                  return qraftAPIClient(services, callbacks, callbacksOrOptions);
          }
          return qraftAPIClient(services, callbacksOrOptions ?? callbacks);
      }
      type DefaultCallbacks = typeof defaultCallbacks;
      type AllCallbacks = {
          mutationOptions: typeof mutationOptions;
          queryOptions: typeof queryOptions;
      };
      type Services = typeof services;
      "
    `);
  });
});

function extractEmittedOperationCallbacks(source: string): Set<string> {
  const sourceFile = ts.createSourceFile(
    'service.ts',
    source,
    ts.ScriptTarget.Latest,
    true
  );
  const emitted = new Set<string>();

  for (const statement of sourceFile.statements) {
    if (!ts.isInterfaceDeclaration(statement)) {
      continue;
    }

    for (const member of statement.members) {
      if (
        !ts.isPropertySignature(member) ||
        !member.type ||
        !ts.isTypeLiteralNode(member.type)
      ) {
        continue;
      }

      for (const opMember of member.type.members) {
        if (ts.isCallSignatureDeclaration(opMember)) {
          emitted.add('operationInvokeFn');
        } else if (
          (ts.isMethodSignature(opMember) ||
            ts.isPropertySignature(opMember)) &&
          ts.isIdentifier(opMember.name) &&
          opMember.name.text !== 'schema' &&
          opMember.name.text !== 'types'
        ) {
          emitted.add(opMember.name.text);
        }
      }
    }
  }

  return emitted;
}

function getOperationBlock(source: string, operationName: string): string {
  const start = source.indexOf(`\n    ${operationName}: {`);
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf('\n    };', start);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
}

function createService(operationIds: string[]): OpenAPIService {
  const schema: OpenAPISchemaType = {
    openapi: '3.1.0',
    info: { title: 'Operation names', version: '1.0.0' },
    components: { parameters: undefined },
    paths: Object.fromEntries(
      operationIds.map((operationId) => [
        `/items/${operationId}`,
        {
          get: {
            operationId,
            responses: {
              default: { description: 'Unexpected response' },
              200: {
                description: 'Successful response',
                content: { 'application/json': { schema: { type: 'string' } } },
              },
            },
          },
        },
      ])
    ),
  };

  return getServices(schema)[0];
}

function generateService(
  service: OpenAPIService,
  options: Partial<ServiceFactoryOptions> = {}
): string {
  return astSectionsToString(
    getServiceFactory(
      service,
      service.operations,
      {
        openapiTypesImportPath: './openapi',
        queryableWriteOperations: false,
        operationParametersTypeWrapper: undefined,
        ...options,
      },
      undefined
    )
  );
}
