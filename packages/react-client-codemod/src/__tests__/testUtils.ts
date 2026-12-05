import type { Options } from 'jscodeshift';
import type { CodemodUserConfig } from '../config/types.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import jscodeshiftModule from 'jscodeshift';
import { expect, onTestFinished } from 'vitest';
import transform from '../transforms/migrate-to-options-and-filters/index.js';

type TemplatePart =
  | { readonly kind: 'static'; readonly text: string }
  | { readonly kind: 'value'; readonly text: string };

/** Options accepted by {@link runTransform} and {@link runAndVerifyIdempotent}. */
export interface TestTransformOptions {
  readonly codemodConfig?: CodemodUserConfig;
  readonly config?: string;
  readonly transforms?: string | readonly string[];
  readonly cwd?: string;
  readonly dry?: boolean;
}

const jscodeshift = jscodeshiftModule.withParser('tsx');

const DEFAULT_TEST_CWD = '/repo';
const DEFAULT_TEST_FILE_PATH = '/repo/src/features/pets/PetCard.tsx';
const DEFAULT_TEST_CODEMOD_CONFIG: CodemodUserConfig = {
  clients: [{ names: ['api', 'qraft'] }],
};

/**
 * Writes a JSON codemod configuration object to disk for tests and returns its path.
 *
 * @param config - JSON configuration payload to serialize.
 * @param options - Optional target directory (defaults to a fresh temporary directory) and file name.
 * @returns Absolute path to the written JSON configuration file.
 */
export function writeTempConfig(
  config: CodemodUserConfig | Record<string, unknown>,
  options?: {
    readonly dir?: string;
    readonly fileName?: string;
  }
): string {
  const dir = options?.dir ?? createTempDir('qraft-codemod-config-');
  fs.mkdirSync(dir, { recursive: true });
  const configPath = path.join(dir, options?.fileName ?? 'qraft-codemod.json');
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
  return configPath;
}

/**
 * Runs the `migrate-to-options-and-filters` jscodeshift transform on an
 * in-memory source string using the `tsx` parser.
 *
 * @param source - Source code to transform.
 * @param filePath - Virtual or absolute file path passed in `fileInfo.path`. Defaults to `'/repo/src/features/pets/PetCard.tsx'`.
 * @param options - Codemod CLI/config overrides. Defaults to `{ cwd: '/repo', dry: true }` with `{ clients: [{ names: ['api', 'qraft'] }] }`.
 * @returns The transformed source string when modified, or `undefined` when untouched.
 */
export function runTransform(
  source: string,
  filePath: string = DEFAULT_TEST_FILE_PATH,
  options: TestTransformOptions = {}
): string | undefined {
  return transform(
    { source, path: filePath },
    {
      jscodeshift,
      j: jscodeshift,
      stats: () => {},
      report: () => {},
    },
    buildJscodeshiftOptions(options)
  );
}

/**
 * Runs `runTransform`, asserts that the first pass modifies the source, and
 * verifies idempotency by running a second pass on the raw `recast` output.
 *
 * @param source - Source code to transform.
 * @param filePath - Virtual or absolute file path passed in `fileInfo.path`. Defaults to `'/repo/src/features/pets/PetCard.tsx'`.
 * @param options - Codemod CLI/config overrides. Defaults to `{ cwd: '/repo', dry: true }` with `{ clients: [{ names: ['api', 'qraft'] }] }`.
 * @returns The transformed source string produced by the first pass.
 * @throws If the first pass returns `undefined` or the second pass modifies the output.
 * @remarks The second pass intentionally runs on the raw `recast` output without any external formatting normalization.
 */
export function runAndVerifyIdempotent(
  source: string,
  filePath: string = DEFAULT_TEST_FILE_PATH,
  options: TestTransformOptions = {}
): string {
  const jscodeshiftOptions = buildJscodeshiftOptions(options);
  const runWithResolvedOptions = (inputSource: string) =>
    transform(
      { source: inputSource, path: filePath },
      {
        jscodeshift,
        j: jscodeshift,
        stats: () => {},
        report: () => {},
      },
      jscodeshiftOptions
    );

  const transformed = runWithResolvedOptions(source);
  expect(transformed).toBeDefined();
  if (transformed === undefined) {
    throw new Error('Expected codemod transform to modify the source file.');
  }

  const secondPass = runWithResolvedOptions(transformed);
  expect(secondPass).toBeUndefined();

  return transformed;
}

/**
 * Creates a unique temporary directory under `os.tmpdir()` and schedules
 * recursive cleanup when the current Vitest test finishes.
 *
 * @param prefix - Directory prefix passed to `fs.mkdtempSync`. Defaults to `'qraft-codemod-'`.
 * @returns The absolute path to the created temporary directory.
 * @throws If called outside an active Vitest test context or if directory creation fails.
 * @remarks Must be called inside a Vitest test context (for example, inside `it(...)` or `test(...)`); for suite-wide `beforeAll`/`afterAll` setup, manage cleanup manually.
 */
