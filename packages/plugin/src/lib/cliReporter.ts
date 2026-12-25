import process from 'node:process';
import { stripVTControlCharacters } from 'node:util';
import c from 'ansi-colors';

export interface CliReporter {
  start(text: string): void;
  update(text: string): void;
  info(text: string): void;
  warn(text: string): void;
  succeed(text: string): void;
  fail(text: string): void;
  stop(): void;
}

export interface BufferedCliReporter extends CliReporter {
  readonly warnings: readonly string[];
  readonly infos: readonly string[];
  readonly successes: readonly string[];
  readonly failures: readonly string[];
}

export interface CliSymbols {
  info: string;
  warn: string;
  succeed: string;
  fail: string;
  frames: readonly string[];
  ellipsis: string;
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
 * Creates a terminal CLI reporter writing to `stream` (defaulting to
 * `process.stderr`). Animated spinner frames are only emitted when attached to
 * an interactive TTY outside CI and dumb terminals; no cursor-hiding escape
 * sequences are written and the timer is `.unref()`ed.
 *
 * @returns A `CliReporter` backed by the provided stream.
 */
export function createTerminalReporter(
  stream: NodeJS.WriteStream = process.stderr
): CliReporter {
  const isInteractive = Boolean(
    stream.isTTY && process.env.TERM !== 'dumb' && !process.env.CI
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
    start(text) {
      startSpinner(text);
    },
    update(text) {
      activeText = text;
      if (isInteractive && timer !== undefined) {
        renderFrame();
      }
    },
    info(text) {
      writeLine(styledSymbols.info, text, true);
    },
    warn(text) {
      writeLine(styledSymbols.warn, text, true);
    },
    succeed(text) {
      writeLine(styledSymbols.succeed, text, false);
    },
    fail(text) {
      writeLine(styledSymbols.fail, text, false);
    },
    stop() {
      clearTimer();
      if (activeText !== undefined) {
        clearSpinnerLine();
        activeText = undefined;
      }
    },
  };
}

/**
 * Creates a silent `CliReporter` that discards all output.
 *
 * @returns A no-op `CliReporter`.
 */
export function createNoopReporter(): CliReporter {
  return {
    start() {},
    update() {},
    info() {},
    warn() {},
    succeed() {},
    fail() {},
    stop() {},
  };
}

/**
 * Creates an in-memory buffered child `CliReporter` used in multi-API Redocly
 * mode so concurrent executions never interleave terminal output.
 *
 * @returns A `BufferedCliReporter` collecting messages emitted by a child task.
 */
export function createBufferedReporter(options?: {
  onProgress?: (text: string) => void;
}): BufferedCliReporter {
  const warnings: string[] = [];
  const infos: string[] = [];
  const successes: string[] = [];
  const failures: string[] = [];

  return {
    warnings,
    infos,
    successes,
    failures,
    start(text) {
      options?.onProgress?.(text);
    },
    update(text) {
      options?.onProgress?.(text);
    },
    info(text) {
      infos.push(text);
    },
    warn(text) {
      warnings.push(text);
    },
    succeed(text) {
      successes.push(text);
    },
    fail(text) {
      failures.push(text);
    },
    stop() {},
  };
}

function truncateToWidth(
  text: string,
  maxWidth: number,
  ellipsis: string
): string {
  const singleLine = text.replace(/\r?\n/g, ' ');
  const plain = stripVTControlCharacters(singleLine);
  if (plain.length <= maxWidth) {
    return singleLine;
  }

  if (maxWidth <= ellipsis.length) {
    return plain.slice(0, Math.max(0, maxWidth));
  }

  return `${plain.slice(0, maxWidth - ellipsis.length)}${ellipsis}`;
}
