import type { CreateAPIClientFnOptions } from '../ts-factory/getIndexFactory.js';
import { CommanderError } from 'commander';
import { getBrandedClientOptionsTypeNames } from '../ts-factory/getCreateAPIClientOptionsFactory.js';
import { parseOptionSubValues } from './parseOptionSubValues.js';

export const DEFAULT_API_CLIENT_OPTIONS_FN_NAME = 'createAPIClientOptions';
export const DEFAULT_API_CLIENT_OPTIONS_FN_FILENAME =
  'create-api-client-options';
export const BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET = `${DEFAULT_API_CLIENT_OPTIONS_FN_NAME} filename:${DEFAULT_API_CLIENT_OPTIONS_FN_FILENAME}`;

export const ALL_BRANDABLE_OPTION_PROPERTIES = [
  'requestFn',
  'baseUrl',
  'queryClient',
] as const;

export type BrandableOptionProperty =
  (typeof ALL_BRANDABLE_OPTION_PROPERTIES)[number];

export type CreateAPIClientOptionsFnOptions = {
  filename: string;
  brand: BrandableOptionProperty[];
};

export type CreateAPIClientOptionsFnEntry = [
  functionName: string,
  value: CreateAPIClientOptionsFnOptions,
];

export type CreateAPIClientOptionsFnArg = [
  functionName: string,
  value: {
    filename?: string[];
    brand?: string[];
  },
];

export type CreateAPIClientFnArg = [
  functionName: string,
  value: {
    services?: Array<'all' | 'none'>;
    callbacks?: string[];
    filename?: string[];
    context?: string[];
    optionsFn?: string[];
  },
];

const JS_IDENTIFIER_REGEX = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

