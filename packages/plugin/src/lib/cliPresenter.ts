import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';
import c from 'ansi-colors';
import {
  formatCliError,
  isExpectedCliError,
  isSilentCommanderError,
} from './cliErrors.js';

export interface GenerationResult {
  filesWritten: number;
  outputDir: string;
  durationMs: number;
}

export interface PluginDoneEvent {
  name: string;
  filesCount: number;
  durationMs: number;
}

export interface PluginReporter {
  step(message: string): void;
  info(message: string): void;
  warn(message: string): void;
}

export interface TaskReporter extends PluginReporter {
  begin(title: string): void;
  pluginDone(event: PluginDoneEvent): void;
}

export interface CliPresenter {
  info(message: string): void;
  warn(message: string): void;
  error(error: unknown): void;

  phase<T>(label: string, run: () => Promise<T>): Promise<T>;

  runSingle(
    meta: { subtitle?: string },
    run: (task: TaskReporter) => Promise<GenerationResult | undefined>
  ): Promise<GenerationResult | undefined>;

  runBatch<Item extends { apiName: string; outputDir?: string }>(
    items: readonly Item[],
    runItem: (
      item: Item,
      task: TaskReporter
    ) => Promise<GenerationResult | undefined>
  ): Promise<{
    results: Array<GenerationResult | undefined>;
    errors: Array<{ apiName: string; error: unknown }>;
    durationMs: number;
  }>;

  stop(): void;
}

export interface CliSymbols {
  info: string;
  warn: string;
  succeed: string;
  fail: string;
  frames: readonly string[];
  ellipsis: string;
}

export interface TerminalPresenterOptions {
  stream?: NodeJS.WriteStream;
  debug?: boolean;
}

/**
 * Returns platform-appropriate status symbols and spinner frames, falling back
 * to ASCII on Windows terminals.
 *
 * @returns Platform-specific symbol strings and spinner animation frames.
 */
export function getCliSymbols(
  platform: NodeJS.Platform = process.platform
): CliSymbols {
  if (platform === 'win32') {
    return {
      info: 'i',
      warn: '!',
      succeed: '√',
      fail: '×',
      frames: ['-', '\\', '|', '/'],
      ellipsis: '...',
    };
  }

  return {
    info: 'ℹ',
    warn: '⚠',
    succeed: '✔',
    fail: '✖',
    frames: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
    ellipsis: '…',
  };
}

/**
 * Creates a terminal `CliPresenter` writing to `stream` (defaulting to
 * `process.stderr`). Animated spinner frames are only emitted when attached to
 * an interactive TTY outside CI and dumb terminals; no cursor-hiding escape
 * sequences are written and the interval timer calls `.unref()`.
 *
 * @returns A `CliPresenter` backed by the provided stream.
 */
