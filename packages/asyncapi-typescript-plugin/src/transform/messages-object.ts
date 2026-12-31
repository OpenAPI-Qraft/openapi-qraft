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
  oapiRef,
  QUESTION_TOKEN,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript/dist/lib/ts.js';
import { createRef } from 'openapi-typescript/dist/lib/utils.js';
import ts from 'typescript';
import { extractMessageTraitKeyFromRef } from '../utils/json-pointer.js';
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
  if (message.headers) {
    return { headers: message.headers };
  }

  let result: HeadersSource | undefined;
  for (const { trait, ref } of resolveMessageTraits(message, ctx)) {
    if (trait.headers) {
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

  return result;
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

export function areAllPropertiesOptional(
  schema: SchemaObject | ReferenceObject,
  ctx: AsyncAPIContext
): boolean {
  if ('$ref' in schema) {
    const resolved = ctx.resolve<SchemaObject>(schema.$ref);
    if (!resolved) {
      return false;
    }
    return areAllPropertiesOptional(resolved, ctx);
  }

  if (!schema.properties || Object.keys(schema.properties).length === 0) {
    return true;
  }

  if (ctx.propertiesRequiredByDefault && schema.required === undefined) {
    return false;
  }

  if (schema.required && schema.required.length > 0) {
    return false;
  }

  if (ctx.defaultNonNullable) {
    for (const prop of Object.values(schema.properties)) {
      if (
        typeof prop === 'object' &&
        'default' in prop &&
        prop.default !== undefined
      ) {
        return false;
      }
    }
  }

  return true;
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

  if (message.payload) {
    let payloadType: ts.TypeNode;

    if ('$ref' in message.payload) {
      payloadType = oapiRef((message.payload as ReferenceObject).$ref);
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
        headersType = ts.factory.createIndexedAccessTypeNode(
          ts.factory.createIndexedAccessTypeNode(
            ts.factory.createIndexedAccessTypeNode(
              ts.factory.createTypeReferenceNode('components'),
              ts.factory.createLiteralTypeNode(
                ts.factory.createStringLiteral('messageTraits')
              )
            ),
            ts.factory.createLiteralTypeNode(
              ts.factory.createStringLiteral(traitName)
            )
          ),
          ts.factory.createLiteralTypeNode(
            ts.factory.createStringLiteral('headers')
          )
        );
      } else {
        headersType = ts.factory.createKeywordTypeNode(
          ts.SyntaxKind.UnknownKeyword
        );
      }
    } else if ('$ref' in headersSource.headers) {
      headersType = oapiRef((headersSource.headers as ReferenceObject).$ref);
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
