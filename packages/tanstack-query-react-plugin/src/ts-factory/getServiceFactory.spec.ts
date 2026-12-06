import type { OpenAPISchemaType } from '@openapi-qraft/plugin/lib/open-api/OpenAPISchemaType';
import type { OpenAPIService } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type { ServiceFactoryOptions } from './getServiceFactory.js';
import path from 'node:path';
import { getServices } from '@openapi-qraft/plugin/lib/open-api/getServices';
import {
  parseOperationNameModifier,
  processOperationNameModifierOption,
} from '@openapi-qraft/plugin/lib/processOperationNameModifierOption';
import ts from 'typescript';
import { describe, expect, it, test } from 'vitest';
import { resolveTanStackQueryCapabilities } from '../lib/resolveTanStackQueryVersion.js';
import { astToString } from './astToString.js';
import { getServiceFactory } from './getServiceFactory.js';
import { getServiceIndexFactory } from './getServiceIndexFactory.js';

const compilerOptions: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
};

// Disk sources stay unchanged within this suite; virtual files belong to each case.
const sourceFileCache = new Map<string, ts.SourceFile>();

// TypeScript compiler checks can exceed the default 5s timeout on CI runners.
describe('service operation variable names', { timeout: 30_000 }, () => {
  it('compiles reserved words while preserving public operation names', () => {
    const service = createService([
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
    ]);
    const source = generateService(service);

    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('export const defaultOperation =');
    expect(source).toContain('delete: deleteOperation');
    expect(source).toContain('default: defaultOperation');
    expect(source).not.toContain('export default');
    expectCompiles(
      service,
      source,
      `
      import { deleteOperation, defaultOperation, itemsService } from './ItemsService';
      const deletion: typeof deleteOperation = itemsService.delete;
      const fallback: typeof defaultOperation = itemsService.default;
    `
    );
  });

  it('preserves ordinary operation exports and service shorthand properties', () => {
    const service = createService(['listItems']);
    const source = generateService(service);

    expect(source).toContain('export const listItems =');
    expect(source).toContain('export const itemsService = {\n    listItems\n}');
    expectCompiles(
      service,
      source,
      `
      import { listItems, itemsService } from './ItemsService';
      const operation: typeof listItems = itemsService.listItems;
    `
    );
  });

  it('avoids existing operation names when allocating safe variable names', () => {
    const service = createService([
      'delete',
      'deleteOperation',
      'deleteOperation2',
    ]);
    const source = generateService(service);

    expect(source).toContain('export const deleteOperation3 =');
    expect(source).toContain('delete: deleteOperation3');
    expectCompiles(
      service,
      source,
      `
      import { deleteOperation, deleteOperation2, deleteOperation3, itemsService } from './ItemsService';
      const reserved: '/items/delete' = itemsService.delete.schema.url;
      const ordinary: '/items/deleteOperation' = deleteOperation.schema.url;
      const numbered: '/items/deleteOperation2' = deleteOperation2.schema.url;
      const alias: typeof deleteOperation3 = itemsService.delete;
    `
    );
  });

  it('reserves operation names regardless of their position in the document', () => {
    const service = createService(['deleteOperation', 'delete']);
    const source = generateService(service);

    expect(source).toContain('delete: deleteOperation2');
    expectCompiles(service, source);
  });

  it('avoids collisions with the service variable and schema imports', () => {
    const service = createService(['itemsService', 'paths']);
    const source = generateService(service);

    expect(source).toContain('itemsService: itemsServiceOperation');
    expect(source).toContain('paths: pathsOperation');
    expectCompiles(
      service,
      source,
      `
      import { itemsServiceOperation, pathsOperation, itemsService } from './ItemsService';
      const serviceOperation: typeof itemsServiceOperation = itemsService.itemsService;
      const schemaOperation: typeof pathsOperation = itemsService.paths;
    `
    );
  });

  it('allocates safe names after operation name modifiers', () => {
    const { services, errors } = processOperationNameModifierOption(
      parseOperationNameModifier('/items/listItems:^listItems$ ==> delete'),
      [createService(['listItems'])]
    );

    expect(errors).toEqual([]);
    const source = generateService(services[0]);
    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('delete: deleteOperation');
    expectCompiles(
      services[0],
      source,
      `
      import { itemsService } from './ItemsService';
      const url: '/items/listItems' = itemsService.delete.schema.url;
    `
    );
  });

  it('reserves custom parameter wrapper imports when allocating variable names', () => {
    const service = createService(['wrapper', 'delete']);
    const source = generateService(service, {
      operationParametersTypeWrapper: {
        '/items/wrapper': { type: 'wrapper', import: './wrapper' },
        '/items/delete': { type: 'deleteOperation', import: './wrapper' },
      },
    });

    expect(source).toContain('wrapper: wrapperOperation');
    expect(source).toContain('delete: deleteOperation2');
    expectCompiles(
      service,
      source,
      `
        import { wrapperOperation, deleteOperation2, itemsService } from './ItemsService';
        const wrapper: typeof wrapperOperation = itemsService.wrapper;
        const deletion: typeof deleteOperation2 = itemsService.delete;
      `,
      {
        'wrapper.ts': `
          export type wrapper<TSchema, TOperation, TData, TError> = undefined;
          export type deleteOperation<TSchema, TOperation, TData, TError> = undefined;
        `,
      }
    );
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

    expectCompiles(
      service,
      source,
      `
        import { __proto__ as protoOperation, itemsService } from './ItemsService';
        const op: typeof protoOperation = itemsService['__proto__'];
        void op;
      `
    );

    const filesWithoutServiceObject = new Map([
      [
        path.resolve('ItemsService.ts'),
        generateService(service, { exportServiceObject: false }),
      ],
      [
        path.resolve('usage.ts'),
        `
          import { __proto__ as protoOperation, type ItemsService } from './ItemsService';
          const op: ItemsService['__proto__'] = null as unknown as ItemsService['__proto__'];
          void [protoOperation, op];
        `,
      ],
      [
        path.resolve('openapi.ts'),
        `
          export interface paths {
            ${service.operations
              .map(
                (operation) => `
              ${JSON.stringify(operation.path)}: {
                ${operation.method}: {
                  responses: { 200: { content: { 'application/json': string } } };
                };
              };
            `
              )
              .join('\n')}
          }
        `,
      ],
    ]);

    expect(
      getCompilationDiagnostics(filesWithoutServiceObject, {
        declaration: true,
        emitDeclarationOnly: true,
      })
    ).toEqual([]);
  });

  it('keeps virtual files and type errors isolated between compilations', () => {
    const globalsPath = path.resolve('globals.d.ts');
    const stringDeclaration = 'declare const caseOnlyValue: string;';
    const files = new Map([
      [path.resolve('usage.ts'), 'const value: string = caseOnlyValue;'],
      [globalsPath, stringDeclaration],
    ]);

    expect(getCompilationDiagnostics(files)).toEqual([]);

    files.set(globalsPath, 'declare const caseOnlyValue: number;');
    expect(getCompilationDiagnostics(files)).toEqual([
      "Type 'number' is not assignable to type 'string'.",
    ]);

    files.delete(globalsPath);
    expect(getCompilationDiagnostics(files)).toEqual([
      "Cannot find name 'caseOnlyValue'.",
    ]);

    files.set(globalsPath, stringDeclaration);
    expect(getCompilationDiagnostics(files)).toEqual([]);
  });
});

