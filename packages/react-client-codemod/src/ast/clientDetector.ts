import type {
  ASTNode,
  ASTPath,
  CallExpression,
  Identifier,
  JSCodeshift,
  OptionalCallExpression,
  VariableDeclarator,
} from 'jscodeshift';
import type {
  ClientModuleExportSelector,
  ResolvedClientConfig,
  ResolvedClientModuleSelector,
  ResolvedClientQueryClientConfig,
  ResolvedCodemodConfig,
} from '../config/types.js';
import type { Codemod, ExpressionKind } from './codemod.js';
import path from 'node:path';
import { DEFAULT_CLIENT_QUERY_CLIENT_CONFIG } from '../config/types.js';
import {
  getImportedName,
  isInside,
  isShadowed,
  paramBindings,
  staticKeyName,
  unwrapExpression,
} from './codemod.js';
import { isUndefinedExpression } from './expressions.js';

/** Category of a Qraft proxy operation method. */
export type QraftMethodCategory =
  | 'hook'
  | 'fetch'
  | 'filter'
  | 'cache'
  | 'unmigrated'
  | 'modern';

/** All operation methods exposed by `@openapi-qraft/react` proxies. */
export type QraftOperationMethod =
  | 'useQuery'
  | 'useSuspenseQuery'
  | 'useInfiniteQuery'
  | 'useSuspenseInfiniteQuery'
  | 'useMutation'
  | 'useQueries'
  | 'useSuspenseQueries'
  | 'useIsFetching'
  | 'useIsMutating'
  | 'useMutationState'
  | 'query'
  | 'fetchQuery'
  | 'prefetchQuery'
  | 'ensureQueryData'
  | 'infiniteQuery'
  | 'fetchInfiniteQuery'
  | 'prefetchInfiniteQuery'
  | 'ensureInfiniteQueryData'
  | 'invalidateQueries'
  | 'cancelQueries'
  | 'removeQueries'
  | 'resetQueries'
  | 'refetchQueries'
  | 'isFetching'
  | 'isMutating'
  | 'getQueryData'
  | 'setQueryData'
  | 'getQueryState'
  | 'getInfiniteQueryData'
  | 'setInfiniteQueryData'
  | 'getInfiniteQueryState'
  | 'getQueriesData'
  | 'setQueriesData'
  | 'getMutationCache'
  | 'queryOptions'
  | 'infiniteQueryOptions'
  | 'mutationOptions'
  | 'queryFilter'
  | 'infiniteQueryFilter'
  | 'mutationFilter'
  | 'getQueryKey'
  | 'getInfiniteQueryKey'
  | 'getMutationKey';

const METHOD_CATEGORY_MAP = new Map<QraftOperationMethod, QraftMethodCategory>([
  // React hooks
  ['useQuery', 'hook'],
  ['useSuspenseQuery', 'hook'],
  ['useInfiniteQuery', 'hook'],
  ['useSuspenseInfiniteQuery', 'hook'],
  ['useMutation', 'hook'],
  ['useQueries', 'hook'],
  ['useSuspenseQueries', 'hook'],
  ['useIsFetching', 'hook'],
  ['useIsMutating', 'hook'],
  ['useMutationState', 'hook'],
  // Imperative fetch methods
  ['query', 'fetch'],
  ['fetchQuery', 'fetch'],
  ['prefetchQuery', 'fetch'],
  ['ensureQueryData', 'fetch'],
  ['infiniteQuery', 'fetch'],
  ['fetchInfiniteQuery', 'fetch'],
  ['prefetchInfiniteQuery', 'fetch'],
  ['ensureInfiniteQueryData', 'fetch'],
  // Filter methods
  ['invalidateQueries', 'filter'],
  ['cancelQueries', 'filter'],
  ['removeQueries', 'filter'],
  ['resetQueries', 'filter'],
  ['refetchQueries', 'filter'],
  ['isFetching', 'filter'],
  ['isMutating', 'filter'],
  // Cache methods
  ['getQueryData', 'cache'],
  ['setQueryData', 'cache'],
  ['getQueryState', 'cache'],
  ['getInfiniteQueryData', 'cache'],
  ['setInfiniteQueryData', 'cache'],
  ['getInfiniteQueryState', 'cache'],
  // Intentionally unmigrated methods
  ['getQueriesData', 'unmigrated'],
  ['setQueriesData', 'unmigrated'],
  ['getMutationCache', 'unmigrated'],
  // Modern options/filter/key methods
  ['queryOptions', 'modern'],
  ['infiniteQueryOptions', 'modern'],
  ['mutationOptions', 'modern'],
  ['queryFilter', 'modern'],
  ['infiniteQueryFilter', 'modern'],
  ['mutationFilter', 'modern'],
  ['getQueryKey', 'modern'],
  ['getInfiniteQueryKey', 'modern'],
  ['getMutationKey', 'modern'],
]);

const METHOD_LOOKUP = new Map<
  string,
  {
    readonly methodName: QraftOperationMethod;
    readonly category: QraftMethodCategory;
  }
>(
  Array.from(METHOD_CATEGORY_MAP, ([methodName, category]) => [
    methodName,
    { methodName, category },
  ])
);

/** Set of all legacy Qraft proxy operation methods targeted by the codemod. */
export const LEGACY_QRAFT_METHODS: ReadonlySet<string> = new Set(
  Array.from(METHOD_CATEGORY_MAP.entries())
    .filter(([, category]) => category !== 'modern')
    .map(([name]) => name)
);

/** Set of modern Qraft options/filter/key proxy methods. */
export const MODERN_QRAFT_METHODS: ReadonlySet<string> = new Set(
  Array.from(METHOD_CATEGORY_MAP.entries())
    .filter(([, category]) => category === 'modern')
    .map(([name]) => name)
);

/** Whether a detected client binding is a regular or Context-hooks client. */
export type ClientKind = 'regular' | 'context';

/** Provenance of a resolved client root binding. */
export type ClientRootSource =
  | 'preCreatedClient'
  | 'contextClient'
  | 'contextClientAmbient'
  | 'clientName'
  | 'factory'
  | 'inlineFactory'
  | 'alias';

/** Context metadata associated with a Context-hooks API client. */
export interface ResolvedClientContext {
  readonly factoryName?: string;
  readonly localFactoryName?: string;
  readonly contextName: string;
  readonly importFrom?: string;
  readonly comment?: string;
}

type ContextRole =
  | { readonly kind: 'regular'; readonly context?: undefined }
  | { readonly kind: 'context'; readonly context: ResolvedClientContext };

type DetectedClientCallRole =
  | { readonly clientKind: 'regular'; readonly context?: undefined }
  | {
      readonly clientKind: 'context';
      readonly context: ResolvedClientContext;
    };

type ResolvedContextClientConfig = Extract<
  ResolvedClientConfig,
  { readonly context: string }
>;

/** Built-in `@openapi-qraft/react` API client factory function name. */
export type BuiltinQraftFactoryName = 'qraftAPIClient' | 'qraftReactAPIClient';

/** Originating built-in `qraftAPIClient` / `qraftReactAPIClient` call site. */
export interface BuiltinFactoryOrigin {
  readonly factoryName: BuiltinQraftFactoryName;
  readonly callPath: ASTPath<CallExpression | OptionalCallExpression>;
  readonly callNode: CallExpression | OptionalCallExpression;
  readonly importSource?: string;
}

