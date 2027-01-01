import type {
  AsyncAPIContext,
  AsyncAPIMessageObject,
  AsyncAPIMessageTraitObject,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import type { ResolvedTrait } from '../utils/merge-traits.js';
import type { SchemaDocCommentSource } from '../utils/ts.js';
import {
  createRef,
  QUESTION_TOKEN,
  tsModifiers,
  tsPropertyIndex,
  UNKNOWN,
} from 'openapi-typescript';
import ts from 'typescript';
import {
  buildLocalRefType,
  createIndexedAccessType,
  extractMessageTraitKeyFromRef,
} from '../utils/json-pointer.js';
import {
  applyResolvedTraits,
  applyTraits,
  collectTraitFieldSources,
  resolveTraits,
} from '../utils/merge-traits.js';
import { resolveEffectiveMessageHeaders } from '../utils/message-headers.js';
import { areAllPropertiesOptional } from '../utils/schema-optionality.js';
import { isDeprecatedEntry, isReferenceObject } from '../utils/ts.js';
import {
  createLocationDescriptionProperty,
  resolveMergedLocationDescription,
} from './location-description.js';
import transformSchemaObject from './schema-object.js';

export default function transformMessageObject(
  message: AsyncAPIMessageObject,
  options: { path: string; ctx: AsyncAPIContext }
): ts.TypeNode {
  const { path, ctx } = options;
  const members: ts.TypeElement[] = [];

  const { traits, ...messageWithoutTraits } = message;
  const resolvedTraits = resolveTraits<AsyncAPIMessageTraitObject>(traits, ctx);
  const mergedMessage = applyResolvedTraits(
    resolvedTraits,
    messageWithoutTraits
  );

  if (typeof mergedMessage.name === 'string' && mergedMessage.name) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('name'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(mergedMessage.name)
        )
      )
    );
  }

  if (
    message.payload !== undefined &&
    !isDeprecatedEntry(message.payload, ctx)
  ) {
    const payloadType = isReferenceObject(message.payload)
      ? buildLocalRefType(message.payload.$ref, ctx)
      : transformSchemaObject(message.payload as SchemaObject, {
          path: createRef([path, 'payload']),
          ctx,
        });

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

  const headersMember = transformMergedMessageHeaders(
    resolvedTraits,
    messageWithoutTraits,
    path,
    ctx
  );
  if (headersMember) {
    members.push(headersMember);
  }

  const contentType = getContentType(mergedMessage, ctx);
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

  const correlationSources = collectTraitFieldSources(
    resolvedTraits,
    messageWithoutTraits,
    'correlationId'
  );
  const mergedCorrelation = resolveMergedLocationDescription(
    correlationSources.map((source) => source.value),
    'correlationIds',
    ctx
  );
  if (mergedCorrelation) {
    members.push(
      createLocationDescriptionProperty('correlationId', mergedCorrelation, ctx)
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}

/**
 * Returns the merged TSDoc metadata source for a message after applying `message.traits`
 * via RFC 7396 JSON Merge Patch.
 *
 * @returns A `SchemaDocCommentSource` containing effective `title`, `summary`, `description`,
 * and `deprecated` fields inherited from traits unless overridden by the message.
 */
export function getMergedMessageDocSource(
  message: AsyncAPIMessageObject,
  ctx: AsyncAPIContext
): SchemaDocCommentSource {
  return applyTraits(message, ctx);
}

function transformMergedMessageHeaders(
  resolvedTraits: readonly ResolvedTrait<AsyncAPIMessageTraitObject>[],
  messageWithoutTraits: Record<string, unknown>,
  path: string,
  ctx: AsyncAPIContext
): ts.PropertySignature | undefined {
  const effectiveHeaders = resolveEffectiveMessageHeaders(
    resolvedTraits,
    messageWithoutTraits,
    ctx
  );
  if (effectiveHeaders.status === 'empty') {
    return undefined;
  }

  if (effectiveHeaders.status === 'single') {
    if (isDeprecatedEntry(effectiveHeaders.value, ctx)) {
      return undefined;
    }

    const traitName =
      effectiveHeaders.traitRef &&
      !isDeprecatedEntry({ $ref: effectiveHeaders.traitRef }, ctx)
        ? extractMessageTraitKeyFromRef(effectiveHeaders.traitRef)
        : undefined;

    let headersType: ts.TypeNode;
    if (traitName) {
      headersType = createIndexedAccessType('components', [
        'messageTraits',
        traitName,
        'headers',
      ]);
    } else if (isReferenceObject(effectiveHeaders.value)) {
      headersType = buildLocalRefType(effectiveHeaders.value.$ref, ctx);
    } else {
      headersType = transformSchemaObject(
        effectiveHeaders.value as SchemaObject,
        {
          path: createRef([path, 'headers']),
          ctx,
        }
      );
    }

    const headersOptional = areAllPropertiesOptional(
      effectiveHeaders.value as SchemaObject | ReferenceObject,
      ctx
    )
      ? QUESTION_TOKEN
      : undefined;

    return ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('headers'),
      headersOptional,
      headersType
    );
  }

  if (effectiveHeaders.status !== 'merged') {
    if (
      effectiveHeaders.status === 'unsupported-format' &&
      isDeprecatedEntry(effectiveHeaders.schema, ctx)
    ) {
      return undefined;
    }

    const headersType =
      effectiveHeaders.status === 'unsupported-format'
        ? transformSchemaObject(effectiveHeaders.schema, {
            path: createRef([path, 'headers']),
            ctx,
          })
        : UNKNOWN;

    return ts.factory.createPropertySignature(
      tsModifiers({ readonly: ctx.immutable }),
      tsPropertyIndex('headers'),
      undefined,
      headersType
    );
  }

  if (isDeprecatedEntry(effectiveHeaders.value, ctx)) {
    return undefined;
  }

  const headersType = transformSchemaObject(
    effectiveHeaders.value as SchemaObject | ReferenceObject,
    {
      path: createRef([path, 'headers']),
      ctx,
    }
  );
  const headersOptional = areAllPropertiesOptional(
    effectiveHeaders.value as SchemaObject | ReferenceObject,
    ctx
  )
    ? QUESTION_TOKEN
    : undefined;

  return ts.factory.createPropertySignature(
    tsModifiers({ readonly: ctx.immutable }),
    tsPropertyIndex('headers'),
    headersOptional,
    headersType
  );
}

function getContentType(
  mergedMessage: Omit<AsyncAPIMessageObject, 'traits'>,
  ctx: AsyncAPIContext
): string | undefined {
  if (
    typeof mergedMessage.contentType === 'string' &&
    mergedMessage.contentType
  ) {
    return mergedMessage.contentType;
  }

  return typeof ctx.schema.defaultContentType === 'string' &&
    ctx.schema.defaultContentType
    ? ctx.schema.defaultContentType
    : undefined;
}