describe(
  'imperativeQuery and deprecatedMethods codegen',
  { timeout: 30_000 },
  () => {
    it('generates and compiles query and infiniteQuery when imperativeQuery is enabled', () => {
      const optionalService = createService(['listItems']);
      const optionalSource = generateService(optionalService, {
        imperativeQuery: true,
      });

      expect(optionalSource).toContain(
        'from "@openapi-qraft/tanstack-query-react-types/imperative-query"'
      );
      expect(optionalSource).toContain('query<TData = ListItemsData>(');
      expect(optionalSource).toContain('infiniteQuery<TPageParam extends');

      expectCompiles(
        optionalService,
        optionalSource,
        `
      import type { ItemsService } from './ItemsService';
      declare const items: ItemsService;

      const direct: Promise<string> = items.listItems.query();
      const emptyOpts: Promise<string> = items.listItems.query({});
      const selected: Promise<number> = items.listItems.query({
        staleTime: 'static',
        select: (data) => data.length,
      });
      const infinite = items.listItems.infiniteQuery({
        getNextPageParam: () => undefined,
      });
      const infiniteSelected: Promise<number> = items.listItems.infiniteQuery({
        getNextPageParam: () => undefined,
        select: (data) => data.pages.length,
      });
      void [direct, emptyOpts, selected, infinite, infiniteSelected];
    `
      );
    });

    it('compiles infiniteQuery with initialPageParam and select for optional query parameters', () => {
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

      const files = new Map([
        [path.resolve('ItemsService.ts'), source],
        [
          path.resolve('usage.ts'),
          `
        import type { OperationInfiniteData } from '@openapi-qraft/tanstack-query-react-types';
        import type { ServiceOperationImperativeInfiniteQueryOptions } from '@openapi-qraft/tanstack-query-react-types/imperative-query';
        import type { ItemsService } from './ItemsService';
        declare const items: ItemsService;

        const withPageParam = items.listPagedItems.infiniteQuery({
          initialPageParam: { query: { cursor: 'abc' } },
          getNextPageParam: (_lastPage, _allPages, lastPageParam) => lastPageParam,
        });
        const withEmptyPageParam = items.listPagedItems.infiniteQuery({
          initialPageParam: {},
          getNextPageParam: () => undefined,
          staleTime: 'static',
          select: (data) => data.pages.length,
        });
        const checkSelected: Promise<number> = withEmptyPageParam;

        type NarrowCursorParam = { query: { cursor: 'a' | 'b' } };
        const narrowOpts: ServiceOperationImperativeInfiniteQueryOptions<
          typeof items.listPagedItems.schema,
          typeof items.listPagedItems.types.data,
          typeof items.listPagedItems.types.parameters,
          NarrowCursorParam,
          typeof items.listPagedItems.types.error
        > = {
          initialPageParam: { query: { cursor: 'a' } },
          getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
            lastPageParam.query?.cursor satisfies 'a' | 'b' | undefined;
            return { query: { cursor: 'b' } };
          },
        };
        const withNarrowOpts: Promise<
          OperationInfiniteData<
            typeof items.listPagedItems.types.data,
            typeof items.listPagedItems.types.parameters
          >
        > = items.listPagedItems.infiniteQuery<NarrowCursorParam>(narrowOpts);

        void [withPageParam, checkSelected, withNarrowOpts];
      `,
        ],
        [
          path.resolve('openapi.ts'),
          `
        export interface paths {
          '/items': {
            get: {
              parameters: { query?: { cursor?: string } };
              responses: { 200: { content: { 'application/json': string } } };
            };
          };
        }
      `,
        ],
      ]);

      expect(getCompilationDiagnostics(files)).toEqual([]);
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

      const files = new Map([
        [path.resolve('ItemsService.ts'), source],
        [
          path.resolve('usage.ts'),
          `
        import type { ItemsService } from './ItemsService';
        declare const items: ItemsService;
        const ok: Promise<string> = items.getItem.query({
          parameters: { path: { itemId: '1' } },
        });
        // @ts-expect-error - options with required parameters cannot be omitted
        const invalid = items.getItem.query();
        void [ok, invalid];
      `,
        ],
        [
          path.resolve('openapi.ts'),
          `
        export interface paths {
          '/items/{itemId}': {
            get: {
              parameters: { path: { itemId: string } };
              responses: { 200: { content: { 'application/json': string } } };
            };
          };
        }
      `,
        ],
      ]);

      expect(getCompilationDiagnostics(files)).toEqual([]);
    });

    it('omits imperative query methods and subpath imports when imperativeQuery is disabled', () => {
      const service = createService(['listItems']);
      const source = generateService(service, { imperativeQuery: false });

      expect(source).not.toContain('imperative-query');
      expect(source).not.toContain('query<');
      expect(source).not.toContain('infiniteQuery<');
      expectCompiles(service, source);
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
  }
);

describe('shared service operation option aliases', { timeout: 30_000 }, () => {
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

  const queryAndMutationOpenAPITypes = `
    export interface paths {
      '/items': {
        get: {
          parameters: { query?: { cursor?: string } };
          responses: {
            200: { content: { 'application/json': string } };
            400: { content: { 'application/json': { message: string } } };
          };
        };
      };
      '/items/{itemId}': {
        delete: {
          parameters: { path: { itemId: string } };
          responses: {
            200: { content: { 'application/json': { deleted: boolean } } };
            404: { content: { 'application/json': { error: string } } };
          };
        };
      };
    }
  `;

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

  it('preserves overload resolution, select, TPageParam, OperationError, and MutationCache inference', () => {
    const service = createQueryAndMutationService();
    const source = generateService(service);

    const files = new Map([
      [path.resolve('ItemsService.ts'), source],
      [path.resolve('openapi.ts'), queryAndMutationOpenAPITypes],
      [
        path.resolve('usage.ts'),
        `
          import type { ItemsService } from './ItemsService';
          import { skipToken } from '@tanstack/react-query';

          declare const items: ItemsService;

          const definedQuery = items.listItems.useQuery(
            { query: { cursor: '1' } } as const,
            { initialData: 'seed' }
          );
          const _definedData: string = definedQuery.data;
          definedQuery.error satisfies { message: string } | Error | null;

          const undefinedQuery = items.listItems.useQuery(
            { query: { cursor: '1' } } as const
          );
          undefinedQuery.data satisfies string | undefined;
          // @ts-expect-error - undefined overload includes undefined in data
          const _undefinedData: string = undefinedQuery.data;

          const selectedQuery = items.listItems.useQuery(undefined, {
            select: (data) => data.length,
            queryFn: skipToken,
          });
          selectedQuery.data satisfies number | undefined;
          items.listItems.useQuery(undefined, {
            // @ts-expect-error - queryKey is omitted from options
            queryKey: items.listItems.getQueryKey(),
          });

          const suspenseQuery = items.listItems.useSuspenseQuery(
            { query: { cursor: '1' } } as const,
            { select: (data) => data.length }
          );
          suspenseQuery.data satisfies number;
          suspenseQuery.error satisfies { message: string } | Error | null;
          items.listItems.useSuspenseQuery(undefined, {
            // @ts-expect-error - queryKey is omitted from options
            queryKey: items.listItems.getQueryKey(),
          });
          items.listItems.useSuspenseQuery(undefined, {
            // @ts-expect-error - skipToken is not allowed in useSuspenseQuery
            queryFn: skipToken,
          });

          const definedInfinite = items.listItems.useInfiniteQuery(
            { query: { cursor: '1' } } as const,
            {
              initialPageParam: { query: { cursor: '0' } } as const,
              getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                lastPageParam.query?.cursor satisfies string | undefined;
                return undefined;
              },
              initialData: { pages: ['first'], pageParams: [{}] },
            }
          );
          const _definedInfinitePages: Array<string> =
            definedInfinite.data.pages;

          const undefinedInfinite = items.listItems.useInfiniteQuery(
            { query: { cursor: '1' } } as const,
            {
              initialPageParam: { query: { cursor: '0' } } as const,
              getNextPageParam: () => undefined,
              getPreviousPageParam: (
                _firstPage,
                _allPages,
                firstPageParam
              ) => {
                firstPageParam.query?.cursor satisfies string | undefined;
                return undefined;
              },
              select: (data) => data.pages.length,
              queryFn: skipToken,
            }
          );
          undefinedInfinite.data satisfies number | undefined;
          // @ts-expect-error - undefined infinite overload includes undefined in data
          const _undefinedInfiniteData: number = undefinedInfinite.data;

          const suspenseInfinite = items.listItems.useSuspenseInfiniteQuery(
            { query: { cursor: '1' } } as const,
            {
              initialPageParam: { query: { cursor: '0' } } as const,
              getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                lastPageParam.query?.cursor satisfies string | undefined;
                return undefined;
              },
              select: (data) => data.pages.length,
            }
          );
          suspenseInfinite.data satisfies number;

          const explicitSuspenseInfinite =
            items.listItems.useSuspenseInfiniteQuery<
              typeof items.listItems.types.parameters,
              { custom: number }
            >(undefined, {
              initialPageParam: {},
              getNextPageParam: (lastPage) => {
                lastPage satisfies { custom: number };
                return undefined;
              },
            });
          explicitSuspenseInfinite.data.pages satisfies Array<{
            custom: number;
          }>;

          const mutationCache = items.deleteItem.getMutationCache();
          const foundMutation = mutationCache.find({
            parameters: { path: { itemId: '1' } },
          });
          foundMutation?.state.data satisfies
            | { deleted: boolean }
            | undefined;
          mutationCache.findAll({ exact: true }).length satisfies number;
          mutationCache.getAll().length satisfies number;
          mutationCache.clear();

          void [
            _definedData,
            _undefinedData,
            _definedInfinitePages,
            _undefinedInfiniteData,
          ];
        `,
      ],
    ]);

    expect(getCompilationDiagnostics(files)).toEqual([]);
  });

  test.each([
    {
      name: 'Node10 with imperativeQuery: false',
      imperativeQuery: false,
      openapiTypesImportPath: './openapi',
      serviceImportPath: './ItemsService',
      options: {
        ...compilerOptions,
        module: ts.ModuleKind.CommonJS,
        moduleResolution: ts.ModuleResolutionKind.Node10,
      },
    },
    {
      name: 'Node10 with imperativeQuery: true',
      imperativeQuery: true,
      openapiTypesImportPath: './openapi',
      serviceImportPath: './ItemsService',
      options: {
        ...compilerOptions,
        module: ts.ModuleKind.CommonJS,
        moduleResolution: ts.ModuleResolutionKind.Node10,
      },
    },
    {
      name: 'NodeNext with imperativeQuery: false',
      imperativeQuery: false,
      openapiTypesImportPath: './openapi.js',
      serviceImportPath: './ItemsService.js',
      options: {
        ...compilerOptions,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
        verbatimModuleSyntax: true,
      },
    },
    {
      name: 'NodeNext with imperativeQuery: true',
      imperativeQuery: true,
      openapiTypesImportPath: './openapi.js',
      serviceImportPath: './ItemsService.js',
      options: {
        ...compilerOptions,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
        verbatimModuleSyntax: true,
      },
    },
  ])(
    'compiles under $name',
    ({
      imperativeQuery,
      openapiTypesImportPath,
      serviceImportPath,
      options,
    }) => {
      const service = createQueryAndMutationService();
      const source = generateService(service, {
        imperativeQuery,
        openapiTypesImportPath,
      });

      const imperativeUsage = imperativeQuery
        ? `
          import type {
            ServiceOperationImperativeInfiniteQueryOptions,
            ServiceOperationImperativeQueryOptions,
          } from '@openapi-qraft/tanstack-query-react-types/imperative-query';
          type _ImperativeAlias = ServiceOperationImperativeQueryOptions<
            { url: '/items'; method: 'get' },
            string,
            { query?: { cursor?: string } }
          >;
          const _directImperativeInfiniteOptions: ServiceOperationImperativeInfiniteQueryOptions<
            { url: '/items'; method: 'get' },
            string,
            { query?: { cursor?: string } },
            { query?: { cursor?: string } }
          > = {
            parameters: constParams,
            initialPageParam: constPageParam,
            getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
              lastPageParam.query?.cursor satisfies string | undefined;
              return constPageParam;
            },
          };
          const _imperativeResult: Promise<string> = items.listItems.query();
          const _imperativeInfiniteResult: Promise<number> =
            items.listItems.infiniteQuery({
              parameters: constParams,
              initialPageParam: constPageParam,
              getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                lastPageParam.query?.cursor satisfies string | undefined;
                return constPageParam;
              },
              queryFn: ({ pageParam }) => {
                pageParam.query?.cursor satisfies string | undefined;
                return Promise.resolve('page');
              },
              select: (data) => data.pages.length,
            });
          void [
            _imperativeResult,
            _directImperativeInfiniteOptions,
            _imperativeInfiniteResult,
          ];
        `
        : '';

      const files = new Map([
        [path.resolve('ItemsService.ts'), source],
        [path.resolve('openapi.ts'), queryAndMutationOpenAPITypes],
        [
          path.resolve('usage.ts'),
          `
            import type {
              ServiceOperationEnsureInfiniteQueryDataOptions,
              ServiceOperationFetchInfiniteQueryOptions,
              ServiceOperationMutationCacheBase,
              ServiceOperationUseInfiniteQueryDefinedOptions,
              ServiceOperationUseInfiniteQueryUndefinedOptions,
              ServiceOperationUseQueryDefinedOptions,
              ServiceOperationUseQueryUndefinedOptions,
              ServiceOperationUseSuspenseInfiniteQueryOptions,
              ServiceOperationUseSuspenseQueryOptions,
            } from '@openapi-qraft/tanstack-query-react-types';
            import type { ItemsService } from '${serviceImportPath}';

            declare const items: ItemsService;

            const constParams = { query: { cursor: '1' } } as const;
            const constPageParam = { query: { cursor: '0' } } as const;

            type _SharedAliases = [
              ServiceOperationMutationCacheBase,
              ServiceOperationUseQueryDefinedOptions<
                { url: '/items'; method: 'get' },
                string,
                { query?: { cursor?: string } }
              >,
              ServiceOperationUseQueryUndefinedOptions<
                { url: '/items'; method: 'get' },
                string,
                { query?: { cursor?: string } }
              >,
              ServiceOperationUseSuspenseQueryOptions<
                { url: '/items'; method: 'get' },
                string,
                { query?: { cursor?: string } }
              >,
              ServiceOperationUseInfiniteQueryDefinedOptions<
                { url: '/items'; method: 'get' },
                string,
                { query?: { cursor?: string } },
                { query?: { cursor?: string } }
              >,
              ServiceOperationUseInfiniteQueryUndefinedOptions<
                { url: '/items'; method: 'get' },
                string,
                { query?: { cursor?: string } },
                { query?: { cursor?: string } }
              >,
              ServiceOperationUseSuspenseInfiniteQueryOptions<
                { url: '/items'; method: 'get' },
                string,
                { query?: { cursor?: string } },
                { query?: { cursor?: string } }
              >,
            ];

            const _directFetchInfiniteOptions: ServiceOperationFetchInfiniteQueryOptions<
              { url: '/items'; method: 'get' },
              string,
              { query?: { cursor?: string } },
              { query?: { cursor?: string } }
            > = {
              parameters: constParams,
              initialPageParam: constPageParam,
              getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                lastPageParam.query?.cursor satisfies string | undefined;
                return constPageParam;
              },
            };

            const _directEnsureInfiniteOptions: ServiceOperationEnsureInfiniteQueryDataOptions<
              { url: '/items'; method: 'get' },
              string,
              { query?: { cursor?: string } },
              { query?: { cursor?: string } }
            > = {
              parameters: constParams,
              initialPageParam: constPageParam,
              getNextPageParam: () => constPageParam,
              revalidateIfStale: true,
            };

            const _fetchInfiniteResult = items.listItems.fetchInfiniteQuery({
              parameters: constParams,
              initialPageParam: constPageParam,
              getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                lastPageParam.query?.cursor satisfies string | undefined;
                return constPageParam;
              },
              queryFn: ({ pageParam }) => {
                pageParam.query?.cursor satisfies string | undefined;
                return Promise.resolve('page');
              },
            });

            const _prefetchInfiniteResult: Promise<void> =
              items.listItems.prefetchInfiniteQuery({
                parameters: constParams,
                initialPageParam: constPageParam,
                getNextPageParam: () => undefined,
              });

            const _ensureInfiniteResult =
              items.listItems.ensureInfiniteQueryData({
                parameters: constParams,
                initialPageParam: constPageParam,
                getNextPageParam: () => undefined,
                revalidateIfStale: false,
              });

            const queryResult = items.listItems.useQuery();
            const mutationCache = items.deleteItem.getMutationCache();
            void [
              queryResult,
              mutationCache,
              _directFetchInfiniteOptions,
              _directEnsureInfiniteOptions,
              _fetchInfiniteResult,
              _prefetchInfiniteResult,
              _ensureInfiniteResult,
            ];
            ${imperativeUsage}
          `,
        ],
      ]);

      expect(getCompilationDiagnostics(files, options)).toEqual([]);
    }
  );
});

describe(
  'queryOptions, infiniteQueryOptions, mutationOptions, queryFilter, infiniteQueryFilter, mutationFilter, and DataTag codegen',
  { timeout: 30_000 },
  () => {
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

    const optionsAndFiltersOpenAPITypes = `
      export interface paths {
        '/items': {
          get: {
            parameters: { query?: { cursor?: string } };
            responses: {
              200: { content: { 'application/json': string } };
              400: { content: { 'application/json': { message: string } } };
            };
          };
          post: {
            parameters: { query?: { workspaceId?: string } };
            requestBody: {
              content: { 'application/json': { title: string } };
            };
            responses: {
              201: { content: { 'application/json': { id: string } } };
              422: { content: { 'application/json': { detail: string } } };
            };
          };
        };
        '/items/{itemId}': {
          get: {
            parameters: { path: { itemId: string } };
            responses: {
              200: { content: { 'application/json': { id: string } } };
            };
          };
          delete: {
            parameters: { path: { itemId: string } };
            responses: {
              200: { content: { 'application/json': { deleted: boolean } } };
            };
          };
        };
      }
    `;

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

      const files = new Map([
        [path.resolve('ItemsService.ts'), source],
        [path.resolve('openapi.ts'), optionsAndFiltersOpenAPITypes],
        [
          path.resolve('usage.ts'),
          `
            import {
              skipToken,
              useInfiniteQuery,
              useIsFetching,
              useIsMutating,
              useMutation,
              useMutationState,
              useQuery,
              useSuspenseInfiniteQuery,
              useSuspenseQuery,
              type QueryClient,
            } from '@tanstack/react-query';
            import type { OperationInfiniteData } from '@openapi-qraft/tanstack-query-react-types';
            import type { ItemsService } from './ItemsService';

            declare const items: ItemsService;
            declare const queryClient: QueryClient;

            // DataTag on getQueryKey and getInfiniteQueryKey
            const itemKey = items.getItem.getQueryKey({ path: { itemId: '1' } });
            const cachedItem = queryClient.getQueryData(itemKey);
            cachedItem satisfies { id: string } | undefined;
            queryClient.setQueryData(itemKey, (prev) => {
              prev satisfies { id: string } | undefined;
              return prev;
            });

            const listInfKey = items.listItems.getInfiniteQueryKey({
              query: { cursor: '1' },
            });
            const cachedInf = queryClient.getQueryData(listInfKey);
            cachedInf satisfies
              | OperationInfiniteData<
                  string,
                  typeof items.listItems.types.parameters
                >
              | undefined;

            // queryOptions: overload 1 (initialData), overload 2 (standard), overload 3 (skipToken)
            const definedOpts = items.listItems.queryOptions(
              { query: { cursor: '1' } },
              { initialData: 'seed' }
            );
            const definedQuery = useQuery(definedOpts);
            const _definedData: string = definedQuery.data;
            const definedSuspense = useSuspenseQuery(definedOpts);
            const _definedSuspenseData: string = definedSuspense.data;
            queryClient.getQueryData(definedOpts.queryKey) satisfies
              | string
              | undefined;

            const standardOpts = items.listItems.queryOptions(undefined, {
              select: (data) => data.length,
              baseUrl: 'https://api.example.com',
            });
            const standardQuery = useQuery(standardOpts);
            standardQuery.data satisfies number | undefined;
            const standardSuspense = useSuspenseQuery(standardOpts);
            standardSuspense.data satisfies number;

            const skippedOpts = items.listItems.queryOptions(undefined, {
              queryFn: skipToken,
            });
            const skippedQuery = useQuery(skippedOpts);
            skippedQuery.data satisfies string | undefined;
            // @ts-expect-error - skipToken queryOptions cannot be passed to useSuspenseQuery
            useSuspenseQuery(skippedOpts);

            const conditionalSkippedOpts = items.listItems.queryOptions(
              { query: { cursor: '1' } },
              { queryFn: Math.random() > 0.5 ? undefined : skipToken }
            );
            useQuery(conditionalSkippedOpts).data satisfies string | undefined;
            // @ts-expect-error - conditional skipToken queryOptions cannot be passed to useSuspenseQuery
            useSuspenseQuery(conditionalSkippedOpts);

            // @ts-expect-error - skipToken is not accepted as the first (parameters) argument
            items.listItems.queryOptions(skipToken);

            // Required parameters check on queryOptions
            const requiredOpts = items.getItem.queryOptions({
              path: { itemId: '42' },
            });
            useQuery(requiredOpts).data satisfies { id: string } | undefined;
            // @ts-expect-error - required path parameters cannot be omitted
            items.getItem.queryOptions();

            // Mutual exclusion of queryFn (including skipToken) and requestFn / baseUrl
            // @ts-expect-error - requestFn cannot be combined with queryFn
            items.listItems.queryOptions(undefined, {
              queryFn: async () => 'ok',
              requestFn: async () => ({ data: 'ok', response: new Response() }),
            });
            // @ts-expect-error - requestFn cannot be combined with queryFn: skipToken
            items.listItems.queryOptions(undefined, {
              queryFn: skipToken,
              requestFn: async () => ({ data: 'ok', response: new Response() }),
            });
            // @ts-expect-error - baseUrl cannot be combined with queryFn: skipToken
            items.listItems.queryOptions(undefined, {
              queryFn: skipToken,
              baseUrl: 'https://api.example.com',
            });
            items.listItems.queryOptions(undefined, {
              // @ts-expect-error - requestFn cannot be combined with conditional queryFn: skipToken
              queryFn: Math.random() > 0.5 ? undefined : skipToken,
              requestFn: async () => ({ data: 'ok', response: new Response() }),
            });
            items.listItems.queryOptions(undefined, {
              // @ts-expect-error - baseUrl cannot be combined with conditional queryFn: skipToken
              queryFn: Math.random() > 0.5 ? undefined : skipToken,
              baseUrl: 'https://api.example.com',
            });

            // infiniteQueryOptions: overload 1, overload 2, overload 3
            const definedInfOpts = items.listItems.infiniteQueryOptions(
              { query: { cursor: '1' } },
              {
                initialPageParam: { query: { cursor: '0' } },
                getNextPageParam: () => undefined,
                initialData: { pages: ['p1'], pageParams: [{}] },
              }
            );
            const definedInf = useInfiniteQuery(definedInfOpts);
            const _definedInfPages: Array<string> = definedInf.data.pages;
            const definedInfSuspense = useSuspenseInfiniteQuery(definedInfOpts);
            definedInfSuspense.data.pages satisfies Array<string>;
            queryClient.getQueryData(definedInfOpts.queryKey) satisfies
              | OperationInfiniteData<
                  string,
                  typeof items.listItems.types.parameters
                >
              | undefined;

            const standardInfOpts = items.listItems.infiniteQueryOptions(
              undefined,
              {
                initialPageParam: {},
                getNextPageParam: () => undefined,
                select: (data) => data.pages.length,
              }
            );
            useInfiniteQuery(standardInfOpts).data satisfies number | undefined;
            useSuspenseInfiniteQuery(standardInfOpts).data satisfies number;

            const skippedInfOpts = items.listItems.infiniteQueryOptions(
              undefined,
              {
                initialPageParam: {},
                getNextPageParam: () => undefined,
                queryFn: skipToken,
              }
            );
            useInfiniteQuery(skippedInfOpts);
            // @ts-expect-error - skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
            useSuspenseInfiniteQuery(skippedInfOpts);

            const conditionalSkippedInfOpts =
              items.listItems.infiniteQueryOptions(
                { query: { cursor: '1' } },
                {
                  initialPageParam: {},
                  getNextPageParam: () => undefined,
                  queryFn: Math.random() > 0.5 ? undefined : skipToken,
                }
              );
            useInfiniteQuery(conditionalSkippedInfOpts);
            // @ts-expect-error - conditional skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
            useSuspenseInfiniteQuery(conditionalSkippedInfOpts);

            items.listItems.infiniteQueryOptions(
              // @ts-expect-error - skipToken is not accepted as the first (parameters) argument
              skipToken,
              {
                initialPageParam: {},
                getNextPageParam: () => undefined,
              }
            );

            // mutationOptions: overload 1 (predefined params) & overload 2 (no predefined params)
            const createWithParamsOpts = items.createItem.mutationOptions({
              query: { workspaceId: 'ws-1' },
            });
            const createWithParams = useMutation(createWithParamsOpts);
            createWithParams.mutate({ title: 'hello' });
            // @ts-expect-error - body is required when requestBody.required is true
            createWithParams.mutate();

            const createNoParamsOpts = items.createItem.mutationOptions();
            const createNoParams = useMutation(createNoParamsOpts);
            createNoParams.mutate({
              body: { title: 'hello' },
              query: { workspaceId: 'ws-1' },
            });

            const deleteWithParamsOpts = items.deleteItem.mutationOptions({
              path: { itemId: '1' },
            });
            const deleteWithParams = useMutation(deleteWithParamsOpts);
            deleteWithParams.mutate();

            // Mutual exclusion of mutationFn and requestFn
            // @ts-expect-error - requestFn cannot be combined with mutationFn
            items.createItem.mutationOptions(undefined, {
              mutationFn: async () => ({ id: '1' }),
              requestFn: async () => ({ data: { id: '1' } }),
            });

            // queryFilter: strictly regular queries (no infinite option)
            void queryClient.invalidateQueries(items.listItems.queryFilter());
            void queryClient.invalidateQueries(
              items.listItems.queryFilter({
                parameters: { query: { cursor: '1' } },
                predicate: (query) => {
                  query.state.data satisfies string | undefined;
                  return true;
                },
              })
            );
            queryClient.removeQueries(
              items.listItems.queryFilter({
                queryKey: items.listItems.getQueryKey(),
                exact: true,
              })
            );
            void queryClient.resetQueries(items.listItems.queryFilter());
            void queryClient.refetchQueries(items.listItems.queryFilter());
            queryClient.isFetching(items.listItems.queryFilter()) satisfies number;
            useIsFetching(items.listItems.queryFilter()) satisfies number;

            // @ts-expect-error - queryFilter does not accept infinite flag
            items.listItems.queryFilter({ infinite: false });
            // @ts-expect-error - queryFilter does not accept infinite flag
            items.listItems.queryFilter({ infinite: true });
            items.listItems.queryFilter({
              // @ts-expect-error - queryFilter rejects infinite query keys
              queryKey: items.listItems.getInfiniteQueryKey(),
            });

            // infiniteQueryFilter: strictly infinite queries (no infinite option)
            void queryClient.invalidateQueries(
              items.listItems.infiniteQueryFilter()
            );
            void queryClient.invalidateQueries(
              items.listItems.infiniteQueryFilter({
                parameters: { query: { cursor: '1' } },
                predicate: (query) => {
                  query.state.data satisfies
                    | OperationInfiniteData<
                        string,
                        typeof items.listItems.types.parameters
                      >
                    | undefined;
                  return true;
                },
              })
            );
            void queryClient.cancelQueries(
              items.listItems.infiniteQueryFilter({
                queryKey: items.listItems.getInfiniteQueryKey(),
                exact: true,
              })
            );
            queryClient.isFetching(
              items.listItems.infiniteQueryFilter()
            ) satisfies number;
            useIsFetching(
              items.listItems.infiniteQueryFilter()
            ) satisfies number;

            // @ts-expect-error - infiniteQueryFilter does not accept infinite flag
            items.listItems.infiniteQueryFilter({ infinite: true });
            // @ts-expect-error - infiniteQueryFilter does not accept infinite flag
            items.listItems.infiniteQueryFilter({ infinite: false });
            items.listItems.infiniteQueryFilter({
              // @ts-expect-error - infiniteQueryFilter rejects regular query keys
              queryKey: items.listItems.getQueryKey(),
            });

            // mutationFilter: compatible directly with TanStack QueryClient & hooks
            queryClient.isMutating(
              items.deleteItem.mutationFilter()
            ) satisfies number;
            queryClient.isMutating(
              items.deleteItem.mutationFilter({
                parameters: { path: { itemId: '1' } },
              })
            ) satisfies number;
            useIsMutating(items.deleteItem.mutationFilter()) satisfies number;
            useMutationState({
              filters: items.deleteItem.mutationFilter(),
            });

            void [_definedData, _definedSuspenseData, _definedInfPages];
          `,
        ],
      ]);

      expect(getCompilationDiagnostics(files)).toEqual([]);
    });

    it('includes queryOptions, infiniteQueryOptions, queryFilter, and infiniteQueryFilter on write operations when queryableWriteOperations is enabled', () => {
      const service = createOptionsAndFiltersService();
      const source = generateService(service, {
        queryableWriteOperations: true,
      });

      expect(source).not.toContain('@tanstack/query-core');
      expect(source).toContain('CreateItemQueryParameters');
      expect(source).toContain('CreateItemMutationParameters');

      const files = new Map([
        [path.resolve('ItemsService.ts'), source],
        [path.resolve('openapi.ts'), optionsAndFiltersOpenAPITypes],
        [
          path.resolve('usage.ts'),
          `
            import {
              useInfiniteQuery,
              useMutation,
              useQuery,
              type QueryClient,
            } from '@tanstack/react-query';
            import type { ItemsService } from './ItemsService';

            declare const items: ItemsService;
            declare const queryClient: QueryClient;

            const writeQueryOpts = items.createItem.queryOptions({
              body: { title: 'search' },
              query: { workspaceId: 'ws-1' },
            });
            useQuery(writeQueryOpts).data satisfies { id: string } | undefined;
            queryClient.getQueryData(writeQueryOpts.queryKey) satisfies
              | { id: string }
              | undefined;

            // @ts-expect-error - body is required on queryable POST operation
            items.createItem.queryOptions();

            const writeInfOpts = items.createItem.infiniteQueryOptions(
              { body: { title: 'search' } },
              {
                initialPageParam: { query: { workspaceId: 'ws-1' } },
                getNextPageParam: () => undefined,
              }
            );
            useInfiniteQuery(writeInfOpts);

            void queryClient.invalidateQueries(
              items.createItem.queryFilter({
                parameters: { body: { title: 'search' } },
              })
            );
            void queryClient.invalidateQueries(
              items.createItem.infiniteQueryFilter({
                parameters: { body: { title: 'search' } },
              })
            );
            // @ts-expect-error - queryFilter does not accept infinite flag on queryable write operations
            items.createItem.queryFilter({ infinite: false });
            // @ts-expect-error - infiniteQueryFilter does not accept infinite flag on queryable write operations
            items.createItem.infiniteQueryFilter({ infinite: true });

            // Mutation methods remain intact on the same write operation
            const writeMutOpts = items.createItem.mutationOptions({
              query: { workspaceId: 'ws-1' },
            });
            useMutation(writeMutOpts).mutate({ title: 'create' });
            queryClient.isMutating(
              items.createItem.mutationFilter({
                parameters: { query: { workspaceId: 'ws-1' } },
              })
            ) satisfies number;
          `,
        ],
      ]);

      expect(getCompilationDiagnostics(files)).toEqual([]);
    });

    it('makes initialPageParam optional for all-optional and parameterless operations while requiring it when parameters are required', () => {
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

      const files = new Map([
        [path.resolve('ItemsService.ts'), source],
        [
          path.resolve('openapi.ts'),
          `
            export interface paths {
              '/items': {
                get: {
                  parameters: { query?: { cursor?: string } };
                  responses: {
                    200: { content: { 'application/json': string } };
                  };
                };
              };
              '/items/health': {
                get: {
                  responses: {
                    200: { content: { 'application/json': { ok: boolean } } };
                  };
                };
              };
              '/items/{itemId}': {
                get: {
                  parameters: { path: { itemId: string } };
                  responses: {
                    200: { content: { 'application/json': { id: string } } };
                  };
                };
              };
            }
          `,
        ],
        [
          path.resolve('usage.ts'),
          `
            import {
              skipToken,
              useInfiniteQuery,
              useSuspenseInfiniteQuery,
              type QueryClient,
            } from '@tanstack/react-query';
            import type { OperationInfiniteData } from '@openapi-qraft/tanstack-query-react-types';
            import type { ItemsService } from './ItemsService';

            declare const items: ItemsService;
            declare const queryClient: QueryClient;

            // 1. All-optional parameters: infiniteQueryOptions omits initialPageParam
            const optDefinedOpts = items.listItems.infiniteQueryOptions(
              undefined,
              {
                getNextPageParam: () => undefined,
                initialData: { pages: ['p1'], pageParams: [{}] },
              }
            );
            const _optDefinedPages: Array<string> =
              useInfiniteQuery(optDefinedOpts).data.pages;
            useSuspenseInfiniteQuery(optDefinedOpts).data.pages satisfies Array<string>;
            queryClient.getQueryData(optDefinedOpts.queryKey) satisfies
              | OperationInfiniteData<
                  string,
                  typeof items.listItems.types.parameters
                >
              | undefined;

            const optStandardOpts = items.listItems.infiniteQueryOptions(
              undefined,
              {
                getNextPageParam: () => undefined,
                select: (data) => data.pages.length,
                queryFn: ({ pageParam }) => {
                  pageParam.query?.cursor satisfies string | undefined;
                  return 'page';
                },
              }
            );
            useInfiniteQuery(optStandardOpts).data satisfies number | undefined;
            useSuspenseInfiniteQuery(optStandardOpts).data satisfies number;

            const optSkippedOpts = items.listItems.infiniteQueryOptions(
              undefined,
              {
                getNextPageParam: () => undefined,
                queryFn: skipToken,
              }
            );
            useInfiniteQuery(optSkippedOpts).data satisfies
              | OperationInfiniteData<
                  string,
                  typeof items.listItems.types.parameters
                >
              | undefined;
            // @ts-expect-error - skipToken infiniteQueryOptions cannot be passed to useSuspenseInfiniteQuery
            useSuspenseInfiniteQuery(optSkippedOpts);

            // Explicit initialPageParam (typed or undefined) remains accepted
            items.listItems.infiniteQueryOptions(undefined, {
              initialPageParam: { query: { cursor: '0' } },
              getNextPageParam: () => undefined,
            });
            items.listItems.infiniteQueryOptions(undefined, {
              initialPageParam: undefined,
              getNextPageParam: () => undefined,
              queryFn: skipToken,
            });

            // 2. All-optional parameters: useInfiniteQuery & useSuspenseInfiniteQuery omit initialPageParam
            const optUseDefined = items.listItems.useInfiniteQuery(undefined, {
              getNextPageParam: () => undefined,
              initialData: { pages: ['p1'], pageParams: [{}] },
            });
            const _optUseDefinedPages: Array<string> = optUseDefined.data.pages;

            const optUseUndefined = items.listItems.useInfiniteQuery(
              undefined,
              {
                getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                  lastPageParam.query?.cursor satisfies string | undefined;
                  return undefined;
                },
                select: (data) => data.pages.length,
              }
            );
            optUseUndefined.data satisfies number | undefined;

            const optUseSuspense = items.listItems.useSuspenseInfiniteQuery(
              undefined,
              {
                getNextPageParam: (_lastPage, _allPages, lastPageParam) => {
                  lastPageParam.query?.cursor satisfies string | undefined;
                  return undefined;
                },
              }
            );
            optUseSuspense.data.pages satisfies Array<string>;

            const optUseSuspenseSelected =
              items.listItems.useSuspenseInfiniteQuery(undefined, {
                getNextPageParam: () => undefined,
                select: (data) => data.pages.length,
              });
            optUseSuspenseSelected.data satisfies number;

            // 3. Parameterless operation (parameters: undefined)
            const healthInfOpts = items.getHealth.infiniteQueryOptions(
              undefined,
              {
                getNextPageParam: () => undefined,
              }
            );
            useInfiniteQuery(healthInfOpts).data satisfies
              | OperationInfiniteData<
                  { ok: boolean },
                  typeof items.getHealth.types.parameters
                >
              | undefined;
            useSuspenseInfiniteQuery(healthInfOpts).data.pages satisfies Array<{
              ok: boolean;
            }>;

            const healthUseInf = items.getHealth.useInfiniteQuery(undefined, {
              getNextPageParam: () => undefined,
            });
            healthUseInf.data satisfies
              | OperationInfiniteData<
                  { ok: boolean },
                  typeof items.getHealth.types.parameters
                >
              | undefined;

            const healthUseSuspenseInf =
              items.getHealth.useSuspenseInfiniteQuery(undefined, {
                getNextPageParam: () => undefined,
              });
            healthUseSuspenseInf.data.pages satisfies Array<{ ok: boolean }>;

            // Explicit initialPageParam: undefined works for parameterless operations
            items.getHealth.infiniteQueryOptions(undefined, {
              initialPageParam: undefined,
              getNextPageParam: () => undefined,
            });

            // 4. Required parameters still require initialPageParam
            items.getItem.infiniteQueryOptions(
              { path: { itemId: '1' } },
              // @ts-expect-error - initialPageParam is required when parameters are required
              {
                getNextPageParam: () => undefined,
              }
            );
            // @ts-expect-error - initialPageParam is required even with queryFn: skipToken when parameters are required
            items.getItem.infiniteQueryOptions(
              { path: { itemId: '1' } },
              {
                getNextPageParam: () => undefined,
                queryFn: skipToken,
              }
            );
            items.getItem.useInfiniteQuery(
              { path: { itemId: '1' } },
              // @ts-expect-error - initialPageParam is required in useInfiniteQuery when parameters are required
              {
                getNextPageParam: () => undefined,
              }
            );
            items.getItem.useSuspenseInfiniteQuery(
              { path: { itemId: '1' } },
              // @ts-expect-error - initialPageParam is required in useSuspenseInfiniteQuery when parameters are required
              {
                getNextPageParam: () => undefined,
              }
            );

            // Providing initialPageParam satisfies required-parameter operations
            useInfiniteQuery(
              items.getItem.infiniteQueryOptions(
                { path: { itemId: '1' } },
                {
                  initialPageParam: { path: { itemId: '1' } },
                  getNextPageParam: () => undefined,
                }
              )
            );
            items.getItem.useInfiniteQuery(
              { path: { itemId: '1' } },
              {
                initialPageParam: { path: { itemId: '1' } },
                getNextPageParam: () => undefined,
              }
            );
            items.getItem.useSuspenseInfiniteQuery(
              { path: { itemId: '1' } },
              {
                initialPageParam: { path: { itemId: '1' } },
                getNextPageParam: () => undefined,
              }
            );

            void [_optDefinedPages];
          `,
        ],
      ]);

      expect(getCompilationDiagnostics(files)).toEqual([]);
    });
  }
);

