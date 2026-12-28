import type { OpenAPISchemaType } from '@openapi-qraft/plugin/lib/open-api/OpenAPISchemaType';
import type { OpenAPIService } from '@openapi-qraft/plugin/lib/open-api/OpenAPIService';
import type {
  ServiceFactoryOptions,
  ServiceObjectExportsMode,
} from './getServiceFactory.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getServices } from '@openapi-qraft/plugin/lib/open-api/getServices';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { astSectionsToString, astToString } from './astToString.js';
import { getServiceFactory } from './getServiceFactory.js';
import { getServiceIndexFactory } from './getServiceIndexFactory.js';

describe('getServiceIndexFactory', () => {
  it('generates per-operation imports, const-asserted services object, and Services type', () => {
    const services = [
      createService('files', 'FilesService', 'filesService', [
        'getFiles',
        'postFiles',
      ]),
      createService('users', 'UsersService', 'usersService', ['getUsers']),
    ];

    const withJsExtension = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );
    expect(withJsExtension).toContain(
      'import { type FilesService, getFiles as files_getFiles, postFiles as files_postFiles } from "./FilesService.js";'
    );
    expect(withJsExtension).toContain(
      'import { type UsersService, getUsers as users_getUsers } from "./UsersService.js";'
    );
    expect(withJsExtension).not.toContain('import type { FilesService }');
    expect(withJsExtension).not.toContain('import type { UsersService }');
    expect(withJsExtension).toContain(
      [
        '/** @deprecated Use `typeof services` or import individual service interfaces directly instead. Pass `--service-object-exports false` to omit this export, or `--service-object-exports true` to keep it without deprecation warnings. */',
        'export type Services = {',
      ].join('\n')
    );
    expect(withJsExtension).toContain('files: FilesService;');
    expect(withJsExtension).toContain('users: UsersService;');
    expect(withJsExtension).not.toContain('typeof files_getFiles');
    expect(withJsExtension).toContain('export const services = {');
    expect(withJsExtension).toContain('getFiles: files_getFiles,');
    expect(withJsExtension).toContain('} as const;');
    expect(withJsExtension).not.toContain('filesService');
    expect(withJsExtension).not.toContain('usersService');

    const withTsExtension = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.ts' })
    );
    expect(withTsExtension).toContain('from "./FilesService.ts";');

    const withoutExtension = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: undefined })
    );
    expect(withoutExtension).toContain('from "./FilesService";');
  });

  it('prevents collisions when different services share identical operation names', () => {
    const services = [
      createService('users', 'UsersService', 'usersService', [
        'getItems',
        'delete',
      ]),
      createService('projects', 'ProjectsService', 'projectsService', [
        'getItems',
        'delete',
      ]),
    ];

    const source = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );

    expect(source).toContain(
      'import { type UsersService, getItems as users_getItems, deleteOperation as users_delete } from "./UsersService.js";'
    );
    expect(source).toContain(
      'import { type ProjectsService, getItems as projects_getItems, deleteOperation as projects_delete } from "./ProjectsService.js";'
    );
    expect(source).toContain('delete: users_delete');
    expect(source).toContain('delete: projects_delete');
    expect(source).toContain('} as const;');
  });

  it('imports reserved-word and collided operation variables cleanly while preserving property keys', () => {
    const services = [
      createService('files', 'FilesService', 'filesService', [
        'delete',
        'default',
        'class',
        'filesService',
        'paths',
        'wrapper',
      ]),
    ];

    const serviceOptions: Partial<ServiceFactoryOptions> = {
      imperativeQuery: true,
      operationParametersTypeWrapper: {
        '/files/wrapper': { type: 'wrapper', import: './wrapper.js' },
        '/files/delete': { type: 'deleteOperation', import: './wrapper.js' },
      },
    };

    const source = astToString(
      getServiceIndexFactory(services, {
        explicitImportExtensions: '.js',
        serviceOptions,
      })
    );

    expect(source).toContain('deleteOperation2 as files_delete');
    expect(source).toContain('defaultOperation as files_default');
    expect(source).toContain('classOperation as files_class');
    expect(source).toContain('filesServiceOperation as files_filesService');
    expect(source).toContain('pathsOperation as files_paths');
    expect(source).toContain('wrapperOperation as files_wrapper');
    expect(source).toContain('delete: files_delete');
    expect(source).toContain('default: files_default');
    expect(source).toContain('class: files_class');
    expect(source).toContain('filesService: files_filesService');
  });

  it('guarantees alias uniqueness across boundary collisions like foo_bar+baz vs foo+bar_baz', () => {
    const services = [
      createService('foo_bar', 'FooBarService', 'fooBarService', ['baz']),
      createService('foo', 'FooService', 'fooService', [
        'bar_baz',
        'bar_baz_2',
      ]),
    ];

    const source = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );

    expect(source).toContain(
      'import { type FooBarService, baz as foo_bar_baz } from "./FooBarService.js";'
    );
    expect(source).toContain(
      'import { type FooService, bar_baz as foo_bar_baz_3, bar_baz_2 as foo_bar_baz_2 } from "./FooService.js";'
    );
  });

  it('sanitizes special characters, leading digits, and top-level identifier collisions', () => {
    const services = [
      createService(
        'user-profile',
        'UserProfileService',
        'userProfileService',
        ['get.item']
      ),
      createService(
        'user_profile',
        'UserProfile2Service',
        'userProfile2Service',
        ['get_item']
      ),
      createService('123', 'NumericService', 'numericService', ['get']),
      createService('', 'EmptyNameService', 'emptyNameService', [
        'Services',
        'services',
        'delete',
      ]),
      createService('foo', 'foo_bar', 'fooService', ['bar']),
    ];

    const source = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );

    expect(source).toContain('as user_profile_get_item');
    expect(source).toContain('as user_profile_get_item_2');
    expect(source).toContain('as _123_get');
    expect(source).toContain('Services as service_Services');
    expect(source).toContain('services as service_services');
    expect(source).toContain('deleteOperation as service_delete');
    expect(source).toContain('bar as foo_bar_2');
    expect(source).toContain('"user-profile": UserProfileService;');
    expect(source).toContain('"get.item": user_profile_get_item');
    expect(source).toContain('"123": NumericService;');
    expect(source).toContain('"": EmptyNameService;');
  });

  it('omits value import for services with no operations', () => {
    const services: OpenAPIService[] = [
      {
        name: 'empty',
        variableName: 'emptyService',
        typeName: 'EmptyService',
        fileBaseName: 'EmptyService',
        operations: [],
      },
      createService('files', 'FilesService', 'filesService', ['getFiles']),
    ];

    const source = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );

    expect(source).toContain(
      'import type { EmptyService } from "./EmptyService.js";'
    );
    expect(source).not.toContain('import { type EmptyService');
    expect(source).toContain(
      'import { type FilesService, getFiles as files_getFiles } from "./FilesService.js";'
    );
    expect(source).not.toContain('import type { FilesService }');
    expect(source).toContain('empty: {}');
    expect(source).toContain('getFiles: files_getFiles');
    expect(source).toContain('} as const;');
  });

  it('falls back to the service prefix when a service name has no ASCII identifier characters', () => {
    const services = [
      createService('日本語', 'JapaneseService', 'japaneseService', [
        'getFiles',
        'undefined',
        'Object',
      ]),
      createService('🚀', 'EmojiService', 'emojiService', ['getFiles']),
      createService('---', 'PunctuationService', 'punctuationService', [
        'delete',
      ]),
    ];

    const source = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );

    expect(source).toContain(
      'import { type JapaneseService, getFiles as service_getFiles, undefined as service_undefined, Object as service_Object } from "./JapaneseService.js";'
    );
    expect(source).toContain(
      'import { type EmojiService, getFiles as service_getFiles_2 } from "./EmojiService.js";'
    );
    expect(source).toContain(
      'import { type PunctuationService, deleteOperation as service_delete } from "./PunctuationService.js";'
    );
    expect(source).not.toContain('undefined as undefined');
    expect(source).not.toContain('Object as Object');
    expect(source).toContain('getFiles: service_getFiles,');
    expect(source).toContain('getFiles: service_getFiles_2');
  });

  it('uses computed ["__proto__"] keys in object literals for __proto__ service and operation names', () => {
    const services = [
      createService('files', 'FilesService', 'filesService', [
        '__proto__',
        'getFiles',
      ]),
      createService('__proto__', 'ProtoService', 'protoService', ['__proto__']),
    ];

    const source = astToString(
      getServiceIndexFactory(services, { explicitImportExtensions: '.js' })
    );

    expect(source).toContain(
      'import { type FilesService, __proto__ as files_proto, getFiles as files_getFiles } from "./FilesService.js";'
    );
    expect(source).toContain(
      'import { type ProtoService, __proto__ as proto_proto } from "./ProtoService.js";'
    );
    expect(source).toContain('["__proto__"]: files_proto');
    expect(source).toContain('["__proto__"]: proto_proto');
    expect(source).toContain('["__proto__"]: {');
    const objectLiteralSection = source.slice(
      source.indexOf('export const services = {')
    );
    expect(objectLiteralSection).not.toContain('__proto__:');
  });

  it('emits Services type without @deprecated JSDoc when exportServiceObject is true', () => {
    const services = [
      createService('files', 'FilesService', 'filesService', ['getFiles']),
    ];

    const source = astToString(
      getServiceIndexFactory(services, {
        explicitImportExtensions: '.js',
        exportServiceObject: 'true',
      })
    );

    expect(source).toContain(
      'import { type FilesService, getFiles as files_getFiles } from "./FilesService.js";'
    );
    expect(source).toContain(
      'export type Services = {\n    files: FilesService;\n};'
    );
    expect(source).not.toContain('@deprecated');
  });

  it('omits Services type, type imports, and empty-service imports when exportServiceObject is false while preserving stable aliases', () => {
    const services: OpenAPIService[] = [
      {
        name: 'empty',
        variableName: 'emptyService',
        typeName: 'EmptyService',
        fileBaseName: 'EmptyService',
        operations: [],
      },
      createService('files', 'FilesService', 'filesService', ['getFiles']),
      createService('foo', 'foo_bar', 'fooService', ['bar']),
    ];

    const source = astToString(
      getServiceIndexFactory(services, {
        explicitImportExtensions: '.js',
        exportServiceObject: 'false',
      })
    );

    expect(source).not.toContain('EmptyService');
    expect(source).not.toContain('type FilesService');
    expect(source).not.toContain('export type Services');
    expect(source).toContain(
      'import { getFiles as files_getFiles } from "./FilesService.js";'
    );
    expect(source).toContain(
      'import { bar as foo_bar_2 } from "./foo_bar.js";'
    );
    expect(source).toContain('empty: {}');
    expect(source).toContain('getFiles: files_getFiles');
    expect(source).toContain('} as const;');
  });

  it('handles empty services array in exportServiceObject=false mode', () => {
    const source = astToString(
      getServiceIndexFactory([], {
        explicitImportExtensions: '.js',
        exportServiceObject: 'false',
      })
    );

    expect(source).not.toContain('import');
    expect(source).not.toContain('export type Services');
    expect(source).toContain('export const services = {} as const;');
  });

  it.each<ServiceObjectExportsMode>(['deprecated', 'true', 'false'])(
    'compiles with declaration, verbatimModuleSyntax, and noUnusedLocals (exportServiceObject=%s) and emits compact services/index.d.ts',
    (exportServiceObject) => {
      const schema: OpenAPISchemaType = {
        openapi: '3.1.0',
        info: { title: 'Declaration Emit Test', version: '1.0.0' },
        components: {
          parameters: undefined,
        },
        paths: {
          '/files': {
            get: {
              operationId: 'getFiles',
              security: [{ bearerAuth: [] }],
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': { schema: { type: 'string' } },
                  },
                },
              },
            },
            post: {
              operationId: 'createFile',
              requestBody: {
                required: true,
                content: {
                  'application/json': { schema: { type: 'string' } },
                },
              },
              responses: {
                201: {
                  description: 'Created',
                  content: {
                    'application/json': { schema: { type: 'string' } },
                  },
                },
              },
            },
          },
          '/files/collision': {
            get: {
              operationId: 'getFilesSchema',
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': { schema: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
      };

      const services: OpenAPIService[] = [
        ...getServices(schema),
        {
          name: 'empty',
          variableName: 'emptyService',
          typeName: 'EmptyService',
          fileBaseName: 'EmptyService',
          operations: [],
        },
      ];
      const serviceFactoryOptions: ServiceFactoryOptions = {
        openapiTypesImportPath: '../openapi.js',
        queryableWriteOperations: false,
        operationParametersTypeWrapper: undefined,
        imperativeQuery: true,
        exportServiceObject,
      };

      const openapiSource = `export interface paths {
  "/files": {
    get: {
      parameters: { query?: never; header?: never; path?: never };
      responses: { 200: { content: { "application/json": string } } };
    };
    post: {
      parameters: { query?: never; header?: never; path?: never };
      requestBody: { content: { "application/json": string } };
      responses: { 201: { content: { "application/json": string } } };
    };
  };
  "/files/collision": {
    get: {
      parameters: { query?: never; header?: never; path?: never };
      responses: { 200: { content: { "application/json": string } } };
    };
  };
}
`;

      const virtualFiles = new Map<string, string>();
      const pluginDir = path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        '../..'
      );
      const virtualRoot = path.join(pluginDir, '__virtual_declaration_test__');

      virtualFiles.set(path.join(virtualRoot, 'openapi.ts'), openapiSource);
      for (const service of services) {
        const serviceSource =
          service.operations.length === 0
            ? `export interface ${service.typeName} {}\n`
            : astSectionsToString(
                getServiceFactory(
                  service,
                  service.operations,
                  serviceFactoryOptions,
                  undefined
                )
              );
        virtualFiles.set(
          path.join(virtualRoot, 'services', `${service.fileBaseName}.ts`),
          serviceSource
        );
      }

      const indexSource = astToString(
        getServiceIndexFactory(services, {
          explicitImportExtensions: '.js',
          serviceOptions: serviceFactoryOptions,
          exportServiceObject,
        })
      );
      const indexFilePath = path.join(virtualRoot, 'services', 'index.ts');
      virtualFiles.set(indexFilePath, indexSource);

      const compilerOptions: ts.CompilerOptions = {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
        strict: true,
        declaration: true,
        emitDeclarationOnly: true,
        verbatimModuleSyntax: true,
        noUnusedLocals: true,
        skipLibCheck: true,
      };

      const defaultHost = ts.createCompilerHost(compilerOptions);
      const virtualDirectories = new Set([
        virtualRoot,
        path.join(virtualRoot, 'services'),
      ]);
      const emittedFiles = new Map<string, string>();
      const host: ts.CompilerHost = {
        ...defaultHost,
        fileExists: (fileName) =>
          virtualFiles.has(fileName) || defaultHost.fileExists(fileName),
        directoryExists: (dirName) =>
          virtualDirectories.has(dirName) ||
          (defaultHost.directoryExists?.(dirName) ?? false),
        readFile: (fileName) =>
          virtualFiles.get(fileName) ?? defaultHost.readFile(fileName),
        getSourceFile: (fileName, languageVersion, onError) => {
          const content = virtualFiles.get(fileName);
          if (content !== undefined) {
            return ts.createSourceFile(fileName, content, languageVersion);
          }
          return defaultHost.getSourceFile(fileName, languageVersion, onError);
        },
        writeFile: (fileName, data) => {
          emittedFiles.set(fileName, data);
        },
      };

      const program = ts.createProgram(
        Array.from(virtualFiles.keys()),
        compilerOptions,
        host
      );
      const emitResult = program.emit();
      const diagnostics = [
        ...ts.getPreEmitDiagnostics(program),
        ...emitResult.diagnostics,
      ]
        .filter((d) => !d.file || virtualFiles.has(d.file.fileName))
        .map((d) => {
          const fileName = d.file
            ? path.relative(virtualRoot, d.file.fileName)
            : '<global>';
          const pos = d.file?.getLineAndCharacterOfPosition(d.start ?? 0);
          return `${fileName}:${(pos?.line ?? 0) + 1}:${(pos?.character ?? 0) + 1} TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`;
        });

      expect(diagnostics).toEqual([]);

      const indexDts = emittedFiles.get(
        path.join(virtualRoot, 'services', 'index.d.ts')
      );
      expect(indexDts).toBeDefined();
      expect(indexDts).toContain('QraftServiceOperation<');
      if (exportServiceObject === 'false') {
        expect(indexDts).not.toContain('export type Services');
      } else {
        expect(indexDts).toContain('export type Services = {');
      }
      expect(indexDts).not.toContain('useQuery');
      expect(indexDts).not.toContain('useMutation');
      expect(indexDts).not.toContain('queryOptions');
      expect(indexDts).not.toContain('mutationOptions');
      expect(indexDts).not.toContain('fetchQuery');
    }
  );

  it('emits explicit readonly annotations for isolatedDeclarations: true across special keys and empty services', () => {
    const services = [
      createService('my-service', 'MyService', 'myService', ['get-item']),
      createService('__proto__', 'ProtoService', 'protoService', ['__proto__']),
      {
        name: 'empty',
        typeName: 'EmptyService',
        variableName: 'emptyService',
        fileBaseName: 'EmptyService',
        operations: [],
      },
    ];

    const source = astToString(
      getServiceIndexFactory(services, {
        explicitImportExtensions: '.js',
        isolatedDeclarations: true,
      })
    );

    expect(source).toContain('export const services: {');
    expect(source).toContain('readonly "my-service": {');
    expect(source).toContain('readonly "get-item": typeof');
    expect(source).toContain('readonly __proto__: {');
    expect(source).toContain('readonly __proto__: typeof proto_proto;');
    expect(source).toContain('["__proto__"]: proto_proto');
    expect(source).toContain('readonly empty: {};');
    expect(source).toContain('} as const;');

    const emptySource = astToString(
      getServiceIndexFactory([], {
        explicitImportExtensions: '.js',
        exportServiceObject: 'false',
        isolatedDeclarations: true,
      })
    );
    expect(emptySource).toContain('export const services: {} = {} as const;');

    const defaultSource = astToString(
      getServiceIndexFactory(services, {
        explicitImportExtensions: '.js',
      })
    );
    expect(defaultSource).toContain('export const services = {');
    expect(defaultSource).not.toContain('export const services: {');
  });

  it.each<ServiceObjectExportsMode>(['deprecated', 'true', 'false'])(
    'compiles with isolatedDeclarations, exactOptionalPropertyTypes, noUncheckedIndexedAccess, and verbatimModuleSyntax (exportServiceObject=%s)',
    (exportServiceObject) => {
      const schema: OpenAPISchemaType = {
        openapi: '3.1.0',
        info: { title: 'Isolated Declarations Test', version: '1.0.0' },
        components: {
          parameters: undefined,
        },
        paths: {
          '/files': {
            get: {
              operationId: 'getFiles',
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': { schema: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
      };
      const services: OpenAPIService[] = [
        ...getServices(schema),
        {
          name: 'empty',
          typeName: 'EmptyService',
          variableName: 'emptyService',
          fileBaseName: 'EmptyService',
          operations: [],
        },
      ];
      const serviceFactoryOptions = {
        openapiTypesImportPath: '../openapi.js',
        queryableWriteOperations: false,
        operationParametersTypeWrapper: undefined,
        exportServiceObject,
        isolatedDeclarations: true,
      };

      const virtualRoot = path.resolve(
        process.cwd(),
        '__virtual_service_index_id_test__'
      );
      const virtualFiles = new Map<string, string>();
      virtualFiles.set(
        path.join(virtualRoot, 'openapi.d.ts'),
        `export interface paths {
          '/files': {
            get: {
              parameters: { query?: never; header?: never; path?: never; cookie?: never };
              responses: {
                200: { content: { 'application/json': string } };
              };
            };
          };
        }`
      );

      for (const service of services) {
        virtualFiles.set(
          path.join(virtualRoot, 'services', `${service.fileBaseName}.ts`),
          service.operations.length === 0
            ? `export interface ${service.typeName} {}\n`
            : astSectionsToString(
                getServiceFactory(
                  service,
                  service.operations,
                  serviceFactoryOptions,
                  undefined
                )
              )
        );
      }

      virtualFiles.set(
        path.join(virtualRoot, 'services', 'index.ts'),
        astToString(
          getServiceIndexFactory(services, {
            explicitImportExtensions: '.js',
            serviceOptions: serviceFactoryOptions,
            exportServiceObject,
            isolatedDeclarations: true,
          })
        )
      );

      const compilerOptions: ts.CompilerOptions = {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
        strict: true,
        declaration: true,
        emitDeclarationOnly: true,
        isolatedDeclarations: true,
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        verbatimModuleSyntax: true,
        noUnusedLocals: true,
        skipLibCheck: true,
      };

      const defaultHost = ts.createCompilerHost(compilerOptions);
      const virtualDirectories = new Set([
        virtualRoot,
        path.join(virtualRoot, 'services'),
      ]);
      const emittedFiles = new Map<string, string>();
      const host: ts.CompilerHost = {
        ...defaultHost,
        fileExists: (fileName) =>
          virtualFiles.has(fileName) || defaultHost.fileExists(fileName),
        directoryExists: (dirName) =>
          virtualDirectories.has(dirName) ||
          (defaultHost.directoryExists?.(dirName) ?? false),
        readFile: (fileName) =>
          virtualFiles.get(fileName) ?? defaultHost.readFile(fileName),
        getSourceFile: (fileName, languageVersion, onError) => {
          const content = virtualFiles.get(fileName);
          if (content !== undefined) {
            return ts.createSourceFile(fileName, content, languageVersion);
          }
          return defaultHost.getSourceFile(fileName, languageVersion, onError);
        },
        writeFile: (fileName, data) => {
          emittedFiles.set(fileName, data);
        },
      };

      const program = ts.createProgram(
        Array.from(virtualFiles.keys()),
        compilerOptions,
        host
      );
      const emitResult = program.emit();
      const diagnostics = [
        ...ts.getPreEmitDiagnostics(program),
        ...emitResult.diagnostics,
      ]
        .filter((d) => !d.file || virtualFiles.has(d.file.fileName))
        .map((d) => {
          const fileName = d.file
            ? path.relative(virtualRoot, d.file.fileName)
            : '<global>';
          const pos = d.file?.getLineAndCharacterOfPosition(d.start ?? 0);
          return `${fileName}:${(pos?.line ?? 0) + 1}:${(pos?.character ?? 0) + 1} TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`;
        });

      expect(diagnostics).toEqual([]);

      const indexDts = emittedFiles.get(
        path.join(virtualRoot, 'services', 'index.d.ts')
      );
      expect(indexDts).toBeDefined();
      expect(indexDts).toContain('readonly getFiles: typeof files_getFiles;');
      expect(indexDts).toContain('readonly empty: {};');
    }
  );
});

function createService(
  serviceName: string,
  typeName: string,
  variableName: string,
  operationIds: string[]
): OpenAPIService {
  const pathPrefix = serviceName || 'root';
  const schema: OpenAPISchemaType = {
    openapi: '3.1.0',
    info: { title: `${typeName} schema`, version: '1.0.0' },
    components: { parameters: undefined },
    paths: Object.fromEntries(
      operationIds.map((operationId, index) => [
        `/${pathPrefix}/${operationId || index}`,
        {
          get: {
            operationId,
            responses: {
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

  const service = getServices(schema)[0];

  return {
    ...service,
    name: serviceName,
    typeName,
    variableName,
    fileBaseName: typeName,
    operations: service.operations.map((operation, index) => ({
      ...operation,
      name: operationIds[index],
    })),
  };
}
