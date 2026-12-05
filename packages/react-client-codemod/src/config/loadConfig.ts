import type { Options } from 'jscodeshift';
import type {
  ClientFactoryConfig,
  ClientModuleConfig,
  ClientModuleContextConfig,
  ClientModuleExportKind,
  CodemodUserConfig,
  ContextClientConfig,
  ContextQueryClientMode,
  ExplicitImportExtension,
  QueryClientUserConfig,
  ReactQueryClientMode,
  RedoclyQraftMetadata,
  ResolvedClientModuleConfig,
  ResolvedCodemodConfig,
  ShimUserConfig,
  TransformGroup,
  UnscopedFilterMode,
} from './types.js';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { ALL_TRANSFORM_GROUPS } from './types.js';

const DEFAULT_REDOCLY_FILENAMES = [
  'redocly.yaml',
  'redocly.yml',
  '.redocly.yaml',
] as const;

const VALID_UNSCOPED_FILTER_MODES = new Set<UnscopedFilterMode>([
  'schema',
  'schema-todo',
  'queryFilter-todo',
  'queryFilter',
]);

const VALID_CONTEXT_QUERY_CLIENT_MODES = new Set<ContextQueryClientMode>([
  'provider',
  'apiOptions',
]);

const VALID_REACT_QUERY_CLIENT_MODES = new Set<ReactQueryClientMode>([
  'hook',
  'import',
]);

const VALID_EXPORT_KINDS = new Set<ClientModuleExportKind>([
  'default',
  'named',
  'both',
]);

/**
 * Loads and merges codemod configuration using precedence:
 * `CLI flags > --config JSON > --redocly redocly.yaml > defaults`.
 *
 * @returns Fully normalized codemod configuration.
 * @throws {Error} When a specified config/`redocly.yaml` file is missing or invalid, or when a flag has an invalid value.
 */
export function loadCodemodConfig(
  options: Options = {},
  loadOptions?: { readonly cwd?: string }
): ResolvedCodemodConfig {
  const cwd = path.resolve(loadOptions?.cwd ?? process.cwd());
  const { userConfig, configDir } = loadJsonConfig(options.config, cwd);
  const redocly = loadRedoclyMetadata(
    options.redocly,
    userConfig.redocly,
    cwd,
    configDir
  );

  const transforms = resolveTransforms(
    options.transforms,
    userConfig.transforms
  );

  const clientModules = resolveClientModules(
    options['client-modules'],
    userConfig.clientModules,
    cwd,
    configDir
  );

  const clientNames = resolveClientNames(
    options['client-names'],
    userConfig.clientNames,
    clientModules.length > 0
  );

  const clientFactories = mergeClientFactories(
    redocly?.clientFactories ?? [],
    userConfig.clientFactories ?? []
  );

  const contextClients: readonly ContextClientConfig[] =
    userConfig.contextClients ?? [];

  const contextComment = resolveOptionalComment(
    options['context-comment'],
    userConfig.contextComment,
    '--context-comment'
  );

  const contextQueryClient = resolveEnumOption(
    options['context-query-client'],
    userConfig.contextQueryClient,
    'provider',
    VALID_CONTEXT_QUERY_CLIENT_MODES,
    '--context-query-client'
  );

  const queryClient = resolveQueryClientConfig(options, userConfig);

  const unscopedFilterMode = resolveEnumOption(
    options['unscoped-filter-mode'],
    userConfig.unscopedFilterMode,
    'schema',
    VALID_UNSCOPED_FILTER_MODES,
    '--unscoped-filter-mode'
  );

  const shim = resolveShimConfig(options, userConfig, cwd, configDir, redocly);
  const markUnmigratedTodo = resolveBooleanOption(
    options['mark-unmigrated-todo'],
    userConfig.markUnmigratedTodo,
    false,
    '--mark-unmigrated-todo'
  );
  const dry = resolveBooleanOption(options.dry, undefined, false, '--dry');

  return {
    cwd,
    dry,
    transforms,
    clientNames,
    clientFactories,
    contextClients,
    clientModules,
    ...(contextComment !== undefined ? { contextComment } : {}),
    contextQueryClient,
    queryClient,
    unscopedFilterMode,
    shim,
    markUnmigratedTodo,
    explicitImportExtensions: redocly?.explicitImportExtensions ?? '',
    ...(redocly ? { redocly } : {}),
  };
}

