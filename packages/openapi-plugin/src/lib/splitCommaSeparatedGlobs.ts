/**
 * Splits and normalizes a comma-separated list of globs while preserving commas inside `{...}` brace groups.
 *
 * @param commaSeparatedGlobs - Glob string or array of glob strings, e.g. `/foo ,    /bar/**, ,` or `/{a,b}/**,/c/**`.
 * @returns Deduplicated array of trimmed, non-empty glob patterns.
 * @throws {Error} When input or any array element is neither a `string` nor `undefined`.
 */
export function splitCommaSeparatedGlobs(
  commaSeparatedGlobs: Array<string | undefined> | string | undefined
): string[] {
  const globInputs = Array.isArray(commaSeparatedGlobs)
    ? commaSeparatedGlobs
    : [commaSeparatedGlobs];

  const rawTokens: string[] = [];

  for (const glob of globInputs) {
    if (typeof glob !== 'string' && typeof glob !== 'undefined') {
      throw new Error('Invalid input');
    }

    if (!glob) {
      continue;
    }

    rawTokens.push(...splitBraceAwareCommaList(glob));
  }

  return rawTokens.filter(
    (glob, index, array) => array.lastIndexOf(glob) === index
  );
}

function splitBraceAwareCommaList(input: string): string[] {
  const tokens: string[] = [];
  let braceDepth = 0;
  let tokenStart = 0;

  for (let i = 0; i <= input.length; i++) {
    const char = input[i];
    if (char === '{') {
      braceDepth++;
    } else if (char === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (i === input.length || (char === ',' && braceDepth === 0)) {
      const token = input.slice(tokenStart, i).trim();
      if (token) {
        tokens.push(token);
      }
      tokenStart = i + 1;
    }
  }

  return tokens;
}
