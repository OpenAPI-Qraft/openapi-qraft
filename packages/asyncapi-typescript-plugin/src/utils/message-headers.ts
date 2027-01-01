import type { AsyncAPIContext, AsyncAPIMessageTraitObject } from '../types.js';
import type { ResolvedTrait } from './merge-traits.js';
import type { MultiFormatSchemaObject } from './multi-format-schema.js';
import { parseLocalJsonPointer } from './local-pointer.js';
import {
  collectTraitFieldSources,
  isPlainObject,
  isReferenceObject,
  mergeJsonPatch,
} from './merge-traits.js';
import {
  isMultiFormatSchemaObject,
  unwrapMultiFormatSchema,
} from './multi-format-schema.js';

type NormalizedHeaderSchema =
  | { status: 'resolved'; value: unknown }
  | { status: 'unresolved-ref' }
  | { status: 'unsupported-format'; schema: MultiFormatSchemaObject };

export type EffectiveMessageHeaders =
  | { status: 'empty' }
  | { status: 'single'; value: unknown; traitRef?: string }
  | { status: 'merged'; value: unknown }
  | { status: 'unresolved-ref' }
  | { status: 'unsupported-format'; schema: MultiFormatSchemaObject };

/**
 * Resolves the effective `headers` schema of a message by collecting trait and inline
 * `headers` entries in order and merging multiple schemas via RFC 7396 JSON Merge Patch.
 *
 * @returns A discriminated union describing whether no headers exist, a single source applies,
 * multiple sources merged cleanly, or the overriding source is unresolved or unsupported.
 */
export function resolveEffectiveMessageHeaders(
  resolvedTraits: readonly ResolvedTrait<AsyncAPIMessageTraitObject>[],
  messageWithoutTraits: Record<string, unknown>,
  ctx: AsyncAPIContext
): EffectiveMessageHeaders {
  const sources = collectTraitFieldSources(
    resolvedTraits,
    messageWithoutTraits,
    'headers'
  );
  if (sources.length === 0) {
    return { status: 'empty' };
  }

  if (sources.length === 1) {
    const single = sources[0];
    return {
      status: 'single',
      value: single.value,
      traitRef: single.traitRef,
    };
  }

  const normalizedSources = sources.map((source) =>
    normalizeHeaderSchemaForMerge(source.value, ctx)
  );
  const lastSource = normalizedSources[normalizedSources.length - 1];
  if (lastSource.status !== 'resolved') {
    return lastSource;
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

  return { status: 'merged', value: mergedHeaders };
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
