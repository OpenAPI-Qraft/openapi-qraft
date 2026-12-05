import type { Options } from 'jscodeshift';
import type {
  ClientConfig,
  ClientModuleSelector,
  ClientQueryClientConfig,
  CodemodUserConfig,
  ContextQueryClientStrategyConfig,
  ImportQueryClientStrategyConfig,
  ResolvedClientConfig,
  ResolvedClientModuleSelector,
  ResolvedClientQueryClientConfig,
  ResolvedCodemodConfig,
  ResolvedShimConfig,
  ShimImportExtension,
  ShimUserConfig,
  TransformGroup,
  UnscopedFilterMode,
  UseQueryClientStrategyConfig,
} from './types.js';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_TRANSFORM_GROUPS,
  DEFAULT_CLIENT_QUERY_CLIENT_CONFIG,
} from './types.js';

const VALID_UNSCOPED_FILTER_MODES: readonly UnscopedFilterMode[] = [
  'schema',
  'schema-todo',
  'queryFilter-todo',
  'queryFilter',
];

const VALID_SHIM_IMPORT_EXTENSIONS: readonly ShimImportExtension[] = [
  '.js',
  '.ts',
  '',
];

const VALID_QUERY_CLIENT_SOURCES = [
  'useQueryClient',
  'import',
  'context',
] as const;

const ROOT_CONFIG_KEYS = keySet<CodemodUserConfig>({
  $schema: true,
  clients: true,
  transforms: true,
  unscopedFilterMode: true,
  shim: true,
  markUnmigratedTodo: true,
});

const CLIENT_CONFIG_KEYS = keySet<ClientConfig>({
  factory: true,
  context: true,
  contextComment: true,
  importFrom: true,
  importSpecifiers: true,
  outputDir: true,
  modules: true,
  names: true,
  queryClient: true,
});

const CLIENT_MODULE_KEYS = keySet<ClientModuleSelector>({
  filePath: true,
  importSpecifiers: true,
  export: true,
});

const QUERY_CLIENT_KEYS_WITH_PASS_TO_HOOKS = keySet<
  UseQueryClientStrategyConfig & ImportQueryClientStrategyConfig
>({
  source: true,
  passToHooks: true,
  importFrom: true,
  importName: true,
  isDefault: true,
  comment: true,
});

const CONTEXT_QUERY_CLIENT_KEYS = keySet<ContextQueryClientStrategyConfig>({
  source: true,
  importFrom: true,
  importName: true,
  isDefault: true,
  comment: true,
});

const SHIM_CONFIG_KEYS = keySet<ShimUserConfig>({
  filePath: true,
  importFrom: true,
  importExtension: true,
  fileHeader: true,
});

/**
 * Loads, validates, and normalizes codemod configuration from the required
 * `--config` JSON file and minimal CLI overrides (`--config`, `--transforms`, `--cwd`, `--dry`).
 *
 * @returns Fully normalized codemod configuration.
 * @throws {Error} When `--config` is missing/invalid, JSON validation fails, or a CLI flag has an invalid value.
 */
export function loadCodemodConfig(
  options: Options = {},
  loadOptions?: { readonly cwd?: string }
): ResolvedCodemodConfig {
  const cwd = resolveCwdOption(options.cwd, loadOptions?.cwd);
  const { userConfig, configDir } = loadRequiredJsonConfig(options.config, cwd);

  const transforms = resolveTransforms(
    options.transforms,
    userConfig.transforms
  );
  const clients = userConfig.clients.map((client) =>
    resolveClientConfig(client, configDir)
  );
  const shim = resolveShimConfig(userConfig.shim, cwd, configDir);
  const dry = resolveBooleanOption(options.dry, false, '--dry');

  return {
    cwd,
    configDir,
    dry,
    transforms,
    clients,
    unscopedFilterMode: userConfig.unscopedFilterMode ?? 'schema',
    shim,
    markUnmigratedTodo: userConfig.markUnmigratedTodo ?? false,
  };
}

