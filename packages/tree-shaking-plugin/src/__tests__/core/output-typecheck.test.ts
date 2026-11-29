import type { TransformOptions } from './harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { transformQraftTreeShaking } from './harness.js';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.resolve(CURRENT_DIR, '../../..');
const REPO_ROOT = path.resolve(PACKAGE_ROOT, '../..');
const VIRTUAL_ROOT = path.join(PACKAGE_ROOT, '__virtual_typecheck__');

const TYPED_PETS_SERVICE_TS = `
import type {
  QraftServiceOperationsToken,
  ServiceOperationQuery,
} from '@openapi-qraft/tanstack-query-react-types';

type GetPetsSchema = { method: 'get'; url: '/pets' };
type GetPetsParameters = { query?: { limit?: number } };
type GetPetsData = Array<{ id: number; name: string }>;
type GetPetsError = { message: string };

export const getPets = {
  schema: { method: 'get', url: '/pets' },
} as {
  schema: GetPetsSchema;
  [QraftServiceOperationsToken]: ServiceOperationQuery<
    GetPetsSchema,
    GetPetsData,
    GetPetsParameters,
    GetPetsError
  >;
};

export const petsService = {
  getPets,
} as const;
`;

const TYPED_SERVICES_INDEX_TS = `
import { petsService } from './PetsService';

export const services = {
  pets: petsService,
} as const;
`;

const TYPED_CONTEXT_TS = `
import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import { createContext } from 'react';

export const APIClientContext = createContext<
  CreateAPIQueryClientOptions | undefined
>(undefined);
`;

const TYPED_API_INDEX_TS = `
import type {
  APIBasicClientServices,
  APIBasicQueryClientServices,
  APIDefaultQueryClientServices,
  APIUtilityClientServices,
  CreateAPIBasicClientOptions,
  CreateAPIBasicQueryClientOptions,
  CreateAPIClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import { qraftAPIClient } from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import { services } from './services/index';

export function createAPIClient(
  options: CreateAPIQueryClientOptions
): APIDefaultQueryClientServices<Services>;
export function createAPIClient(
  options: CreateAPIBasicQueryClientOptions
): APIBasicQueryClientServices<Services, AllCallbacks>;
export function createAPIClient(
  options: CreateAPIBasicClientOptions
): APIBasicClientServices<Services, AllCallbacks>;
export function createAPIClient(): APIUtilityClientServices<
  Services,
  AllCallbacks
>;
export function createAPIClient(
  options?: CreateAPIClientOptions
):
  | APIDefaultQueryClientServices<Services>
  | APIBasicQueryClientServices<Services, AllCallbacks>
  | APIBasicClientServices<Services, AllCallbacks>
  | APIUtilityClientServices<Services, AllCallbacks> {
  if (options) {
    if ('requestFn' in options)
      return qraftAPIClient(services, allCallbacks, options);
    if ('queryClient' in options)
      return qraftAPIClient(services, allCallbacks, options);
  }
  return qraftAPIClient(services, allCallbacks);
}

type AllCallbacks = typeof allCallbacks;
type Services = typeof services;
`;

const TYPED_CONTEXT_API_INDEX_TS = `
import type {
  APIBasicClientMethodsServices,
  APIBasicQueryClientMethodsServices,
  APIQueryClientHooksServices,
  APIQueryClientMethodsServices,
  CreateAPIBasicClientOptions,
  CreateAPIBasicQueryClientOptions,
  CreateAPIClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import { qraftReactAPIClient } from '@openapi-qraft/react';
import * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import { APIClientContext } from './APIClientContext';
import { services } from './services/index';

export { APIClientContext };

export function createAPIClient(
  options: CreateAPIQueryClientOptions
): APIQueryClientMethodsServices<Services, AllCallbacks>;
export function createAPIClient(
  options: CreateAPIBasicQueryClientOptions
): APIBasicQueryClientMethodsServices<Services, AllCallbacks>;
export function createAPIClient(
  options: CreateAPIBasicClientOptions
): APIBasicClientMethodsServices<Services, AllCallbacks>;
export function createAPIClient(): APIQueryClientHooksServices<
  Services,
  AllCallbacks
>;
export function createAPIClient(
  options?: CreateAPIClientOptions
):
  | APIQueryClientMethodsServices<Services, AllCallbacks>
  | APIQueryClientHooksServices<Services, AllCallbacks>
  | APIBasicQueryClientMethodsServices<Services, AllCallbacks>
  | APIBasicClientMethodsServices<Services, AllCallbacks> {
  if (options) {
    if ('requestFn' in options)
      return qraftReactAPIClient(services, allCallbacks, options);
    if ('queryClient' in options)
      return qraftReactAPIClient(services, allCallbacks, options);
  }
  return qraftReactAPIClient(services, allCallbacks, APIClientContext);
}

type AllCallbacks = typeof allCallbacks;
type Services = typeof services;
`;

