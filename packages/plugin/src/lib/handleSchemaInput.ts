import type { Ora } from 'ora';
import process from 'node:process';
import { URL } from 'node:url';
import { QraftCliError } from './cliErrors.js';

/**
 * Validates Schema's `input` and return `Readable` stream or `URL`
 * @throws {QraftCliError} if input is invalid
 */
export function handleSchemaInput(
  input: unknown,
  cwd: URL,
  _spinner: Ora,
  schemaName: string
) {
  if (!input) {
    /**
     * Handle `stdin`, if no input file is provided
     * @example
     * ```bash
     * cat schema.json | script.js
     * ```
     */
    if (process.stdin.isTTY) {
      throw new QraftCliError(
        `Input file not found or stdin is empty. Please specify \`input\` argument or pipe ${schemaName} to stdin.`,
        { code: 'ERR_INVALID_INPUT' }
      );
    }

    return process.stdin;
  }

  /**
   * Handle single file
   * @example
   * ```bash
   * script.js schema.json
   * ```
   */

  if (typeof input !== 'string') {
    throw new QraftCliError(
      'Invalid input. Please specify a single file or URL.',
      { code: 'ERR_INVALID_INPUT' }
    );
  }

  // throw error on glob
  if (input.includes('*')) {
    throw new QraftCliError(
      'Globbing is not supported. Please specify a single file or URL.',
      { code: 'ERR_INVALID_INPUT' }
    );
  }

  return new URL(input, cwd);
}
