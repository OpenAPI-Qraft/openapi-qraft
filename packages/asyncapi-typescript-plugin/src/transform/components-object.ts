import type {
  AsyncAPIComponentsObject,
  AsyncAPIContext,
  AsyncAPICorrelationIdObject,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import { performance } from 'node:perf_hooks';
import {
  addJSDocComment,
  createRef,
  debug,
  getEntries,
  NEVER,
  QUESTION_TOKEN,
  tsModifiers,
  tsPropertyIndex,
} from 'openapi-typescript';
import ts from 'typescript';
import { buildLocalRefType } from '../utils/json-pointer.js';
import {
  addSchemaDocComment,
  isDeprecatedEntry,
  isReferenceObject,
} from '../utils/ts.js';
import { transformChannelObject } from './channels-object.js';
import {
  createLocationDescriptionType,
  transformLocationDescriptionValue,
} from './location-description.js';
import transformMessageObject, {
  areAllPropertiesOptional,
} from './messages-object.js';
import {
  transformOperationObject,
  transformOperationReplyObject,
} from './operations-object.js';
import {
  createParameterType,
  createServerVariableType,
} from './parameter-object.js';
import transformSchemaObject, {
  transformSchemaObjectWithQuestionToken,
} from './schema-object.js';
import { transformServerObject } from './servers-object.js';

export default function transformComponentsObject(
  ctx: AsyncAPIContext
): ts.TypeNode {
  const componentsObj = ctx.schema.components as
    | AsyncAPIComponentsObject
    | undefined;

  if (!componentsObj || typeof componentsObj !== 'object') {
    return ts.factory.createTypeLiteralNode([]);
  }

  const type: ts.TypeElement[] = [];

  appendComponentSection(type, 'schemas', () =>
    transformSchemas(componentsObj.schemas, ctx)
  );
  appendComponentSection(type, 'messages', () =>
    transformComponentRecord(
      componentsObj.messages,
      ctx,
      (name, message) =>
        transformMessageObject(message, {
          path: createRef(['components', 'messages', name]),
          ctx,
        }),
      (message, property) =>
        addJSDocComment(message as unknown as any, property)
    )
  );
  appendComponentSection(type, 'parameters', () =>
    transformComponentRecord(
      componentsObj.parameters,
      ctx,
      (_name, parameter) => createParameterType(parameter, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'securitySchemes', () =>
    transformComponentRecord(
      componentsObj.securitySchemes as
        | Record<string, Record<string, unknown> | ReferenceObject>
        | undefined,
      ctx,
      (_name, scheme) => transformSecuritySchemeObject(scheme, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'servers', () =>
    transformComponentRecord(
      componentsObj.servers,
      ctx,
      (_name, server) => transformServerObject(server, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'channels', () =>
    transformComponentRecord(
      componentsObj.channels,
      ctx,
      (_name, channel) => transformChannelObject(channel, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'operations', () =>
    transformComponentRecord(
      componentsObj.operations,
      ctx,
      (_name, operation) => transformOperationObject(operation, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'replies', () =>
    transformComponentRecord(componentsObj.replies, ctx, (_name, reply) =>
      transformOperationReplyObject(reply, ctx)
    )
  );
  appendComponentSection(type, 'serverVariables', () =>
    transformComponentRecord(
      componentsObj.serverVariables,
      ctx,
      (_name, variable) => createServerVariableType(variable, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'messageTraits', () =>
    transformComponentRecord(
      componentsObj.messageTraits as
        | Record<string, Record<string, unknown> | ReferenceObject>
        | undefined,
      ctx,
      (name, trait) => transformMessageTraitObject(name, trait, ctx)
    )
  );
  appendComponentSection(type, 'operationTraits', () =>
    transformComponentRecord(
      componentsObj.operationTraits as
        | Record<string, Record<string, unknown> | ReferenceObject>
        | undefined,
      ctx,
      (_name, trait) => transformOperationTraitObject(trait, ctx)
    )
  );
  appendComponentSection(type, 'replyAddresses', () =>
    transformComponentRecord(
      componentsObj.replyAddresses,
      ctx,
      (_name, address) => createLocationDescriptionType(address, ctx),
      addSchemaDocComment
    )
  );
  appendComponentSection(type, 'correlationIds', () =>
    transformComponentRecord(
      componentsObj.correlationIds,
      ctx,
      (_name, correlationId) =>
        createLocationDescriptionType(correlationId, ctx),
      addSchemaDocComment
    )
  );

  return ts.factory.createTypeLiteralNode(type);
}

function appendComponentSection(
  target: ts.TypeElement[],
  sectionName: string,
  transformSection: () => ts.TypeElement[]
): void {
  const startTime = performance.now();
  const items = transformSection();
  target.push(
    ts.factory.createPropertySignature(
      undefined,
      tsPropertyIndex(sectionName),
      undefined,
      items.length > 0 ? ts.factory.createTypeLiteralNode(items) : NEVER
    )
  );
  debug(
    `Transformed components → ${sectionName}`,
    'asyncapi',
    performance.now() - startTime
  );
}

function transformComponentRecord<T extends object>(
  record: Record<string, T | ReferenceObject> | undefined,
  ctx: AsyncAPIContext,
  transformEntry: (name: string, entry: T) => ts.TypeNode,
  addDoc?: (entry: T, property: ts.PropertySignature) => void
): ts.TypeElement[] {
  const items: ts.TypeElement[] = [];

  if (!record || typeof record !== 'object') {
    return items;
  }

  for (const [name, entry] of getEntries<T | ReferenceObject>(record, ctx)) {
    if (!entry || typeof entry !== 'object' || isDeprecatedEntry(entry, ctx)) {
      continue;
    }

    if (isReferenceObject(entry)) {
      items.push(
        ts.factory.createPropertySignature(
          tsModifiers({ readonly: ctx.immutable }),
          tsPropertyIndex(name),
          undefined,
          buildLocalRefType(entry.$ref)
        )
      );
      continue;
    }

    const property = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(name),
      undefined,
      transformEntry(name, entry)
    );
    addDoc?.(entry, property);
    items.push(property);
  }

  return items;
}

function transformSchemas(
  schemas: Record<string, SchemaObject | ReferenceObject> | undefined,
  ctx: AsyncAPIContext
): ts.TypeElement[] {
  const items: ts.TypeElement[] = [];

  if (!schemas || typeof schemas !== 'object') {
    return items;
  }

  for (const [name, schema] of getEntries<SchemaObject | ReferenceObject>(
    schemas,
    ctx
  )) {
    if (isDeprecatedEntry(schema, ctx)) {
      continue;
    }
    const { type: subType, questionToken } =
      transformSchemaObjectWithQuestionToken(schema, {
        path: createRef(['components', 'schemas', name]),
        schema,
        ctx,
      });

    const property = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex(name),
      questionToken ? QUESTION_TOKEN : undefined,
      subType
    );
    addJSDocComment(schema as unknown as any, property);
    items.push(property);
  }

  return items;
}

function transformSecuritySchemeObject(
  scheme: Record<string, unknown>,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (scheme.type && typeof scheme.type === 'string') {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('type'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(scheme.type)
        )
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}

function transformMessageTraitObject(
  name: string,
  trait: Record<string, unknown>,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (trait.headers !== undefined) {
    const headersSchema = trait.headers as SchemaObject | ReferenceObject;
    const headersType = transformSchemaObject(headersSchema, {
      path: createRef(['components', 'messageTraits', name, 'headers']),
      ctx,
    });

    const headersOptional = areAllPropertiesOptional(headersSchema, ctx)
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

  if (trait.correlationId && typeof trait.correlationId === 'object') {
    const correlationIdObject = trait.correlationId as
      | AsyncAPICorrelationIdObject
      | ReferenceObject;
    const correlationType = transformLocationDescriptionValue(
      correlationIdObject,
      'correlationIds',
      ctx
    );

    const correlationProperty = ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('correlationId'),
      undefined,
      correlationType
    );

    if (!isReferenceObject(correlationIdObject)) {
      addSchemaDocComment(correlationIdObject, correlationProperty);
    }

    members.push(correlationProperty);
  }

  return ts.factory.createTypeLiteralNode(members);
}

function transformOperationTraitObject(
  trait: Record<string, unknown>,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (trait.bindings && typeof trait.bindings === 'object') {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('bindings'),
        undefined,
        ts.factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword)
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}