interface ClientBindingBase {
  readonly localName: string;
  readonly source: ClientRootSource;
  readonly scope: ASTPath;
  readonly declarator: VariableDeclarator | null;
  readonly declaratorPath?: ASTPath<VariableDeclarator>;
  readonly maxRemainingSegments: 0 | 1 | 2;
  readonly segmentsFromRoot: readonly string[];
  readonly importSource?: string;
  readonly builtinFactory?: BuiltinFactoryOrigin;
  readonly queryClient: ResolvedClientQueryClientConfig;
}

/** In-file binding pointing to a Qraft client, service subtree, or operation subtree. */
export type ClientBinding = ClientBindingBase & ContextRole;

type ClientBindingTemplate =
  | (Omit<ClientBindingBase, 'localName'> & {
      readonly kind: 'regular';
      readonly context?: undefined;
    })
  | (Omit<ClientBindingBase, 'localName'> & {
      readonly kind: 'context';
      readonly context: ResolvedClientContext;
    });

interface DetectedClientCallBase {
  readonly callPath: ASTPath<CallExpression | OptionalCallExpression>;
  readonly operationNode: ExpressionKind;
  readonly methodName: QraftOperationMethod;
  readonly category: QraftMethodCategory;
  readonly callDepth: 1 | 2 | 3;
  readonly callSegments: readonly string[];
  readonly fullSegments: readonly string[];
  readonly isOptional: boolean;
  readonly rootSource: ClientRootSource;
  readonly binding: ClientBinding | null;
  readonly importSource?: string;
  readonly builtinFactory?: BuiltinFactoryOrigin;
  readonly queryClient: ResolvedClientQueryClientConfig;
}

/** A Qraft proxy method call detected within a file. */
export type DetectedClientCall = DetectedClientCallBase &
  DetectedClientCallRole;

/** File-level Qraft client analysis result with helpers for transforms. */
export interface ClientAnalysis {
  readonly bindings: readonly ClientBinding[];
  readonly calls: readonly DetectedClientCall[];
  readonly builtinFactoryCalls: readonly BuiltinFactoryOrigin[];
  readonly matchCall: (
    path: ASTPath<CallExpression | OptionalCallExpression>,
    options?: { readonly includeModern?: boolean }
  ) => DetectedClientCall | null;
  readonly resolveBinding: (path: ASTPath<Identifier>) => ClientBinding | null;
}

interface FactoryDescriptor {
  readonly name: string;
  readonly localName?: string;
  readonly contextName?: string;
  readonly contextComment?: string;
  readonly importFrom?: string;
  readonly importSource?: string;
  readonly queryClient: ResolvedClientQueryClientConfig;
  readonly isBuiltin: false | BuiltinQraftFactoryName;
}

interface NamespaceImportInfo {
  readonly localName: string;
  readonly importSource: string;
}

type AnalyzedFactoryCall = {
  readonly queryClient: ResolvedClientQueryClientConfig;
  readonly importSource?: string;
  readonly builtinFactory?: BuiltinFactoryOrigin;
} & ContextRole;

interface CollectedBindingsState {
  readonly bindings: ClientBinding[];
  readonly builtinFactoryByNode: Map<
    CallExpression | OptionalCallExpression,
    BuiltinFactoryOrigin
  >;
  readonly factoryClients: readonly ResolvedClientConfig[];
  readonly currentFileDir: string;
  readonly importedFactories: ReadonlyMap<string, FactoryDescriptor>;
  readonly ambientFactories: ReadonlyMap<string, FactoryDescriptor>;
  readonly namespaceImports: ReadonlyMap<string, NamespaceImportInfo>;
  readonly unrelatedImportedLocals: ReadonlySet<string>;
  readonly knownContextNames: ReadonlySet<string>;
}

const KNOWN_MODULE_EXTENSIONS = /\.(?:[cm]?[jt]s|tsx|jsx)$/i;
const MAX_ALIAS_PASSES = 6;

/**
 * Maps a proxy method name to its Qraft category, or `null` if unknown.
 *
 * @returns The matching {@link QraftMethodCategory}, or `null`.
 */
export function getQraftMethodCategory(
  methodName: string
): QraftMethodCategory | null {
  return lookupQraftMethod(methodName)?.category ?? null;
}

function lookupQraftMethod(methodName: string): {
  readonly methodName: QraftOperationMethod;
  readonly category: QraftMethodCategory;
} | null {
  return METHOD_LOOKUP.get(methodName) ?? null;
}

/**
 * Normalizes a file or module path for extension-agnostic and `/index`-agnostic comparison.
 *
 * @returns Canonicalized path with forward slashes and without JS/TS extensions or trailing `/index`.
 */
export function canonicalModulePath(modulePath: string): string {
  const normalized = path.posix.normalize(modulePath.replace(/\\/g, '/'));
  const withoutExtension = normalized.replace(KNOWN_MODULE_EXTENSIONS, '');
  if (withoutExtension === 'index') {
    return '.';
  }
  return withoutExtension.endsWith('/index')
    ? withoutExtension.slice(0, -'/index'.length) || '/'
    : withoutExtension;
}

/**
 * Checks whether a module specifier is a relative or absolute filesystem path.
 *
 * @returns `true` if `specifier` is a relative path, POSIX/Windows rooted path, or drive-qualified path.
 */
export function isRelativeOrAbsolutePath(specifier: string): boolean {
  return (
    specifier === '.' ||
    specifier === '..' ||
    specifier.startsWith('./') ||
    specifier.startsWith('../') ||
    specifier.startsWith('/') ||
    specifier.startsWith('\\') ||
    /^[A-Za-z]:[\\/]/.test(specifier)
  );
}

/**
 * Checks whether an import specifier in `currentFilePath` resolves to `preCreated`.
 *
 * Relative/filesystem specifiers are resolved against `dirname(currentFilePath)`
 * and matched against `preCreated.filePath` across `.ts`/`.tsx`/`.js`/`.mjs` and `/index`.
 * Non-relative specifiers (path aliases / package names) are matched against `importSpecifiers`.
 *
 * @returns `true` if `importSource` targets `preCreated`.
 */
export function matchesPreCreatedModule(
  importSource: string,
  currentFilePath: string,
  preCreated: ResolvedClientModuleSelector
): boolean {
  if (preCreated.filePath && isRelativeOrAbsolutePath(importSource)) {
    const resolvedImport = path.resolve(
      path.dirname(currentFilePath),
      importSource
    );
    if (
      canonicalModulePath(resolvedImport) ===
      canonicalModulePath(preCreated.filePath)
    ) {
      return true;
    }
  }

  if (preCreated.importSpecifiers.length === 0) {
    return false;
  }

  const canonicalImport = canonicalModulePath(importSource);
  return preCreated.importSpecifiers.some((specifier) =>
    matchesModuleSpecifier(importSource, canonicalImport, specifier)
  );
}

/**
 * Analyzes a parsed file to locate all Qraft API client bindings (imports,
 * local factories, destructured subtrees, local aliases) and proxy method calls.
 *
 * @returns File-level {@link ClientAnalysis} containing bindings, sorted calls, and lookup helpers.
 */