const TYPED_PARTIAL_API_INDEX_TS = `
import type {
  APIBasicClientServices,
  APIBasicQueryClientServices,
  APIQueryClientServices,
  APIUtilityClientServices,
  CreateAPIBasicClientOptions,
  CreateAPIBasicQueryClientOptions,
  CreateAPIClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import type * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import { qraftAPIClient } from '@openapi-qraft/react';
import {
  getQueryKey,
  invalidateQueries,
  useQuery,
} from '@openapi-qraft/react/callbacks/index';
import { services } from './services/index';

const defaultCallbacks = {
  useQuery,
  getQueryKey,
  invalidateQueries,
} as const;

export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  options: CreateAPIQueryClientOptions,
  callbacks?: Callbacks
): APIQueryClientServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  options: CreateAPIBasicQueryClientOptions,
  callbacks?: Callbacks
): APIBasicQueryClientServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  options: CreateAPIBasicClientOptions,
  callbacks?: Callbacks
): APIBasicClientServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(callbacks?: Callbacks): APIUtilityClientServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  callbacksOrOptions?: CreateAPIClientOptions | Callbacks,
  callbacks: Callbacks = defaultCallbacks as Callbacks
):
  | APIQueryClientServices<Services, Callbacks>
  | APIBasicQueryClientServices<Services, Callbacks>
  | APIBasicClientServices<Services, Callbacks>
  | APIUtilityClientServices<Services, Callbacks> {
  if (
    typeof callbacksOrOptions === 'object' &&
    callbacksOrOptions !== null &&
    ('requestFn' in callbacksOrOptions || 'queryClient' in callbacksOrOptions)
  ) {
    return qraftAPIClient(
      services,
      callbacks,
      callbacksOrOptions as never
    ) as never;
  }
  return qraftAPIClient(
    services,
    (callbacksOrOptions ?? callbacks) as never
  ) as never;
}

type DefaultCallbacks = typeof defaultCallbacks;
type AllCallbacks = typeof allCallbacks;
type Services = typeof services;
`;

const TYPED_PARTIAL_CONTEXT_API_INDEX_TS = `
import type {
  APIBasicClientMethodsServices,
  APIBasicQueryClientMethodsServices,
  APIQueryClientHooksServices,
  APIQueryClientMethodsServices,
  CreateAPIBasicClientOptions,
  CreateAPIBasicQueryClientOptions,
  CreateAPIClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import type * as allCallbacks from '@openapi-qraft/react/callbacks/index';
import { qraftReactAPIClient } from '@openapi-qraft/react';
import {
  getQueryKey,
  invalidateQueries,
  useQuery,
} from '@openapi-qraft/react/callbacks/index';
import { APIClientContext } from './APIClientContext';
import { services } from './services/index';

export { APIClientContext };

const defaultCallbacks = {
  useQuery,
  getQueryKey,
  invalidateQueries,
} as const;

export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  options: CreateAPIQueryClientOptions,
  callbacks?: Callbacks
): APIQueryClientMethodsServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  options: CreateAPIBasicQueryClientOptions,
  callbacks?: Callbacks
): APIBasicQueryClientMethodsServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  options: CreateAPIBasicClientOptions,
  callbacks?: Callbacks
): APIBasicClientMethodsServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(callbacks?: Callbacks): APIQueryClientHooksServices<Services, Callbacks>;
export function createAPIClient<
  Callbacks extends Partial<AllCallbacks> = DefaultCallbacks,
>(
  callbacksOrOptions?: CreateAPIClientOptions | Callbacks,
  callbacks: Callbacks = defaultCallbacks as Callbacks
):
  | APIQueryClientMethodsServices<Services, Callbacks>
  | APIQueryClientHooksServices<Services, Callbacks>
  | APIBasicQueryClientMethodsServices<Services, Callbacks>
  | APIBasicClientMethodsServices<Services, Callbacks> {
  if (
    typeof callbacksOrOptions === 'object' &&
    callbacksOrOptions !== null &&
    ('requestFn' in callbacksOrOptions || 'queryClient' in callbacksOrOptions)
  ) {
    return qraftReactAPIClient(
      services,
      callbacks,
      callbacksOrOptions as never
    ) as never;
  }
  return qraftReactAPIClient(
    services,
    (callbacksOrOptions ?? callbacks) as never,
    APIClientContext
  ) as never;
}

type DefaultCallbacks = typeof defaultCallbacks;
type AllCallbacks = typeof allCallbacks;
type Services = typeof services;
`;

