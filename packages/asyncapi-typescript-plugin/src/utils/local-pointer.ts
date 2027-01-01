/**
 * Parses a local RFC 6901 URI fragment JSON Pointer (`#/...`) into decoded reference tokens.
 *
 * @returns An array of decoded pointer segments, or `undefined` if `ref` is not a local JSON Pointer.
 * @remarks Decodes URI percent-encoding across the fragment before splitting on `/` (falling back
 * to raw bytes on malformed percent sequences) and then applies RFC 6901 unescaping (`~1` -> `/`,
 * `~0` -> `~`) within each token in order.
 */
export function parseLocalJsonPointer(ref: string): string[] | undefined {
  if (!ref.startsWith('#')) {
    return undefined;
  }

  const decodedPointer = decodeUriFragment(ref.slice(1));
  if (!decodedPointer.startsWith('/')) {
    return undefined;
  }

  return decodedPointer.slice(1).split('/').map(unescapeJsonPointerSegment);
}

/**
 * Resolves decoded RFC 6901 pointer segments directly against a raw JSON document
 * without following intermediate `$ref` objects.
 *
 * @returns The raw value located at `parts`, or `undefined` if any segment is missing or out of bounds.
 */
export function lookupRawLocalPointer(
  schema: Record<string, unknown>,
  parts: readonly string[]
): unknown {
  let current: unknown = schema;

  for (const part of parts) {
    if (Array.isArray(current)) {
      if (!/^(?:0|[1-9]\d*)$/.test(part)) {
        return undefined;
      }
      const index = Number(part);
      if (index >= current.length) {
        return undefined;
      }
      current = current[index];
    } else if (
      current &&
      typeof current === 'object' &&
      Object.prototype.hasOwnProperty.call(current, part)
    ) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }

  return current;
}

function decodeUriFragment(fragment: string): string {
  return fragment.replace(/(?:%[0-9a-fA-F]{2})+/g, safeDecodeURIComponent);
}

function unescapeJsonPointerSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