export function analyzeClients(
  { j, root }: Codemod,
  filePath: string,
  config: ResolvedCodemodConfig
): ClientAnalysis {
  const currentFileAbsPath = filePath ? path.resolve(filePath) : config.cwd;
  const programPath = (root.find(j.Program).paths()[0] ??
    root.paths()[0]) as ASTPath;

  const state = collectInitialState(
    j,
    root,
    programPath,
    currentFileAbsPath,
    config
  );

  const resolveBinding = (
    identPath: ASTPath<Identifier>
  ): ClientBinding | null => findMatchingBinding(j, identPath, state.bindings);

  const matchFactoryCall = (
    callPath: ASTPath<CallExpression | OptionalCallExpression>
  ): AnalyzedFactoryCall | null =>
    analyzeFactoryCall(j, callPath, programPath, state);

  const seenCallNodes = new Set<ASTNode>();
  const callPaths = [
    ...root.find(j.CallExpression).paths(),
    ...root.find(j.OptionalCallExpression).paths(),
  ].filter((callPath) => {
    if (seenCallNodes.has(callPath.node)) return false;
    seenCallNodes.add(callPath.node);
    return true;
  });

  // Pre-scan all call sites so every built-in factory call in the file is registered
  // with its canonical ASTPath before collecting declarators, aliases, and client calls.
  for (const callPath of callPaths) {
    matchFactoryCall(callPath);
  }

  const builtinFactoryCalls = Array.from(
    state.builtinFactoryByNode.values()
  ).sort((a, b) => compareNodeStart(a.callNode, b.callNode));

  collectFactoryDeclarators(j, root, programPath, state, matchFactoryCall);
  resolveAliasFixedPoint(j, root, programPath, state, matchFactoryCall);

  const matchCall = (
    callPath: ASTPath<CallExpression | OptionalCallExpression>,
    options?: { readonly includeModern?: boolean }
  ): DetectedClientCall | null =>
    matchClientCall(j, callPath, resolveBinding, matchFactoryCall, options);

  const calls = callPaths
    .map((callPath) => matchCall(callPath))
    .filter((detected): detected is DetectedClientCall => detected !== null)
    .sort((a, b) => compareNodeStart(a.callPath.node, b.callPath.node));

  return {
    bindings: state.bindings,
    calls,
    builtinFactoryCalls,
    matchCall,
    resolveBinding,
  };
}

