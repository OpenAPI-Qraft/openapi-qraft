import { fileURLToPath, URL } from 'node:url';
import {
  Config,
  CONFIG_FILE_NAMES,
  findConfig,
  getMergedConfig,
  loadConfig,
} from '@redocly/openapi-core';
import { isExpectedCliError, QraftCliError } from './cliErrors.js';

export type RedoclyHttpHeader =
  | {
      matches: string;
      name: string;
      value: string;
      envVariable?: undefined;
    }
  | {
      matches: string;
      name: string;
      envVariable: string;
      value?: undefined;
    };

/**
 * Loads Redocly config from the default config file:
 * 'redocly.yaml', 'redocly.yml', '.redocly.yaml', '.redocly.yml'
 *
 * @returns The loaded Redocly `Config`.
 * @throws {QraftCliError} When the Redocly config file cannot be found or loaded.
 */
export async function loadRedoclyConfig(
  configPath: null | undefined | true,
  cwd: URL
): Promise<Config>;
/**
 * Loads Redocly config from the specified path or from the default config file.
 *
 * @returns The loaded Redocly `Config`.
 * @throws {QraftCliError} When the Redocly config file cannot be found or loaded.
 */
export async function loadRedoclyConfig(
  configPath: string,
  cwd: URL
): Promise<Config>;
/**
 * Loads Redocly config from the specified path or discovers the default config file when `configPath` is `true` or omitted.
 *
 * @returns The loaded Redocly `Config`.
 * @throws {QraftCliError} When the Redocly config file cannot be found or loaded.
 */
export async function loadRedoclyConfig(
  configPath: string | null | undefined | true,
  cwd: URL
): Promise<Config>;
export async function loadRedoclyConfig(
  configPath: string | null | undefined | true,
  cwd: URL
): Promise<Config> {
  const normalizedConfigPath =
    typeof configPath === 'string'
      ? configPath
      : findConfig(fileURLToPath(cwd));

  if (!normalizedConfigPath) {
    throw new QraftCliError(
      typeof configPath === 'string'
        ? `Could not find Redocly config file at ${configPath} (check --redocly)`
        : `Could not find Redocly config file in ${cwd}. Searched in: ${CONFIG_FILE_NAMES.join(', ')}`,
      { code: 'INVALID_REDOCLY_CONFIG_PATH' }
    );
  }

  try {
    return await loadConfig({
      configPath: normalizedConfigPath,
    });
  } catch (error) {
    if (isExpectedCliError(error)) {
      throw error;
    }

    throw new QraftCliError(
      `Failed to load Redocly config file "${normalizedConfigPath}" (check --redocly): ${error instanceof Error ? error.message : String(error)}`,
      { code: 'INVALID_REDOCLY_CONFIG', cause: error }
    );
  }
}

/**
 * Merges a Redocly configuration for an optional API entry, including per-API
 * `resolve.http.headers` which `@redocly/openapi-core`'s `getMergedConfig` omits.
 *
 * @returns A Redocly `Config` whose `resolve.http.headers` combines root-level and
 * API-level rules (with API-level rules appended last so they take precedence).
 * @remarks Does not mutate the input `redoc` instance.
 */
export function getMergedRedoclyConfig(
  redoc: Config,
  apiName?: string
): Config {
  const mergedConfig = getMergedConfig(redoc, apiName);
  if (!apiName) {
    return mergedConfig;
  }

  const rootHeaders = normalizeRedoclyHttpHeaders(
    redoc.resolve?.http?.headers ?? mergedConfig.resolve?.http?.headers
  );
  const apiHeaders = getApiResolveHttpHeaders(redoc, apiName);
  const customFetch =
    mergedConfig.resolve?.http?.customFetch ?? redoc.resolve?.http?.customFetch;

  const combinedHeaders = [...rootHeaders, ...apiHeaders].map(
    cloneRedoclyHttpHeader
  );

  mergedConfig.resolve = {
    ...mergedConfig.resolve,
    http: {
      ...mergedConfig.resolve?.http,
      headers: combinedHeaders,
      ...(customFetch ? { customFetch } : {}),
    },
  };
  mergedConfig.rawConfig = {
    ...mergedConfig.rawConfig,
    resolve: {
      ...mergedConfig.rawConfig?.resolve,
      http: {
        ...mergedConfig.rawConfig?.resolve?.http,
        headers: combinedHeaders.map(cloneRedoclyHttpHeader),
      },
    },
  };

  return mergedConfig;
}

/**
 * Extracts resolved HTTP headers from a Redocly configuration for an optional API entry.
 *
 * @returns An array of Redocly HTTP header rules for remote schema fetching, with
 * API-level rules appended after root-level rules so API-specific headers take precedence.
 * @remarks Delegates to `getMergedRedoclyConfig` so OpenAPI and AsyncAPI plugins share
 * identical root + per-API `resolve.http.headers` merging.
 */
export function getRedoclyResolveHttpHeaders(
  redoc: Config,
  apiName?: string
): RedoclyHttpHeader[] {
  const mergedConfig = getMergedRedoclyConfig(redoc, apiName);
  return normalizeRedoclyHttpHeaders(mergedConfig.resolve?.http?.headers).map(
    cloneRedoclyHttpHeader
  );
}

function getApiResolveHttpHeaders(
  redoc: Config,
  apiName: string
): RedoclyHttpHeader[] {
  const apiEntry: unknown = redoc.apis?.[apiName];
  if (!isPlainRecord(apiEntry)) {
    return [];
  }

  const resolve = apiEntry.resolve;
  if (!isPlainRecord(resolve)) {
    return [];
  }

  const http = resolve.http;
  if (!isPlainRecord(http)) {
    return [];
  }

  return normalizeRedoclyHttpHeaders(http.headers);
}

function normalizeRedoclyHttpHeaders(headers: unknown): RedoclyHttpHeader[] {
  if (!Array.isArray(headers)) {
    return [];
  }

  return headers.filter(isRedoclyHttpHeader);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRedoclyHttpHeader(value: unknown): value is RedoclyHttpHeader {
  if (!isPlainRecord(value)) {
    return false;
  }

  if (typeof value.matches !== 'string' || typeof value.name !== 'string') {
    return false;
  }

  return (
    typeof value.envVariable === 'string' || typeof value.value === 'string'
  );
}

function cloneRedoclyHttpHeader(header: RedoclyHttpHeader): RedoclyHttpHeader {
  if (header.envVariable !== undefined) {
    return {
      matches: header.matches,
      name: header.name,
      envVariable: header.envVariable,
    };
  }

  return {
    matches: header.matches,
    name: header.name,
    value: header.value,
  };
}