describe('service object exports', { timeout: 30_000 }, () => {
  it('marks the aggregating service object export as @deprecated by default', () => {
    const service = createService(['listItems']);
    const source = generateService(service);

    expect(source).toContain(
      [
        '/** @deprecated Import individual operations directly from this module instead. Pass `--service-object-exports false` to omit this export. */',
        'export const itemsService = {',
      ].join('\n')
    );
    expectCompiles(service, source);
  });

  it('omits the aggregating service object export when exportServiceObject is false while preserving types and variable names', () => {
    const service = createService(['listItems', 'delete', 'itemsService']);
    const source = generateService(service, { exportServiceObject: false });
    const servicesIndexSource = astToString(
      getServiceIndexFactory([service], { explicitImportExtensions: undefined })
    );

    expect(source).not.toContain('export const itemsService =');
    expect(source).toContain('export interface ItemsService {');
    expect(source).toContain('export const listItems =');
    expect(source).toContain('export const deleteOperation =');
    expect(source).toContain('export const itemsServiceOperation =');
    expect(servicesIndexSource).toContain(
      'itemsServiceOperation as items_itemsService'
    );

    const files = new Map([
      [path.resolve('ItemsService.ts'), source],
      [path.resolve('servicesIndex.ts'), servicesIndexSource],
      [
        path.resolve('usage.ts'),
        `
        import type { ItemsService } from './ItemsService';
        import { deleteOperation, itemsServiceOperation, listItems } from './ItemsService';
        import { services, type Services } from './servicesIndex';

        const typedService: ItemsService = null as unknown as Services['items'];
        const listCheck: typeof listItems = services.items.listItems;
        const deleteCheck: typeof deleteOperation = services.items.delete;
        const serviceOpCheck: typeof itemsServiceOperation = services.items.itemsService;
        void [typedService, listCheck, deleteCheck, serviceOpCheck];
      `,
      ],
      [
        path.resolve('openapi.ts'),
        `
        export interface paths {
          ${service.operations
            .map(
              (operation) => `
            ${JSON.stringify(operation.path)}: {
              ${operation.method}: {
                responses: { 200: { content: { 'application/json': string } } };
              };
            };
          `
            )
            .join('\n')}
        }
      `,
      ],
    ]);

    expect(
      getCompilationDiagnostics(files, {
        declaration: true,
        emitDeclarationOnly: true,
      })
    ).toEqual([]);
  });
});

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
  return astToString(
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

function expectCompiles(
  service: OpenAPIService,
  source: string,
  usage = '',
  additionalFiles: Record<string, string> = {}
): void {
  const files = new Map([
    [path.resolve('ItemsService.ts'), source],
    [path.resolve('usage.ts'), usage],
    [
      path.resolve('openapi.ts'),
      `
      export interface paths {
        ${service.operations
          .map(
            (operation) => `
          ${JSON.stringify(operation.path)}: {
            ${operation.method}: {
              responses: { 200: { content: { 'application/json': string } } };
            };
          };
        `
          )
          .join('\n')}
      }
    `,
    ],
  ]);

  for (const [fileName, content] of Object.entries(additionalFiles)) {
    files.set(path.resolve(fileName), content);
  }

  expect(getCompilationDiagnostics(files)).toEqual([]);
}

function getCompilationDiagnostics(
  files: ReadonlyMap<string, string>,
  extraOptions?: ts.CompilerOptions
): string[] {
  const effectiveOptions: ts.CompilerOptions = extraOptions
    ? {
        ...compilerOptions,
        ...extraOptions,
        ...(extraOptions.declaration ? { noEmit: false } : {}),
      }
    : compilerOptions;
  const host = ts.createCompilerHost(effectiveOptions);
  const { fileExists, readFile, getSourceFile } = host;
  const canUseDefaultCache = effectiveOptions === compilerOptions;

  host.fileExists = (fileName) => files.has(fileName) || fileExists(fileName);
  host.readFile = (fileName) => files.get(fileName) ?? readFile(fileName);
  host.writeFile = () => {};
  host.getSourceFile = (
    fileName,
    languageVersion,
    onError,
    shouldCreateNewSourceFile
  ) => {
    const content = files.get(fileName);

    if (content !== undefined) {
      return ts.createSourceFile(fileName, content, languageVersion, true);
    }

    if (canUseDefaultCache) {
      const cached = sourceFileCache.get(fileName);
      if (cached && !shouldCreateNewSourceFile) return cached;
    }

    const sourceFile = getSourceFile(
      fileName,
      languageVersion,
      onError,
      shouldCreateNewSourceFile
    );
    if (canUseDefaultCache && sourceFile) {
      sourceFileCache.set(fileName, sourceFile);
    }
    return sourceFile;
  };

  const program = ts.createProgram([...files.keys()], effectiveOptions, host);
  const preEmitDiagnostics = ts.getPreEmitDiagnostics(program);
  const emitDiagnostics = effectiveOptions.declaration
    ? program.emit().diagnostics
    : [];

  return [...preEmitDiagnostics, ...emitDiagnostics].map((diagnostic) =>
    ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
  );
}