const TYPED_PRECREATED_OPTIONS_TS = `
import type { CreateAPIQueryClientOptions } from '@openapi-qraft/react';
import { requestFn } from '@openapi-qraft/react';
import { QueryClient } from '@tanstack/react-query';

export function createAPIClientOptions(): CreateAPIQueryClientOptions {
  return {
    baseUrl: 'https://api.example.com',
    queryClient: new QueryClient(),
    requestFn,
  };
}
`;

const TYPED_PRECREATED_CLIENT_TS = `
import { createAPIClient } from './api';
import { createAPIClientOptions } from './client-options';

export const APIClient = createAPIClient(createAPIClientOptions());
`;

function createCompilerOptions(): ts.CompilerOptions {
  const reactDistTypes = path.join(
    REPO_ROOT,
    'packages/react-client/dist/types/index.d.ts'
  );
  const queryTypesDistTypes = path.join(
    REPO_ROOT,
    'packages/tanstack-query-react-types/dist/types/index.d.ts'
  );
  const hasReactDistTypes = ts.sys.fileExists(reactDistTypes);
  const hasQueryTypesDistTypes = ts.sys.fileExists(queryTypesDistTypes);

  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'],
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    noEmit: true,
    types: [],
  };

  // Fall back to workspace sources only if declaration artifacts were not built yet.
  if (!hasReactDistTypes || !hasQueryTypesDistTypes) {
    const paths: Record<string, string[]> = {};
    if (!hasReactDistTypes) {
      paths['@openapi-qraft/react'] = ['packages/react-client/src/index.ts'];
      paths['@openapi-qraft/react/callbacks/*'] = [
        'packages/react-client/src/callbacks/*',
      ];
    }
    if (!hasQueryTypesDistTypes) {
      paths['@openapi-qraft/tanstack-query-react-types'] = [
        'packages/tanstack-query-react-types/src/index.ts',
      ];
    }
    options.baseUrl = REPO_ROOT;
    options.paths = paths;
  }

  return options;
}

function isInsideVirtualRoot(filePath: string) {
  return (
    filePath === VIRTUAL_ROOT ||
    filePath.startsWith(`${VIRTUAL_ROOT}${path.sep}`)
  );
}