export function createTempDir(prefix = 'qraft-codemod-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  return dir;
}

/**
 * Tagged template helper that strips shared leading indentation from multiline
 * source snippets while preserving internal blank lines and interpolated indentation.
 *
 * @param strings - Template literal static string segments.
 * @param values - Interpolated expression values.
 * @returns The dedented string with leading and trailing static blank lines removed.
 * @remarks Common indentation is computed from the static template lines so multiline interpolations preserve their own inner indentation and align to the insertion line's remaining indent.
 */
export function dedent(
  strings: TemplateStringsArray,
  ...values: readonly unknown[]
): string {
  const lines = parseTemplateLines(strings, values);

  while (lines.length > 0 && isStaticBlankLine(lines[0])) {
    lines.shift();
  }
  while (lines.length > 0 && isStaticBlankLine(lines[lines.length - 1])) {
    lines.pop();
  }

  const minIndent = getMinimumIndent(lines);
  return lines.map((line) => renderTemplateLine(line, minIndent)).join('\n');
}

function buildJscodeshiftOptions(options: TestTransformOptions): Options {
  const configPath =
    'config' in options
      ? options.config
      : writeTempConfig(options.codemodConfig ?? DEFAULT_TEST_CODEMOD_CONFIG);

  const transformsOption =
    options.transforms !== undefined
      ? Array.isArray(options.transforms)
        ? options.transforms.join(',')
        : options.transforms
      : undefined;

  return {
    cwd: options.cwd ?? DEFAULT_TEST_CWD,
    dry: options.dry ?? true,
    ...(configPath !== undefined ? { config: configPath } : {}),
    ...(transformsOption !== undefined ? { transforms: transformsOption } : {}),
  };
}

function parseTemplateLines(
  strings: TemplateStringsArray,
  values: readonly unknown[]
): TemplatePart[][] {
  const lines: TemplatePart[][] = [[]];

  for (let i = 0; i < strings.length; i += 1) {
    const chunks = strings[i].split('\n');
    if (chunks[0].length > 0) {
      lines[lines.length - 1].push({ kind: 'static', text: chunks[0] });
    }
    for (let c = 1; c < chunks.length; c += 1) {
      lines.push(
        chunks[c].length > 0 ? [{ kind: 'static', text: chunks[c] }] : []
      );
    }
    if (i < values.length) {
      lines[lines.length - 1].push({ kind: 'value', text: String(values[i]) });
    }
  }

  return lines;
}

function getMinimumIndent(lines: readonly (readonly TemplatePart[])[]): number {
  let minIndent = Number.POSITIVE_INFINITY;

  for (const line of lines) {
    if (isStaticBlankLine(line)) {
      continue;
    }
    const firstPart = line[0];
    const indent =
      firstPart?.kind === 'static'
        ? getLeadingWhitespace(firstPart.text).length
        : 0;
    if (indent < minIndent) {
      minIndent = indent;
    }
  }

  return Number.isFinite(minIndent) ? minIndent : 0;
}

function renderTemplateLine(
  line: readonly TemplatePart[],
  minIndent: number
): string {
  if (isEmptyRenderedLine(line)) {
    return '';
  }

  const firstPart = line[0];
  const firstStaticText =
    firstPart?.kind === 'static' ? firstPart.text.slice(minIndent) : undefined;
  const lineIndent =
    firstStaticText !== undefined ? getLeadingWhitespace(firstStaticText) : '';

  return line
    .map((part, index) => {
      if (index === 0 && firstStaticText !== undefined) {
        return firstStaticText;
      }
      if (part.kind === 'static') {
        return part.text;
      }
      return indentMultilineValue(
        part.text,
        lineIndent,
        index < line.length - 1
      );
    })
    .join('');
}

function indentMultilineValue(
  value: string,
  indent: string,
  hasFollowingParts: boolean
): string {
  if (!indent || !value.includes('\n')) {
    return value;
  }

  const valueLines = value.split('\n');
  return valueLines
    .map((line, index) => {
      if (index === 0) {
        return line;
      }
      const isLast = index === valueLines.length - 1;
      if (line === '' && (!isLast || !hasFollowingParts)) {
        return '';
      }
      if (line === '\r') {
        return '\r';
      }
      return `${indent}${line}`;
    })
    .join('\n');
}

function isStaticBlankLine(line: readonly TemplatePart[]): boolean {
  return line.every(
    (part) => part.kind === 'static' && /^[ \t]*$/.test(part.text)
  );
}

function isEmptyRenderedLine(line: readonly TemplatePart[]): boolean {
  return line.every((part) =>
    part.kind === 'static' ? /^[ \t]*$/.test(part.text) : part.text === ''
  );
}

function getLeadingWhitespace(text: string): string {
  const match = /^[ \t]*/.exec(text);
  return match ? match[0] : '';
}