export function createTerminalPresenter(
  options?: TerminalPresenterOptions
): CliPresenter {
  const stream = options?.stream ?? process.stderr;
  const debug = Boolean(options?.debug);
  const isInteractive = Boolean(
    stream.isTTY &&
    process.env.TERM !== 'dumb' &&
    !/^(1|true)$/i.test(process.env.CI ?? '')
  );
  const symbols = getCliSymbols();
  const styledSymbols = {
    info: c.blue(symbols.info),
    warn: c.yellow(symbols.warn),
    succeed: c.green(symbols.succeed),
    fail: c.red(symbols.fail),
  };

  let timer: ReturnType<typeof setInterval> | undefined;
  let activeText: string | undefined;
  let frameIndex = 0;

  const clearSpinnerLine = () => {
    if (isInteractive) {
      stream.write('\r\x1b[2K');
    }
  };

  const renderFrame = () => {
    if (!isInteractive || activeText === undefined) return;
    const maxWidth = Math.max(1, (stream.columns || 80) - 6);
    const frame = c.cyan(symbols.frames[frameIndex % symbols.frames.length]);
    const truncated = truncateToWidth(activeText, maxWidth, symbols.ellipsis);
    stream.write(`\r\x1b[2K${frame} ${truncated}`);
  };

  const clearTimer = () => {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };

  const startSpinner = (text: string) => {
    activeText = text;
    if (!isInteractive) return;
    renderFrame();
    if (timer === undefined) {
      timer = setInterval(() => {
        frameIndex = (frameIndex + 1) % symbols.frames.length;
        renderFrame();
      }, 80);
      timer.unref();
    }
  };

  const stopSpinner = () => {
    clearTimer();
    if (activeText !== undefined) {
      clearSpinnerLine();
      activeText = undefined;
    }
  };

  const writeLine = (symbol: string, text: string, resumeSpinner: boolean) => {
    const previousText = activeText;
    if (previousText !== undefined) {
      clearTimer();
      clearSpinnerLine();
      if (!resumeSpinner) {
        activeText = undefined;
      }
    }

    stream.write(`${symbol} ${text}\n`);

    if (resumeSpinner && previousText !== undefined) {
      startSpinner(previousText);
    }
  };

  return {
    info(message) {
      writeLine(styledSymbols.info, message, true);
    },

    warn(message) {
      writeLine(styledSymbols.warn, message, true);
    },

    error(error) {
      const rendered = formatCliError(error, { debug });
      if (rendered) {
        writeLine(styledSymbols.fail, c.red(rendered), false);
        return;
      }
      stopSpinner();
    },

    async phase(label, run) {
      startSpinner(label);
      try {
        return await run();
      } finally {
        stopSpinner();
      }
    },

    async runSingle(meta, run) {
      let active = true;

      const task: TaskReporter = {
        begin(title) {
          if (!active) return;
          const banner = meta.subtitle
            ? `${c.bold(title)} ${c.dim(`(${meta.subtitle})`)}`
            : c.bold(title);
          writeLine(styledSymbols.info, banner, false);
          startSpinner('Initializing...');
        },
        step(message) {
          if (!active) return;
          startSpinner(message);
        },
        info(message) {
          writeLine(styledSymbols.info, message, true);
        },
        warn(message) {
          writeLine(styledSymbols.warn, message, true);
        },
        pluginDone({ name, filesCount, durationMs }) {
          const fileWord = filesCount === 1 ? 'file' : 'files';
          writeLine(
            styledSymbols.succeed,
            `${c.bold(name)} ${c.dim(`(${filesCount} ${fileWord}, ${durationMs}ms)`)}`,
            false
          );
        },
      };

      try {
        const result = await run(task);
        active = false;

        if (result) {
          const fileWord = result.filesWritten === 1 ? 'file' : 'files';
          writeLine(
            styledSymbols.succeed,
            `${c.green(`Generated ${result.filesWritten} ${fileWord} in ${result.outputDir}`)} ${c.dim(`(${result.durationMs}ms)`)}`,
            false
          );
        } else {
          stopSpinner();
        }

        return result;
      } catch (error) {
        active = false;
        stopSpinner();
        throw error;
      }
    },

    async runBatch(items, runItem) {
      const totalCount = items.length;
      if (totalCount === 0) {
        return { results: [], errors: [], durationMs: 0 };
      }

      let generatedCount = 0;
      let totalFilesWritten = 0;
      let hasFileCounts = false;

      startSpinner(`Generating ${totalCount} APIs (0/${totalCount})...`);

      const batchResult = await runSettledBatch(items, runItem, {
        createContext() {
          const warnings: string[] = [];
          const infos: string[] = [];
          const task: TaskReporter = {
            begin() {},
            step() {},
            info(message) {
              infos.push(message);
            },
            warn(message) {
              warnings.push(message);
            },
            pluginDone() {},
          };

          return { task, warnings, infos };
        },
        onSuccess(item, result, durationMs, { warnings, infos }) {
          generatedCount += 1;

          const outputDir = result?.outputDir ?? item.outputDir;

          if (result) {
            totalFilesWritten += result.filesWritten;
            hasFileCounts = true;
          }

          const meta = result
            ? `(${result.filesWritten} ${result.filesWritten === 1 ? 'file' : 'files'}, ${durationMs}ms)`
            : `(${durationMs}ms)`;

          const lines = [
            `${c.bold(item.apiName)}${outputDir ? ` → ${outputDir}` : ''} ${c.dim(meta)}`,
            ...warnings.map(
              (warning) => `  ${c.yellow(symbols.warn)} ${warning}`
            ),
            ...(debug
              ? infos.map((info) => `  ${c.blue(symbols.info)} ${info}`)
              : []),
          ];

          writeLine(styledSymbols.succeed, lines.join('\n'), false);
        },
        onError(item, error, durationMs, { warnings, infos }) {
          const details = formatCliError(error, { debug });
          const lines = [
            `${c.bold(item.apiName)}${item.outputDir ? ` → ${item.outputDir}` : ''} ${c.dim(`(${durationMs}ms)`)}`,
            ...warnings.map(
              (warning) => `  ${c.yellow(symbols.warn)} ${warning}`
            ),
            ...(debug
              ? infos.map((info) => `  ${c.blue(symbols.info)} ${info}`)
              : []),
            ...(details ? indentLines(c.red(details), '  ').split('\n') : []),
          ];

          writeLine(styledSymbols.fail, lines.join('\n'), false);
        },
        onSettled(completedCount) {
          if (completedCount < totalCount) {
            startSpinner(
              `Generating ${totalCount} APIs (${completedCount}/${totalCount})...`
            );
          }
        },
      });

      stopSpinner();

      if (batchResult.errors.length === 0 && generatedCount > 0) {
        const apiWord = generatedCount === 1 ? 'API' : 'APIs';
        const summaryMeta = hasFileCounts
          ? `${totalFilesWritten} ${totalFilesWritten === 1 ? 'file' : 'files'}, ${batchResult.durationMs}ms`
          : `${batchResult.durationMs}ms`;

        writeLine(
          styledSymbols.succeed,
          `${c.green(`Generated ${generatedCount} ${apiWord}`)} ${c.dim(`(${summaryMeta})`)}`,
          false
        );
      }

      return batchResult;
    },

    stop() {
      stopSpinner();
    },
  };
}

