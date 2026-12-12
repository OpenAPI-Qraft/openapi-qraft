import c from 'ansi-colors';

const ARROW_SEPARATOR_REGEX = /\s+=>(?:\s+|$)/;

export type OperationOptionSplitResult =
  | {
      separator: 'arrow';
      left: string;
      right: string;
      ambiguousLegacyColon: false;
    }
  | {
      separator: 'legacy-colon';
      left: string;
      right: string;
      ambiguousLegacyColon: boolean;
    }
  | {
      separator: 'none';
      left: string;
      right: undefined;
      ambiguousLegacyColon: false;
    };

/**
 * Checks whether an option entry contains the ` => ` separator.
 *
 * @returns `true` if the value matches the ` => ` separator pattern, otherwise `false`.
 */
export function hasArrowSeparator(value: string): boolean {
  return ARROW_SEPARATOR_REGEX.test(value);
}

/**
 * Splits a string on the first ` => ` separator occurrence.
 *
 * @returns A `[left, right]` tuple when the separator is found, or `undefined` otherwise.
 */
export function splitOnArrowSeparator(
  value: string
): [left: string, right: string] | undefined {
  const match = ARROW_SEPARATOR_REGEX.exec(value);
  if (!match) {
    return undefined;
  }

  return [
    value.slice(0, match.index),
    value.slice(match.index + match[0].length),
  ];
}

/**
 * Splits an operation option entry by the primary ` => ` separator or falls back to the legacy `:` separator.
 *
 * @returns Split parts along with separator metadata and whether legacy `:` parsing encountered multiple colons.
 * @remarks
 * Legacy fallback splits on the last `:` and marks `ambiguousLegacyColon` as `true` when more than one `:` is present.
 */
export function splitOperationOptionEntry(
  entry: string
): OperationOptionSplitResult {
  const arrowParts = splitOnArrowSeparator(entry);
  if (arrowParts) {
    const [left, right] = arrowParts;
    return {
      separator: 'arrow',
      left,
      right,
      ambiguousLegacyColon: false,
    };
  }

  const lastColonIndex = entry.lastIndexOf(':');
  if (lastColonIndex === -1) {
    return {
      separator: 'none',
      left: entry,
      right: undefined,
      ambiguousLegacyColon: false,
    };
  }

  const firstColonIndex = entry.indexOf(':');
  return {
    separator: 'legacy-colon',
    left: entry.slice(0, lastColonIndex),
    right: entry.slice(lastColonIndex + 1),
    ambiguousLegacyColon: firstColonIndex !== lastColonIndex,
  };
}

/**
 * Emits a warning when a legacy `:` separator is used with an entry containing multiple colons.
 *
 * @returns Nothing.
 */
export function warnAmbiguousLegacyColonSeparator({
  optionName,
  rawEntry,
  suggestedEntry,
}: {
  optionName: string;
  rawEntry: string;
  suggestedEntry: string;
}): void {
  console.warn(
    c.yellow(
      `⚠ Ambiguous legacy ':' separator in ${optionName} '${rawEntry}'. Use ' => ' instead (e.g. '${suggestedEntry}').`
    )
  );
}
