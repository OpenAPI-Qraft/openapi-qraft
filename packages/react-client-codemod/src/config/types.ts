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

/** Explicit extension appended to generated relative shim imports. */
export type ShimImportExtension = '.js' | '.ts' | '';

/** Export selector for a pre-created API client module. */
export type ClientModuleExportSelector = 'default' | '*' | (string & {});

/** Selector matching imports of a pre-created API client module. */
export interface ClientModuleSelector {
  readonly filePath?: string;
  readonly importSpecifiers?: readonly string[];
  readonly export?: ClientModuleExportSelector;
}

/** Normalized selector for a pre-created API client module. */
export interface ResolvedClientModuleSelector {
  readonly filePath?: string;
  readonly importSpecifiers: readonly string[];
  readonly export: ClientModuleExportSelector;
}

/** Resolve `QueryClient` via `useQueryClient()` inside React, with optional non-React fallback. */
export interface UseQueryClientStrategyConfig {
  readonly source?: 'useQueryClient';
  readonly passToHooks?: boolean;
  readonly importFrom?: string;
  readonly importName?: string;
  readonly isDefault?: boolean;
  readonly comment?: string;
}

/** Import a shared `QueryClient` instance from `importFrom` both inside and outside React. */
export interface ImportQueryClientStrategyConfig {
  readonly source: 'import';
  readonly importFrom: string;
  readonly importName?: string;
  readonly isDefault?: boolean;
  readonly passToHooks?: boolean;
  readonly comment?: string;
}

/** Resolve `QueryClient` from the client's React Context (`apiOptions!.queryClient`). */
export interface ContextQueryClientStrategyConfig {
  readonly source: 'context';
  readonly importFrom?: string;
  readonly importName?: string;
  readonly isDefault?: boolean;
  readonly comment?: string;
}

/** Per-client `QueryClient` resolution strategy (discriminated union on `source`). */
export type ClientQueryClientConfig =
  | UseQueryClientStrategyConfig
  | ImportQueryClientStrategyConfig
  | ContextQueryClientStrategyConfig;

/** Normalized per-client `QueryClient` resolution strategy. */
export type ResolvedClientQueryClientConfig =
  | {
      readonly source: 'useQueryClient';
      readonly passToHooks: boolean;
      readonly importFrom?: string;
      readonly importName: string;
      readonly isDefault: boolean;
      readonly comment?: string;
    }
  | {
      readonly source: 'import';
      readonly importFrom: string;
      readonly importName: string;
      readonly isDefault: boolean;
      readonly passToHooks: boolean;
      readonly comment?: string;
    }
  | {
      readonly source: 'context';
      readonly importFrom?: string;
      readonly importName: string;
      readonly isDefault: boolean;
      readonly comment?: string;
    };

/** Default per-client `QueryClient` strategy applied when `clients[].queryClient` is omitted or for built-in factory calls. */
export const DEFAULT_CLIENT_QUERY_CLIENT_CONFIG: Extract<
  ResolvedClientQueryClientConfig,
  { readonly source: 'useQueryClient' }
> = {
  source: 'useQueryClient',
  passToHooks: false,
  importName: 'queryClient',
  isDefault: false,
};

/** Self-contained configuration for a single OpenAPI Qraft API client. */
export interface ClientConfig {
  readonly factory?: string;
  readonly context?: string;
  readonly contextComment?: string;
  readonly importFrom?: string;
  readonly importSpecifiers?: readonly string[];
  readonly outputDir?: string;
  readonly modules?: readonly ClientModuleSelector[];
  readonly names?: readonly string[];
  readonly queryClient?: ClientQueryClientConfig;
}

interface ResolvedClientConfigBase {
  readonly factory?: string;
  readonly importFrom?: string;
  readonly importSpecifiers: readonly string[];
  readonly outputDir?: string;
  readonly modules: readonly ResolvedClientModuleSelector[];
  readonly names: readonly string[];
}

/** Normalized self-contained configuration for a single OpenAPI Qraft API client. */
export type ResolvedClientConfig =
  | (ResolvedClientConfigBase & {
      readonly context: string;
      readonly contextComment?: string;
      readonly queryClient: ResolvedClientQueryClientConfig;
    })
  | (ResolvedClientConfigBase & {
      readonly context?: undefined;
      readonly contextComment?: never;
      readonly queryClient: Exclude<
        ResolvedClientQueryClientConfig,
        { readonly source: 'context' }
      >;
    });

/** User-supplied shim output, import location, extension, and header in JSON config. */
export interface ShimUserConfig {
  readonly filePath?: string;
  readonly importFrom?: string;
  readonly importExtension?: ShimImportExtension;
  readonly fileHeader?: string;
}

/** Normalized shim file output, import, extension, and header configuration. */
export interface ResolvedShimConfig {
  readonly filePath: string;
  readonly importFrom?: string;
  readonly importExtension: ShimImportExtension;
  readonly fileHeader?: string;
}

/** JSON configuration file schema (`qraft-codemod.json`). */
export interface CodemodUserConfig {
  readonly $schema?: string;
  readonly clients: readonly ClientConfig[];
  readonly transforms?: readonly TransformGroup[];
  readonly unscopedFilterMode?: UnscopedFilterMode;
  readonly shim?: ShimUserConfig;
  readonly markUnmigratedTodo?: boolean;
}

/** Fully resolved and validated codemod configuration. */
export interface ResolvedCodemodConfig {
  readonly cwd: string;
  readonly configDir: string;
  readonly dry: boolean;
  readonly transforms: ReadonlySet<TransformGroup>;
  readonly clients: readonly ResolvedClientConfig[];
  readonly unscopedFilterMode: UnscopedFilterMode;
  readonly shim: ResolvedShimConfig;
  readonly markUnmigratedTodo: boolean;
}