function collectInitialState(
  j: JSCodeshift,
  root: Codemod['root'],
  programPath: ASTPath,
  currentFileAbsPath: string,
  config: ResolvedCodemodConfig
): CollectedBindingsState {
  const factoryClients = config.clients.filter(
    (client) => client.factory !== undefined
  );
  const moduleClients = config.clients.filter(
    (client) => client.modules.length > 0
  );
  const contextNameClients = config.clients
    .filter((client) => client.context !== undefined)
    .filter((client) => client.names.length > 0);
  const plainNameClients = config.clients.filter(
    (client) => client.context === undefined && client.names.length > 0
  );

  const importedFactories = new Map<string, FactoryDescriptor>();
  const ambientFactories = new Map<string, FactoryDescriptor>();
  const namespaceImports = new Map<string, NamespaceImportInfo>();
  const unrelatedImportedLocals = new Set<string>();
  const knownContextNames = collectKnownContextNames(j, root, config);

  for (const client of factoryClients) {
    const factoryName = client.factory;
    if (!factoryName || ambientFactories.has(factoryName)) continue;

    ambientFactories.set(factoryName, {
      name: factoryName,
      localName: factoryName,
      ...(client.context !== undefined ? { contextName: client.context } : {}),
      ...(client.contextComment !== undefined
        ? { contextComment: client.contextComment }
        : {}),
      ...(client.importFrom !== undefined
        ? { importFrom: client.importFrom }
        : {}),
      queryClient: client.queryClient,
      isBuiltin: toBuiltinFactoryKind(factoryName),
    });
  }

  if (!ambientFactories.has('qraftAPIClient')) {
    ambientFactories.set('qraftAPIClient', {
      name: 'qraftAPIClient',
      localName: 'qraftAPIClient',
      queryClient: DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
      isBuiltin: 'qraftAPIClient',
    });
  }
  if (!ambientFactories.has('qraftReactAPIClient')) {
    ambientFactories.set('qraftReactAPIClient', {
      name: 'qraftReactAPIClient',
      localName: 'qraftReactAPIClient',
      queryClient: DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
      isBuiltin: 'qraftReactAPIClient',
    });
  }

  const bindings: ClientBinding[] = [];
  const boundAtProgram = new Map<string, ClientBinding>();

  const registerProgramBinding = (binding: ClientBinding) => {
    if (boundAtProgram.has(binding.localName)) {
      return;
    }
    boundAtProgram.set(binding.localName, binding);
    bindings.push(binding);
  };

  const currentFileDir = path.dirname(currentFileAbsPath);
  const nonTypeImports = root
    .find(j.ImportDeclaration)
    .paths()
    .filter((importPath) => importPath.node.importKind !== 'type');

  // Step 1: Discover imported factory functions & namespace imports
  for (const importPath of nonTypeImports) {
    const importSource = importPath.node.source.value;
    if (typeof importSource !== 'string') continue;

    for (const specifier of importPath.node.specifiers ?? []) {
      if (j.ImportNamespaceSpecifier.check(specifier)) {
        if (j.Identifier.check(specifier.local)) {
          namespaceImports.set(specifier.local.name, {
            localName: specifier.local.name,
            importSource,
          });
          unrelatedImportedLocals.add(specifier.local.name);
        }
        continue;
      }

      if (!j.ImportSpecifier.check(specifier) || hasTypeImportKind(specifier)) {
        continue;
      }

      const importedName = getImportedName(j, specifier);
      if (!importedName) continue;
      const localName = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : importedName;

      const descriptor = resolveFactoryDescriptor(
        factoryClients,
        importedName,
        localName,
        importSource,
        currentFileDir
      );
      if (descriptor) {
        importedFactories.set(localName, descriptor);
      }
    }
  }

  const excludedAutoNamedExports = new Set<string>([
    'queryClient',
    'qraftAPIClient',
    'qraftReactAPIClient',
    ...knownContextNames,
  ]);
  for (const client of config.clients) {
    excludedAutoNamedExports.add(client.queryClient.importName);
    if (client.factory) {
      excludedAutoNamedExports.add(client.factory);
    }
  }

  // Step 2 (Priority 1): Match clients[].modules
  for (const importPath of nonTypeImports) {
    const importSource = importPath.node.source.value;
    if (typeof importSource !== 'string') continue;

    for (const client of moduleClients) {
      for (const selector of client.modules) {
        if (
          !matchesPreCreatedModule(importSource, currentFileAbsPath, selector)
        ) {
          continue;
        }

        for (const specifier of importPath.node.specifiers ?? []) {
          if (j.ImportDefaultSpecifier.check(specifier)) {
            if (
              (selector.export === 'default' || selector.export === '*') &&
              j.Identifier.check(specifier.local)
            ) {
              registerProgramBinding(
                buildPreCreatedBinding(
                  specifier.local.name,
                  programPath,
                  importSource,
                  client
                )
              );
            }
            continue;
          }

          if (
            !j.ImportSpecifier.check(specifier) ||
            hasTypeImportKind(specifier)
          ) {
            continue;
          }

          const importedName = getImportedName(j, specifier);
          if (!importedName) continue;
          const localName = j.Identifier.check(specifier.local)
            ? specifier.local.name
            : importedName;

          if (
            matchesModuleExportSelector(
              importedName,
              selector.export,
              excludedAutoNamedExports
            )
          ) {
            registerProgramBinding(
              buildPreCreatedBinding(
                localName,
                programPath,
                importSource,
                client
              )
            );
          }
        }
      }
    }
  }

  // Step 3a (Priority 2): Match imported clients[].names on Context-configured entries
  const matchedContextClientNames = new Map<
    ResolvedContextClientConfig,
    Set<string>
  >();
  for (const client of contextNameClients) {
    const clientNames = new Set(client.names);
    for (const importPath of nonTypeImports) {
      const importSource = importPath.node.source.value;
      if (typeof importSource !== 'string') continue;

      for (const specifier of importPath.node.specifiers ?? []) {
        let matchedKey: string | undefined;
        let localName: string | undefined;

        if (
          j.ImportSpecifier.check(specifier) &&
          !hasTypeImportKind(specifier)
        ) {
          const importedName = getImportedName(j, specifier);
          if (importedName && clientNames.has(importedName)) {
            matchedKey = importedName;
            localName = j.Identifier.check(specifier.local)
              ? specifier.local.name
              : importedName;
          }
        } else if (
          j.ImportDefaultSpecifier.check(specifier) &&
          j.Identifier.check(specifier.local) &&
          clientNames.has(specifier.local.name)
        ) {
          matchedKey = specifier.local.name;
          localName = specifier.local.name;
        }

        if (!matchedKey || !localName) continue;

        registerProgramBinding({
          localName,
          source: 'contextClient',
          kind: 'context',
          scope: programPath,
          declarator: null,
          maxRemainingSegments: 2,
          segmentsFromRoot: [],
          importSource,
          queryClient: client.queryClient,
          context: buildClientContext(client, importSource),
        });

        let matchedForClient = matchedContextClientNames.get(client);
        if (!matchedForClient) {
          matchedForClient = new Set();
          matchedContextClientNames.set(client, matchedForClient);
        }
        matchedForClient.add(matchedKey);
      }
    }
  }

  // Step 4a (Priority 4 imported): Match clients[].names on non-Context entries & record unrelated imports
  const plainNameToClient = new Map<string, ResolvedClientConfig>();
  for (const client of plainNameClients) {
    for (const name of client.names) {
      if (!plainNameToClient.has(name)) {
        plainNameToClient.set(name, client);
      }
    }
  }

  for (const importPath of nonTypeImports) {
    const importSource = importPath.node.source.value;
    if (typeof importSource !== 'string') continue;

    for (const specifier of importPath.node.specifiers ?? []) {
      if (j.ImportDefaultSpecifier.check(specifier)) {
        if (!j.Identifier.check(specifier.local)) continue;
        const localName = specifier.local.name;
        const matchedClient = plainNameToClient.get(localName);
        if (matchedClient) {
          registerProgramBinding({
            localName,
            source: 'clientName',
            kind: 'regular',
            scope: programPath,
            declarator: null,
            maxRemainingSegments: 2,
            segmentsFromRoot: [],
            importSource,
            queryClient: matchedClient.queryClient,
          });
        } else if (
          !boundAtProgram.has(localName) &&
          !importedFactories.has(localName)
        ) {
          unrelatedImportedLocals.add(localName);
        }
        continue;
      }

      if (!j.ImportSpecifier.check(specifier) || hasTypeImportKind(specifier)) {
        continue;
      }

      const importedName = getImportedName(j, specifier);
      const localName = j.Identifier.check(specifier.local)
        ? specifier.local.name
        : importedName;
      if (!localName || !importedName) continue;

      const matchedClient = plainNameToClient.get(importedName);
      if (matchedClient) {
        registerProgramBinding({
          localName,
          source: 'clientName',
          kind: 'regular',
          scope: programPath,
          declarator: null,
          maxRemainingSegments: 2,
          segmentsFromRoot: [],
          importSource,
          queryClient: matchedClient.queryClient,
        });
      } else if (
        !boundAtProgram.has(localName) &&
        !importedFactories.has(localName)
      ) {
        unrelatedImportedLocals.add(localName);
      }
    }
  }

  const topLevelNonClientNames = collectTopLevelNonClientDeclarations(
    j,
    programPath
  );

  // Step 3b: Register ambient Context-client fallbacks (when importFrom is configured)
  for (const client of contextNameClients) {
    if (!client.importFrom) continue;
    const matchedForClient = matchedContextClientNames.get(client);

    for (const clientName of client.names) {
      if (
        matchedForClient?.has(clientName) ||
        boundAtProgram.has(clientName) ||
        unrelatedImportedLocals.has(clientName) ||
        topLevelNonClientNames.has(clientName)
      ) {
        continue;
      }
      registerProgramBinding({
        localName: clientName,
        source: 'contextClientAmbient',
        kind: 'context',
        scope: programPath,
        declarator: null,
        maxRemainingSegments: 2,
        segmentsFromRoot: [],
        queryClient: client.queryClient,
        context: buildClientContext(client),
      });
    }
  }

  // Step 4b: Register ambient plain variable-name fallbacks
  for (const [clientName, client] of plainNameToClient) {
    if (
      boundAtProgram.has(clientName) ||
      unrelatedImportedLocals.has(clientName) ||
      topLevelNonClientNames.has(clientName)
    ) {
      continue;
    }
    registerProgramBinding({
      localName: clientName,
      source: 'clientName',
      kind: 'regular',
      scope: programPath,
      declarator: null,
      maxRemainingSegments: 2,
      segmentsFromRoot: [],
      queryClient: client.queryClient,
    });
  }

  return {
    bindings,
    builtinFactoryByNode: new Map(),
    factoryClients,
    currentFileDir,
    importedFactories,
    ambientFactories,
    namespaceImports,
    unrelatedImportedLocals,
    knownContextNames,
  };
}

function toBuiltinFactoryKind(
  factoryName: string
): false | BuiltinQraftFactoryName {
  if (
    factoryName === 'qraftAPIClient' ||
    factoryName === 'qraftReactAPIClient'
  ) {
    return factoryName;
  }
  return false;
}

function matchesModuleExportSelector(
  importedName: string,
  selector: ClientModuleExportSelector,
  excludedAutoNamedExports: ReadonlySet<string>
): boolean {
  if (importedName === 'default') {
    return selector === 'default' || selector === '*';
  }
  if (selector === 'default') {
    return false;
  }
  if (selector === '*') {
    return !excludedAutoNamedExports.has(importedName);
  }
  return importedName === selector;
}

function buildPreCreatedBinding(
  localName: string,
  scope: ASTPath,
  importSource: string,
  client: ResolvedClientConfig
): ClientBinding {
  if (client.context !== undefined) {
    return {
      localName,
      source: 'preCreatedClient',
      kind: 'context',
      scope,
      declarator: null,
      maxRemainingSegments: 2,
      segmentsFromRoot: [],
      importSource,
      queryClient: client.queryClient,
      context: buildClientContext(client, importSource),
    };
  }
  return {
    localName,
    source: 'preCreatedClient',
    kind: 'regular',
    scope,
    declarator: null,
    maxRemainingSegments: 2,
    segmentsFromRoot: [],
    importSource,
    queryClient: client.queryClient,
  };
}

