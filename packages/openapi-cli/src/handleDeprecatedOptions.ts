import c from 'ansi-colors';

const deprecatedOptionsMap: Record<string, { replacement: string }> = {
  '-rm': { replacement: '-c' },
};

/**
 * Rewrites deprecated CLI flags to their replacements and emits deprecation warnings.
 *
 * @returns The normalized argument array.
 */
export function handleDeprecatedOptions(
  argv: string[],
  onWarning: (message: string) => void = console.warn
): string[] {
  return argv.map((arg) => {
    const deprecated = deprecatedOptionsMap[arg];
    if (deprecated) {
      onWarning(
        c.yellow(
          `Option '${arg}' is deprecated and will be removed in v3.0. Please use '${deprecated.replacement}' instead.`
        )
      );
      return deprecated.replacement;
    }
    return arg;
  });
}
