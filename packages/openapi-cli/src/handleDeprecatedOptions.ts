const deprecatedOptionsMap: Record<string, { replacement: string }> = {
  '-rm': { replacement: '-c' },
};

/**
 * Rewrites deprecated CLI flags to their replacements and collects deprecation warnings.
 *
 * @returns The normalized argument array and any deprecation warnings.
 */
export function handleDeprecatedOptions(argv: readonly string[]): {
  argv: string[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const normalizedArgv = argv.map((arg) => {
    const deprecated = deprecatedOptionsMap[arg];
    if (deprecated) {
      warnings.push(
        `Option '${arg}' is deprecated and will be removed in v3.0. Please use '${deprecated.replacement}' instead.`
      );
      return deprecated.replacement;
    }
    return arg;
  });

  return { argv: normalizedArgv, warnings };
}
