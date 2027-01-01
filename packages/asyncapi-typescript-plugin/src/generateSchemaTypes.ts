import type { AsyncAPITSInput } from './asyncapi.js';
import type { AsyncAPITSOptions } from './types.js';
import asyncapiTS, { astToString } from './asyncapi.js';

export function generateSchemaTypes(
  input: AsyncAPITSInput,
  {
    silent,
    args,
  }: {
    silent: boolean;
    args: Omit<AsyncAPITSOptions, 'silent' | 'transform' | 'postTransform'>;
  }
): string {
  const ast = asyncapiTS(input, {
    alphabetize: args.alphabetize,
    additionalProperties: args.additionalProperties,
    defaultNonNullable: args.defaultNonNullable,
    emptyObjectsUnknown: args.emptyObjectsUnknown,
    enum: args.enum,
    enumValues: args.enumValues,
    dedupeEnums: args.dedupeEnums,
    excludeDeprecated: args.excludeDeprecated,
    exportType: args.exportType,
    immutable: args.immutable,
    propertiesRequiredByDefault: args.propertiesRequiredByDefault,
    refMetadata: args.refMetadata,
    silent,
  });

  return astToString(ast);
}