/**
 * Creates a silent `TaskReporter` that discards all output.
 *
 * @returns A no-op `TaskReporter`.
 */
export function createNoopTaskReporter(): TaskReporter {
  return {
    begin() {},
    step() {},
    info() {},
    warn() {},
    pluginDone() {},
  };
}

/**
 * Creates a silent `CliPresenter` that discards all terminal output while still
 * executing phases, single runs, and batch runs.
 *
 * @returns A no-op `CliPresenter`.
 */
export function createNoopPresenter(): CliPresenter {
  return {
    info() {},
    warn() {},
    error() {},
    phase(_label, run) {
      return run();
    },
    runSingle(_meta, run) {
      return run(createNoopTaskReporter());
    },
    runBatch(items, runItem) {
      return runSettledBatch(items, runItem, {
        createContext: () => ({ task: createNoopTaskReporter() }),
      });
    },
    stop() {},
  };
}

async function runSettledBatch<
  Item extends { apiName: string; outputDir?: string },
  TContext extends { task: TaskReporter },
>(
  items: readonly Item[],
  runItem: (
    item: Item,
    task: TaskReporter
  ) => Promise<GenerationResult | undefined>,
  hooks: {
    createContext: (item: Item) => TContext;
    onSuccess?: (
      item: Item,
      result: GenerationResult | undefined,
      durationMs: number,
      context: TContext
    ) => void;
    onError?: (
      item: Item,
      error: unknown,
      durationMs: number,
      context: TContext
    ) => void;
    onSettled?: (completedCount: number) => void;
  }
): Promise<{
  results: Array<GenerationResult | undefined>;
  errors: Array<{ apiName: string; error: unknown }>;
  durationMs: number;
}> {
  if (items.length === 0) {
    return { results: [], errors: [], durationMs: 0 };
  }

  const startedAt = performance.now();
  let completedCount = 0;
  const results: Array<GenerationResult | undefined> = items.map(
    () => undefined
  );
  const errors: Array<{ apiName: string; error: unknown }> = [];

  await Promise.allSettled(
    items.map(async (item, index) => {
      const context = hooks.createContext(item);
      const itemStart = performance.now();

      try {
        const result = await runItem(item, context.task);
        const durationMs = Math.round(performance.now() - itemStart);
        completedCount += 1;
        results[index] = result;
        hooks.onSuccess?.(item, result, durationMs, context);
      } catch (error) {
        const durationMs = Math.round(performance.now() - itemStart);
        completedCount += 1;

        if (isExpectedCliError(error) && isSilentCommanderError(error)) {
          if (error.exitCode !== 0) {
            errors.push({ apiName: item.apiName, error });
          }
          return;
        }

        errors.push({ apiName: item.apiName, error });
        hooks.onError?.(item, error, durationMs, context);
      } finally {
        hooks.onSettled?.(completedCount);
      }
    })
  );

  return {
    results,
    errors,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

function truncateToWidth(
  text: string,
  maxWidth: number,
  ellipsis: string
): string {
  const singleLine = text.replace(/[\r\n]+/g, ' ');
  const plain = stripVTControlCharacters(singleLine);
  if (plain.length <= maxWidth) {
    return singleLine;
  }

  if (maxWidth <= ellipsis.length) {
    return plain.slice(0, Math.max(0, maxWidth));
  }

  return `${plain.slice(0, maxWidth - ellipsis.length)}${ellipsis}`;
}

function indentLines(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}