/**
 * Parses a `redocly.yaml` file and extracts `x-openapi-qraft` metadata
 * (`output-dir`, `create-api-client-fn`, and `explicit-import-extensions`) from
 * both the global section and per-API entries under `apis`.
 *
 * @returns Extracted Qraft metadata with resolved `outputDirs`.
 * @throws {Error} When the file cannot be read or is not a valid YAML mapping.
 */
export function parseRedoclyConfig(redoclyPath: string): RedoclyQraftMetadata {
  const resolvedPath = path.resolve(redoclyPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Redocly configuration file not found: ${resolvedPath}`);
  }

  const rawContent = fs.readFileSync(resolvedPath, 'utf-8');
  const parsed = yaml.load(rawContent);
  if (parsed === null || parsed === undefined) {
    return {
      configPath: resolvedPath,
      outputDirs: [],
      clientFactories: [],
      explicitImportExtensions: '',
    };
  }
  if (!isPlainObject(parsed)) {
    throw new Error(
      `Invalid Redocly configuration in ${resolvedPath}: expected a YAML object.`
    );
  }

  const redoclyDir = path.dirname(resolvedPath);
  const globalQraft = isPlainObject(parsed['x-openapi-qraft'])
    ? parsed['x-openapi-qraft']
    : undefined;

  const globalOutputDir = getOutputDir(globalQraft, redoclyDir);
  const globalExtension =
    globalQraft && 'explicit-import-extensions' in globalQraft
      ? normalizeExplicitImportExtension(
          globalQraft['explicit-import-extensions']
        )
      : undefined;
  const globalFactories = extractClientFactories(
    globalQraft?.['create-api-client-fn'],
    globalOutputDir
  );

  const outputDirs: string[] = [];
  const factories: ClientFactoryConfig[] = [];
  let firstApiExtension: ExplicitImportExtension | undefined;
  let sawApiWithQraftConfig = false;

  const pushOutputDir = (dir: string | undefined) => {
    if (dir && !outputDirs.includes(dir)) {
      outputDirs.push(dir);
    }
  };

  if (isPlainObject(parsed.apis)) {
    for (const apiEntry of Object.values(parsed.apis)) {
      if (!isPlainObject(apiEntry)) continue;
      if (!isPlainObject(apiEntry['x-openapi-qraft'])) continue;

      sawApiWithQraftConfig = true;
      const apiQraft = apiEntry['x-openapi-qraft'];
      const apiOutputDir =
        getOutputDir(apiQraft, redoclyDir) ?? globalOutputDir;
      pushOutputDir(apiOutputDir);

      if (firstApiExtension === undefined) {
        if (
          'explicit-import-extensions' in apiQraft &&
          apiQraft['explicit-import-extensions'] !== undefined
        ) {
          firstApiExtension = normalizeExplicitImportExtension(
            apiQraft['explicit-import-extensions']
          );
        } else if (globalExtension !== undefined) {
          firstApiExtension = globalExtension;
        }
      }

      if (
        'create-api-client-fn' in apiQraft &&
        apiQraft['create-api-client-fn'] !== undefined &&
        apiQraft['create-api-client-fn'] !== null
      ) {
        const apiFactories = extractClientFactories(
          apiQraft['create-api-client-fn'],
          apiOutputDir
        );
        factories.push(...apiFactories);
      } else if (globalFactories.length > 0) {
        for (const factory of globalFactories) {
          factories.push({
            ...factory,
            ...(apiOutputDir ? { outputDir: apiOutputDir } : {}),
          });
        }
      } else {
        factories.push({
          name: 'createAPIClient',
          ...(apiOutputDir ? { outputDir: apiOutputDir } : {}),
        });
      }
    }
  }

  if (!sawApiWithQraftConfig) {
    pushOutputDir(globalOutputDir);
    factories.push(...globalFactories);
  }

  return {
    configPath: resolvedPath,
    outputDirs,
    clientFactories: deduplicateFactories(factories),
    explicitImportExtensions: firstApiExtension ?? globalExtension ?? '',
  };
}

/**
 * Parses a `--client-modules` CLI flag entry into a {@link ResolvedClientModuleConfig}.
 *
 * Supported formats:
 * - `./src/api/client.ts#default`
 * - `./src/api/client.ts:@/api/client`
 * - `./src/api/client.ts:@/api/client#api`
 * - `@/api/client#default`
 *
 * @returns Normalized client module configuration.
 * @throws {Error} When the value is empty or lacks a module path/specifier.
 */
export function parseClientModuleOption(
  raw: string,
  cwd: string
): ResolvedClientModuleConfig {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('--client-modules value cannot be empty.');
  }

  const rawParts = splitColonPreservingDrive(trimmed);
  if (rawParts.length === 0) {
    throw new Error(`Invalid --client-modules value: "${raw}".`);
  }

  const {
    target: lastTarget,
    exportKind,
    exportName,
  } = splitModuleExportSelector(rawParts[rawParts.length - 1]);
  if (!lastTarget) {
    throw new Error(`Invalid --client-modules value: "${raw}".`);
  }

  const parts = [...rawParts.slice(0, -1), lastTarget];
  const [first, ...rest] = parts;
  if (isFileSystemPath(first)) {
    return {
      filePath: path.resolve(cwd, first),
      importSpecifiers: rest,
      exportKind,
      ...(exportName !== undefined ? { exportName } : {}),
    };
  }

  return {
    importSpecifiers: parts,
    exportKind,
    ...(exportName !== undefined ? { exportName } : {}),
  };
}

/**
 * Parses a `--query-client-import` CLI flag value.
 *
 * Supported formats:
 * - `@/lib/queryClient` (named `queryClient`)
 * - `@/lib/queryClient:myClient` or `@/lib/queryClient#myClient` (named `myClient`)
 * - `@/lib/queryClient:default` or `@/lib/queryClient#default` (default import `queryClient`)
 * - `default:@/lib/queryClient` (default import `queryClient`)
 * - `default:@/lib/queryClient:myClient` (default import bound to `myClient`)
 *
 * @returns Parsed `importFrom`, `importName`, and `isDefault` descriptor.
 * @throws {Error} When the value is empty or malformed.
 */
export function parseQueryClientImportOption(raw: string): {
  readonly importFrom: string;
  readonly importName: string;
  readonly isDefault: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('--query-client-import value cannot be empty.');
  }

  if (trimmed.startsWith('default:')) {
    const remainder = trimmed.slice('default:'.length);
    const parts = splitColonPreservingDrive(remainder);
    if (parts.length === 0 || !parts[0]) {
      throw new Error(`Invalid --query-client-import value: "${raw}".`);
    }
    return {
      importFrom: parts[0],
      importName: parts[1] ?? 'queryClient',
      isDefault: true,
    };
  }

  const hashIndex = trimmed.startsWith('#')
    ? trimmed.indexOf('#', 1)
    : trimmed.lastIndexOf('#');
  if (hashIndex > 0) {
    const modulePath = trimmed.slice(0, hashIndex).trim();
    const exportSpecifier = trimmed.slice(hashIndex + 1).trim();
    if (!modulePath || !exportSpecifier) {
      throw new Error(`Invalid --query-client-import value: "${raw}".`);
    }
    if (exportSpecifier === 'default') {
      return {
        importFrom: modulePath,
        importName: 'queryClient',
        isDefault: true,
      };
    }
    return {
      importFrom: modulePath,
      importName: exportSpecifier,
      isDefault: false,
    };
  }

  const parts = splitColonPreservingDrive(trimmed);
  if (parts.length === 1) {
    return {
      importFrom: parts[0],
      importName: 'queryClient',
      isDefault: false,
    };
  }
  if (parts.length === 2 && parts[0] && parts[1]) {
    if (parts[1] === 'default') {
      return {
        importFrom: parts[0],
        importName: 'queryClient',
        isDefault: true,
      };
    }
    return {
      importFrom: parts[0],
      importName: parts[1],
      isDefault: false,
    };
  }

  throw new Error(`Invalid --query-client-import value: "${raw}".`);
}