// Strict-mode reserved keywords and literals cannot be used as exported function identifiers.
const RESERVED_JS_IDENTIFIERS = new Set([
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

const VALID_OPTIONS_FN_SUB_OPTIONS = new Set(['filename', 'brand']);
const VALID_BRAND_TOKENS = new Set<string>([
  'all',
  ...ALL_BRANDABLE_OPTION_PROPERTIES,
]);

/**
 * Checks whether a string is a valid non-reserved ECMAScript identifier.
 */
export function isValidJsIdentifier(value: string): boolean {
  return JS_IDENTIFIER_REGEX.test(value) && !RESERVED_JS_IDENTIFIERS.has(value);
}

/**
 * Parses `--create-api-client-options-fn [functionName] [options...]` values incrementally.
 */
export function parseCreateApiClientOptionsFn(
  value: string,
  previous: unknown
): CreateAPIClientOptionsFnArg[] {
  const previousEntries = Array.isArray(previous)
    ? (previous as CreateAPIClientOptionsFnArg[])
    : undefined;

  if (value === BARE_CREATE_API_CLIENT_OPTIONS_FN_PRESET) {
    const bareEntry: CreateAPIClientOptionsFnArg = [
      DEFAULT_API_CLIENT_OPTIONS_FN_NAME,
      { filename: [DEFAULT_API_CLIENT_OPTIONS_FN_FILENAME] },
    ];
    return previousEntries ? [...previousEntries, bareEntry] : [bareEntry];
  }

  const colonIndex = value.indexOf(':');

  if (colonIndex !== -1) {
    if (value.indexOf(':', colonIndex + 1) !== -1) {
      throw new CommanderError(
        1,
        'ERR_INVALID_SUB_OPTION_VALUE',
        `Invalid sub-option value '${value}' for --create-api-client-options-fn.`
      );
    }

    const subOptionName = value.slice(0, colonIndex);
    if (!VALID_OPTIONS_FN_SUB_OPTIONS.has(subOptionName)) {
      throw new CommanderError(
        1,
        'ERR_UNKNOWN_SUB_OPTION',
        `Unknown sub-option '${subOptionName}' for --create-api-client-options-fn. Supported sub-options: filename, brand.`
      );
    }

    // Seed default bare entry when sub-options are provided without an explicit functionName.
    const seedEntries: CreateAPIClientOptionsFnArg[] = previousEntries?.length
      ? previousEntries
      : [
          [
            DEFAULT_API_CLIENT_OPTIONS_FN_NAME,
            { filename: [DEFAULT_API_CLIENT_OPTIONS_FN_FILENAME] },
          ],
        ];

    const nextValue = parseOptionSubValues(value, seedEntries);
    const lastOptionConfig = nextValue.at(-1)?.[1];

    if (!lastOptionConfig) {
      throw new CommanderError(
        1,
        'ERR_INVALID_SUB_OPTION_VALUE',
        `Invalid sub-option value: ${value}`
      );
    }

    if (Array.isArray(lastOptionConfig.filename)) {
      validateFilenameValues(
        lastOptionConfig.filename,
        '--create-api-client-options-fn'
      );
    }

    if (Array.isArray(lastOptionConfig.brand)) {
      resolveBrandProperties(lastOptionConfig.brand);
    }

    return nextValue;
  }

  validateOptionsFnName(value);

  return parseOptionSubValues(value, previousEntries);
}

/**
 * Normalizes and validates `--create-api-client-options-fn` and `--create-api-client-fn` entries,
 * resolves auto-wiring between options functions and clients, and checks naming/filename collisions.
 */
export function normalizeAndValidateClientOptions({
  createApiClientFn,
  createApiClientOptionsFn,
}: {
  createApiClientFn: CreateAPIClientFnArg[];
  createApiClientOptionsFn?: CreateAPIClientOptionsFnArg[];
}): {
  createApiClientFn: Array<
    [functionName: string, value: CreateAPIClientFnOptions]
  >;
  createApiClientOptionsFn: CreateAPIClientOptionsFnEntry[];
} {
  const normalizedOptionsFnEntries = normalizeOptionsFnEntries(
    createApiClientOptionsFn ?? []
  );
  const optionsFnNames = new Set(
    normalizedOptionsFnEntries.map(([name]) => name)
  );

  const normalizedClients = normalizeClientFnEntries(
    createApiClientFn,
    normalizedOptionsFnEntries,
    optionsFnNames
  );

  validateContextOptionsFnConsistency(normalizedClients);
  validateUniqueGeneratedFilenames(
    normalizedOptionsFnEntries,
    normalizedClients
  );
  validateUniqueExportedSymbols(normalizedOptionsFnEntries, normalizedClients);

  return {
    createApiClientFn: normalizedClients,
    createApiClientOptionsFn: normalizedOptionsFnEntries,
  };
}

function validateOptionsFnName(functionName: string): void {
  if (functionName === 'none') {
    throw new CommanderError(
      1,
      'ERR_INVALID_OPTIONS_FN_NAME',
      `Invalid function name 'none' for --create-api-client-options-fn. 'none' is reserved for disabling options wiring via optionsFn:none.`
    );
  }

  if (!isValidJsIdentifier(functionName)) {
    throw new CommanderError(
      1,
      'ERR_INVALID_OPTIONS_FN_NAME',
      `Invalid function name '${functionName}' for --create-api-client-options-fn. Function name must be a valid JavaScript identifier.`
    );
  }
}

function validateFilenameSegment(filename: string, label: string): void {
  if (
    filename.length === 0 ||
    filename === '.' ||
    filename === '..' ||
    /[\\/\0]/.test(filename)
  ) {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILENAME',
      `Invalid filename '${filename}' for ${label}. Filename must be a flat path segment without path separators or '.'/'..' segments.`
    );
  }
}

function validateFilenameValues(
  filenameValues: string[],
  optionFlag: string
): string {
  if (filenameValues.length === 0) {
    throw new CommanderError(
      1,
      'ERR_INVALID_FILENAME',
      `Provide a non-empty filename for the ${optionFlag} option`
    );
  }

  if (filenameValues.length > 1) {
    throw new CommanderError(
      1,
      'ERR_MULTIPLE_FILENAMES',
      `Provide only one filename for the ${optionFlag} option`
    );
  }

  const filename = filenameValues[0];
  if (!isReservedGeneratedFilename(normalizeFilenameKey(filename))) {
    validateFilenameSegment(filename, `the ${optionFlag} option`);
  }

  return filename;
}

export function validateOptionsFnSubOptionValues(
  optionsFnValues: string[],
  clientFunctionName?: string
): string {
  const clientLabel = clientFunctionName ? ` '${clientFunctionName}'` : '';

  if (optionsFnValues.length === 0) {
    throw new CommanderError(
      1,
      'ERR_INVALID_OPTIONS_FN',
      `Provide an options function name or 'none' for optionsFn in --create-api-client-fn${clientLabel}.`
    );
  }

  if (optionsFnValues.length > 1) {
    throw new CommanderError(
      1,
      'ERR_MULTIPLE_OPTIONS_FN',
      `Provide only one optionsFn for --create-api-client-fn${clientLabel}.`
    );
  }

  return optionsFnValues[0];
}

function resolveBrandProperties(
  brandValues?: string[]
): BrandableOptionProperty[] {
  if (brandValues === undefined) {
    return [...ALL_BRANDABLE_OPTION_PROPERTIES];
  }

  if (brandValues.length === 0) {
    throw new CommanderError(
      1,
      'ERR_INVALID_BRAND_OPTION',
      `Invalid empty 'brand' sub-option in --create-api-client-options-fn. Expected 'all' or a comma-separated list of: ${ALL_BRANDABLE_OPTION_PROPERTIES.join(', ')}.`
    );
  }

  const invalidToken = brandValues.find(
    (token) => !VALID_BRAND_TOKENS.has(token)
  );
  if (invalidToken !== undefined) {
    throw new CommanderError(
      1,
      'ERR_INVALID_BRAND_OPTION',
      `Invalid brand property '${invalidToken}' in --create-api-client-options-fn. Allowed values: all, ${ALL_BRANDABLE_OPTION_PROPERTIES.join(', ')}.`
    );
  }

  if (brandValues.includes('all')) {
    return [...ALL_BRANDABLE_OPTION_PROPERTIES];
  }

  return [...new Set(brandValues)] as BrandableOptionProperty[];
}

function normalizeOptionsFnEntries(
  entries: CreateAPIClientOptionsFnArg[]
): CreateAPIClientOptionsFnEntry[] {
  const seenNames = new Set<string>();
  const normalized: CreateAPIClientOptionsFnEntry[] = [];

  for (const [functionName, rawOptions] of entries) {
    validateOptionsFnName(functionName);

    if (seenNames.has(functionName)) {
      throw new CommanderError(
        1,
        'ERR_DUPLICATE_OPTIONS_FN_NAME',
        `Duplicate --create-api-client-options-fn function name '${functionName}'. Each options function must have a unique function name.`
      );
    }
    seenNames.add(functionName);

    const filename =
      rawOptions.filename !== undefined
        ? validateFilenameValues(
            rawOptions.filename,
            '--create-api-client-options-fn'
          )
        : functionName;

    const brand = resolveBrandProperties(rawOptions.brand);

    normalized.push([functionName, { filename, brand }]);
  }

  return normalized;
}

function resolveClientOptionsFn(
  clientFunctionName: string,
  explicitOptionsFnValues: string[] | undefined,
  normalizedOptionsFnEntries: CreateAPIClientOptionsFnEntry[],
  optionsFnNames: Set<string>
): string | undefined {
  if (explicitOptionsFnValues !== undefined) {
    const explicitOptionsFn = validateOptionsFnSubOptionValues(
      explicitOptionsFnValues,
      clientFunctionName
    );
    if (explicitOptionsFn === 'none') {
      return undefined;
    }

    if (!optionsFnNames.has(explicitOptionsFn)) {
      const configuredList =
        normalizedOptionsFnEntries.length > 0
          ? ` Configured options functions: ${normalizedOptionsFnEntries.map(([name]) => name).join(', ')}.`
          : ' No --create-api-client-options-fn functions are configured.';

      throw new CommanderError(
        1,
        'ERR_UNKNOWN_OPTIONS_FN',
        `Unknown optionsFn '${explicitOptionsFn}' in --create-api-client-fn '${clientFunctionName}'.${configuredList} Use 'none' to disable options wiring.`
      );
    }

    return explicitOptionsFn;
  }

  if (normalizedOptionsFnEntries.length === 0) {
    return undefined;
  }

  if (normalizedOptionsFnEntries.length === 1) {
    return normalizedOptionsFnEntries[0][0];
  }

  throw new CommanderError(
    1,
    'ERR_AMBIGUOUS_OPTIONS_FN',
    `Multiple --create-api-client-options-fn functions are configured (${normalizedOptionsFnEntries.map(([name]) => name).join(', ')}). Specify 'optionsFn:<functionName>' or 'optionsFn:none' for --create-api-client-fn '${clientFunctionName}'.`
  );
}

function normalizeClientFnEntries(
  entries: CreateAPIClientFnArg[],
  normalizedOptionsFnEntries: CreateAPIClientOptionsFnEntry[],
  optionsFnNames: Set<string>
): Array<[functionName: string, value: CreateAPIClientFnOptions]> {
  return entries.map(([functionName, rawValue]) => {
    if (!isValidJsIdentifier(functionName)) {
      throw new CommanderError(
        1,
        'ERR_INVALID_CLIENT_FN_NAME',
        `Invalid function name '${functionName}' for --create-api-client-fn. Function name must be a valid JavaScript identifier.`
      );
    }

    const resolvedOptionsFn = resolveClientOptionsFn(
      functionName,
      rawValue.optionsFn,
      normalizedOptionsFnEntries,
      optionsFnNames
    );

    const filename =
      rawValue.filename !== undefined
        ? ([
            validateFilenameValues(rawValue.filename, '--create-api-client-fn'),
          ] as [string])
        : ([functionName] as [string]);

    const normalizedClientOptions: CreateAPIClientFnOptions = {
      services: (rawValue.services ?? ['all']) as ['all' | 'none'],
      callbacks: rawValue.callbacks ?? ['all'],
      filename,
      context:
        rawValue.context !== undefined
          ? (rawValue.context as [string])
          : undefined,
      ...(resolvedOptionsFn !== undefined
        ? { optionsFn: resolvedOptionsFn }
        : {}),
    };

    return [functionName, normalizedClientOptions];
  });
}

function validateContextOptionsFnConsistency(
  normalizedClients: Array<
    [functionName: string, value: CreateAPIClientFnOptions]
  >
): void {
  const contextToOptionsFn = new Map<string, string | undefined>();

  for (const [, clientOptions] of normalizedClients) {
    const contextName = clientOptions.context?.[0];
    if (!contextName) {
      continue;
    }

    if (!contextToOptionsFn.has(contextName)) {
      contextToOptionsFn.set(contextName, clientOptions.optionsFn);
      continue;
    }

    const previousOptionsFn = contextToOptionsFn.get(contextName);
    if (previousOptionsFn !== clientOptions.optionsFn) {
      throw new CommanderError(
        1,
        'ERR_CONFLICTING_CONTEXT_OPTIONS_FN',
        `Context '${contextName}' is shared by multiple --create-api-client-fn entries with different optionsFn settings ('${previousOptionsFn ?? 'none'}' vs '${clientOptions.optionsFn ?? 'none'}').`
      );
    }
  }
}

const RESERVED_INDEX_EXPORTS = ['services', 'Services'] as const;

function normalizeFilenameKey(filename: string): string {
  return filename
    .replace(/\\/g, '/')
    .replace(/^\.\/+/, '')
    .toLowerCase();
}

function isReservedGeneratedFilename(normalizedFilename: string): boolean {
  return (
    normalizedFilename === 'index' ||
    normalizedFilename === 'services' ||
    normalizedFilename.startsWith('services/')
  );
}

function validateUniqueGeneratedFilenames(
  normalizedOptionsFnEntries: CreateAPIClientOptionsFnEntry[],
  normalizedClients: Array<
    [functionName: string, value: CreateAPIClientFnOptions]
  >
): void {
  const filenameSources = new Map<string, string>();
  const useCaseInsensitiveCheck = normalizedOptionsFnEntries.length > 0;

  const registerFilename = (filename: string, sourceDescription: string) => {
    const normalizedKey = useCaseInsensitiveCheck
      ? normalizeFilenameKey(filename)
      : filename;

    if (isReservedGeneratedFilename(normalizeFilenameKey(filename))) {
      throw new CommanderError(
        1,
        'ERR_RESERVED_FILENAME',
        `Reserved generated filename '${filename}' used by ${sourceDescription}. Filenames 'index', 'services', and paths under 'services/' are reserved.`
      );
    }

    validateFilenameSegment(
      filename,
      `generated file from ${sourceDescription}`
    );

    const existingSource = filenameSources.get(normalizedKey);
    if (existingSource) {
      throw new CommanderError(
        1,
        'ERR_DUPLICATE_FILENAME',
        `Duplicate generated filename '${filename}' used by both ${existingSource} and ${sourceDescription}.`
      );
    }
    filenameSources.set(normalizedKey, sourceDescription);
  };

  for (const [functionName, options] of normalizedOptionsFnEntries) {
    registerFilename(
      options.filename,
      `--create-api-client-options-fn '${functionName}'`
    );
  }

  for (const [functionName, clientOptions] of normalizedClients) {
    registerFilename(
      clientOptions.filename[0],
      `--create-api-client-fn '${functionName}'`
    );
  }

  const uniqueContextNames = new Set(
    normalizedClients
      .map(([, clientOptions]) => clientOptions.context?.[0])
      .filter((contextName): contextName is string => Boolean(contextName))
  );

  for (const contextName of uniqueContextNames) {
    registerFilename(contextName, `context '${contextName}'`);
  }
}

function validateUniqueExportedSymbols(
  normalizedOptionsFnEntries: CreateAPIClientOptionsFnEntry[],
  normalizedClients: Array<
    [functionName: string, value: CreateAPIClientFnOptions]
  >
): void {
  if (normalizedOptionsFnEntries.length === 0) {
    return;
  }

  const exportedSymbols = new Map<string, string>();

  for (const reservedExport of RESERVED_INDEX_EXPORTS) {
    exportedSymbols.set(
      reservedExport,
      `reserved index.ts export '${reservedExport}'`
    );
  }

  for (const [functionName] of normalizedClients) {
    if (!exportedSymbols.has(functionName)) {
      exportedSymbols.set(
        functionName,
        `--create-api-client-fn '${functionName}'`
      );
    }
  }

  const uniqueContextNames = new Set(
    normalizedClients
      .map(([, clientOptions]) => clientOptions.context?.[0])
      .filter((contextName): contextName is string => Boolean(contextName))
  );

  for (const contextName of uniqueContextNames) {
    if (!exportedSymbols.has(contextName)) {
      exportedSymbols.set(contextName, `context '${contextName}'`);
    }
  }

  const registerSymbol = (symbolName: string, sourceDescription: string) => {
    const existingSource = exportedSymbols.get(symbolName);
    if (existingSource) {
      throw new CommanderError(
        1,
        'ERR_DUPLICATE_EXPORT_SYMBOL',
        `Duplicate exported symbol '${symbolName}' in index.ts used by both ${existingSource} and ${sourceDescription}.`
      );
    }
    exportedSymbols.set(symbolName, sourceDescription);
  };

  for (const [functionName] of normalizedOptionsFnEntries) {
    registerSymbol(
      functionName,
      `--create-api-client-options-fn '${functionName}'`
    );
  }

  for (const [functionName, options] of normalizedOptionsFnEntries) {
    const { exportedInterfaceNames } = getBrandedClientOptionsTypeNames(
      functionName,
      options.brand
    );

    for (const interfaceName of exportedInterfaceNames) {
      registerSymbol(
        interfaceName,
        `branded type '${interfaceName}' from --create-api-client-options-fn '${functionName}'`
      );
    }
  }
}
