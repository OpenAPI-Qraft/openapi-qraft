import type {
  AsyncAPIContext,
  AsyncAPICorrelationIdObject,
  AsyncAPIMessageObject,
  AsyncAPIMessageTraitObject,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import {
  addJSDocComment,
  createRef,
  QUESTION_TOKEN,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript';
import ts from 'typescript';
import {
  buildLocalRefType,
  createIndexedAccessType,
  extractMessageTraitKeyFromRef,
  parseLocalJsonPointer,
} from '../utils/json-pointer.js';
import {
  createLocationDescriptionType,
  transformLocationDescriptionValue,
} from './location-description.js';
import transformSchemaObject from './schema-object.js';

interface HeadersSource {
  headers: SchemaObject | ReferenceObject;
  traitRef?: string;
}

interface ResolvedMessageTrait {
  trait: AsyncAPIMessageTraitObject;
  ref?: string;
}

function resolveMessageTraits(
  message: AsyncAPIMessageObject,
  ctx: AsyncAPIContext
): ResolvedMessageTrait[] {
  if (!message.traits || !Array.isArray(message.traits)) {
    return [];
  }

  const resolved: ResolvedMessageTrait[] = [];
  for (const trait of message.traits) {
    if (!trait || typeof trait !== 'object') {
      continue;
    }

    if ('$ref' in trait) {
      const resolvedTrait = ctx.resolve<AsyncAPIMessageTraitObject>(trait.$ref);
      if (resolvedTrait) {
        resolved.push({ trait: resolvedTrait, ref: trait.$ref });
      }
      continue;
    }

    resolved.push({ trait });
  }

  return resolved;
}

function getMessageName(
  message: AsyncAPIMessageObject,
  ctx: AsyncAPIContext
): string | undefined {
  if (message.name) {
    return message.name;
  }

  let result: string | undefined;
  for (const { trait } of resolveMessageTraits(message, ctx)) {
    if (trait.name) {
      result = trait.name;
    }
  }

  return result;
}

function getHeadersSource(
  message: AsyncAPIMessageObject,
  ctx: AsyncAPIContext
): HeadersSource | undefined {
  if (message.headers !== undefined) {
    return { headers: message.headers };
  }

  let result: HeadersSource | undefined;
  for (const { trait, ref } of resolveMessageTraits(message, ctx)) {
    if (trait.headers !== undefined) {
      result = { headers: trait.headers, traitRef: ref };
    }
  }

  return result;
}

interface CorrelationIdSource {
  location: string;
  description?: string;
  ref?: string;
}

function getContentType(
  message: AsyncAPIMessageObject,
  ctx: AsyncAPIContext
): string | undefined {
  if (message.contentType) {
    return message.contentType;
  }

  let result: string | undefined;
  for (const { trait } of resolveMessageTraits(message, ctx)) {
    if (trait.contentType) {
      result = trait.contentType;
    }
  }

  if (result) {
    return result;
  }

  return typeof ctx.schema.defaultContentType === 'string' &&
    ctx.schema.defaultContentType
    ? ctx.schema.defaultContentType
    : undefined;
}

function resolveCorrelationId(
  correlationId: AsyncAPICorrelationIdObject | ReferenceObject,
  ctx: AsyncAPIContext
): CorrelationIdSource | undefined {
  if ('$ref' in correlationId) {
    const resolved = ctx.resolve<AsyncAPICorrelationIdObject>(
      correlationId.$ref
    );
    return resolved ? { ...resolved, ref: correlationId.$ref } : undefined;
  }

  return correlationId;
}

function getCorrelationIdSource(
  message: AsyncAPIMessageObject,
  ctx: AsyncAPIContext
): CorrelationIdSource | undefined {
  if (message.correlationId) {
    return resolveCorrelationId(message.correlationId, ctx);
  }

  let result: CorrelationIdSource | undefined;
  for (const { trait } of resolveMessageTraits(message, ctx)) {
    if (trait.correlationId) {
      const resolved = resolveCorrelationId(trait.correlationId, ctx);
      if (resolved) {
        result = resolved;
      }
    }
  }

  return result;
}

type OptionalObjectKind = 'object' | 'constraint' | 'invalid';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasRequiredObjectProperty(
  schema: Record<string, unknown>,
  ctx: AsyncAPIContext
): boolean {
  if (Array.isArray(schema.required) && schema.required.length > 0) {
    return true;
  }

  if (isPlainObject(schema.$defs) && Object.keys(schema.$defs).length > 0) {
    return true;
  }

  const properties = isPlainObject(schema.properties)
    ? schema.properties
    : undefined;
  const propertyValues = properties ? Object.values(properties) : [];
  const hasProperties = propertyValues.length > 0;

  if (
    ctx.propertiesRequiredByDefault &&
    schema.required === undefined &&
    hasProperties
  ) {
    return true;
  }

  if (ctx.defaultNonNullable && hasProperties) {
    for (const prop of propertyValues) {
      if (isPlainObject(prop) && prop.default !== undefined) {
        return true;
      }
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

  if (typeof schema.schemaFormat === 'string' && 'schema' in schema) {
    return 'invalid';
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

export default function transformMessageObject(
  message: AsyncAPIMessageObject,
  options: { path: string; ctx: AsyncAPIContext }
): ts.TypeNode {
  const { path, ctx } = options;
  const members: ts.TypeElement[] = [];

  const messageName = getMessageName(message, ctx);
  if (messageName) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('name'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(messageName)
        )
      )
    );
  }

  if (message.payload !== undefined) {
    let payloadType: ts.TypeNode;

    if (
      isPlainObject(message.payload) &&
      typeof message.payload.$ref === 'string'
    ) {
      payloadType = buildLocalRefType(message.payload.$ref);
    } else {
      payloadType = transformSchemaObject(message.payload as SchemaObject, {
        path: createRef([path, 'payload']),
        ctx,
      });
    }

    const payloadOptional = areAllPropertiesOptional(message.payload, ctx)
      ? QUESTION_TOKEN
      : undefined;

    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('payload'),
        payloadOptional,
        payloadType
      )
    );
  }

  const headersSource = getHeadersSource(message, ctx);
  if (headersSource) {
    let headersType: ts.TypeNode;

    if (headersSource.traitRef) {
      const traitName = extractMessageTraitKeyFromRef(headersSource.traitRef);
      if (traitName) {
        headersType = createIndexedAccessType('components', [
          'messageTraits',
          traitName,
          'headers',
        ]);
      } else {
        headersType = ts.factory.createKeywordTypeNode(
          ts.SyntaxKind.UnknownKeyword
        );
      }
    } else if (
      isPlainObject(headersSource.headers) &&
      typeof headersSource.headers.$ref === 'string'
    ) {
      headersType = buildLocalRefType(headersSource.headers.$ref);
    } else {
      headersType = transformSchemaObject(
        headersSource.headers as SchemaObject,
        {
          path: createRef([path, 'headers']),
          ctx,
        }
      );
    }

    const headersOptional = areAllPropertiesOptional(headersSource.headers, ctx)
      ? QUESTION_TOKEN
      : undefined;

    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('headers'),
        headersOptional,
        headersType
      )
    );
  }

  const contentType = getContentType(message, ctx);
  if (contentType) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('contentType'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(contentType)
        )
      )
    );
  }

  const correlationIdSource = getCorrelationIdSource(message, ctx);
  if (correlationIdSource) {
    const correlationType = correlationIdSource.ref
      ? transformLocationDescriptionValue(
          { $ref: correlationIdSource.ref },
          'correlationIds',
          ctx
        )
      : createLocationDescriptionType(correlationIdSource, ctx);

    const correlationProperty = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('correlationId'),
      undefined,
      correlationType
    );

    if (!correlationIdSource.ref) {
      addJSDocComment(
        correlationIdSource as unknown as any,
        correlationProperty
      );
    }

    members.push(correlationProperty);
  }

  return ts.factory.createTypeLiteralNode(members);
}