function resolveCwdOption(
  cliCwd: unknown,
  overrideCwd: string | undefined
): string {
  if (overrideCwd !== undefined) {
    return path.resolve(overrideCwd);
  }
  if (cliCwd !== undefined) {
    if (typeof cliCwd !== 'string' || !cliCwd.trim()) {
      throw new Error('--cwd must be a non-empty directory path.');
    }
    return path.resolve(cliCwd.trim());
  }
  return path.resolve(process.cwd());
}

function loadRequiredJsonConfig(
  rawConfigOption: unknown,
  cwd: string
): {
  readonly userConfig: CodemodUserConfig;
  readonly configDir: string;
} {
  if (typeof rawConfigOption !== 'string' || !rawConfigOption.trim()) {
    throw new Error(
      '--config is required and must be a path to a JSON configuration file.'
    );
  }

  const configPath = path.resolve(cwd, rawConfigOption.trim());
  if (!fs.existsSync(configPath)) {
    throw new Error(`Configuration file not found: ${configPath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to parse configuration file ${configPath}: ${reason}`,
      { cause: error }
    );
  }

  if (!isPlainObject(parsed)) {
    throw new Error(
      `Invalid configuration file ${configPath}: expected a JSON object.`
    );
  }

  return {
    userConfig: validateUserConfig(parsed, configPath),
    configDir: path.dirname(configPath),
  };
}

function validateUserConfig(
  raw: Record<string, unknown>,
  configPath: string
): CodemodUserConfig {
  assertKnownKeys(raw, ROOT_CONFIG_KEYS, configPath);

  const schema = readOptionalString(raw, '$schema', configPath);

  if (!Array.isArray(raw.clients) || raw.clients.length === 0) {
    throw new Error(
      `Invalid configuration file ${configPath}: "clients" is required and must be a non-empty array.`
    );
  }
  const clients = raw.clients.map((item, index) =>
    validateClientConfig(item, `${configPath} (clients[${index}])`)
  );

  const transforms = validateTransformsArray(raw.transforms, configPath);
  const unscopedFilterMode = readOptionalEnum(
    raw,
    'unscopedFilterMode',
    VALID_UNSCOPED_FILTER_MODES,
    configPath
  );
  const shim = validateShimUserConfig(raw.shim, configPath);
  const markUnmigratedTodo = readOptionalBoolean(
    raw,
    'markUnmigratedTodo',
    configPath
  );

  return {
    ...(schema !== undefined ? { $schema: schema } : {}),
    clients,
    ...(transforms !== undefined ? { transforms } : {}),
    ...(unscopedFilterMode !== undefined ? { unscopedFilterMode } : {}),
    ...(shim !== undefined ? { shim } : {}),
    ...(markUnmigratedTodo !== undefined ? { markUnmigratedTodo } : {}),
  };
}

function validateTransformsArray(
  raw: unknown,
  configPath: string
): TransformGroup[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const location = `${configPath} (transforms)`;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(
      `Invalid configuration in ${location}: "transforms" must be a non-empty array.`
    );
  }

  const seen = new Set<TransformGroup>();
  const validated: TransformGroup[] = [];
  for (const value of raw) {
    const group = validateTransformGroup(value, location);
    if (seen.has(group)) {
      throw new Error(
        `Invalid configuration in ${location}: duplicate transform group "${group}".`
      );
    }
    seen.add(group);
    validated.push(group);
  }
  return validated;
}

