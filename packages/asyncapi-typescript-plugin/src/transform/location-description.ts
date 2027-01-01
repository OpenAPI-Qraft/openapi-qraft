import type { AsyncAPIContext, ReferenceObject } from '../types.js';
import { tsModifiers, tsPropertyIndex, UNKNOWN } from 'openapi-typescript';
import ts from 'typescript';
import {
  createIndexedAccessType,
  extractComponentKeyFromRef,
} from '../utils/json-pointer.js';
import { isPlainObject, mergeJsonPatch } from '../utils/merge-traits.js';
import {
  addSchemaDocComment,
  isDeprecatedEntry,
  isReferenceObject,
} from '../utils/ts.js';

export interface LocationDescriptionObject {
  location?: string;
  description?: string;
}

export interface MergedLocationDescriptionResult {
  type: ts.TypeNode;
  docSource?: LocationDescriptionObject;
}

export function createLocationDescriptionType(
  obj: LocationDescriptionObject,
  ctx: AsyncAPIContext
): ts.TypeNode {
  const members: ts.TypeElement[] = [];

  if (obj.location) {
    members.push(
      ts.factory.createPropertySignature(
        tsModifiers({ readonly: ctx.immutable }),
        tsPropertyIndex('location'),
        undefined,
        ts.factory.createLiteralTypeNode(
          ts.factory.createStringLiteral(obj.location)
        )
      )
    );
  }

  return ts.factory.createTypeLiteralNode(members);
}

/**
 * Merges one or more location-description sources (`correlationId` or `reply.address`)
 * collected across traits and the owning entity using RFC 7396 JSON Merge Patch.
 *
 * @returns The resulting TypeScript type node and optional inline TSDoc source, or `undefined` when none apply.
 */
export function resolveMergedLocationDescription(
  values: readonly unknown[],
  componentKey: 'correlationIds' | 'replyAddresses',
  ctx: AsyncAPIContext
): MergedLocationDescriptionResult | undefined {
  if (values.length === 0) {
    return undefined;
  }

  if (values.length === 1) {
    const single = values[0];
    if (isReferenceObject(single)) {
      if (isDeprecatedEntry(single, ctx)) {
        return undefined;
      }
      return {
        type: transformLocationDescriptionRef(single, componentKey),
      };
    }
    if (isPlainObject(single)) {
      const locationObject = single as LocationDescriptionObject;
      return {
        type: createLocationDescriptionType(locationObject, ctx),
        docSource: locationObject,
      };
    }
    return undefined;
  }

  const last = values[values.length - 1];
  if (isReferenceObject(last)) {
    const resolvedLast = ctx.resolve<unknown>(last.$ref);
    if (!isPlainObject(resolvedLast)) {
      return { type: UNKNOWN };
    }
  }

  let merged: unknown = {};
  let hasResolved = false;
  for (const entry of values) {
    const resolvedEntry = isReferenceObject(entry)
      ? ctx.resolve<unknown>(entry.$ref)
      : entry;
    if (isPlainObject(resolvedEntry)) {
      merged = mergeJsonPatch(merged, resolvedEntry);
      hasResolved = true;
    }
  }

  if (isReferenceObject(last)) {
    const resolvedLast = ctx.resolve<unknown>(last.$ref);
    if (
      !isDeprecatedEntry(last, ctx) &&
      isPlainObject(resolvedLast) &&
      isPlainObject(merged) &&
      merged.location === resolvedLast.location &&
      merged.description === resolvedLast.description
    ) {
      return {
        type: transformLocationDescriptionRef(last, componentKey),
      };
    }
  }

  if (!hasResolved || !isPlainObject(merged)) {
    return undefined;
  }

  const mergedLocation = merged as LocationDescriptionObject;
  return {
    type: createLocationDescriptionType(mergedLocation, ctx),
    docSource: mergedLocation,
  };
}

/**
 * Builds a property signature for a location-description field (`correlationId` or `address`),
 * attaching TSDoc only when the emitted type is inline rather than a `$ref`.
 *
 * @returns A TypeScript `PropertySignature` node.
 */
export function createLocationDescriptionProperty(
  propertyName: string,
  resolved: MergedLocationDescriptionResult,
  ctx: AsyncAPIContext
): ts.PropertySignature {
  const property = ts.factory.createPropertySignature(
    tsModifiers({ readonly: ctx.immutable }),
    tsPropertyIndex(propertyName),
    undefined,
    resolved.type
  );

  if (resolved.docSource) {
    addSchemaDocComment(resolved.docSource, property);
  }

  return property;
}

function transformLocationDescriptionRef(
  refObject: ReferenceObject,
  componentKey: 'correlationIds' | 'replyAddresses'
): ts.TypeNode {
  const name = extractComponentKeyFromRef(refObject.$ref, componentKey);
  if (name) {
    return createIndexedAccessType('components', [componentKey, name]);
  }
  return UNKNOWN;
}
