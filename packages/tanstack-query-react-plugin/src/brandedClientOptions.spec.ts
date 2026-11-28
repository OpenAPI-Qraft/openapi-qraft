import type { OpenAPISchemaType } from '@openapi-qraft/plugin/lib/open-api/OpenAPISchemaType';
import type {
  CreateAPIClientFnArg,
  CreateAPIClientOptionsFnArg,
} from './lib/createApiClientOptionsFn.js';
import type { OverrideImportType } from './ts-factory/OverrideImportType.js';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getServices } from '@openapi-qraft/plugin/lib/open-api/getServices';
import ora from 'ora';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { generateCode } from './generateCode.js';
import { normalizeAndValidateClientOptions } from './lib/createApiClientOptionsFn.js';

const pluginPackageRoot = path.resolve(
  fileURLToPath(new URL('..', import.meta.url))
);
const virtualWorkspaceRoot = path.resolve(
  pluginPackageRoot,
  '.virtual-branded-tests'
);

const compilerOptions: ts.CompilerOptions = {
  strict: true,
  declaration: true,
  emitDeclarationOnly: true,
  skipLibCheck: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.ReactJSX,
  baseUrl: pluginPackageRoot,
  paths: {
    '@openapi-qraft/react': ['../react-client/src/index.ts'],
    '@openapi-qraft/react/callbacks/index': [
      '../react-client/src/callbacks/index.ts',
    ],
  },
};

const sourceFileCache = new Map<string, ts.SourceFile>();

const testSchema: OpenAPISchemaType = {
  openapi: '3.1.0',
  info: { title: 'Branded Client Options Test API', version: '1.0.0' },
  components: { parameters: undefined },
  paths: {
    '/files': {
      get: {
        operationId: 'getFiles',
        responses: {
          200: {
            description: 'Files list',
            content: { 'application/json': { schema: { type: 'string' } } },
          },
        },
      },
    },
  },
};

const testOpenApiTypesFile = `
export type $defs = Record<string, never>;
export type components = Record<string, never>;
export type operations = Record<string, never>;
export type webhooks = Record<string, never>;
export interface paths {
  "/files": {
    get: {
      responses: {
        200: {
          content: {
            "application/json": string;
          };
        };
      };
    };
  };
}
`;

async function generateVirtualClientFiles({
  subdir,
  createApiClientFn,
  createApiClientOptionsFn,
  explicitImportExtensions = '.js',
  overrideImportType,
  exportSchemaTypes = true,
}: {
  subdir: string;
  createApiClientFn: CreateAPIClientFnArg[];
  createApiClientOptionsFn?: CreateAPIClientOptionsFnArg[];
  explicitImportExtensions?: '.js' | '.ts' | undefined;
  overrideImportType?: OverrideImportType;
  exportSchemaTypes?: boolean;
}): Promise<Record<string, string>> {
  const outputDir = path.resolve(virtualWorkspaceRoot, subdir);
  const normalized = normalizeAndValidateClientOptions({
    createApiClientFn,
    createApiClientOptionsFn,
  });

  const services = getServices(testSchema);
  const generatedFiles = await generateCode({
    spinner: ora({ isSilent: true }),
    services,
    serviceOptions: {
      openapiTypesImportPath: '../../openapi.js',
      queryableWriteOperations: false,
      imperativeQuery: true,
      deprecatedMethods: new Set(),
      operationParametersTypeWrapper: undefined,
      exportServiceObject: true,
    },
    overrideImportType,
    output: {
      dir: pathToFileURL(`${outputDir}/`),
      clean: false,
      fileHeader: undefined,
      servicesDirName: 'services',
      explicitImportExtensions,
      exportSchemaTypes,
      operationPredefinedParameters: undefined,
      createApiClientFn: normalized.createApiClientFn,
      createApiClientOptionsFn: normalized.createApiClientOptionsFn,
    },
  });

  const result: Record<string, string> = {};
  for (const item of generatedFiles) {
    if ('file' in item) {
      const relativePath = path.relative(
        virtualWorkspaceRoot,
        fileURLToPath(item.file)
      );
      result[relativePath] = item.code;
    }
  }

  return result;
}

