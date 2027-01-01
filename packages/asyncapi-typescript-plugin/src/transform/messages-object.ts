import type {
  AsyncAPIContext,
  AsyncAPIMessageObject,
  AsyncAPIMessageTraitObject,
  ReferenceObject,
  SchemaObject,
} from '../types.js';
import type { ResolvedTrait } from '../utils/merge-traits.js';
import type { MultiFormatSchemaObject } from '../utils/multi-format-schema.js';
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
  parseLocalJsonPointer,
} from '../utils/json-pointer.js';
import {
  applyResolvedTraits,
  applyTraits,
  collectTraitFieldSources,
  isPlainObject,
  mergeJsonPatch,
  resolveTraits,
} from '../utils/merge-traits.js';
import {
  isMultiFormatSchemaObject,
  unwrapMultiFormatSchema,
} from '../utils/multi-format-schema.js';
import { areAllPropertiesOptional } from '../utils/schema-optionality.js';
import { isDeprecatedEntry, isReferenceObject } from '../utils/ts.js';
import {
  createLocationDescriptionProperty,
  resolveMergedLocationDescription,
} from './location-description.js';
import transformSchemaObject from './schema-object.js';

type NormalizedHeaderSchema =
  | { status: 'resolved'; value: unknown }
  | { status: 'unresolved-ref' }
  | { status: 'unsupported-format'; schema: MultiFormatSchemaObject };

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
  const sources = collectTraitFieldSources(
    resolvedTraits,
    messageWithoutTraits,
    'headers'
  );
  if (sources.length === 0) {
    return undefined;
  }

  if (sources.length === 1) {
    const single = sources[0];
    if (isDeprecatedEntry(single.value, ctx)) {
      return undefined;
    }

    const traitName =
      single.traitRef && !isDeprecatedEntry({ $ref: single.traitRef }, ctx)
        ? extractMessageTraitKeyFromRef(single.traitRef)
        : undefined;

    let headersType: ts.TypeNode;
    if (traitName) {
      headersType = createIndexedAccessType('components', [
        'messageTraits',
        traitName,
        'headers',
      ]);
    } else if (isReferenceObject(single.value)) {
      headersType = buildLocalRefType(single.value.$ref, ctx);
    } else {
      headersType = transformSchemaObject(single.value as SchemaObject, {
        path: createRef([path, 'headers']),
        ctx,
      });
    }

    const headersOptional = areAllPropertiesOptional(
      single.value as SchemaObject | ReferenceObject,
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

  const normalizedSources = sources.map((source) =>
    normalizeHeaderSchemaForMerge(source.value, ctx)
  );
  const lastSource = normalizedSources[normalizedSources.length - 1];
  if (lastSource.status !== 'resolved') {
    const headersType =
      lastSource.status === 'unsupported-format'
        ? transformSchemaObject(lastSource.schema, {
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

  let mergedHeaders: unknown = {};
  let hasResolved = false;

  for (const normalized of normalizedSources) {
    if (normalized.status !== 'resolved') {
      continue;
    }

    mergedHeaders = hasResolved
      ? mergeJsonPatch(mergedHeaders, normalized.value)
      : isPlainObject(normalized.value)
        ? mergeJsonPatch({}, normalized.value)
        : normalized.value;
    hasResolved = true;
  }

  const headersType = transformSchemaObject(
    mergedHeaders as SchemaObject | ReferenceObject,
    {
      path: createRef([path, 'headers']),
      ctx,
    }
  );
  const headersOptional = areAllPropertiesOptional(
    mergedHeaders as SchemaObject | ReferenceObject,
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

function normalizeHeaderSchemaForMerge(
  value: unknown,
  ctx: AsyncAPIContext
): NormalizedHeaderSchema {
  const visitedRefs = new Set<string>();
  let current: unknown = value;

  while (true) {
    if (isReferenceObject(current)) {
      const segments = parseLocalJsonPointer(current.$ref);
      const pointerKey = segments ? JSON.stringify(segments) : current.$ref;
      if (visitedRefs.has(pointerKey)) {
        return { status: 'unresolved-ref' };
      }
      visitedRefs.add(pointerKey);

      const resolved = ctx.resolve<unknown>(current.$ref);
      if (resolved === undefined) {
        return { status: 'unresolved-ref' };
      }

      current = resolved;
      continue;
    }

    if (isMultiFormatSchemaObject(current)) {
      const unwrapped = unwrapMultiFormatSchema(current);
      if (!unwrapped.supported) {
        return { status: 'unsupported-format', schema: current };
      }

      current = unwrapped.schema;
      continue;
    }

    return { status: 'resolved', value: current };
  }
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
