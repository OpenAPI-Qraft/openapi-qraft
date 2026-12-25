import c from 'ansi-colors';

const ARROW_SEPARATOR_REGEX = /\s+=>(?:\s+|$)/;

export type SplitOperationOptionEntryOptions = {
  legacyColonStrategy?: 'first' | 'last';
};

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
 * Legacy fallback splits on `:` using `legacyColonStrategy` (defaulting to `'last'`, or `'first'`) and marks `ambiguousLegacyColon` as `true` when more than one `:` is present.
 */
export function splitOperationOptionEntry(
  entry: string,
  options?: SplitOperationOptionEntryOptions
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

  const firstColonIndex = entry.indexOf(':');
  if (firstColonIndex === -1) {
    return {
      separator: 'none',
      left: entry,
      right: undefined,
      ambiguousLegacyColon: false,
    };
  }

  const lastColonIndex = entry.lastIndexOf(':');
  const splitColonIndex =
    (options?.legacyColonStrategy ?? 'last') === 'first'
      ? firstColonIndex
      : lastColonIndex;

  return {
    separator: 'legacy-colon',
    left: entry.slice(0, splitColonIndex),
    right: entry.slice(splitColonIndex + 1),
    ambiguousLegacyColon: firstColonIndex !== lastColonIndex,
  };
}

/**
 * Formats a warning message when a legacy `:` separator is used with an entry
 * containing multiple colons.
 *
 * @returns A styled warning string suggesting ` => ` syntax.
 */
export function formatAmbiguousLegacyColonSeparatorWarning({
  optionName,
  rawEntry,
  suggestedEntry,
}: {
  optionName: string;
  rawEntry: string;
  suggestedEntry: string;
}): string {
  return c.yellow(
    `Ambiguous legacy ':' separator in ${optionName} '${rawEntry}'. Use ' => ' instead (e.g. '${suggestedEntry}').`
  );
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
  onWarning = console.warn,
}: {
  optionName: string;
  rawEntry: string;
  suggestedEntry: string;
  onWarning?: (message: string) => void;
}): void {
  onWarning(
    formatAmbiguousLegacyColonSeparatorWarning({
      optionName,
      rawEntry,
      suggestedEntry,
    })
  );
}