function validateClientConfig(item: unknown, location: string): ClientConfig {
  if (!isPlainObject(item)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  assertKnownKeys(item, CLIENT_CONFIG_KEYS, location);

  const factory = readOptionalNonEmptyString(item, 'factory', location);
  const context = readOptionalNonEmptyString(item, 'context', location);
  const contextComment = readOptionalString(item, 'contextComment', location);
  const importFrom = readOptionalNonEmptyString(item, 'importFrom', location);
  const importSpecifiers = readOptionalNonEmptyStringArray(
    item,
    'importSpecifiers',
    location
  );
  const outputDir = readOptionalNonEmptyString(item, 'outputDir', location);
  const modules = validateClientModules(item.modules, location);
  const names = readOptionalNonEmptyStringArray(item, 'names', location);
  const queryClient = validateClientQueryClientConfig(
    item.queryClient,
    location
  );

  if (modules === undefined && factory === undefined && names === undefined) {
    throw new Error(
      `Invalid configuration in ${location}: each client must specify at least one of "modules", "factory", or "names".`
    );
  }

  if (importSpecifiers !== undefined && factory === undefined) {
    throw new Error(
      `Invalid configuration in ${location}: "importSpecifiers" requires "factory" to be set.`
    );
  }

  if (contextComment !== undefined && context === undefined) {
    throw new Error(
      `Invalid configuration in ${location}: "contextComment" requires "context" to be set.`
    );
  }

  if (queryClient?.source === 'context' && context === undefined) {
    throw new Error(
      `Invalid configuration in ${location}: "queryClient.source: \\"context\\"" requires "context" to be set.`
    );
  }

  return {
    ...(factory !== undefined ? { factory } : {}),
    ...(context !== undefined ? { context } : {}),
    ...(contextComment !== undefined ? { contextComment } : {}),
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(importSpecifiers !== undefined ? { importSpecifiers } : {}),
    ...(outputDir !== undefined ? { outputDir } : {}),
    ...(modules !== undefined ? { modules } : {}),
    ...(names !== undefined ? { names } : {}),
    ...(queryClient !== undefined ? { queryClient } : {}),
  };
}

function validateClientModules(
  raw: unknown,
  clientLocation: string
): ClientModuleSelector[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const location = `${clientLocation}.modules`;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(
      `Invalid configuration in ${location}: "modules" must be a non-empty array.`
    );
  }
  return raw.map((item, index) =>
    validateClientModuleSelector(item, `${location}[${index}]`)
  );
}

function validateClientModuleSelector(
  item: unknown,
  location: string
): ClientModuleSelector {
  if (!isPlainObject(item)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  assertKnownKeys(item, CLIENT_MODULE_KEYS, location);

  const filePath = readOptionalNonEmptyString(item, 'filePath', location);
  const importSpecifiers = readOptionalNonEmptyStringArray(
    item,
    'importSpecifiers',
    location
  );
  const exportSelector = readOptionalNonEmptyString(item, 'export', location);

  if (filePath === undefined && importSpecifiers === undefined) {
    throw new Error(
      `Invalid configuration in ${location}: at least one of "filePath" or "importSpecifiers" is required.`
    );
  }

  return {
    ...(filePath !== undefined ? { filePath } : {}),
    ...(importSpecifiers !== undefined ? { importSpecifiers } : {}),
    ...(exportSelector !== undefined ? { export: exportSelector } : {}),
  };
}

function validateClientQueryClientConfig(
  raw: unknown,
  clientLocation: string
): ClientQueryClientConfig | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const location = `${clientLocation}.queryClient`;
  if (!isPlainObject(raw)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }

  const source =
    readOptionalEnum(raw, 'source', VALID_QUERY_CLIENT_SOURCES, location) ??
    'useQueryClient';

  if (source === 'context') {
    if (Object.hasOwn(raw, 'passToHooks')) {
      throw new Error(
        `Invalid configuration in ${location}: "passToHooks" is not allowed when "source" is "context".`
      );
    }
    assertKnownKeys(raw, CONTEXT_QUERY_CLIENT_KEYS, location);
  } else {
    assertKnownKeys(raw, QUERY_CLIENT_KEYS_WITH_PASS_TO_HOOKS, location);
  }

  const importFrom = readOptionalNonEmptyString(raw, 'importFrom', location);
  const importName = readOptionalNonEmptyString(raw, 'importName', location);
  const isDefault = readOptionalBoolean(raw, 'isDefault', location);
  const comment = readOptionalString(raw, 'comment', location);

  const common = {
    ...(importName !== undefined ? { importName } : {}),
    ...(isDefault !== undefined ? { isDefault } : {}),
    ...(comment !== undefined ? { comment } : {}),
  };

  if (source === 'context') {
    return {
      source,
      ...(importFrom !== undefined ? { importFrom } : {}),
      ...common,
    };
  }

  const passToHooks = readOptionalBoolean(raw, 'passToHooks', location);

  if (source === 'import') {
    if (importFrom === undefined) {
      throw new Error(
        `Invalid configuration in ${location}: "importFrom" must be a non-empty string.`
      );
    }
    return {
      source,
      importFrom,
      ...(passToHooks !== undefined ? { passToHooks } : {}),
      ...common,
    };
  }

  return {
    ...(raw.source !== undefined ? { source } : {}),
    ...(passToHooks !== undefined ? { passToHooks } : {}),
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...common,
  };
}

