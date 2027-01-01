import type { AsyncAPISchemaObject } from '@qraft/asyncapi-plugin';
import type { AsyncAPITSOptions } from './types.js';
import asyncapiTS, { astToString } from './asyncapi.js';

export function generateSchemaTypes(
  schema: AsyncAPISchemaObject,
  {
    silent,
    args,
  }: {
    silent: boolean;
    args: Omit<AsyncAPITSOptions, 'silent' | 'transform' | 'postTransform'>;
  }
): string {
  const ast = asyncapiTS(schema, {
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
