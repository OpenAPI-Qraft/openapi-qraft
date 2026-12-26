import { fileURLToPath, URL } from 'node:url';
import {
  Config,
  CONFIG_FILE_NAMES,
  findConfig,
  loadConfig,
} from '@redocly/openapi-core';
import { isExpectedCliError, QraftCliError } from './cliErrors.js';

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
