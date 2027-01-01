import { fileURLToPath, URL } from 'node:url';
import {
  Config,
  CONFIG_FILE_NAMES,
  findConfig,
  getMergedConfig,
  loadConfig,
} from '@redocly/openapi-core';
import { isExpectedCliError, QraftCliError } from './cliErrors.js';

export interface RedoclyHttpHeader {
  matches: string;
  name: string;
  value?: string;
  envVariable?: string;
}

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

interface RedoclyApiWithResolve {
  resolve?: {
    http?: {
      headers?: readonly RedoclyHttpHeader[];
    };
  };
}

/**
 * Extracts resolved HTTP headers from a Redocly configuration for an optional API entry.
 *
 * @returns An array of Redocly HTTP header rules for remote schema fetching, with
 * API-level rules appended after root-level rules so API-specific headers take precedence.
 * @remarks `@redocly/openapi-core`'s `getMergedConfig` does not merge `apis[apiName].resolve`,
 * so API-level `resolve.http.headers` are read explicitly and combined with root-level rules.
 */
export function getRedoclyResolveHttpHeaders(
  redoc: Config,
  apiName?: string
): RedoclyHttpHeader[] {
  const mergedConfig = getMergedConfig(redoc, apiName);
  const rootHeaders = mergedConfig.resolve?.http?.headers ?? [];
  const apiHeaders = apiName
    ? ((redoc.apis?.[apiName] as RedoclyApiWithResolve | undefined)?.resolve
        ?.http?.headers ?? [])
    : [];

  return [...rootHeaders, ...apiHeaders].map((header) => ({
    matches: header.matches,
    name: header.name,
    ...(header.value !== undefined ? { value: header.value } : {}),
    ...(header.envVariable !== undefined
      ? { envVariable: header.envVariable }
      : {}),
  }));
}