function buildClientContext(
  client: ResolvedContextClientConfig,
  fallbackImportSource?: string
): ResolvedClientContext {
  const importFrom = client.importFrom ?? fallbackImportSource;
  return {
    ...(client.factory !== undefined ? { factoryName: client.factory } : {}),
    contextName: client.context,
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(client.contextComment !== undefined
      ? { comment: client.contextComment }
      : {}),
  };
}

function resolveFactoryDescriptor(
  factoryClients: readonly ResolvedClientConfig[],
  importedName: string,
  localName: string | undefined,
  importSource: string,
  currentFileDir: string
): FactoryDescriptor | undefined {
  const builtinKind = toBuiltinFactoryKind(importedName);
  const matchedClient = selectClientForFactoryImport(
    factoryClients,
    importedName,
    importSource,
    currentFileDir
  );

  if (builtinKind === false && !matchedClient?.factory) {
    return undefined;
  }

  const name =
    builtinKind !== false
      ? importedName
      : (matchedClient?.factory ?? importedName);

  return {
    name,
    ...(localName !== undefined ? { localName } : {}),
    ...(matchedClient?.context !== undefined
      ? { contextName: matchedClient.context }
      : {}),
    ...(matchedClient?.contextComment !== undefined
      ? { contextComment: matchedClient.contextComment }
      : {}),
    importFrom: matchedClient?.importFrom ?? importSource,
    importSource,
    queryClient:
      matchedClient?.queryClient ?? DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
    isBuiltin: builtinKind,
  };
}

function collectKnownContextNames(
  j: JSCodeshift,
  root: Codemod['root'],
  config: ResolvedCodemodConfig
): Set<string> {
  const names = new Set<string>();
  for (const client of config.clients) {
    if (client.context) {
      names.add(client.context);
    }
  }

  root.find(j.VariableDeclarator).forEach((declaratorPath) => {
    const id = declaratorPath.node.id;
    const init = declaratorPath.node.init;
    if (!j.Identifier.check(id) || !init) return;

    const unwrapped = unwrapExpression(j, init);
    if (!j.CallExpression.check(unwrapped)) return;

    const callee = unwrapExpression(j, unwrapped.callee);
    const isCreateContext =
      (j.Identifier.check(callee) && callee.name === 'createContext') ||
      (j.MemberExpression.check(callee) &&
        !callee.computed &&
        j.Identifier.check(callee.property) &&
        callee.property.name === 'createContext');

    if (isCreateContext) {
      names.add(id.name);
    }
  });

  return names;
}

function collectTopLevelNonClientDeclarations(
  j: JSCodeshift,
  programPath: ASTPath
): Set<string> {
  const names = new Set<string>();
  const body = (programPath.node as { body?: unknown[] }).body ?? [];

  for (const rawStatement of body) {
    const statement =
      (j.ExportNamedDeclaration.check(rawStatement) ||
        j.ExportDefaultDeclaration.check(rawStatement)) &&
      rawStatement.declaration
        ? rawStatement.declaration
        : rawStatement;

    if (
      (j.FunctionDeclaration.check(statement) ||
        j.ClassDeclaration.check(statement) ||
        j.TSEnumDeclaration.check(statement) ||
        j.TSModuleDeclaration.check(statement)) &&
      j.Identifier.check(statement.id)
    ) {
      names.add(statement.id.name);
    } else if (j.VariableDeclaration.check(statement)) {
      for (const declarator of statement.declarations) {
        if (j.VariableDeclarator.check(declarator) && declarator.init) {
          paramBindings(j, [declarator.id]).forEach((name) => names.add(name));
        }
      }
    }
  }

  return names;
}

function selectClientForFactoryImport(
  factoryClients: readonly ResolvedClientConfig[],
  importedName: string,
  importSource: string,
  currentFileDir: string
): ResolvedClientConfig | undefined {
  const candidates = factoryClients.filter(
    (client) => client.factory === importedName
  );
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];

  const canonicalImport = canonicalModulePath(importSource);
  const resolvedImport = isRelativeOrAbsolutePath(importSource)
    ? canonicalModulePath(path.resolve(currentFileDir, importSource))
    : null;

  let bestScore = 0;
  let bestOutputDirLength = 0;
  let bestCandidate: ResolvedClientConfig | undefined;

  for (const candidate of candidates) {
    let score = 0;
    let outputDirLength = 0;
    const matchesImportSpecifier =
      (candidate.importFrom !== undefined &&
        matchesModuleSpecifier(
          importSource,
          canonicalImport,
          candidate.importFrom
        )) ||
      candidate.importSpecifiers.some((specifier) =>
        matchesModuleSpecifier(importSource, canonicalImport, specifier)
      );

    if (matchesImportSpecifier) {
      score = 3;
    } else if (candidate.outputDir && resolvedImport) {
      const canonicalOutputDir = canonicalModulePath(candidate.outputDir);
      if (
        resolvedImport === canonicalOutputDir ||
        resolvedImport.startsWith(`${canonicalOutputDir}/`)
      ) {
        score = 2;
        outputDirLength = canonicalOutputDir.length;
      }
    } else if (
      !candidate.importFrom &&
      candidate.importSpecifiers.length === 0 &&
      !candidate.outputDir
    ) {
      score = 1;
    }

    if (
      score > bestScore ||
      (score === 2 && bestScore === 2 && outputDirLength > bestOutputDirLength)
    ) {
      bestScore = score;
      bestOutputDirLength = outputDirLength;
      bestCandidate = candidate;
    }
  }

  return bestCandidate;
}

function findQraftReactClientForContext(
  factoryClients: readonly ResolvedClientConfig[],
  contextName: string,
  importFrom: string | undefined
): ResolvedClientConfig | undefined {
  const candidates = factoryClients.filter(
    (client) =>
      client.factory === 'qraftReactAPIClient' && client.context === contextName
  );
  if (candidates.length === 0) return undefined;
  if (!importFrom) return candidates[0];

  return (
    candidates.find(
      (candidate) =>
        candidate.importFrom === importFrom ||
        (candidate.importFrom !== undefined &&
          canonicalModulePath(candidate.importFrom) ===
            canonicalModulePath(importFrom))
    ) ?? candidates[0]
  );
}