function validateShimUserConfig(
  raw: unknown,
  configPath: string
): ShimUserConfig | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const location = `${configPath} (shim)`;
  if (!isPlainObject(raw)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  assertKnownKeys(raw, SHIM_CONFIG_KEYS, location);

  const filePath = readOptionalNonEmptyString(raw, 'filePath', location);
  const importFrom = readOptionalNonEmptyString(raw, 'importFrom', location);
  const importExtension = readOptionalEnum(
    raw,
    'importExtension',
    VALID_SHIM_IMPORT_EXTENSIONS,
    location
  );
  const fileHeader = readOptionalString(raw, 'fileHeader', location);

  return {
    ...(filePath !== undefined ? { filePath } : {}),
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(importExtension !== undefined ? { importExtension } : {}),
    ...(fileHeader !== undefined ? { fileHeader } : {}),
  };
}

function resolveTransforms(
  cliTransforms: unknown,
  jsonTransforms: readonly TransformGroup[] | undefined
): ReadonlySet<TransformGroup> {
  if (cliTransforms !== undefined) {
    const rawValues = normalizeCommaSeparatedStrings(
      cliTransforms,
      '--transforms'
    );
    if (rawValues.length === 0) {
      throw new Error(
        `--transforms must specify at least one of: ${ALL_TRANSFORM_GROUPS.join(', ')}.`
      );
    }
    return new Set(
      rawValues.map((value) => validateTransformGroup(value, '--transforms'))
    );
  }

  if (jsonTransforms !== undefined) {
    return new Set(jsonTransforms);
  }

  return new Set(ALL_TRANSFORM_GROUPS);
}

function resolveClientConfig(
  client: ClientConfig,
  configDir: string
): ResolvedClientConfig {
  const modules: readonly ResolvedClientModuleSelector[] = (
    client.modules ?? []
  ).map((selector) => ({
    ...(selector.filePath !== undefined
      ? { filePath: path.resolve(configDir, selector.filePath) }
      : {}),
    importSpecifiers: [...(selector.importSpecifiers ?? [])],
    export: selector.export ?? '*',
  }));

  const base = {
    ...(client.factory !== undefined ? { factory: client.factory } : {}),
    ...(client.importFrom !== undefined
      ? { importFrom: client.importFrom }
      : {}),
    importSpecifiers: [...(client.importSpecifiers ?? [])],
    ...(client.outputDir !== undefined
      ? { outputDir: path.resolve(configDir, client.outputDir) }
      : {}),
    modules,
    names: [...(client.names ?? [])],
  };
  const queryClient = resolveClientQueryClientConfig(client.queryClient);

  if (client.context !== undefined) {
    const contextComment = normalizeComment(client.contextComment);
    return {
      ...base,
      context: client.context,
      ...(contextComment !== undefined ? { contextComment } : {}),
      queryClient,
    };
  }

  if (queryClient.source === 'context') {
    throw new Error(
      'Invalid client configuration: "queryClient.source: \\"context\\"" requires "context" to be set.'
    );
  }

  return {
    ...base,
    queryClient,
  };
}

function resolveClientQueryClientConfig(
  queryClient: ClientQueryClientConfig | undefined
): ResolvedClientQueryClientConfig {
  if (!queryClient) {
    return DEFAULT_CLIENT_QUERY_CLIENT_CONFIG;
  }

  const comment = normalizeComment(queryClient.comment);
  const importName = queryClient.importName ?? 'queryClient';
  const isDefault = queryClient.isDefault ?? false;

  if (queryClient.source === 'context') {
    return {
      source: 'context',
      ...(queryClient.importFrom !== undefined
        ? { importFrom: queryClient.importFrom }
        : {}),
      importName,
      isDefault,
      ...(comment !== undefined ? { comment } : {}),
    };
  }

  if (queryClient.source === 'import') {
    return {
      source: 'import',
      importFrom: queryClient.importFrom,
      importName,
      isDefault,
      passToHooks: queryClient.passToHooks ?? false,
      ...(comment !== undefined ? { comment } : {}),
    };
  }

  return {
    source: 'useQueryClient',
    passToHooks: queryClient.passToHooks ?? false,
    ...(queryClient.importFrom !== undefined
      ? { importFrom: queryClient.importFrom }
      : {}),
    importName,
    isDefault,
    ...(comment !== undefined ? { comment } : {}),
  };
}

