import { isPlainObject } from './merge-traits.js';

export interface MultiFormatSchemaObject {
  schemaFormat: string;
  schema: unknown;
  [key: `x-${string}`]: unknown;
}

export type UnwrappedMultiFormatSchema =
  | { supported: true; schema: unknown }
  | { supported: false };

const SUPPORTED_SCHEMA_FORMAT_MEDIA_TYPES = new Set([
  'application/vnd.aai.asyncapi',
  'application/vnd.aai.asyncapi+json',
  'application/vnd.aai.asyncapi+yaml',
  'application/schema+json',
  'application/schema+yaml',
  'application/vnd.oai.openapi',
  'application/vnd.oai.openapi+json',
  'application/vnd.oai.openapi+yaml',
]);

/**
 * Checks whether an unknown value is an AsyncAPI 3.0 Multi-Format Schema Object
 * containing a string `schemaFormat` and a `schema` property.
 *
 * @returns `true` if `value` is a Multi-Format Schema Object; `false` otherwise.
 */
export function isMultiFormatSchemaObject(
  value: unknown
): value is MultiFormatSchemaObject {
  return (
    isPlainObject(value) &&
    typeof value.schemaFormat === 'string' &&
    'schema' in value
  );
}

/**
 * Checks whether a Multi-Format Schema Object's `schemaFormat` MIME type is supported
 * by the JSON Schema / AsyncAPI Schema / OpenAPI Schema transformer.
 *
 * @returns `true` for AsyncAPI, JSON Schema, and OpenAPI schema media types (case-insensitive,
 * ignoring optional `;version=...` parameters); `false` for other formats such as Avro or XML.
 */
export function isSupportedSchemaFormat(schemaFormat: string): boolean {
  const mediaType = schemaFormat.split(';', 1)[0].trim().toLowerCase();
  return SUPPORTED_SCHEMA_FORMAT_MEDIA_TYPES.has(mediaType);
}

/**
 * Unwraps a Multi-Format Schema Object when its `schemaFormat` is supported.
 *
 * @returns `{ supported: true, schema }` for supported formats, or `{ supported: false }` otherwise.
 */
export function unwrapMultiFormatSchema(
  value: MultiFormatSchemaObject
): UnwrappedMultiFormatSchema {
  if (isSupportedSchemaFormat(value.schemaFormat)) {
    return { supported: true, schema: value.schema };
  }

  return { supported: false };
}