function collectFactoryDeclarators(
  j: JSCodeshift,
  root: Codemod['root'],
  programPath: ASTPath,
  state: CollectedBindingsState,
  matchFactoryCall: (
    callPath: ASTPath<CallExpression | OptionalCallExpression>
  ) => AnalyzedFactoryCall | null
): void {
  root.find(j.VariableDeclarator).forEach((declaratorPath) => {
    const initPath = declaratorPath.get('init') as ASTPath | null;
    if (!initPath || !initPath.node) return;

    const extracted = extractFactoryExpressionPath(j, initPath);
    if (!extracted) return;

    const chain = splitMemberChain(j, extracted);
    if (!chain.valid) return;
    const { segments, rootPath } = chain;
    if (segments.length > 2) return;
    if (
      !j.CallExpression.check(rootPath.node) &&
      !j.OptionalCallExpression.check(rootPath.node)
    ) {
      return;
    }

    const factoryInfo = matchFactoryCall(
      rootPath as ASTPath<CallExpression | OptionalCallExpression>
    );
    if (!factoryInfo) return;

    const scope = scopeOfDeclarator(j, declaratorPath, programPath);
    const maxRemainingSegments = (2 - segments.length) as 0 | 1 | 2;

    if (scope === programPath) {
      removeAmbientFallbackConflicts(
        j,
        state.bindings,
        declaratorPath.node.id,
        programPath
      );
    }

    bindTargetPattern(
      j,
      declaratorPath.node.id,
      {
        source: 'factory',
        ...toContextRole(factoryInfo),
        scope,
        declarator: declaratorPath.node,
        declaratorPath,
        maxRemainingSegments,
        segmentsFromRoot: segments,
        ...(factoryInfo.importSource !== undefined
          ? { importSource: factoryInfo.importSource }
          : {}),
        ...(factoryInfo.builtinFactory !== undefined
          ? { builtinFactory: factoryInfo.builtinFactory }
          : {}),
        queryClient: factoryInfo.queryClient,
      },
      state.bindings
    );
  });
}

function resolveAliasFixedPoint(
  j: JSCodeshift,
  root: Codemod['root'],
  programPath: ASTPath,
  state: CollectedBindingsState,
  matchFactoryCall: (
    callPath: ASTPath<CallExpression | OptionalCallExpression>
  ) => AnalyzedFactoryCall | null
): void {
  const declarators = root.find(j.VariableDeclarator).paths();
  const seenByName = new Map<string, Set<VariableDeclarator | null>>();
  for (const binding of state.bindings) {
    let seenDeclarators = seenByName.get(binding.localName);
    if (!seenDeclarators) {
      seenDeclarators = new Set<VariableDeclarator | null>();
      seenByName.set(binding.localName, seenDeclarators);
    }
    seenDeclarators.add(binding.declarator);
  }

  for (let pass = 0; pass < MAX_ALIAS_PASSES; pass++) {
    let addedInPass = false;

    for (const declaratorPath of declarators) {
      const initPath = declaratorPath.get('init') as ASTPath | null;
      if (!initPath || !initPath.node) continue;

      const extracted = extractFactoryExpressionPath(j, initPath);
      if (!extracted) continue;

      const chain = splitMemberChain(j, extracted);
      if (!chain.valid) continue;

      const { segments, rootPath } = chain;

      let baseBinding:
        | ({
            readonly maxRemainingSegments: 0 | 1 | 2;
            readonly segmentsFromRoot: readonly string[];
            readonly importSource?: string;
            readonly builtinFactory?: BuiltinFactoryOrigin;
            readonly queryClient: ResolvedClientQueryClientConfig;
          } & ContextRole)
        | undefined;

      if (j.Identifier.check(rootPath.node)) {
        const resolved = findMatchingBinding(
          j,
          rootPath as ASTPath<Identifier>,
          state.bindings
        );
        if (!resolved || segments.length > resolved.maxRemainingSegments) {
          continue;
        }
        baseBinding = resolved;
      } else if (
        j.CallExpression.check(rootPath.node) ||
        j.OptionalCallExpression.check(rootPath.node)
      ) {
        const factoryCall = matchFactoryCall(
          rootPath as ASTPath<CallExpression | OptionalCallExpression>
        );
        if (!factoryCall || segments.length > 2) continue;
        baseBinding = {
          ...toContextRole(factoryCall),
          maxRemainingSegments: 2,
          segmentsFromRoot: [],
          ...(factoryCall.importSource !== undefined
            ? { importSource: factoryCall.importSource }
            : {}),
          ...(factoryCall.builtinFactory !== undefined
            ? { builtinFactory: factoryCall.builtinFactory }
            : {}),
          queryClient: factoryCall.queryClient,
        };
      }

      if (!baseBinding) continue;

      const scope = scopeOfDeclarator(j, declaratorPath, programPath);
      const nextRemaining = (baseBinding.maxRemainingSegments -
        segments.length) as 0 | 1 | 2;
      const nextSegments = [...baseBinding.segmentsFromRoot, ...segments];

      const beforeCount = state.bindings.length;
      bindTargetPattern(
        j,
        declaratorPath.node.id,
        {
          source: 'alias',
          ...toContextRole(baseBinding),
          scope,
          declarator: declaratorPath.node,
          declaratorPath,
          maxRemainingSegments: nextRemaining,
          segmentsFromRoot: nextSegments,
          ...(baseBinding.importSource !== undefined
            ? { importSource: baseBinding.importSource }
            : {}),
          ...(baseBinding.builtinFactory !== undefined
            ? { builtinFactory: baseBinding.builtinFactory }
            : {}),
          queryClient: baseBinding.queryClient,
        },
        state.bindings,
        seenByName
      );

      if (state.bindings.length > beforeCount) {
        addedInPass = true;
      }
    }

    if (!addedInPass) {
      break;
    }
  }
}

function bindTargetPattern(
  j: JSCodeshift,
  pattern: ASTNode,
  base: ClientBindingTemplate,
  bindings: ClientBinding[],
  seenByName?: Map<string, Set<VariableDeclarator | null>>
): void {
  const pushBinding = (binding: ClientBinding) => {
    if (seenByName) {
      let seenDeclarators = seenByName.get(binding.localName);
      if (!seenDeclarators) {
        seenDeclarators = new Set<VariableDeclarator | null>();
        seenByName.set(binding.localName, seenDeclarators);
      }
      if (seenDeclarators.has(binding.declarator)) return;
      seenDeclarators.add(binding.declarator);
    }
    bindings.push(binding);
  };

  if (j.Identifier.check(pattern)) {
    pushBinding({
      ...base,
      localName: pattern.name,
    });
    return;
  }

  if (j.AssignmentPattern.check(pattern)) {
    bindTargetPattern(j, pattern.left as ASTNode, base, bindings, seenByName);
    return;
  }

  if (j.ObjectPattern.check(pattern)) {
    if (base.maxRemainingSegments === 0) return;
    const childRemaining = (base.maxRemainingSegments - 1) as 0 | 1 | 2;

    for (const property of pattern.properties) {
      if (!j.ObjectProperty.check(property) && !j.Property.check(property)) {
        continue;
      }
      const keyName = staticKeyName(j, property);
      if (!keyName) continue;

      bindTargetPattern(
        j,
        property.value as ASTNode,
        {
          ...base,
          maxRemainingSegments: childRemaining,
          segmentsFromRoot: [...base.segmentsFromRoot, keyName],
        },
        bindings,
        seenByName
      );
    }
  }
}