function loadJsonConfig(
  rawConfigOption: unknown,
  cwd: string
): {
  readonly userConfig: CodemodUserConfig;
  readonly configDir: string;
} {
  if (rawConfigOption === undefined || rawConfigOption === false) {
    return { userConfig: {}, configDir: cwd };
  }
  if (typeof rawConfigOption !== 'string' || !rawConfigOption.trim()) {
    throw new Error('--config must be a path to a JSON configuration file.');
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
  const redocly = readOptionalString(raw, 'redocly', configPath);

  let transforms: TransformGroup[] | undefined;
  if (raw.transforms !== undefined) {
    if (!Array.isArray(raw.transforms)) {
      throw new Error(
        `Invalid configuration file ${configPath}: "transforms" must be an array.`
      );
    }
    transforms = raw.transforms.map((value) =>
      validateTransformGroup(value, `${configPath} (transforms)`)
    );
  }

  const clientNames = readOptionalStringArray(raw, 'clientNames', configPath);

  let clientFactories: ClientFactoryConfig[] | undefined;
  if (raw.clientFactories !== undefined) {
    if (!Array.isArray(raw.clientFactories)) {
      throw new Error(
        `Invalid configuration file ${configPath}: "clientFactories" must be an array.`
      );
    }
    clientFactories = raw.clientFactories.map((item, index) =>
      validateClientFactoryConfig(
        item,
        `${configPath} (clientFactories[${index}])`
      )
    );
  }

  let contextClients: ContextClientConfig[] | undefined;
  if (raw.contextClients !== undefined) {
    if (!Array.isArray(raw.contextClients)) {
      throw new Error(
        `Invalid configuration file ${configPath}: "contextClients" must be an array.`
      );
    }
    contextClients = raw.contextClients.map((item, index) =>
      validateContextClientConfig(
        item,
        `${configPath} (contextClients[${index}])`
      )
    );
  }

  let clientModules: ClientModuleConfig[] | undefined;
  if (raw.clientModules !== undefined) {
    if (!Array.isArray(raw.clientModules)) {
      throw new Error(
        `Invalid configuration file ${configPath}: "clientModules" must be an array.`
      );
    }
    clientModules = raw.clientModules.map((item, index) =>
      validateClientModuleConfig(item, `${configPath} (clientModules[${index}])`)
    );
  }

  const contextComment = readOptionalString(raw, 'contextComment', configPath);
  const contextQueryClient = readOptionalEnum(
    raw,
    'contextQueryClient',
    VALID_CONTEXT_QUERY_CLIENT_MODES,
    configPath
  );
  const queryClient = validateQueryClientUserConfig(
    raw.queryClient,
    configPath
  );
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
    ...(redocly !== undefined ? { redocly } : {}),
    ...(transforms !== undefined ? { transforms } : {}),
    ...(clientNames !== undefined ? { clientNames } : {}),
    ...(clientFactories !== undefined ? { clientFactories } : {}),
    ...(contextClients !== undefined ? { contextClients } : {}),
    ...(clientModules !== undefined ? { clientModules } : {}),
    ...(contextComment !== undefined ? { contextComment } : {}),
    ...(contextQueryClient !== undefined ? { contextQueryClient } : {}),
    ...(queryClient !== undefined ? { queryClient } : {}),
    ...(unscopedFilterMode !== undefined ? { unscopedFilterMode } : {}),
    ...(shim !== undefined ? { shim } : {}),
    ...(markUnmigratedTodo !== undefined ? { markUnmigratedTodo } : {}),
  };
}