function createVirtualTypechecker() {
  const compilerOptions = createCompilerOptions();
  const baseHost = ts.createCompilerHost(compilerOptions, true);
  const diskSourceFileCache = new Map<string, ts.SourceFile | undefined>();
  let virtualFiles = new Map<string, string>();
  let virtualDirs = new Set<string>();

  const host: ts.CompilerHost = {
    ...baseHost,
    getCurrentDirectory: () => PACKAGE_ROOT,
    fileExists: (fileName) => {
      const normalized = path.resolve(fileName);
      if (virtualFiles.has(normalized)) return true;
      if (isInsideVirtualRoot(normalized)) return false;
      return baseHost.fileExists(fileName);
    },
    readFile: (fileName) => {
      const normalized = path.resolve(fileName);
      if (virtualFiles.has(normalized)) return virtualFiles.get(normalized);
      if (isInsideVirtualRoot(normalized)) return undefined;
      return baseHost.readFile(fileName);
    },
    directoryExists: (directoryName) => {
      const normalized = path.resolve(directoryName);
      if (virtualDirs.has(normalized)) return true;
      if (isInsideVirtualRoot(normalized)) return false;
      return baseHost.directoryExists?.(directoryName) ?? false;
    },
    getDirectories: (directoryName) => {
      const normalized = path.resolve(directoryName);
      if (isInsideVirtualRoot(normalized)) {
        const subdirs = new Set<string>();
        for (const dir of virtualDirs) {
          if (dir !== normalized && path.dirname(dir) === normalized) {
            subdirs.add(path.basename(dir));
          }
        }
        return [...subdirs];
      }
      return baseHost.getDirectories?.(directoryName) ?? [];
    },
    realpath: (fileName) => {
      const normalized = path.resolve(fileName);
      if (virtualFiles.has(normalized) || virtualDirs.has(normalized)) {
        return normalized;
      }
      return baseHost.realpath ? baseHost.realpath(fileName) : fileName;
    },
    getSourceFile: (
      fileName,
      languageVersionOrOptions,
      onError,
      shouldCreateNewSourceFile
    ) => {
      const normalized = path.resolve(fileName);
      const virtualContent = virtualFiles.get(normalized);
      if (virtualContent !== undefined) {
        return ts.createSourceFile(
          fileName,
          virtualContent,
          languageVersionOrOptions
        );
      }
      if (isInsideVirtualRoot(normalized)) {
        return undefined;
      }
      if (!shouldCreateNewSourceFile && diskSourceFileCache.has(normalized)) {
        return diskSourceFileCache.get(normalized);
      }
      const sourceFile = baseHost.getSourceFile(
        fileName,
        languageVersionOrOptions,
        onError,
        shouldCreateNewSourceFile
      );
      diskSourceFileCache.set(normalized, sourceFile);
      return sourceFile;
    },
    writeFile: () => {},
  };

  return function typecheck(files: Record<string, string>) {
    virtualFiles = new Map();
    virtualDirs = new Set([VIRTUAL_ROOT]);

    for (const [relativePath, content] of Object.entries(files)) {
      const absolutePath = path.resolve(VIRTUAL_ROOT, relativePath);
      virtualFiles.set(absolutePath, content);
      let currentDir = path.dirname(absolutePath);
      while (isInsideVirtualRoot(currentDir)) {
        virtualDirs.add(currentDir);
        if (currentDir === VIRTUAL_ROOT) break;
        currentDir = path.dirname(currentDir);
      }
    }

    const program = ts.createProgram(
      [...virtualFiles.keys()],
      compilerOptions,
      host
    );

    return ts.getPreEmitDiagnostics(program).map(formatDiagnostic);
  };
}

function formatDiagnostic(diagnostic: ts.Diagnostic) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
  if (!diagnostic.file || diagnostic.start === undefined) {
    return `TS${diagnostic.code}: ${message}`;
  }

  const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(
    diagnostic.start
  );
  const fileLabel = path.relative(VIRTUAL_ROOT, diagnostic.file.fileName);
  return `${fileLabel}(${line + 1},${character + 1}): error TS${diagnostic.code}: ${message}`;
}

function createVirtualModuleAccess(files: Map<string, string>) {
  return {
    resolve: async (specifier: string, importer: string) => {
      if (!specifier.startsWith('.') && !path.isAbsolute(specifier)) {
        return null;
      }

      const base = path.resolve(path.dirname(importer), specifier);
      const candidateBases = new Set([base]);
      const extension = path.extname(specifier);
      if (
        extension === '.js' ||
        extension === '.jsx' ||
        extension === '.mjs' ||
        extension === '.cjs'
      ) {
        candidateBases.add(base.slice(0, -extension.length));
      }

      for (const candidateBase of candidateBases) {
        const candidates = [
          candidateBase,
          `${candidateBase}.ts`,
          `${candidateBase}.tsx`,
          path.join(candidateBase, 'index.ts'),
          path.join(candidateBase, 'index.tsx'),
        ];
        for (const candidate of candidates) {
          if (files.has(candidate)) return candidate;
        }
      }

      return null;
    },
    load: async (id: string) => files.get(path.resolve(id)) ?? null,
  };
}

const typecheckVirtualProject = createVirtualTypechecker();

