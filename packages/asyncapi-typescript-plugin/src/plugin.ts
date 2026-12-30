import { QraftCommand } from '@qraft/asyncapi-plugin';
import { QraftCliError } from '@qraft/plugin';
import { formatFileHeader } from '@qraft/plugin/lib/formatFileHeader';
import { createSchemaTypesFileNameOptionParser } from '@qraft/plugin/lib/generatedFilename';
import { QraftCommandPlugin } from '@qraft/plugin/lib/QraftCommandPlugin';
import { generateSchemaTypes } from './generateSchemaTypes.js';

export const plugin: QraftCommandPlugin<QraftCommand> = {
  setupCommand(command) {
    command
      .description('Generate TypeScript types from an AsyncAPI Document.')
      .option(
        '--asyncapi-types-file-name <path>',
        'AsyncAPI Schema types file name, e.g.: "schema.d.ts"',
        asyncapiTypesFileNameOptionParser,
        'schema.ts'
      )
      .option('--enum', 'Export true TS enums instead of unions')
      .option('--enum-values', 'Export enum values as arrays.')
      .option('--dedupe-enums', 'Dedupe enum types when `--enum` is set')
      .option(
        '-t, --export-type',
        'Export top-level `type` instead of `interface`'
      )
      .option('--immutable', 'Generate readonly types')
      .option(
        '--additional-properties',
        'Treat schema objects as if `additionalProperties: true` is set'
      )
      .option(
        '--empty-objects-unknown',
        'Generate `unknown` instead of `Record<string, never>` for empty objects'
      )
      .option(
        '--default-non-nullable',
        'Set to `false` to ignore default values when generating non-nullable types'
      )
      .option(
        '--properties-required-by-default',
        'Treat schema objects as if `required` is set to all properties by default'
      )
      .option('--alphabetize', 'Sort object keys alphabetically')
      .option('--exclude-deprecated', 'Exclude deprecated fields from types')
      .option(
        '--ref-metadata [bool]',
        'Emit readonly `$refs` key metadata on `operations` and `channels` to preserve channel, message, and server keys from `$ref` pointers.',
        parseBooleanOption,
        true
      )
      .action(
        'asyncapi-typescript',
        async ({ output, args, reporter, document, rawSchema }) => {
          reporter.step('Generating AsyncAPI Document Types...');

          const code = generateSchemaTypes(
            { document, rawSchema },
            {
              args,
              silent: true,
            }
          );

          return [
            {
              file: new URL(args.asyncapiTypesFileName, output.dir),
              code: formatFileHeader(args.fileHeader) + code,
            },
          ];
        }
      );
  },
};

const parseAsyncapiTypesFileName =
  createSchemaTypesFileNameOptionParser('AsyncAPI');

export function asyncapiTypesFileNameOptionParser(value: string): string {
  return parseAsyncapiTypesFileName(value);
}

/**
 * Parses an optional CLI boolean argument (`"true"` or `"false"`, case-insensitive).
 *
 * @returns The parsed boolean value.
 * @throws {QraftCliError} When the argument is neither `"true"` nor `"false"`.
 */
export function parseBooleanOption(arg: string): boolean {
  const normalized = arg.toLowerCase();

  if (normalized === 'true') {
    return true;
  }

  if (normalized === 'false') {
    return false;
  }

  throw new QraftCliError(`Expected "true" or "false", received "${arg}".`, {
    code: 'commander.invalidArgument',
  });
}