function matchClientCall(
  j: JSCodeshift,
  callPath: ASTPath<CallExpression | OptionalCallExpression>,
  resolveBinding: (identPath: ASTPath<Identifier>) => ClientBinding | null,
  matchFactoryCall: (
    callPath: ASTPath<CallExpression | OptionalCallExpression>
  ) => AnalyzedFactoryCall | null,
  options?: { readonly includeModern?: boolean }
): DetectedClientCall | null {
  const calleePath = unwrapPath(j, callPath.get('callee') as ASTPath);
  const calleeNode = calleePath.node;

  if (
    !j.MemberExpression.check(calleeNode) &&
    !j.OptionalMemberExpression.check(calleeNode)
  ) {
    return null;
  }

  const rawMethodName = staticKeyName(j, {
    key: calleeNode.property,
    computed: calleeNode.computed,
  });
  if (!rawMethodName) return null;

  const methodInfo = lookupQraftMethod(rawMethodName);
  if (!methodInfo) return null;
  const { methodName, category } = methodInfo;
  if (category === 'modern' && !options?.includeModern) {
    return null;
  }

  let isOptional =
    callPath.node.type === 'OptionalCallExpression' ||
    (callPath.node as { optional?: boolean }).optional === true ||
    (j.OptionalMemberExpression.check(calleeNode) &&
      calleeNode.optional === true);

  const operationPath = calleePath.get('object') as ASTPath;
  const operationNode = operationPath.node as ExpressionKind;
  const chain = splitMemberChain(j, operationPath);
  if (!chain.valid) return null;

  if (chain.hasOptionalMember) {
    isOptional = true;
  }

  const callSegments = chain.segments;
  const rootPath = chain.rootPath;

  if (j.Identifier.check(rootPath.node)) {
    const binding = resolveBinding(rootPath as ASTPath<Identifier>);
    if (!binding) return null;
    if (callSegments.length > binding.maxRemainingSegments) return null;

    return {
      callPath,
      operationNode,
      methodName,
      category,
      callDepth: (callSegments.length + 1) as 1 | 2 | 3,
      callSegments,
      fullSegments: [...binding.segmentsFromRoot, ...callSegments],
      isOptional,
      ...toCallContextRole(binding),
      rootSource: binding.source,
      binding,
      ...(binding.builtinFactory !== undefined
        ? { builtinFactory: binding.builtinFactory }
        : {}),
      queryClient: binding.queryClient,
    };
  }

  if (
    j.CallExpression.check(rootPath.node) ||
    j.OptionalCallExpression.check(rootPath.node)
  ) {
    if (callSegments.length > 2) return null;
    const factoryInfo = matchFactoryCall(
      rootPath as ASTPath<CallExpression | OptionalCallExpression>
    );
    if (!factoryInfo) return null;

    return {
      callPath,
      operationNode,
      methodName,
      category,
      callDepth: (callSegments.length + 1) as 1 | 2 | 3,
      callSegments,
      fullSegments: callSegments,
      isOptional,
      ...toCallContextRole(factoryInfo),
      rootSource: 'inlineFactory',
      binding: null,
      ...(factoryInfo.importSource !== undefined
        ? { importSource: factoryInfo.importSource }
        : {}),
      ...(factoryInfo.builtinFactory !== undefined
        ? { builtinFactory: factoryInfo.builtinFactory }
        : {}),
      queryClient: factoryInfo.queryClient,
    };
  }

  return null;
}

function toContextRole(role: ContextRole): ContextRole {
  return role.kind === 'context'
    ? { kind: 'context', context: role.context }
    : { kind: 'regular' };
}

function toCallContextRole(role: ContextRole): DetectedClientCallRole {
  return role.kind === 'context'
    ? { clientKind: 'context', context: role.context }
    : { clientKind: 'regular' };
}

function analyzeFactoryCall(
  j: JSCodeshift,
  callPath: ASTPath<CallExpression | OptionalCallExpression>,
  programPath: ASTPath,
  state: CollectedBindingsState
): AnalyzedFactoryCall | null {
  const calleePath = unwrapPath(j, callPath.get('callee') as ASTPath);
  let descriptor: FactoryDescriptor | undefined;

  if (j.Identifier.check(calleePath.node)) {
    const name = calleePath.node.name;
    let candidate = state.importedFactories.get(name);
    if (!candidate && !state.unrelatedImportedLocals.has(name)) {
      candidate = state.ambientFactories.get(name);
    }
    if (!candidate) {
      return null;
    }
    if (
      isShadowed(j, calleePath, {
        scope: programPath,
        name,
        declarator: null,
      })
    ) {
      return null;
    }

    descriptor = candidate;
  } else if (
    (j.MemberExpression.check(calleePath.node) ||
      j.OptionalMemberExpression.check(calleePath.node)) &&
    !calleePath.node.computed &&
    j.Identifier.check(calleePath.node.property)
  ) {
    const objectPath = unwrapPath(j, calleePath.get('object') as ASTPath);
    if (!j.Identifier.check(objectPath.node)) return null;

    const nsName = objectPath.node.name;
    const nsInfo = state.namespaceImports.get(nsName);
    if (!nsInfo) return null;
    if (
      isShadowed(j, objectPath, {
        scope: programPath,
        name: nsName,
        declarator: null,
      })
    ) {
      return null;
    }

    const factoryName = calleePath.node.property.name;
    descriptor = resolveFactoryDescriptor(
      state.factoryClients,
      factoryName,
      undefined,
      nsInfo.importSource,
      state.currentFileDir
    );
  }

  if (!descriptor) return null;

  const args = callPath.node.arguments;
  const importSourceField =
    descriptor.importSource !== undefined
      ? { importSource: descriptor.importSource }
      : {};

  if (descriptor.isBuiltin === 'qraftAPIClient') {
    const builtinFactory = getOrCreateBuiltinFactoryOrigin(
      state,
      callPath,
      'qraftAPIClient',
      descriptor.importSource
    );
    return {
      kind: 'regular',
      queryClient: descriptor.queryClient,
      builtinFactory,
      ...importSourceField,
    };
  }

  if (descriptor.isBuiltin === 'qraftReactAPIClient') {
    const builtinFactory = getOrCreateBuiltinFactoryOrigin(
      state,
      callPath,
      'qraftReactAPIClient',
      descriptor.importSource
    );
    const thirdArg = args[2];
    if (thirdArg && j.Node.check(thirdArg)) {
      const unwrappedArg = unwrapExpression(j, thirdArg);
      if (
        j.Identifier.check(unwrappedArg) &&
        state.knownContextNames.has(unwrappedArg.name)
      ) {
        const matchedClient = findQraftReactClientForContext(
          state.factoryClients,
          unwrappedArg.name,
          descriptor.importFrom
        );
        const contextComment =
          matchedClient?.contextComment ?? descriptor.contextComment;
        const importFrom = matchedClient?.importFrom ?? descriptor.importFrom;
        return {
          kind: 'context',
          queryClient: matchedClient?.queryClient ?? descriptor.queryClient,
          builtinFactory,
          ...importSourceField,
          context: {
            factoryName: descriptor.name,
            ...(descriptor.localName !== undefined
              ? { localFactoryName: descriptor.localName }
              : {}),
            contextName: unwrappedArg.name,
            ...(importFrom ? { importFrom } : {}),
            ...(contextComment ? { comment: contextComment } : {}),
          },
        };
      }
    }
    return {
      kind: 'regular',
      queryClient: descriptor.queryClient,
      builtinFactory,
      ...importSourceField,
    };
  }

  if (descriptor.contextName && isZeroArgContextCall(j, args)) {
    return {
      kind: 'context',
      queryClient: descriptor.queryClient,
      ...importSourceField,
      context: {
        factoryName: descriptor.name,
        ...(descriptor.localName !== undefined
          ? { localFactoryName: descriptor.localName }
          : {}),
        contextName: descriptor.contextName,
        ...(descriptor.importFrom ? { importFrom: descriptor.importFrom } : {}),
        ...(descriptor.contextComment
          ? { comment: descriptor.contextComment }
          : {}),
      },
    };
  }

  return {
    kind: 'regular',
    queryClient: descriptor.queryClient,
    ...importSourceField,
  };
}