function compileVirtualProject(virtualFiles: Record<string, string>): {
  diagnostics: string[];
  emittedFiles: Map<string, string>;
} {
  const files = new Map<string, string>();
  for (const [relativePath, content] of Object.entries(virtualFiles)) {
    files.set(path.resolve(virtualWorkspaceRoot, relativePath), content);
  }

  const virtualDirectories = new Set<string>();
  for (const fileName of files.keys()) {
    let dir = path.dirname(fileName);
    while (!virtualDirectories.has(dir)) {
      virtualDirectories.add(dir);
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  const emittedFiles = new Map<string, string>();
  const host = ts.createCompilerHost(compilerOptions);
  const { fileExists, readFile, getSourceFile, directoryExists } = host;

  host.directoryExists = (dirName) =>
    virtualDirectories.has(path.resolve(dirName)) ||
    (directoryExists ? directoryExists(dirName) : false);
  host.fileExists = (fileName) =>
    files.has(path.resolve(fileName)) || fileExists(fileName);
  host.readFile = (fileName) =>
    files.get(path.resolve(fileName)) ?? readFile(fileName);
  host.writeFile = (fileName, text) => {
    emittedFiles.set(path.relative(virtualWorkspaceRoot, fileName), text);
  };
  host.getSourceFile = (
    fileName,
    languageVersion,
    onError,
    shouldCreateNewSourceFile
  ) => {
    const resolvedFileName = path.resolve(fileName);
    const content = files.get(resolvedFileName);

    if (content !== undefined) {
      return ts.createSourceFile(
        resolvedFileName,
        content,
        languageVersion,
        true
      );
    }

    const cached = sourceFileCache.get(resolvedFileName);
    if (cached && !shouldCreateNewSourceFile) return cached;

    const sourceFile = getSourceFile(
      fileName,
      languageVersion,
      onError,
      shouldCreateNewSourceFile
    );
    if (sourceFile) sourceFileCache.set(resolvedFileName, sourceFile);
    return sourceFile;
  };

  const program = ts.createProgram([...files.keys()], compilerOptions, host);
  const preEmitDiagnostics = ts.getPreEmitDiagnostics(program);
  const emitResult = program.emit();

  const diagnostics = [...preEmitDiagnostics, ...emitResult.diagnostics].map(
    (diagnostic) => {
      const fileLabel = diagnostic.file
        ? `${path.relative(virtualWorkspaceRoot, diagnostic.file.fileName)}:`
        : '';
      return `${fileLabel}TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`;
    }
  );

  return { diagnostics, emittedFiles };
}

describe(
  'Branded client options TypeScript integration',
  { timeout: 30_000 },
  () => {
    it('enforces cross-API branding isolation and emits declarations cleanly for generated code and consumers', async () => {
      const apiAFiles = await generateVirtualClientFiles({
        subdir: 'api-a',
        createApiClientOptionsFn: [
          ['createApiAOptions', { filename: ['create-api-a-options'] }],
        ],
        createApiClientFn: [
          ['createApiAClient', { filename: ['create-api-a-client'] }],
        ],
      });
      const apiBFiles = await generateVirtualClientFiles({
        subdir: 'api-b',
        createApiClientOptionsFn: [
          ['createApiBOptions', { filename: ['create-api-b-options'] }],
        ],
        createApiClientFn: [
          ['createApiBClient', { filename: ['create-api-b-client'] }],
        ],
      });

      const { diagnostics, emittedFiles } = compileVirtualProject({
        'openapi.ts': testOpenApiTypesFile,
        ...apiAFiles,
        ...apiBFiles,
        'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createApiAClient,
          createApiAOptions,
          type CreateApiAOptionsBrandedBasicClientOptions,
          type CreateApiAOptionsBrandedBasicQueryClientOptions,
          type CreateApiAOptionsBrandedQueryClientOptions,
        } from './api-a/index.js';
        import {
          createApiBClient,
          createApiBOptions,
        } from './api-b/index.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        export const apiAOptions: CreateApiAOptionsBrandedQueryClientOptions =
          createApiAOptions({
            requestFn,
            baseUrl: 'https://api-a.example.com',
            queryClient,
          });
        export const apiABasicOptions: CreateApiAOptionsBrandedBasicClientOptions =
          createApiAOptions({
            requestFn,
            baseUrl: 'https://api-a.example.com',
          });
        export const apiABasicQueryOptions: CreateApiAOptionsBrandedBasicQueryClientOptions =
          createApiAOptions({ queryClient });

        export const apiBOptions = createApiBOptions({
          requestFn,
          baseUrl: 'https://api-b.example.com',
          queryClient,
        });
        export const apiBBasicOptions = createApiBOptions({
          requestFn,
          baseUrl: 'https://api-b.example.com',
        });
        export const apiBBasicQueryOptions = createApiBOptions({ queryClient });

        export const apiAClient = createApiAClient(apiAOptions);
        export const apiABasicClient = createApiAClient(apiABasicOptions);
        export const apiABasicQueryClient = createApiAClient(apiABasicQueryOptions);
        export const apiAUtilityClient = createApiAClient();
        export const apiBClient = createApiBClient(apiBOptions);

        // @ts-expect-error cross-API full options cannot be passed to createApiAClient
        createApiAClient(apiBOptions);
        // @ts-expect-error cross-API full options cannot be passed to createApiBClient
        createApiBClient(apiAOptions);
        // @ts-expect-error cross-API basic options cannot be passed to createApiAClient
        createApiAClient(apiBBasicOptions);
        // @ts-expect-error cross-API basicQuery options cannot be passed to createApiAClient
        createApiAClient(apiBBasicQueryOptions);

        const unbrandedFull: CreateAPIQueryClientOptions = {
          requestFn,
          baseUrl: 'https://unbranded.example.com',
          queryClient,
        };
        // @ts-expect-error unbranded full options are rejected
        createApiAClient(unbrandedFull);
        // @ts-expect-error unbranded basic options are rejected
        createApiAClient({ requestFn, baseUrl: 'https://unbranded.example.com' });
        // @ts-expect-error unbranded queryClient options are rejected
        createApiAClient({ queryClient });

        const rogueFullFromBasicQuery = {
          ...createApiAOptions({ queryClient }),
          requestFn,
          baseUrl: 'https://rogue.example.com',
        };
        // @ts-expect-error non-literal variable mixing branded basicQuery options with unbranded requestFn/baseUrl is rejected
        createApiAClient(rogueFullFromBasicQuery);

        const rogueFullFromBasic = {
          ...createApiAOptions({
            requestFn,
            baseUrl: 'https://api-a.example.com',
          }),
          queryClient,
        };
        // @ts-expect-error non-literal variable mixing branded basic options with unbranded queryClient is rejected
        createApiAClient(rogueFullFromBasic);
      `,
      });

      expect(diagnostics).toEqual([]);
      expect(emittedFiles.has('api-a/index.d.ts')).toBe(true);
      expect(emittedFiles.has('api-a/create-api-a-options.d.ts')).toBe(true);
      expect(emittedFiles.has('api-a/create-api-a-client.d.ts')).toBe(true);
      expect(emittedFiles.has('consumer.d.ts')).toBe(true);
    });

    it('supports spreading unbranded queryClient and unbranded basicQuery calls when queryClient is not in brand', async () => {
      const partialFiles = await generateVirtualClientFiles({
        subdir: 'partial-brand',
        createApiClientOptionsFn: [
          [
            'createBaseOptions',
            {
              filename: ['create-base-options'],
              brand: ['requestFn', 'baseUrl'],
            },
          ],
        ],
        createApiClientFn: [
          ['createPartialClient', { filename: ['create-partial-client'] }],
        ],
      });
      const otherApiFiles = await generateVirtualClientFiles({
        subdir: 'other-api',
        createApiClientOptionsFn: [
          [
            'createOtherBaseOptions',
            {
              filename: ['create-other-base-options'],
              brand: ['requestFn', 'baseUrl'],
            },
          ],
        ],
        createApiClientFn: [
          ['createOtherClient', { filename: ['create-other-client'] }],
        ],
      });

      const { diagnostics } = compileVirtualProject({
        'openapi.ts': testOpenApiTypesFile,
        ...partialFiles,
        ...otherApiFiles,
        'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createBaseOptions,
          createPartialClient,
          type CreateBaseOptionsBrandedQueryClientOptions,
        } from './partial-brand/index.js';
        import { createOtherBaseOptions } from './other-api/index.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const baseBrandedOptions = createBaseOptions({
          requestFn,
          baseUrl: 'https://api.example.com',
        });

        const fullClient = createPartialClient({
          ...baseBrandedOptions,
          queryClient,
        });
        fullClient.files.getFiles.useQuery();
        void fullClient.files.getFiles.fetchQuery();
        void fullClient.files.getFiles.invalidateQueries();
        fullClient.files.getFiles.getQueryKey();

        // Unbranded { queryClient } works directly when queryClient is not branded.
        const basicQueryClient = createPartialClient({ queryClient });
        void basicQueryClient.files.getFiles.invalidateQueries();

        // No-args utility client stays unchanged.
        const utilityClient = createPartialClient();
        utilityClient.files.getFiles.getQueryKey();

        // @ts-expect-error unbranded { requestFn, baseUrl } is rejected
        createPartialClient({ requestFn, baseUrl: 'https://api.example.com' });
        // @ts-expect-error unbranded full object literal is rejected
        createPartialClient({ requestFn, baseUrl: 'https://api.example.com', queryClient });

        const otherBaseOptions = createOtherBaseOptions({
          requestFn,
          baseUrl: 'https://other.example.com',
        });
        // @ts-expect-error basic options from another branded API are rejected
        createPartialClient(otherBaseOptions);
        // @ts-expect-error spreading another API's basic options cannot satisfy full branded options
        const badSpread: CreateBaseOptionsBrandedQueryClientOptions = { ...otherBaseOptions, queryClient };
        void badSpread;
        // @ts-expect-error spreading another API's basic options never resolves to full query/request client
        createPartialClient({ ...otherBaseOptions, queryClient }).files.getFiles.fetchQuery();

        declare const unbrandedFullVar: CreateAPIQueryClientOptions;
        // @ts-expect-error non-literal CreateAPIQueryClientOptions variable cannot bypass branding via BasicQueryClientOptions overload
        createPartialClient(unbrandedFullVar);

        const spreadOtherApiVar = { ...otherBaseOptions, queryClient };
        // @ts-expect-error non-literal variable spreading another API's basic options cannot bypass branding
        createPartialClient(spreadOtherApiVar);
      `,
      });

      expect(diagnostics).toEqual([]);
    });

    it('keeps BasicClientOptions unbranded when only queryClient is in brand', async () => {
      const queryOnlyFiles = await generateVirtualClientFiles({
        subdir: 'query-only',
        createApiClientOptionsFn: [
          [
            'createQueryClientOptions',
            {
              filename: ['create-query-client-options'],
              brand: ['queryClient'],
            },
          ],
        ],
        createApiClientFn: [
          ['createQueryOnlyClient', { filename: ['create-query-only-client'] }],
        ],
      });

      const { diagnostics } = compileVirtualProject({
        'openapi.ts': testOpenApiTypesFile,
        ...queryOnlyFiles,
        'consumer.ts': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createQueryClientOptions,
          createQueryOnlyClient,
        } from './query-only/index.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const brandedQueryOnly = createQueryClientOptions({ queryClient });

        // BasicClientOptions remains unbranded when only queryClient is branded.
        const basicClient = createQueryOnlyClient({
          requestFn,
          baseUrl: 'https://api.example.com',
        });
        basicClient.files.getFiles.useQuery();

        const basicQueryClient = createQueryOnlyClient(brandedQueryOnly);
        void basicQueryClient.files.getFiles.invalidateQueries();

        const fullClient = createQueryOnlyClient({
          requestFn,
          baseUrl: 'https://api.example.com',
          ...brandedQueryOnly,
        });
        void fullClient.files.getFiles.fetchQuery();

        const utilityClient = createQueryOnlyClient();
        utilityClient.files.getFiles.getQueryKey();

        // @ts-expect-error unbranded { queryClient } is rejected when queryClient is branded
        createQueryOnlyClient({ queryClient });
        // @ts-expect-error unbranded full object literal is rejected when queryClient is branded
        createQueryOnlyClient({ requestFn, baseUrl: 'https://api.example.com', queryClient });

        const unbrandedFullWithRogueQueryClient = {
          requestFn,
          baseUrl: 'https://api.example.com',
          queryClient,
        };
        // @ts-expect-error non-literal variable with unbranded queryClient cannot bypass branding via BasicClientOptions overload
        createQueryOnlyClient(unbrandedFullWithRogueQueryClient);
      `,
      });

      expect(diagnostics).toEqual([]);
    });

    it('types React Context with branded QueryClientOptions and compiles all services/callbacks/context combinations', async () => {
      const combinations: Array<{
        subdir: string;
        services: 'all' | 'none';
        callbacks: string[];
        useContext: boolean;
      }> = [];

      const serviceModes: Array<'all' | 'none'> = ['all', 'none'];
      const callbackModes: Array<{ key: string; values: string[] }> = [
        { key: 'all', values: ['all'] },
        { key: 'none', values: ['none'] },
        { key: 'spec', values: ['useQuery', 'useMutation'] },
      ];
      const contextModes = [false, true];

      for (const services of serviceModes) {
        for (const callbackMode of callbackModes) {
          for (const useContext of contextModes) {
            combinations.push({
              subdir: `matrix-${services}-${callbackMode.key}-${useContext ? 'ctx' : 'noctx'}`,
              services,
              callbacks: callbackMode.values,
              useContext,
            });
          }
        }
      }

      const generatedMatrixFiles: Record<string, string> = {};
      for (const combo of combinations) {
        const files = await generateVirtualClientFiles({
          subdir: combo.subdir,
          createApiClientOptionsFn: [['createMatrixOptions', {}]],
          createApiClientFn: [
            [
              'createMatrixClient',
              {
                services: [combo.services],
                callbacks: combo.callbacks,
                ...(combo.useContext ? { context: ['MatrixContext'] } : {}),
              },
            ],
          ],
        });
        Object.assign(generatedMatrixFiles, files);
      }

      const otherContextFiles = await generateVirtualClientFiles({
        subdir: 'other-ctx',
        createApiClientOptionsFn: [['createOtherContextOptions', {}]],
        createApiClientFn: [
          [
            'createOtherContextClient',
            {
              context: ['OtherContext'],
            },
          ],
        ],
      });

      const matrixConsumerImports = combinations
        .map(
          (combo, index) => `
        import {
          createMatrixClient as createMatrixClient_${index},
          createMatrixOptions as createMatrixOptions_${index},
          services as matrixServices_${index},
          ${combo.useContext ? `MatrixContext as MatrixContext_${index},` : ''}
        } from './${combo.subdir}/index.js';
      `
        )
        .join('\n');

      const matrixConsumerChecks = combinations
        .map((combo, index) => {
          const prefix = `m_${index}`;
          const servicesArg =
            combo.services === 'none' ? `matrixServices_${index}, ` : '';
          const isNoneCallbacks = combo.callbacks[0] === 'none';
          const isAllCallbacks = combo.callbacks[0] === 'all';
          const callbacksTail = isNoneCallbacks ? ', {}' : '';
          const utilityCall = isNoneCallbacks
            ? `createMatrixClient_${index}(${servicesArg}{})`
            : `createMatrixClient_${index}(${combo.services === 'none' ? `matrixServices_${index}` : ''})`;

          return `
          const ${prefix}_full = createMatrixOptions_${index}({
            requestFn,
            baseUrl: 'https://matrix.example.com',
            queryClient,
          });
          const ${prefix}_basic = createMatrixOptions_${index}({
            requestFn,
            baseUrl: 'https://matrix.example.com',
          });
          const ${prefix}_basicQuery = createMatrixOptions_${index}({ queryClient });

          const ${prefix}_c1 = createMatrixClient_${index}(${servicesArg}${prefix}_full${callbacksTail});
          const ${prefix}_c2 = createMatrixClient_${index}(${servicesArg}${prefix}_basic${callbacksTail});
          const ${prefix}_c3 = createMatrixClient_${index}(${servicesArg}${prefix}_basicQuery${callbacksTail});
          const ${prefix}_c4 = ${utilityCall};
          ${
            !isAllCallbacks && combo.useContext
              ? `const ${prefix}_c5 = createMatrixClient_${index}(${servicesArg}${prefix}_full, allCallbacks);`
              : ''
          }
          ${
            combo.useContext
              ? `const ${prefix}_ctxEl = <MatrixContext_${index}.Provider value={${prefix}_full} />;`
              : ''
          }
          // @ts-expect-error unbranded options rejected in ${combo.subdir}
          createMatrixClient_${index}(${servicesArg}unbrandedFull${callbacksTail});

          void [${prefix}_c1, ${prefix}_c2, ${prefix}_c3, ${prefix}_c4];
        `;
        })
        .join('\n');

      const { diagnostics, emittedFiles } = compileVirtualProject({
        'openapi.ts': testOpenApiTypesFile,
        ...generatedMatrixFiles,
        ...otherContextFiles,
        'consumer.tsx': `
        import { useContext } from 'react';
        import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createMatrixClient as createAllCtxClient,
          createMatrixOptions as createAllCtxOptions,
          MatrixContext as AllCtxMatrixContext,
        } from './matrix-all-all-ctx/index.js';
        import {
          createMatrixClient as createCtxClient,
          createMatrixOptions as createCtxOptions,
          MatrixContext,
          type CreateMatrixOptionsBrandedQueryClientOptions,
        } from './matrix-all-spec-ctx/index.js';
        import {
          createOtherContextOptions,
          OtherContext,
        } from './other-ctx/index.js';
        ${matrixConsumerImports}

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];
        const unbrandedFull: CreateAPIQueryClientOptions = {
          requestFn,
          baseUrl: 'https://unbranded.example.com',
          queryClient,
        };

        const ctxOptions = createCtxOptions({
          requestFn,
          baseUrl: 'https://ctx.example.com',
          queryClient,
        });
        const allCtxOptions = createAllCtxOptions({
          requestFn,
          baseUrl: 'https://all-ctx.example.com',
          queryClient,
        });
        const otherCtxOptions = createOtherContextOptions({
          requestFn,
          baseUrl: 'https://other.example.com',
          queryClient,
        });

        export function BrandedProviderDemo() {
          const currentContextValue:
            | CreateMatrixOptionsBrandedQueryClientOptions
            | undefined = useContext(MatrixContext);
          void currentContextValue;

          const hooksClient = createCtxClient();
          hooksClient.files.getFiles.useQuery();

          const methodsClient = createCtxClient(ctxOptions, allCallbacks);
          void methodsClient.files.getFiles.fetchQuery();

          const allHooksClient = createAllCtxClient();
          allHooksClient.files.getFiles.useQuery();
          const allMethodsClient = createAllCtxClient(allCtxOptions);
          void allMethodsClient.files.getFiles.fetchQuery();
          void allMethodsClient.files.getFiles();

          return (
            <MatrixContext.Provider value={ctxOptions}>
              <AllCtxMatrixContext.Provider value={allCtxOptions}>
                <OtherContext.Provider value={otherCtxOptions}>
                  {null}
                </OtherContext.Provider>
              </AllCtxMatrixContext.Provider>
            </MatrixContext.Provider>
          );
        }

        // @ts-expect-error unbranded options are rejected by branded React context Provider
        export const badUnbrandedProvider = <MatrixContext.Provider value={unbrandedFull} />;
        // @ts-expect-error cross-API branded options are rejected by MatrixContext.Provider
        export const badCrossApiProvider = <MatrixContext.Provider value={otherCtxOptions} />;

        ${matrixConsumerChecks}
      `,
      });

      expect(diagnostics).toEqual([]);
      expect(emittedFiles.has('consumer.d.ts')).toBe(true);
      expect(emittedFiles.has('matrix-all-spec-ctx/MatrixContext.d.ts')).toBe(
        true
      );
    });

    it('supports multi-client setup mixing optionsFn:none with branded options and --override-import-type', async () => {
      const multiFiles = await generateVirtualClientFiles({
        subdir: 'multi',
        createApiClientOptionsFn: [
          ['createPublicOptions', { filename: ['create-public-options'] }],
        ],
        createApiClientFn: [
          [
            'createPublicClient',
            {
              optionsFn: ['createPublicOptions'],
              context: ['PublicContext'],
            },
          ],
          [
            'createLegacyClient',
            {
              optionsFn: ['none'],
              context: ['LegacyContext'],
            },
          ],
        ],
        overrideImportType: {
          'create-public-options': {
            '@openapi-qraft/react': {
              CreateAPIQueryClientOptions: '../custom-options.js',
            },
          },
        },
      });

      const { diagnostics, emittedFiles } = compileVirtualProject({
        'openapi.ts': testOpenApiTypesFile,
        'custom-options.ts': `
        import type { CreateAPIQueryClientOptions as BaseOptions } from '@openapi-qraft/react';

        export interface CreateAPIQueryClientOptions extends BaseOptions {
          tenantId: string;
        }
      `,
        ...multiFiles,
        'consumer.tsx': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createLegacyClient,
          createPublicClient,
          createPublicOptions,
          LegacyContext,
          PublicContext,
        } from './multi/index.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const unbrandedOptions: CreateAPIQueryClientOptions = {
          requestFn,
          baseUrl: 'https://legacy.example.com',
          queryClient,
        };

        const publicOptions = createPublicOptions({
          requestFn,
          baseUrl: 'https://public.example.com',
          queryClient,
          tenantId: 'tenant-1',
        });

        export const publicClient = createPublicClient(publicOptions);
        export const legacyClient = createLegacyClient(unbrandedOptions);

        export const validPublicProvider = (
          <PublicContext.Provider value={publicOptions} />
        );
        export const validLegacyProvider = (
          <LegacyContext.Provider value={unbrandedOptions} />
        );

        // @ts-expect-error branded client rejects unbranded options
        createPublicClient(unbrandedOptions);
        // @ts-expect-error branded context rejects unbranded options
        export const invalidPublicProvider = <PublicContext.Provider value={unbrandedOptions} />;
      `,
      });

      expect(diagnostics).toEqual([]);
      expect(emittedFiles.has('multi/index.d.ts')).toBe(true);
      expect(emittedFiles.has('multi/PublicContext.d.ts')).toBe(true);
      expect(emittedFiles.has('multi/LegacyContext.d.ts')).toBe(true);
      expect(emittedFiles.has('consumer.d.ts')).toBe(true);
    });

    it('deduplicates shared context files with matching optionsFn and rejects direct generateCode mismatches', async () => {
      const sharedFiles = await generateVirtualClientFiles({
        subdir: 'shared-context',
        createApiClientOptionsFn: [['createSharedOptions', {}]],
        createApiClientFn: [
          [
            'createClientA',
            {
              context: ['SharedContext'],
            },
          ],
          [
            'createClientB',
            {
              context: ['SharedContext'],
              optionsFn: ['createSharedOptions'],
            },
          ],
        ],
      });

      expect(sharedFiles['shared-context/SharedContext.ts']).toContain(
        'CreateSharedOptionsBrandedQueryClientOptions'
      );

      const { diagnostics } = compileVirtualProject({
        'openapi.ts': testOpenApiTypesFile,
        ...sharedFiles,
        'consumer.tsx': `
        import {
          requestFn,
          type CreateAPIQueryClientOptions,
        } from '@openapi-qraft/react';
        import {
          createClientA,
          createClientB,
          createSharedOptions,
          SharedContext,
        } from './shared-context/index.js';

        declare const queryClient: CreateAPIQueryClientOptions['queryClient'];

        const opts = createSharedOptions({
          requestFn,
          baseUrl: 'https://shared.example.com',
          queryClient,
        });

        export const a = createClientA(opts);
        export const b = createClientB(opts);
        export const provider = <SharedContext.Provider value={opts} />;
      `,
      });

      expect(diagnostics).toEqual([]);

      const services = getServices(testSchema);
      await expect(
        generateCode({
          spinner: ora({ isSilent: true }),
          services,
          serviceOptions: {
            openapiTypesImportPath: '../../openapi.js',
            queryableWriteOperations: false,
            imperativeQuery: true,
            deprecatedMethods: new Set(),
            operationParametersTypeWrapper: undefined,
            exportServiceObject: true,
          },
          overrideImportType: undefined,
          output: {
            dir: pathToFileURL(`${path.resolve(virtualWorkspaceRoot, 'bad')}/`),
            clean: false,
            fileHeader: undefined,
            servicesDirName: 'services',
            explicitImportExtensions: '.js',
            exportSchemaTypes: false,
            operationPredefinedParameters: undefined,
            createApiClientFn: [
              [
                'createClientA',
                {
                  services: ['all'],
                  callbacks: ['all'],
                  filename: ['createClientA'],
                  optionsFn: 'missingOptionsFn',
                },
              ],
            ],
            createApiClientOptionsFn: [],
          },
        })
      ).rejects.toThrow(/Unknown optionsFn 'missingOptionsFn'/);
    });
  }
);
