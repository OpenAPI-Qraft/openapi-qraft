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
  return printNodes(
    createAstPrinter(options?.formatOptions),
    Array.isArray(ast) ? ast : [ast],
    options
  );
}

/**
 * Converts grouped TypeScript AST node sections into a single string separated by one blank line.
 *
 * @returns The printed TypeScript code, or an empty string when no non-empty sections are provided.
 */
export function astSectionsToString(
  sections: readonly (readonly ts.Node[])[],
  options?: Omit<AstToStringOptions, 'sourceText'>
): string {
  const nonEmptySections = sections.filter((section) => section.length > 0);
  if (nonEmptySections.length === 0) {
    return '';
  }

  const newLine = options?.formatOptions?.newLine ?? ts.NewLineKind.LineFeed;
  const printer = createAstPrinter({ ...options?.formatOptions, newLine });
  const eol = newLine === ts.NewLineKind.CarriageReturnLineFeed ? '\r\n' : '\n';

  return nonEmptySections
    .map((section) =>
      printNodes(printer, section, { fileName: options?.fileName })
    )
    .filter((printed) => printed.length > 0)
    .join(eol);
}

function createAstPrinter(formatOptions?: ts.PrinterOptions): ts.Printer {
  const newLine = formatOptions?.newLine ?? ts.NewLineKind.LineFeed;

  return ts.createPrinter({
    removeComments: false,
    ...formatOptions,
    newLine,
  });
}

function printNodes(
  printer: ts.Printer,
  nodes: readonly ts.Node[],
  options?: Pick<AstToStringOptions, 'fileName' | 'sourceText'>
): string {
  const sourceFile = ts.createSourceFile(
    options?.fileName ?? 'openapi-ts.ts',
    options?.sourceText ?? '',
    ts.ScriptTarget.ESNext,
    false,
    ts.ScriptKind.TS
  );

  // @ts-expect-error it’s OK to overwrite statements once
  sourceFile.statements = ts.factory.createNodeArray(nodes);

  return printer.printFile(sourceFile);
}