async function transformAndTypecheck({
  caseName,
  files,
  entryPath,
  entryCode,
  options,
}: {
  caseName: string;
  files: Record<string, string>;
  entryPath: string;
  entryCode: string;
  options: TransformOptions;
}) {
  const projectFiles: Record<string, string> = {
    ...files,
    [entryPath]: entryCode,
  };
  const absoluteFileMap = new Map(
    Object.entries(projectFiles).map(([relativePath, content]) => [
      path.resolve(VIRTUAL_ROOT, caseName, relativePath),
      content,
    ])
  );
  const entryAbsolutePath = path.resolve(VIRTUAL_ROOT, caseName, entryPath);

  const result = await transformQraftTreeShaking(entryCode, entryAbsolutePath, {
    ...options,
    moduleAccess: createVirtualModuleAccess(absoluteFileMap),
  });

  expect(result?.code).toBeDefined();
  const transformedCode = result!.code;

  const transformedFiles: Record<string, string> = {};
  for (const [relativePath, content] of Object.entries(projectFiles)) {
    transformedFiles[`${caseName}/${relativePath}`] =
      relativePath === entryPath ? transformedCode : content;
  }

  const diagnostics = typecheckVirtualProject(transformedFiles);
  expect(diagnostics).toEqual([]);

  return transformedCode;
}

