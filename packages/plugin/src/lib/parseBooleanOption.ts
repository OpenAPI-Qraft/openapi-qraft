import { InvalidArgumentError } from 'commander';

/**
 * Parses an optional CLI boolean argument (`"true"` or `"false"`, case-insensitive).
 *
 * @returns The parsed boolean value.
 * @throws {InvalidArgumentError} When the argument is neither `"true"` nor `"false"`.
 */
export function parseBooleanOption(arg: string): boolean {
  const normalized = arg.toLowerCase();

  if (normalized === 'true') {
    return true;
  }

  if (normalized === 'false') {
    return false;
  }

  throw new InvalidArgumentError(
    `Expected "true" or "false", received "${arg}".`
  );
}