function resolveShimConfig(
  shim: ShimUserConfig | undefined,
  cwd: string,
  configDir: string
): ResolvedShimConfig {
  const filePath = shim?.filePath
    ? path.resolve(configDir, shim.filePath)
    : path.resolve(cwd, './src/qraft-migration-shims.ts');

  return {
    filePath,
    ...(shim?.importFrom !== undefined ? { importFrom: shim.importFrom } : {}),
    importExtension: shim?.importExtension ?? '',
    ...(shim?.fileHeader !== undefined ? { fileHeader: shim.fileHeader } : {}),
  };
}

function normalizeComment(comment: string | undefined): string | undefined {
  if (comment === undefined) {
    return undefined;
  }
  const trimmed = comment.trim();
  return trimmed || undefined;
}

function assertKnownKeys(
  obj: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
  location: string
): void {
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) {
      throw new Error(
        `Invalid configuration in ${location}: unknown property "${key}".`
      );
    }
  }
}

function readOptionalNonEmptyString(
  obj: Record<string, unknown>,
  key: string,
  location: string
): string | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be a non-empty string.`
    );
  }
  return value;
}

function readOptionalString(
  obj: Record<string, unknown>,
  key: string,
  location: string
): string | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be a string.`
    );
  }
  return value;
}

function readOptionalBoolean(
  obj: Record<string, unknown>,
  key: string,
  location: string
): boolean | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'boolean') {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be a boolean.`
    );
  }
  return value;
}

function readOptionalNonEmptyStringArray(
  obj: Record<string, unknown>,
  key: string,
  location: string
): string[] | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be a non-empty array of non-empty strings.`
    );
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) {
      throw new Error(
        `Invalid configuration in ${location}: "${key}" must be a non-empty array of non-empty strings.`
      );
    }
    result.push(item);
  }
  return result;
}

function readOptionalEnum<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
  location: string
): T | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (!isOneOf(allowed, value)) {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be one of: ${allowed.map((entry) => JSON.stringify(entry)).join(', ')}.`
    );
  }
  return value;
}

function validateTransformGroup(
  value: unknown,
  source: string
): TransformGroup {
  if (isOneOf(ALL_TRANSFORM_GROUPS, value)) {
    return value;
  }
  throw new Error(
    `Invalid transform group "${String(value)}" in ${source}. Expected one of: ${ALL_TRANSFORM_GROUPS.join(', ')}.`
  );
}

function resolveBooleanOption(
  cliValue: unknown,
  defaultValue: boolean,
  flagName: string
): boolean {
  if (cliValue === undefined) return defaultValue;
  if (typeof cliValue === 'boolean') return cliValue;
  if (cliValue === 'true' || cliValue === '1' || cliValue === 1) return true;
  if (cliValue === 'false' || cliValue === '0' || cliValue === 0) return false;
  throw new Error(
    `Invalid boolean value "${String(cliValue)}" for ${flagName}.`
  );
}

function normalizeCommaSeparatedStrings(
  value: unknown,
  flagName: string
): string[] {
  const items = Array.isArray(value) ? value : [value];
  const result: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') {
      throw new Error(
        `Invalid value "${String(item)}" for ${flagName}: expected a string.`
      );
    }
    for (const part of item.split(',')) {
      const trimmed = part.trim();
      if (trimmed) result.push(trimmed);
    }
  }
  return result;
}

function keySet<T extends object>(
  keys: Record<keyof T, true>
): ReadonlySet<string> {
  return new Set(Object.keys(keys));
}

function isOneOf<T extends string>(
  allowed: readonly T[],
  value: unknown
): value is T {
  return typeof value === 'string' && allowed.some((entry) => entry === value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
