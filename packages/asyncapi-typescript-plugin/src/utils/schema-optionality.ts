import type {
  AsyncAPIContext,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import { parseLocalJsonPointer } from './local-pointer.js';
import { isPlainObject, isReferenceObject } from './merge-traits.js';
import {
  isMultiFormatSchemaObject,
  unwrapMultiFormatSchema,
} from './multi-format-schema.js';

type OptionalObjectKind = 'object' | 'constraint' | 'invalid';

/**
 * Determines whether a message payload or headers schema represents an object
 * whose properties are all optional.
 *
 * @returns `true` only for object schemas with no required properties; `false` otherwise.
 */
export function areAllPropertiesOptional(
  schema: SchemaObject | ReferenceObject,
  ctx: AsyncAPIContext
): boolean {
  return inspectOptionalObjectSchema(schema, ctx, new Set()) === 'object';
}

/**
 * Determines whether a property `propertyName` declared inside `parentSchema.properties`
 * is emitted as required (without `?`) under the active generator options.
 *
 * @returns `true` when the property is required via `required`, `--properties-required-by-default`,
 * or `--default-non-nullable` with an explicit `default`; `false` otherwise.
 */
export function isSchemaPropertyRequired(
  parentSchema: { required?: unknown },
  propertyName: string,
  propertySchema: unknown,
  ctx: AsyncAPIContext
): boolean {
  if (
    Array.isArray(parentSchema.required) &&
    parentSchema.required.includes(propertyName)
  ) {
    return true;
  }

  if (parentSchema.required === undefined && ctx.propertiesRequiredByDefault) {
    return true;
  }

  const hasDefault =
    isPlainObject(propertySchema) &&
    'default' in propertySchema &&
    propertySchema.default !== undefined;

  return hasDefault && ctx.defaultNonNullable;
}

/**
 * Determines whether a schema node can emit a TypeScript type containing `null`.
 *
 * @returns `true` when the schema (after following local `$ref`s and unwrapping supported
 * Multi-Format Schema Objects) allows `null`; `false` otherwise.
 */
export function isSchemaNodeNullable(
  schema: unknown,
  ctx: AsyncAPIContext
): boolean {
  return inspectNullableSchema(schema, ctx, new Set());
}

function inspectNullableSchema(
  schema: unknown,
  ctx: AsyncAPIContext,
  visited: ReadonlySet<string>
): boolean {
  if (!isPlainObject(schema)) {
    return false;
  }

  if (isReferenceObject(schema)) {
    const segments = parseLocalJsonPointer(schema.$ref);
    if (!segments) {
      return false;
    }

    const pointerKey = JSON.stringify(segments);
    if (visited.has(pointerKey)) {
      return false;
    }

    const resolved = ctx.resolve<unknown>(schema.$ref);
    if (resolved === undefined) {
      return false;
    }

    const nextVisited = new Set(visited);
    nextVisited.add(pointerKey);
    return inspectNullableSchema(resolved, ctx, nextVisited);
  }

  if (isMultiFormatSchemaObject(schema)) {
    const unwrapped = unwrapMultiFormatSchema(schema);
    if (!unwrapped.supported) {
      return false;
    }
    return inspectNullableSchema(unwrapped.schema, ctx, visited);
  }

  if (schema.nullable === true) {
    return true;
  }

  if (schema.const === null) {
    return true;
  }

  if (schema.type === 'null') {
    return true;
  }

  if (
    Array.isArray(schema.type) &&
    schema.type.some((entry) => entry === 'null' || entry === null)
  ) {
    return true;
  }

  return Array.isArray(schema.enum) && schema.enum.includes(null);
}

function hasRequiredObjectProperty(
  schema: Record<string, unknown>,
  ctx: AsyncAPIContext
): boolean {
  if (Array.isArray(schema.required) && schema.required.length > 0) {
    return true;
  }

  if (
    (isPlainObject(schema.$defs) && Object.keys(schema.$defs).length > 0) ||
    (isPlainObject(schema.definitions) &&
      Object.keys(schema.definitions).length > 0)
  ) {
    return true;
  }

  const properties = isPlainObject(schema.properties)
    ? schema.properties
    : undefined;
  const propertyEntries = properties ? Object.entries(properties) : [];
  if (propertyEntries.length === 0) {
    return false;
  }

  for (const [propertyName, propertySchema] of propertyEntries) {
    if (isSchemaPropertyRequired(schema, propertyName, propertySchema, ctx)) {
      return true;
    }
  }

  return false;
}

function inspectOptionalObjectSchema(
  schema: unknown,
  ctx: AsyncAPIContext,
  visited: ReadonlySet<string>
): OptionalObjectKind {
  if (!isPlainObject(schema)) {
    return 'invalid';
  }

  if (typeof schema.$ref === 'string') {
    const segments = parseLocalJsonPointer(schema.$ref);
    if (!segments) {
      return 'invalid';
    }

    const pointerKey = JSON.stringify(segments);
    if (visited.has(pointerKey)) {
      return 'invalid';
    }

    const resolved = ctx.resolve<SchemaObject | ReferenceObject>(schema.$ref);
    if (!resolved) {
      return 'invalid';
    }

    const nextVisited = new Set(visited);
    nextVisited.add(pointerKey);
    return inspectOptionalObjectSchema(resolved, ctx, nextVisited);
  }

  if (isMultiFormatSchemaObject(schema)) {
    const unwrapped = unwrapMultiFormatSchema(schema);
    if (!unwrapped.supported) {
      return 'invalid';
    }
    return inspectOptionalObjectSchema(unwrapped.schema, ctx, visited);
  }

  if (schema.nullable === true) {
    return 'invalid';
  }

  if ('const' in schema) {
    return 'invalid';
  }

  if (Array.isArray(schema.enum)) {
    return 'invalid';
  }

  if (Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return 'invalid';
  }

  if (Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    return 'invalid';
  }

  if (schema.items !== undefined || schema.prefixItems !== undefined) {
    return 'invalid';
  }

  if (typeof schema.type === 'string' && schema.type !== 'object') {
    return 'invalid';
  }

  if (
    Array.isArray(schema.type) &&
    (schema.type.length === 0 || schema.type.some((item) => item !== 'object'))
  ) {
    return 'invalid';
  }

  if (hasRequiredObjectProperty(schema, ctx)) {
    return 'invalid';
  }

  const isExplicitObject =
    schema.type === 'object' ||
    (Array.isArray(schema.type) &&
      schema.type.every((item) => item === 'object'));
  const hasNonEmptyProperties =
    isPlainObject(schema.properties) &&
    Object.keys(schema.properties).length > 0;
  const isImplicitObject =
    schema.type === undefined &&
    (hasNonEmptyProperties || Boolean(schema.additionalProperties));

  let hasObjectShape = isExplicitObject || isImplicitObject;

  if (Array.isArray(schema.allOf) && schema.allOf.length > 0) {
    for (const branch of schema.allOf) {
      const branchKind = inspectOptionalObjectSchema(branch, ctx, visited);
      if (branchKind === 'invalid') {
        return 'invalid';
      }
      if (branchKind === 'object') {
        hasObjectShape = true;
      }
    }

    return hasObjectShape ? 'object' : 'constraint';
  }

  return hasObjectShape ? 'object' : 'constraint';
}
