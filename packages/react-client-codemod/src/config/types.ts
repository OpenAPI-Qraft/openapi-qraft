/** Transform groups supported by the options-and-filters codemod. */
export type TransformGroup = 'hooks' | 'fetch' | 'filters' | 'cache';

/** Complete ordered list of all available transform groups. */
export const ALL_TRANSFORM_GROUPS: readonly TransformGroup[] = [
  'hooks',
  'fetch',
  'filters',
  'cache',
];

/** Strategy for migrating filter methods called with no arguments or `undefined`. */
export type UnscopedFilterMode =
  | 'schema'
  | 'schema-todo'
  | 'queryFilter-todo'
  | 'queryFilter';

/** Source of `QueryClient` when migrating Context-based API clients. */
export type ContextQueryClientMode = 'provider' | 'apiOptions';

/** Strategy for resolving `QueryClient` inside React components and custom hooks. */
export type ReactQueryClientMode = 'hook' | 'import';

/** Explicit module specifier extension generated for relative imports. */
export type ExplicitImportExtension = '.js' | '.ts' | '';

/** Export shape of a pre-created SPA client module. */
export type ClientModuleExportKind = 'default' | 'named' | 'both';

/** Configuration for a generated or custom API client factory function. */
export interface ClientFactoryConfig {
  readonly name: string;
  readonly contextName?: string;
  readonly importFrom?: string;
  readonly outputDir?: string;
}

/** Explicit configuration for an imported Context-hooks API client variable. */
export interface ContextClientConfig {
  readonly clientName: string;
  readonly factoryName: string;
  readonly contextName: string;
  readonly importFrom?: string;
}

/** Context metadata attached to a pre-created Context-hooks SPA client module. */
export interface ClientModuleContextConfig {
  readonly factoryName: string;
  readonly contextName: string;
  readonly importFrom?: string;
}

/** User-supplied configuration for a pre-created SPA client module. */
export interface ClientModuleConfig {
  readonly filePath?: string;
  readonly importSpecifiers?: readonly string[];
  readonly exportKind?: ClientModuleExportKind;
  readonly exportName?: string;
  readonly context?: ClientModuleContextConfig;
}

/** Normalized configuration for a pre-created SPA client module. */
export interface ResolvedClientModuleConfig {
  readonly filePath?: string;
  readonly importSpecifiers: readonly string[];
  readonly exportKind: ClientModuleExportKind;
  readonly exportName?: string;
  readonly context?: ClientModuleContextConfig;
}

/** User-supplied `QueryClient` resolution options in JSON config. */
export interface QueryClientUserConfig {
  readonly inReact?: ReactQueryClientMode;
  readonly passToHooks?: boolean;
  readonly importFrom?: string;
  readonly importName?: string;
  readonly isDefault?: boolean;
  readonly comment?: string;
}

/** Normalized `QueryClient` resolution strategy. */
export interface ResolvedQueryClientConfig {
  readonly inReact: ReactQueryClientMode;
  readonly passToHooks: boolean;
  readonly importFrom?: string;
  readonly importName: string;
  readonly isDefault: boolean;
  readonly comment?: string;
}

/** User-supplied shim output, import location, and header in JSON config. */
export interface ShimUserConfig {
  readonly filePath?: string;
  readonly importFrom?: string;
  readonly fileHeader?: string;
}

/** Normalized shim file output, import, and header configuration. */
export interface ResolvedShimConfig {
  readonly filePath: string;
  readonly importFrom?: string;
  readonly fileHeader?: string;
}

/** JSON configuration file schema (`qraft-codemod.json`). */
export interface CodemodUserConfig {
  readonly redocly?: string;
  readonly transforms?: readonly TransformGroup[];
  readonly clientNames?: readonly string[];
  readonly clientFactories?: readonly ClientFactoryConfig[];
  readonly contextClients?: readonly ContextClientConfig[];
  readonly clientModules?: readonly ClientModuleConfig[];
  readonly contextComment?: string;
  readonly contextQueryClient?: ContextQueryClientMode;
  readonly queryClient?: QueryClientUserConfig;
  readonly unscopedFilterMode?: UnscopedFilterMode;
  readonly shim?: ShimUserConfig;
  readonly markUnmigratedTodo?: boolean;
}

/** Metadata extracted from `redocly.yaml` `x-openapi-qraft` sections. */
export interface RedoclyQraftMetadata {
  readonly configPath: string;
  readonly outputDirs: readonly string[];
  readonly clientFactories: readonly ClientFactoryConfig[];
  readonly explicitImportExtensions: ExplicitImportExtension;
}

/** Fully resolved and validated codemod configuration. */
export interface ResolvedCodemodConfig {
  readonly cwd: string;
  readonly dry: boolean;
  readonly transforms: ReadonlySet<TransformGroup>;
  readonly clientNames: readonly string[];
  readonly clientFactories: readonly ClientFactoryConfig[];
  readonly contextClients: readonly ContextClientConfig[];
  readonly clientModules: readonly ResolvedClientModuleConfig[];
  readonly contextComment?: string;
  readonly contextQueryClient: ContextQueryClientMode;
  readonly queryClient: ResolvedQueryClientConfig;
  readonly unscopedFilterMode: UnscopedFilterMode;
  readonly shim: ResolvedShimConfig;
  readonly markUnmigratedTodo: boolean;
  readonly explicitImportExtensions: ExplicitImportExtension;
  readonly redocly?: RedoclyQraftMetadata;
}
