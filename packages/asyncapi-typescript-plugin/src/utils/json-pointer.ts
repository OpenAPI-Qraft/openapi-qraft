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
 * Extracts a root channel key from a local `#/channels/<channelId>` JSON Pointer.
 *
 * @returns The decoded channel key, or `undefined` if `ref` does not match `#/channels/<channelId>`.
 */
export function extractChannelKeyFromRef(ref: string): string | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 2 ||
    segments[0] !== 'channels' ||
    !segments[1]
  ) {
    return undefined;
  }

  return segments[1];
}

/**
 * Extracts a channel key and message key from a local `#/channels/<channelId>/messages/<messageId>` JSON Pointer.
 *
 * @returns The decoded `{ channelId, messageKey }` pair, or `undefined` if `ref` does not match `#/channels/<channelId>/messages/<messageId>`.
 */
export function extractChannelMessageRef(
  ref: string
): { channelId: string; messageKey: string } | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 4 ||
    segments[0] !== 'channels' ||
    !segments[1] ||
    segments[2] !== 'messages' ||
    !segments[3]
  ) {
    return undefined;
  }

  return {
    channelId: segments[1],
    messageKey: segments[3],
  };
}

/**
 * Extracts a channel message key from a local `#/channels/<channelId>/messages/<messageId>` JSON Pointer.
 *
 * @returns The decoded message key, or `undefined` if `ref` does not match `#/channels/<channelId>/messages/<messageId>`.
 */
export function extractChannelMessageKeyFromRef(
  ref: string
): string | undefined {
  return extractChannelMessageRef(ref)?.messageKey;
}

/**
 * Extracts a root server key from a local `#/servers/<serverId>` JSON Pointer.
 *
 * @returns The decoded server key, or `undefined` if `ref` does not match `#/servers/<serverId>`.
 */
export function extractServerKeyFromRef(ref: string): string | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 2 ||
    segments[0] !== 'servers' ||
    !segments[1]
  ) {
    return undefined;
  }

  return segments[1];
}

/**
 * Extracts a component key from a local `#/components/<section>/<key>` JSON Pointer.
 *
 * @returns The decoded component key, or `undefined` if `ref` does not match `#/components/<section>/<key>`.
 */
export function extractComponentKeyFromRef(
  ref: string,
  section: string
): string | undefined {
  const segments = parseLocalJsonPointer(ref);
  if (
    !segments ||
    segments.length !== 3 ||
    segments[0] !== 'components' ||
    segments[1] !== section ||
    !segments[2]
  ) {
    return undefined;
  }

  return segments[2];
}

/**
 * Extracts a message trait key from a local `#/components/messageTraits/<traitId>` JSON Pointer.
 *
 * @returns The decoded message trait key, or `undefined` if `ref` does not match `#/components/messageTraits/<traitId>`.
 */
export function extractMessageTraitKeyFromRef(ref: string): string | undefined {
  return extractComponentKeyFromRef(ref, 'messageTraits');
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
