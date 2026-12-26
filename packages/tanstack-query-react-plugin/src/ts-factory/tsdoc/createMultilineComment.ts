/**
 * Formats an array of comment lines as a JSDoc multiline comment body for `ts.addSyntheticLeadingComment`.
 *
 * @returns Formatted comment body (without outer delimiters), or an empty string when no lines are provided.
 */
export function createMultilineComment(comment: string[]): string {
  const output = comment.flatMap((line) =>
    line.includes('\n') ? line.split('\n') : line
  );

  if (output.length) {
    const text =
      output.length === 1
        ? `* ${output.join('\n')} `
        : `*\n * ${output.join('\n * ')}\n `;

    return text.replace(/\*\//g, '*\\/'); // prevent inner comments from leaking
  }

  return '';
}