describe('transformQraftTreeShaking output smoke typecheck', () => {
  it('typechecks context client output with useQuery and key-only callbacks', async () => {
    const code = await transformAndTypecheck({
      caseName: 'context-client',
      files: {
        'src/api/APIClientContext.ts': TYPED_CONTEXT_TS,
        'src/api/index.ts': TYPED_CONTEXT_API_INDEX_TS,
        'src/api/services/index.ts': TYPED_SERVICES_INDEX_TS,
        'src/api/services/PetsService.ts': TYPED_PETS_SERVICE_TS,
      },
      entryPath: 'src/App.tsx',
      entryCode: `
import { createAPIClient } from './api';

const api = createAPIClient();

export function getPetsKey() {
  return api.pets.getPets.getQueryKey();
}

export function PetsList() {
  const queryKey = api.pets.getPets.getQueryKey({ query: { limit: 10 } });
  const { data } = api.pets.getPets.useQuery({ query: { limit: 10 } });
  return { queryKey, data };
}
`,
      options: {
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      },
    });

    expect(code).toContain('qraftReactAPIClient(getPets');
    expect(code).toContain('qraftAPIClient(getPets');
    expect(code).toContain('APIClientContext');
    expect(code).not.toContain('createAPIClient(');
  });

  it('typechecks explicit-options client output with requestFn and queryClient', async () => {
    const code = await transformAndTypecheck({
      caseName: 'explicit-options-client',
      files: {
        'src/api/index.ts': TYPED_API_INDEX_TS,
        'src/api/services/index.ts': TYPED_SERVICES_INDEX_TS,
        'src/api/services/PetsService.ts': TYPED_PETS_SERVICE_TS,
      },
      entryPath: 'src/App.tsx',
      entryCode: `
import type { QueryClient } from '@tanstack/react-query';
import { requestFn } from '@openapi-qraft/react';
import { createAPIClient } from './api';

export function usePets(baseUrl: string) {
  const basicClient = createAPIClient({ requestFn, baseUrl });
  return basicClient.pets.getPets.useQuery({ query: { limit: 5 } });
}

export function invalidatePets(queryClient: QueryClient) {
  const queryClientApi = createAPIClient({ queryClient });
  return queryClientApi.pets.getPets.invalidateQueries();
}
`,
      options: {
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
            },
          },
        ],
      },
    });

    expect(code).toContain('qraftAPIClient(getPets');
    expect(code).toContain('useQuery');
    expect(code).toContain('invalidateQueries');
    expect(code).not.toContain('createAPIClient(');
  });

  it('typechecks precreated client output with optionsFactory', async () => {
    const code = await transformAndTypecheck({
      caseName: 'precreated-client',
      files: {
        'src/api/index.ts': TYPED_API_INDEX_TS,
        'src/api/services/index.ts': TYPED_SERVICES_INDEX_TS,
        'src/api/services/PetsService.ts': TYPED_PETS_SERVICE_TS,
        'src/client-options.ts': TYPED_PRECREATED_OPTIONS_TS,
        'src/client.ts': TYPED_PRECREATED_CLIENT_TS,
      },
      entryPath: 'src/App.tsx',
      entryCode: `
import { APIClient } from './client';

export function usePets() {
  return APIClient.pets.getPets.useQuery({ query: { limit: 3 } });
}

export function invalidatePets() {
  return APIClient.pets.getPets.invalidateQueries();
}
`,
      options: {
        entrypoints: [
          {
            kind: 'precreatedClient',
            client: {
              exportName: 'APIClient',
              moduleSpecifier: './client',
            },
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
            },
            optionsFactory: {
              exportName: 'createAPIClientOptions',
              moduleSpecifier: './client-options',
            },
          },
        ],
      },
    });

    expect(code).toContain('qraftAPIClient(getPets');
    expect(code).toContain('createAPIClientOptions()');
    expect(code).not.toContain('./client"');
    expect(code).not.toContain("./client'");
  });

  it('typechecks partial wrapper output without context across union and fallback calls', async () => {
    const code = await transformAndTypecheck({
      caseName: 'partial-no-context',
      files: {
        'src/api/index.ts': TYPED_PARTIAL_API_INDEX_TS,
        'src/api/services/index.ts': TYPED_SERVICES_INDEX_TS,
        'src/api/services/PetsService.ts': TYPED_PETS_SERVICE_TS,
      },
      entryPath: 'src/App.tsx',
      entryCode: `
import type {
  CreateAPIBasicQueryClientOptions,
  CreateAPIClientOptions,
} from '@openapi-qraft/react';
import { createAPIClient } from './api';

export function getKeyFromUnion(options: CreateAPIClientOptions) {
  const api = createAPIClient(options);
  return api.pets.getPets.getQueryKey({ query: { limit: 2 } });
}

export function getKeyFromFallback() {
  const api = createAPIClient({});
  return api.pets.getPets.getQueryKey();
}

export function getKeyFromNoArg() {
  const api = createAPIClient();
  return api.pets.getPets.getQueryKey();
}

export function invalidateWithQueryClient(
  options: CreateAPIBasicQueryClientOptions
) {
  const api = createAPIClient(options);
  return api.pets.getPets.invalidateQueries();
}
`,
      options: {
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
              callbacks: 'partial',
            },
          },
        ],
      },
    });

    expect(code).toContain('options: CreateAPIClientOptions');
    expect(code).toContain(
      'APIUtilityClientServices<typeof getPets, CreateApiPetsGetPetsCallbacks>'
    );
    expect(code).not.toContain('createAPIClient(');
  });

  it('typechecks partial wrapper output with context across fallback, union, and options calls', async () => {
    const code = await transformAndTypecheck({
      caseName: 'partial-with-context',
      files: {
        'src/api/APIClientContext.ts': TYPED_CONTEXT_TS,
        'src/api/index.ts': TYPED_PARTIAL_CONTEXT_API_INDEX_TS,
        'src/api/services/index.ts': TYPED_SERVICES_INDEX_TS,
        'src/api/services/PetsService.ts': TYPED_PETS_SERVICE_TS,
      },
      entryPath: 'src/App.tsx',
      entryCode: `
import type {
  CreateAPIClientOptions,
  CreateAPIQueryClientOptions,
} from '@openapi-qraft/react';
import { createAPIClient } from './api';

export function usePetsFromFallback() {
  const api = createAPIClient({});
  return api.pets.getPets.useQuery({ query: { limit: 4 } });
}

export function usePetsFromNoArg() {
  const api = createAPIClient();
  return api.pets.getPets.useQuery();
}

export function getKeyFromUnion(options: CreateAPIClientOptions) {
  const api = createAPIClient(options);
  return api.pets.getPets.getQueryKey();
}

export function invalidateWithFullOptions(
  options: CreateAPIQueryClientOptions
) {
  const api = createAPIClient(options);
  return api.pets.getPets.invalidateQueries();
}
`,
      options: {
        entrypoints: [
          {
            kind: 'clientFactory',
            factory: {
              exportName: 'createAPIClient',
              moduleSpecifier: './api',
              callbacks: 'partial',
            },
            reactContext: {
              exportName: 'APIClientContext',
            },
          },
        ],
      },
    });

    expect(code).toContain('qraftReactAPIClient(');
    expect(code).toContain('APIClientContext');
    expect(code).toContain('APIQueryClientHooksServices');
    expect(code).toContain('APIQueryClientMethodsServices');
    expect(code).not.toContain('createAPIClient(');
  });
});
