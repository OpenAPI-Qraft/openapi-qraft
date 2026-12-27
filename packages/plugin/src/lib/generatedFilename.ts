import { InvalidArgumentError } from 'commander';

const INVALID_FLAT_FILENAME_CHARS_REGEX = /[\\/\0]/;
const TYPESCRIPT_EXTENSION_REGEX = /(?:\.d)?\.ts$/;

/**
 * Checks whether a filename is a non-empty flat path segment without
 * path separators, NUL bytes, or `.` / `..` traversal segments.
 *
 * @returns `true` if `filename` is a valid flat filename segment.
 */
export function isFlatFilenameSegment(filename: string): boolean {
  return (
    filename.length > 0 &&
    filename !== '.' &&
    filename !== '..' &&
    !INVALID_FLAT_FILENAME_CHARS_REGEX.test(filename)
  );
}

/**
 * Checks whether a filename ends with a lowercase TypeScript file extension (`.ts` or `.d.ts`).
 *
 * @returns `true` if `filename` ends with `.ts` or `.d.ts`.
 */
export function isTypeScriptFileName(filename: string): boolean {
  return TYPESCRIPT_EXTENSION_REGEX.test(filename);
}

/**
 * Removes a trailing lowercase `.d.ts` or `.ts` extension from a filename.
 *
 * @returns The filename without its trailing TypeScript extension.
 */
export function stripTypeScriptExtension(filename: string): string {
  return filename.replace(TYPESCRIPT_EXTENSION_REGEX, '');
}

/**
 * Creates a Commander option parser for schema types filename flags
 * (such as `--openapi-types-file-name` and `--asyncapi-types-file-name`).
 *
 * @returns A parser function that validates and returns the filename.
 * @throws {InvalidArgumentError} When the filename contains NUL bytes, does not end with `.ts` or `.d.ts`, includes path separators, or starts with `.`.
 */
export function createSchemaTypesFileNameOptionParser(
  schemaLabel: string
): (value: string) => string {
  return (value: string): string => {
    if (value.includes('\0')) {
      throw new InvalidArgumentError(
        `${schemaLabel} Schema types file name must not contain null bytes`
      );
    }

    if (!isTypeScriptFileName(value)) {
      throw new InvalidArgumentError(
        `${schemaLabel} Schema types file name must end with ".ts" or ".d.ts"`
      );
    }

    if (value.includes('/') || value.includes('\\')) {
      throw new InvalidArgumentError(
        `${schemaLabel} Schema types file name must not include path`
      );
    }

    if (value.startsWith('.')) {
      throw new InvalidArgumentError(
        `${schemaLabel} Schema types file name must not start with "."`
      );
    }

    return value;
  };
}