function getOrCreateBuiltinFactoryOrigin(
  state: CollectedBindingsState,
  callPath: ASTPath<CallExpression | OptionalCallExpression>,
  factoryName: BuiltinQraftFactoryName,
  importSource: string | undefined
): BuiltinFactoryOrigin {
  const existing = state.builtinFactoryByNode.get(callPath.node);
  if (existing) {
    return existing;
  }

  const origin: BuiltinFactoryOrigin = {
    factoryName,
    callPath,
    callNode: callPath.node,
    ...(importSource !== undefined ? { importSource } : {}),
  };
  state.builtinFactoryByNode.set(callPath.node, origin);
  return origin;
}

function compareNodeStart(nodeA: ASTNode, nodeB: ASTNode): number {
  const startA = (nodeA as { readonly start?: number | null }).start ?? 0;
  const startB = (nodeB as { readonly start?: number | null }).start ?? 0;
  return startA - startB;
}

function isZeroArgContextCall(
  j: JSCodeshift,
  args: readonly unknown[]
): boolean {
  if (args.length === 0) return true;
  return (
    args.length === 1 &&
    j.Node.check(args[0]) &&
    isUndefinedExpression(j, args[0])
  );
}

function extractFactoryExpressionPath(
  j: JSCodeshift,
  initPath: ASTPath
): ASTPath | null {
  const unwrapped = unwrapPath(j, initPath);
  const node = unwrapped.node;

  if (j.CallExpression.check(node)) {
    const callee = unwrapExpression(j, node.callee);
    const isUseMemo =
      (j.Identifier.check(callee) && callee.name === 'useMemo') ||
      (j.MemberExpression.check(callee) &&
        !callee.computed &&
        j.Identifier.check(callee.property) &&
        callee.property.name === 'useMemo');

    if (isUseMemo && node.arguments.length >= 1) {
      const callbackPath = unwrapPath(j, unwrapped.get('arguments', 0));
      const cb = callbackPath.node;
      if (
        j.ArrowFunctionExpression.check(cb) ||
        j.FunctionExpression.check(cb)
      ) {
        if (!j.BlockStatement.check(cb.body)) {
          return unwrapPath(j, callbackPath.get('body') as ASTPath);
        }
        if (
          cb.body.body.length === 1 &&
          j.ReturnStatement.check(cb.body.body[0]) &&
          cb.body.body[0].argument
        ) {
          return unwrapPath(
            j,
            callbackPath.get('body', 'body', 0, 'argument') as ASTPath
          );
        }
      }
    }
  }

  return unwrapped;
}

function splitMemberChain(
  j: JSCodeshift,
  startPath: ASTPath
): {
  readonly valid: boolean;
  readonly segments: string[];
  readonly rootPath: ASTPath;
  readonly hasOptionalMember: boolean;
} {
  const reversedSegments: string[] = [];
  let current = unwrapPath(j, startPath);
  let hasOptionalMember = false;

  while (
    j.MemberExpression.check(current.node) ||
    j.OptionalMemberExpression.check(current.node)
  ) {
    if (
      j.OptionalMemberExpression.check(current.node) &&
      current.node.optional === true
    ) {
      hasOptionalMember = true;
    }
    const key = staticKeyName(j, {
      key: current.node.property,
      computed: current.node.computed,
    });
    if (!key) {
      return {
        valid: false,
        segments: [],
        rootPath: current,
        hasOptionalMember,
      };
    }
    reversedSegments.push(key);
    current = unwrapPath(j, current.get('object') as ASTPath);
  }

  return {
    valid: true,
    segments: reversedSegments.reverse(),
    rootPath: current,
    hasOptionalMember,
  };
}

function findMatchingBinding(
  j: JSCodeshift,
  identPath: ASTPath<Identifier>,
  bindings: readonly ClientBinding[]
): ClientBinding | null {
  const name = identPath.node.name;
  let bestBinding: ClientBinding | null = null;
  let bestScopeDepth = -1;

  for (const binding of bindings) {
    if (binding.localName !== name) continue;
    if (!isInside(identPath, binding.scope)) continue;
    if (
      isShadowed(j, identPath, {
        scope: binding.scope,
        name,
        declarator: binding.declarator,
      })
    ) {
      continue;
    }

    const depth = pathDepth(binding.scope);
    if (
      bestBinding === null ||
      depth > bestScopeDepth ||
      (depth === bestScopeDepth &&
        sourcePriority(binding.source) > sourcePriority(bestBinding.source))
    ) {
      bestBinding = binding;
      bestScopeDepth = depth;
    }
  }

  return bestBinding;
}

function sourcePriority(source: ClientRootSource): number {
  switch (source) {
    case 'preCreatedClient':
      return 5;
    case 'contextClient':
      return 4;
    case 'factory':
      return 3;
    case 'alias':
      return 2;
    case 'clientName':
    case 'contextClientAmbient':
    case 'inlineFactory':
      return 1;
  }
}

function pathDepth(targetPath: ASTPath): number {
  let depth = 0;
  for (
    let current: ASTPath | null = targetPath;
    current;
    current = current.parent
  ) {
    depth++;
  }
  return depth;
}

function scopeOfDeclarator(
  j: JSCodeshift,
  declaratorPath: ASTPath,
  programPath: ASTPath
): ASTPath {
  for (
    let current: ASTPath | null = declaratorPath.parent;
    current;
    current = current.parent
  ) {
    if (
      j.BlockStatement.check(current.node) ||
      j.Program.check(current.node) ||
      j.SwitchCase.check(current.node) ||
      j.ForStatement.check(current.node) ||
      j.ForInStatement.check(current.node) ||
      j.ForOfStatement.check(current.node)
    ) {
      return current;
    }
  }
  return programPath;
}

function removeAmbientFallbackConflicts(
  j: JSCodeshift,
  bindings: ClientBinding[],
  targetId: ASTNode,
  programPath: ASTPath
): void {
  const declaredNames = paramBindings(j, [targetId]);
  for (let i = bindings.length - 1; i >= 0; i--) {
    const binding = bindings[i];
    if (
      (binding.source === 'clientName' ||
        binding.source === 'contextClientAmbient') &&
      binding.scope === programPath &&
      binding.declarator === null &&
      declaredNames.has(binding.localName)
    ) {
      bindings.splice(i, 1);
    }
  }
}

function unwrapPath(j: JSCodeshift, targetPath: ASTPath): ASTPath {
  let current = targetPath;
  while (
    j.TSNonNullExpression.check(current.node) ||
    j.ParenthesizedExpression.check(current.node)
  ) {
    current = current.get('expression') as ASTPath;
  }
  return current;
}

function hasTypeImportKind(node: unknown): boolean {
  return (node as { importKind?: string | null }).importKind === 'type';
}

function matchesModuleSpecifier(
  importSource: string,
  canonicalImport: string,
  specifier: string
): boolean {
  return (
    importSource === specifier ||
    canonicalImport === canonicalModulePath(specifier)
  );
}