function validateClientFactoryConfig(
  item: unknown,
  location: string
): ClientFactoryConfig {
  if (!isPlainObject(item)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  const name = readRequiredNonEmptyString(item, 'name', location);
  const contextName = readOptionalString(item, 'contextName', location);
  const importFrom = readOptionalString(item, 'importFrom', location);
  const outputDir = readOptionalString(item, 'outputDir', location);

  return {
    name,
    ...(contextName !== undefined ? { contextName } : {}),
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(outputDir !== undefined ? { outputDir } : {}),
  };
}

function validateContextClientConfig(
  item: unknown,
  location: string
): ContextClientConfig {
  if (!isPlainObject(item)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  const clientName = readRequiredNonEmptyString(item, 'clientName', location);
  const factoryName = readRequiredNonEmptyString(item, 'factoryName', location);
  const contextName = readRequiredNonEmptyString(item, 'contextName', location);
  const importFrom = readOptionalString(item, 'importFrom', location);

  return {
    clientName,
    factoryName,
    contextName,
    ...(importFrom !== undefined ? { importFrom } : {}),
  };
}

function validateClientModuleConfig(
  item: unknown,
  location: string
): ClientModuleConfig {
  if (!isPlainObject(item)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  const filePath = readOptionalString(item, 'filePath', location);
  const importSpecifiers = readOptionalStringArray(
    item,
    'importSpecifiers',
    location
  );
  const exportKind = readOptionalEnum(
    item,
    'exportKind',
    VALID_EXPORT_KINDS,
    location
  );
  const exportName = readOptionalString(item, 'exportName', location);

  let context: ClientModuleContextConfig | undefined;
  if (item.context !== undefined) {
    if (!isPlainObject(item.context)) {
      throw new Error(
        `Invalid configuration in ${location}.context: expected an object.`
      );
    }
    const ctxLocation = `${location}.context`;
    const factoryName = readRequiredNonEmptyString(
      item.context,
      'factoryName',
      ctxLocation
    );
    const contextName = readRequiredNonEmptyString(
      item.context,
      'contextName',
      ctxLocation
    );
    const importFrom = readOptionalString(
      item.context,
      'importFrom',
      ctxLocation
    );
    context = {
      factoryName,
      contextName,
      ...(importFrom !== undefined ? { importFrom } : {}),
    };
  }

  return {
    ...(filePath !== undefined ? { filePath } : {}),
    ...(importSpecifiers !== undefined ? { importSpecifiers } : {}),
    ...(exportKind !== undefined ? { exportKind } : {}),
    ...(exportName !== undefined ? { exportName } : {}),
    ...(context !== undefined ? { context } : {}),
  };
}

function validateQueryClientUserConfig(
  raw: unknown,
  configPath: string
): QueryClientUserConfig | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const location = `${configPath} (queryClient)`;
  if (!isPlainObject(raw)) {
    throw new Error(
      `Invalid configuration in ${location}: expected an object.`
    );
  }
  const inReact = readOptionalEnum(
    raw,
    'inReact',
    VALID_REACT_QUERY_CLIENT_MODES,
    location
  );
  const passToHooks = readOptionalBoolean(raw, 'passToHooks', location);
  const importFrom = readOptionalString(raw, 'importFrom', location);
  const importName = readOptionalString(raw, 'importName', location);
  const isDefault = readOptionalBoolean(raw, 'isDefault', location);
  const comment = readOptionalString(raw, 'comment', location);

  return {
    ...(inReact !== undefined ? { inReact } : {}),
    ...(passToHooks !== undefined ? { passToHooks } : {}),
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(importName !== undefined ? { importName } : {}),
    ...(isDefault !== undefined ? { isDefault } : {}),
    ...(comment !== undefined ? { comment } : {}),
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
  const filePath = readOptionalString(raw, 'filePath', location);
  const importFrom = readOptionalString(raw, 'importFrom', location);
  const fileHeader = readOptionalString(raw, 'fileHeader', location);

  return {
    ...(filePath !== undefined ? { filePath } : {}),
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(fileHeader !== undefined ? { fileHeader } : {}),
  };
}

function readRequiredNonEmptyString(
  obj: Record<string, unknown>,
  key: string,
  location: string
): string {
  const value = obj[key];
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

function readOptionalStringArray(
  obj: Record<string, unknown>,
  key: string,
  location: string
): string[] | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be an array of strings.`
    );
  }
  return [...value];
}

function readOptionalEnum<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  allowed: ReadonlySet<T>,
  location: string
): T | undefined {
  const value = obj[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || !allowed.has(value as T)) {
    throw new Error(
      `Invalid configuration in ${location}: "${key}" must be one of: ${Array.from(allowed).join(', ')}.`
    );
  }
  return value as T;
}

function loadRedoclyMetadata(
  cliRedocly: unknown,
  jsonRedocly: string | undefined,
  cwd: string,
  configDir: string
): RedoclyQraftMetadata | undefined {
  if (cliRedocly === false || cliRedocly === 'false') {
    return undefined;
  }

  if (cliRedocly === true) {
    for (const candidate of DEFAULT_REDOCLY_FILENAMES) {
      const candidatePath = path.resolve(cwd, candidate);
      if (fs.existsSync(candidatePath)) {
        return parseRedoclyConfig(candidatePath);
      }
    }
    throw new Error(
      `--redocly was passed without a path, but none of ${DEFAULT_REDOCLY_FILENAMES.join(', ')} exist in ${cwd}.`
    );
  }

  if (typeof cliRedocly === 'string' && cliRedocly.trim()) {
    return parseRedoclyConfig(path.resolve(cwd, cliRedocly.trim()));
  }

  if (cliRedocly !== undefined) {
    throw new Error(
      `Invalid value "${String(cliRedocly)}" for --redocly: expected a path or boolean.`
    );
  }

  if (typeof jsonRedocly === 'string' && jsonRedocly.trim()) {
    return parseRedoclyConfig(path.resolve(configDir, jsonRedocly.trim()));
  }

  return undefined;
}

function resolveTransforms(
  cliTransforms: unknown,
  jsonTransforms: readonly TransformGroup[] | undefined
): ReadonlySet<TransformGroup> {
  if (cliTransforms !== undefined && cliTransforms !== false) {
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
    return new Set(
      jsonTransforms.map((value) =>
        validateTransformGroup(value, 'config.transforms')
      )
    );
  }

  return new Set(ALL_TRANSFORM_GROUPS);
}

function validateTransformGroup(
  value: unknown,
  source: string
): TransformGroup {
  if (
    typeof value === 'string' &&
    (ALL_TRANSFORM_GROUPS as readonly string[]).includes(value)
  ) {
    return value as TransformGroup;
  }
  throw new Error(
    `Invalid transform group "${String(value)}" in ${source}. Expected one of: ${ALL_TRANSFORM_GROUPS.join(', ')}.`
  );
}

function resolveClientModules(
  cliClientModules: unknown,
  jsonModules: readonly ClientModuleConfig[] | undefined,
  cwd: string,
  configDir: string
): readonly ResolvedClientModuleConfig[] {
  if (cliClientModules !== undefined && cliClientModules !== false) {
    const values = normalizeCommaSeparatedStrings(
      cliClientModules,
      '--client-modules'
    );
    if (values.length === 0) {
      throw new Error('--client-modules value cannot be empty.');
    }
    return values.map((entry) => parseClientModuleOption(entry, cwd));
  }

  if (!jsonModules) {
    return [];
  }

  return jsonModules.map((entry) => {
    const exportKind = entry.exportKind ?? 'both';
    if (!VALID_EXPORT_KINDS.has(exportKind)) {
      throw new Error(
        `Invalid clientModules[].exportKind "${String(exportKind)}". Expected one of: default, named, both.`
      );
    }
    return {
      ...(entry.filePath
        ? { filePath: path.resolve(configDir, entry.filePath) }
        : {}),
      importSpecifiers: [...(entry.importSpecifiers ?? [])],
      exportKind,
      ...(entry.exportName !== undefined
        ? { exportName: entry.exportName }
        : {}),
      ...(entry.context ? { context: entry.context } : {}),
    };
  });
}

function resolveClientNames(
  cliClientNames: unknown,
  jsonClientNames: readonly string[] | undefined,
  hasClientModules: boolean
): readonly string[] {
  if (cliClientNames !== undefined && cliClientNames !== false) {
    return normalizeCommaSeparatedStrings(cliClientNames, '--client-names');
  }
  if (jsonClientNames !== undefined) {
    return [...jsonClientNames];
  }
  return hasClientModules ? [] : ['api', 'qraft'];
}

function mergeClientFactories(
  redoclyFactories: readonly ClientFactoryConfig[],
  userFactories: readonly ClientFactoryConfig[]
): readonly ClientFactoryConfig[] {
  const merged = redoclyFactories.map((factory) => ({ ...factory }));

  for (const userFactory of userFactories) {
    const matchingEntries = merged.filter(
      (entry) => entry.name === userFactory.name
    );
    if (matchingEntries.length === 0) {
      merged.push({ ...userFactory });
      continue;
    }

    for (let i = 0; i < merged.length; i++) {
      if (merged[i].name === userFactory.name) {
        merged[i] = {
          ...merged[i],
          ...userFactory,
          outputDir: userFactory.outputDir ?? merged[i].outputDir,
        };
      }
    }
  }

  if (!merged.some((entry) => entry.name === 'createAPIClient')) {
    merged.push({ name: 'createAPIClient' });
  }

  return deduplicateFactories(merged);
}

function deduplicateFactories(
  factories: readonly ClientFactoryConfig[]
): readonly ClientFactoryConfig[] {
  const seen = new Set<string>();
  const result: ClientFactoryConfig[] = [];
  for (const factory of factories) {
    const key = `${factory.name}\0${factory.contextName ?? ''}\0${factory.importFrom ?? ''}\0${factory.outputDir ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(factory);
  }
  return result;
}

function resolveQueryClientConfig(
  options: Options,
  userConfig: CodemodUserConfig
): ResolvedCodemodConfig['queryClient'] {
  const jsonQueryClient = userConfig.queryClient ?? {};

  const inReact = resolveEnumOption(
    options['react-query-client'],
    jsonQueryClient.inReact,
    'hook',
    VALID_REACT_QUERY_CLIENT_MODES,
    '--react-query-client'
  );

  const passToHooks = resolveBooleanOption(
    options['pass-query-client-to-hooks'],
    jsonQueryClient.passToHooks,
    false,
    '--pass-query-client-to-hooks'
  );

  const rawCliImport = options['query-client-import'];
  let cliImport: ReturnType<typeof parseQueryClientImportOption> | undefined;
  if (rawCliImport !== undefined && rawCliImport !== false) {
    if (typeof rawCliImport !== 'string' || !rawCliImport.trim()) {
      throw new Error('--query-client-import must be a non-empty string.');
    }
    cliImport = parseQueryClientImportOption(rawCliImport);
  }

  const importFrom = cliImport?.importFrom ?? jsonQueryClient.importFrom;
  const importName =
    cliImport?.importName ?? jsonQueryClient.importName ?? 'queryClient';
  const isDefault = cliImport?.isDefault ?? jsonQueryClient.isDefault ?? false;
  const comment = resolveOptionalComment(
    options['query-client-comment'],
    jsonQueryClient.comment,
    '--query-client-comment'
  );

  return {
    inReact,
    passToHooks,
    ...(importFrom !== undefined ? { importFrom } : {}),
    importName,
    isDefault,
    ...(comment !== undefined ? { comment } : {}),
  };
}

function resolveShimConfig(
  options: Options,
  userConfig: CodemodUserConfig,
  cwd: string,
  configDir: string,
  redocly: RedoclyQraftMetadata | undefined
): ResolvedCodemodConfig['shim'] {
  const rawCliShimPath = options['shim-path'];
  let cliShimPath: string | undefined;
  if (rawCliShimPath !== undefined && rawCliShimPath !== false) {
    if (typeof rawCliShimPath !== 'string' || !rawCliShimPath.trim()) {
      throw new Error('--shim-path must be a non-empty file path.');
    }
    cliShimPath = path.resolve(cwd, rawCliShimPath.trim());
  }

  const jsonShimPath = userConfig.shim?.filePath
    ? path.resolve(configDir, userConfig.shim.filePath)
    : undefined;

  const redoclyShimPath = redocly?.outputDirs[0]
    ? path.join(redocly.outputDirs[0], 'qraft-migration-shims.ts')
    : undefined;

  const filePath =
    cliShimPath ??
    jsonShimPath ??
    redoclyShimPath ??
    path.resolve(cwd, './src/qraft-migration-shims.ts');

  const importFrom = resolveOptionalComment(
    options['shim-import'],
    userConfig.shim?.importFrom,
    '--shim-import'
  );
  const fileHeader = resolveOptionalFileHeader(
    options['shim-file-header'],
    userConfig.shim?.fileHeader,
    '--shim-file-header'
  );

  return {
    filePath,
    ...(importFrom !== undefined ? { importFrom } : {}),
    ...(fileHeader !== undefined ? { fileHeader } : {}),
  };
}

function resolveOptionalComment(
  cliValue: unknown,
  jsonValue: string | undefined,
  flagName: string
): string | undefined {
  if (cliValue !== undefined && cliValue !== false) {
    if (typeof cliValue !== 'string') {
      throw new Error(
        `Invalid value "${String(cliValue)}" for ${flagName}: expected a string.`
      );
    }
    const trimmed = cliValue.trim();
    return trimmed || undefined;
  }
  if (typeof jsonValue === 'string') {
    const trimmed = jsonValue.trim();
    return trimmed || undefined;
  }
  return undefined;
}

function resolveOptionalFileHeader(
  cliValue: unknown,
  jsonValue: string | undefined,
  flagName: string
): string | undefined {
  if (cliValue !== undefined) {
    if (typeof cliValue !== 'string') {
      throw new Error(
        `Invalid value "${String(cliValue)}" for ${flagName}: expected a string.`
      );
    }
    return cliValue;
  }
  return jsonValue;
}

function resolveEnumOption<T extends string>(
  cliValue: unknown,
  jsonValue: T | undefined,
  defaultValue: T,
  allowed: ReadonlySet<T>,
  flagName: string
): T {
  const candidate =
    cliValue !== undefined && cliValue !== false ? cliValue : jsonValue;
  if (candidate === undefined) {
    return defaultValue;
  }
  if (typeof candidate === 'string' && allowed.has(candidate as T)) {
    return candidate as T;
  }
  throw new Error(
    `Invalid value "${String(candidate)}" for ${flagName}. Expected one of: ${Array.from(allowed).join(', ')}.`
  );
}

function resolveBooleanOption(
  cliValue: unknown,
  jsonValue: boolean | undefined,
  defaultValue: boolean,
  flagName: string
): boolean {
  const candidate = cliValue !== undefined ? cliValue : jsonValue;
  if (candidate === undefined) return defaultValue;
  if (typeof candidate === 'boolean') return candidate;
  if (candidate === 'true' || candidate === '1' || candidate === 1) return true;
  if (candidate === 'false' || candidate === '0' || candidate === 0) {
    return false;
  }
  throw new Error(
    `Invalid boolean value "${String(candidate)}" for ${flagName}.`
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

function splitModuleExportSelector(raw: string): {
  readonly target: string;
  readonly exportKind: ClientModuleExportKind;
  readonly exportName?: string;
} {
  const hashIndex = raw.startsWith('#')
    ? raw.indexOf('#', 1)
    : raw.lastIndexOf('#');
  if (hashIndex <= 0) {
    return { target: raw, exportKind: 'both' };
  }

  const target = raw.slice(0, hashIndex).trim();
  const selector = raw.slice(hashIndex + 1).trim();
  if (!selector || selector === '*' || selector === 'both') {
    return { target, exportKind: 'both' };
  }
  if (selector === 'default') {
    return { target, exportKind: 'default' };
  }
  return { target, exportKind: 'named', exportName: selector };
}

function splitColonPreservingDrive(value: string): string[] {
  const startIndex = /^[A-Za-z]:[\\/]/.test(value) ? 2 : 0;
  const parts: string[] = [];
  let currentStart = 0;

  for (let i = startIndex; i < value.length; i++) {
    if (value[i] === ':') {
      parts.push(value.slice(currentStart, i));
      currentStart = i + 1;
    }
  }
  parts.push(value.slice(currentStart));

  return parts.map((part) => part.trim()).filter(Boolean);
}

function isFileSystemPath(value: string): boolean {
  return (
    value.startsWith('.') ||
    value.startsWith('/') ||
    value.startsWith('\\') ||
    /^[A-Za-z]:[\\/]/.test(value)
  );
}

function getOutputDir(
  qraftConfig: Record<string, unknown> | undefined,
  redoclyDir: string
): string | undefined {
  if (!qraftConfig) return undefined;
  const rawOutputDir = qraftConfig['output-dir'] ?? qraftConfig.o;
  if (typeof rawOutputDir !== 'string' || !rawOutputDir.trim()) {
    return undefined;
  }
  return path.resolve(redoclyDir, rawOutputDir.trim());
}

function normalizeExplicitImportExtension(
  raw: unknown
): ExplicitImportExtension {
  if (raw === true || raw === '.js') return '.js';
  if (raw === '.ts') return '.ts';
  return '';
}

function extractClientFactories(
  raw: unknown,
  outputDir: string | undefined
): ClientFactoryConfig[] {
  if (!raw || raw === false) {
    return [];
  }

  if (typeof raw === 'string') {
    return parseFactoryStringTokens([raw], outputDir);
  }

  if (Array.isArray(raw)) {
    if (raw.every((item) => typeof item === 'string')) {
      return parseFactoryStringTokens(raw, outputDir);
    }
    const factories: ClientFactoryConfig[] = [];
    for (const item of raw) {
      factories.push(...extractClientFactories(item, outputDir));
    }
    return factories;
  }

  if (isPlainObject(raw)) {
    const factories: ClientFactoryConfig[] = [];
    for (const [name, entryConfig] of Object.entries(raw)) {
      if (entryConfig === false || entryConfig === null) continue;
      let contextName: string | undefined;
      if (isPlainObject(entryConfig)) {
        if (
          typeof entryConfig.context === 'string' &&
          entryConfig.context.trim()
        ) {
          contextName = entryConfig.context.trim();
        } else if (
          Array.isArray(entryConfig.context) &&
          typeof entryConfig.context[0] === 'string' &&
          entryConfig.context[0].trim()
        ) {
          contextName = entryConfig.context[0].trim();
        }
      }
      factories.push({
        name,
        ...(contextName ? { contextName } : {}),
        ...(outputDir ? { outputDir } : {}),
      });
    }
    return factories;
  }

  return [];
}

function parseFactoryStringTokens(
  entries: readonly string[],
  outputDir: string | undefined
): ClientFactoryConfig[] {
  const factories: Array<{
    name: string;
    contextName?: string;
    outputDir?: string;
  }> = [];

  for (const entry of entries) {
    for (const token of entry.split(/\s+/).filter(Boolean)) {
      if (!token.includes(':')) {
        factories.push({
          name: token,
          ...(outputDir ? { outputDir } : {}),
        });
      } else if (token.startsWith('context:')) {
        const current = factories[factories.length - 1];
        const contextName = token.slice('context:'.length).trim();
        if (current && contextName) {
          current.contextName = contextName;
        }
      }
    }
  }

  return factories;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
