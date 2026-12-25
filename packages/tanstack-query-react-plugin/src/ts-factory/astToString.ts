import ts from 'typescript';

export interface AstToStringOptions {
  fileName?: string;
  sourceText?: string;
  formatOptions?: ts.PrinterOptions;
}

/** Convert TypeScript AST to string */
export function astToString(
  ast: ts.Node | ts.Node[] | ts.TypeElement | ts.TypeElement[],
  options?: AstToStringOptions
): string {
  const sourceFile = ts.createSourceFile(
    options?.fileName ?? 'openapi-ts.ts',
    options?.sourceText ?? '',
    ts.ScriptTarget.ESNext,
    false,
    ts.ScriptKind.TS
  );

  // @ts-expect-error it’s OK to overwrite statements once
  sourceFile.statements = ts.factory.createNodeArray(
    Array.isArray(ast) ? ast : [ast]
  );

  const printer = ts.createPrinter({
    newLine: ts.NewLineKind.LineFeed,
    removeComments: false,
    ...options?.formatOptions,
  });

  return printer.printFile(sourceFile);
}

/**
 * Converts grouped TypeScript AST node sections into a single string separated by one blank line.
 *
 * @returns The printed TypeScript code, or an empty string when no non-empty sections are provided.
 */
export function astSectionsToString(
  sections: readonly (readonly ts.Node[])[],
  options?: AstToStringOptions
): string {
  const nonEmptySections = sections.filter((section) => section.length > 0);
  if (nonEmptySections.length === 0) {
    return '';
  }

  const printer = ts.createPrinter({
    newLine: ts.NewLineKind.LineFeed,
    removeComments: false,
    ...options?.formatOptions,
  });

  const eol =
    options?.formatOptions?.newLine === ts.NewLineKind.CarriageReturnLineFeed
      ? '\r\n'
      : '\n';

  return nonEmptySections
    .map((section) => {
      const sourceFile = ts.createSourceFile(
        options?.fileName ?? 'openapi-ts.ts',
        options?.sourceText ?? '',
        ts.ScriptTarget.ESNext,
        false,
        ts.ScriptKind.TS
      );

      // @ts-expect-error it’s OK to overwrite statements once
      sourceFile.statements = ts.factory.createNodeArray(section);

      return printer.printFile(sourceFile);
    })
    .join(eol);
}
