import type { AsyncAPIContext, ReferenceObject } from '../types.js';

export interface ResolvedTrait<Trait extends object = Record<string, unknown>> {
  trait: Trait;
  ref?: string;
}

export interface TraitFieldSource<Value = unknown> {
  value: Value;
  traitRef?: string;
}

/**
 * Checks whether a value is a non-null, non-array plain object.
 *
 * @returns `true` if `value` is a plain object record; `false` otherwise.
 */
export function isPlainObject(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Checks whether an unknown value is a local or external AsyncAPI Reference Object (`{ $ref: string }`).
 *
 * @returns `true` when `value` is a non-null plain object with a string `$ref` property.
 */
export function isReferenceObject(value: unknown): value is ReferenceObject {
  return (
    isPlainObject(value) && '$ref' in value && typeof value.$ref === 'string'
  );
}

/**
 * Applies an RFC 7396 JSON Merge Patch without mutating `target` or `patch`.
 *
 * @returns The merged result: non-object patches replace `target`, `null` property
 * values remove keys, and plain objects merge recursively using prototype-safe
 * property definition.
 */
export function mergeJsonPatch(target: unknown, patch: unknown): unknown {
  if (!isPlainObject(patch)) {
    return patch;
  }

  const result: Record<string, unknown> = {};
  if (isPlainObject(target)) {
    for (const [key, value] of Object.entries(target)) {
      setOwnProperty(result, key, value);
    }
  }

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      continue;
    }

    if (value === null) {
      Reflect.deleteProperty(result, key);
      continue;
    }

    const currentValue = Object.prototype.hasOwnProperty.call(result, key)
      ? result[key]
      : undefined;
    setOwnProperty(result, key, mergeJsonPatch(currentValue, value));
  }

  return result;
}

/**
 * Resolves an AsyncAPI `traits` array left to right, following local `$ref` entries
 * via `ctx.resolve` and skipping unresolved, cyclic, or non-object entries.
 *
 * @returns Ordered list of resolved trait objects alongside their original `$ref` when referenced.
 */
export function resolveTraits<Trait extends object = Record<string, unknown>>(
  traits: readonly (Trait | ReferenceObject)[] | undefined,
  ctx: AsyncAPIContext
): ResolvedTrait<Trait>[] {
  if (!Array.isArray(traits)) {
    return [];
  }

  const resolved: ResolvedTrait<Trait>[] = [];
  for (const entry of traits) {
    if (!isPlainObject(entry)) {
      continue;
    }

    if (isReferenceObject(entry)) {
      const target = ctx.resolve<unknown>(entry.$ref);
      if (isPlainObject(target)) {
        resolved.push({ trait: target as Trait, ref: entry.$ref });
      }
      continue;
    }

    resolved.push({ trait: entry as Trait });
  }

  return resolved;
}

/**
 * Merges already-resolved traits from left to right and applies `entityWithoutTraits`
 * on top using RFC 7396 JSON Merge Patch.
 *
 * @returns A new merged entity object.
 */
export function applyResolvedTraits<Entity extends object>(
  resolvedTraits: readonly ResolvedTrait<object>[],
  entityWithoutTraits: Entity
): Entity {
  let merged: unknown = {};
  for (const { trait } of resolvedTraits) {
    merged = mergeJsonPatch(merged, trait);
  }

  merged = mergeJsonPatch(merged, entityWithoutTraits);
  return merged as Entity;
}

/**
 * Merges resolved `traits` from left to right and applies the entity itself
 * (excluding `traits`) on top using RFC 7396 JSON Merge Patch.
 *
 * @returns A new merged entity object with `traits` omitted.
 */
export function applyTraits<
  Entity extends { traits?: readonly (object | ReferenceObject)[] },
>(entity: Entity, ctx: AsyncAPIContext): Omit<Entity, 'traits'> {
  const { traits, ...entityWithoutTraits } = entity;
  const resolvedTraits = resolveTraits(traits, ctx);
  return applyResolvedTraits(resolvedTraits, entityWithoutTraits);
}

/**
 * Collects active values for a specific field across ordered source objects,
 * honoring RFC 7396 `null` deletions that clear earlier values.
 *
 * @returns Ordered list of field values defined after the last `null` reset.
 */
export function collectFieldValues<Value = unknown>(
  sources: readonly object[],
  fieldName: string
): Value[] {
  const values: Value[] = [];

  for (const source of sources) {
    if (!Object.prototype.hasOwnProperty.call(source, fieldName)) {
      continue;
    }

    const value = (source as Record<string, unknown>)[fieldName];
    if (value === null) {
      values.length = 0;
      continue;
    }

    if (value !== undefined) {
      values.push(value as Value);
    }
  }

  return values;
}

/**
 * Collects active values for a specific field across resolved traits and the entity,
 * honoring RFC 7396 `null` deletions that clear earlier values.
 *
 * @returns Ordered list of field sources defined after the last `null` reset.
 */
export function collectTraitFieldSources<Value = unknown>(
  resolvedTraits: readonly ResolvedTrait<object>[],
  entity: object,
  fieldName: string
): TraitFieldSource<Value>[] {
  const sources: TraitFieldSource<Value>[] = [];

  for (const { trait, ref } of resolvedTraits) {
    recordFieldSource(sources, trait, fieldName, ref);
  }
  recordFieldSource(sources, entity, fieldName);

  return sources;
}

function recordFieldSource<Value>(
  sources: TraitFieldSource<Value>[],
  source: object,
  fieldName: string,
  traitRef?: string
): void {
  if (!Object.prototype.hasOwnProperty.call(source, fieldName)) {
    return;
  }

  const value = (source as Record<string, unknown>)[fieldName];
  if (value === null) {
    sources.length = 0;
    return;
  }

  if (value !== undefined) {
    sources.push({ value: value as Value, traitRef });
  }
}

function setOwnProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown
): void {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}
