import { stripVTControlCharacters } from 'node:util';
import c from 'ansi-colors';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createBufferedReporter,
  createNoopReporter,
  createTerminalReporter,
  getCliSymbols,
} from './cliReporter.js';

function createFakeStream(options: { isTTY?: boolean; columns?: number } = {}) {
  const chunks: string[] = [];
  const stream = {
    isTTY: options.isTTY ?? false,
    columns: options.columns,
    write: vi.fn((chunk: string) => {
      chunks.push(chunk);
      return true;
    }),
  };

  return {
    stream: stream as unknown as NodeJS.WriteStream,
    writeSpy: stream.write,
    chunks,
    output: () => chunks.join(''),
  };
}

describe('cliReporter', () => {
  const originalCI = process.env.CI;
  const originalTerm = process.env.TERM;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalCI === undefined) {
      delete process.env.CI;
    } else {
      process.env.CI = originalCI;
    }
    if (originalTerm === undefined) {
      delete process.env.TERM;
    } else {
      process.env.TERM = originalTerm;
    }
  });

  describe('createTerminalReporter', () => {
    it('writes only persistent lines in non-TTY mode', () => {
      const { stream, chunks } = createFakeStream({ isTTY: false });
      const reporter = createTerminalReporter(stream);

      reporter.start('Loading...');
      reporter.update('Still loading...');
      reporter.info('OpenAPI Qraft 1.0.0');
      reporter.warn('Deprecated option');
      reporter.succeed('Generated 3 files');
      reporter.fail('Something failed');
      reporter.stop();

      expect(chunks.map((chunk) => stripVTControlCharacters(chunk))).toEqual([
        `${getCliSymbols().info} OpenAPI Qraft 1.0.0\n`,
        `${getCliSymbols().warn} Deprecated option\n`,
        `${getCliSymbols().succeed} Generated 3 files\n`,
        `${getCliSymbols().fail} Something failed\n`,
      ]);
    });

    it('animates spinner in interactive TTY without hiding cursor and calls unref on the interval timer', () => {
      delete process.env.CI;
      process.env.TERM = 'xterm-256color';
      vi.useFakeTimers();

      const unrefSpy = vi.fn();
      const realSetInterval = globalThis.setInterval;
      vi.spyOn(globalThis, 'setInterval').mockImplementation(((
        cb: () => void,
        ms?: number
      ) => {
        const handle = realSetInterval(cb, ms);
        handle.unref = unrefSpy;
        return handle;
      }) as typeof setInterval);

      const { stream, chunks, output } = createFakeStream({
        isTTY: true,
        columns: 80,
      });
      const reporter = createTerminalReporter(stream);

      reporter.start('Loading schema...');
      expect(unrefSpy).toHaveBeenCalledOnce();

      vi.advanceTimersByTime(160);
      reporter.update('Generating services...');
      reporter.info('Detected TanStack Query 5.108.1');
      reporter.warn('Legacy separator used');
      reporter.succeed('Done');

      const combined = output();
      expect(combined).not.toContain('\x1b[?25l');
      expect(combined).not.toContain('\x1b[?25h');

      const plainChunks = chunks.map((chunk) =>
        stripVTControlCharacters(chunk)
      );
      expect(
        plainChunks.some((chunk) => chunk.includes('Loading schema...'))
      ).toBe(true);
      expect(
        plainChunks.some((chunk) => chunk.includes('Generating services...'))
      ).toBe(true);
      expect(
        plainChunks.some((chunk) =>
          chunk.includes('Detected TanStack Query 5.108.1\n')
        )
      ).toBe(true);
      expect(
        plainChunks.some((chunk) => chunk.includes('Legacy separator used\n'))
      ).toBe(true);
      expect(plainChunks.at(-1)).toBe(`${getCliSymbols().succeed} Done\n`);

      // Timer should be cleared after succeed()
      const countAfterSucceed = chunks.length;
      vi.advanceTimersByTime(240);
      expect(chunks).toHaveLength(countAfterSucceed);
    });

    it('truncates active spinner text to 1 line within (columns || 80) - 6 accounting for ANSI codes', () => {
      delete process.env.CI;
      process.env.TERM = 'xterm-256color';
      vi.useFakeTimers();

      const { stream, chunks } = createFakeStream({
        isTTY: true,
        columns: 26, // maxWidth = 20
      });
      const reporter = createTerminalReporter(stream);

      const styledLongText = `${[
        `${c.magenta('Generating')} ${c.cyan('very-long-service-name-that-exceeds-width')}`,
        'second',
      ].join('\r')}\n${'line'}`;
      reporter.start(styledLongText);

      const rendered = stripVTControlCharacters(chunks[0] ?? '').replace(
        /^\r/,
        ''
      );
      expect(rendered).not.toContain('\n');
      expect(rendered).not.toContain('\r');
      // Frame (1 char) + space (1 char) + truncated text (<= 20 chars)
      expect(rendered.length).toBeLessThanOrEqual(22);
      expect(rendered.endsWith(getCliSymbols().ellipsis)).toBe(true);

      reporter.stop();
    });

    it('ignores update() when spinner is inactive so later info()/warn() cannot resurrect it', () => {
      delete process.env.CI;
      process.env.TERM = 'xterm-256color';
      vi.useFakeTimers();

      const { stream, chunks } = createFakeStream({
        isTTY: true,
        columns: 80,
      });
      const reporter = createTerminalReporter(stream);

      reporter.start('Step 1');
      reporter.succeed('Step 1 done');

      const afterSucceedCount = chunks.length;
      reporter.update('Stale update after succeed');
      reporter.info('Informational note');
      vi.advanceTimersByTime(320);

      const subsequentPlain = chunks
        .slice(afterSucceedCount)
        .map((chunk) => stripVTControlCharacters(chunk));
      expect(subsequentPlain).toEqual([
        `${getCliSymbols().info} Informational note\n`,
      ]);
    });

    it('disables interactive spinner when CI is set or TERM=dumb', () => {
      process.env.CI = 'true';
      process.env.TERM = 'xterm-256color';
      const ciStream = createFakeStream({ isTTY: true, columns: 80 });
      const ciReporter = createTerminalReporter(ciStream.stream);
      ciReporter.start('Working...');
      ciReporter.stop();
      expect(ciStream.chunks).toEqual([]);

      delete process.env.CI;
      process.env.TERM = 'dumb';
      const dumbStream = createFakeStream({ isTTY: true, columns: 80 });
      const dumbReporter = createTerminalReporter(dumbStream.stream);
      dumbReporter.start('Working...');
      dumbReporter.stop();
      expect(dumbStream.chunks).toEqual([]);
    });

    it('provides ASCII fallback symbols and frames for win32', () => {
      const winSymbols = getCliSymbols('win32');
      expect(winSymbols.info).toBe('i');
      expect(winSymbols.warn).toBe('!');
      expect(winSymbols.succeed).toBe('√');
      expect(winSymbols.fail).toBe('×');
      expect(winSymbols.frames).toEqual(['-', '\\', '|', '/']);
      expect(winSymbols.ellipsis).toBe('...');

      const posixSymbols = getCliSymbols('darwin');
      expect(posixSymbols.info).toBe('ℹ');
      expect(posixSymbols.warn).toBe('⚠');
      expect(posixSymbols.succeed).toBe('✔');
      expect(posixSymbols.fail).toBe('✖');
    });
  });

  describe('createNoopReporter', () => {
    it('implements all CliReporter methods without throwing', () => {
      const reporter = createNoopReporter();
      expect(() => {
        reporter.start('a');
        reporter.update('b');
        reporter.info('c');
        reporter.warn('d');
        reporter.succeed('e');
        reporter.fail('f');
        reporter.stop();
      }).not.toThrow();
    });
  });

  describe('createBufferedReporter', () => {
    it('buffers info, warn, succeed, and fail messages without writing to stderr', () => {
      const reporter = createBufferedReporter();

      reporter.start('Starting');
      reporter.update('Working');
      reporter.info('Info 1');
      reporter.warn('Warn 1');
      reporter.warn('Warn 2');
      reporter.succeed('Ok');
      reporter.fail('Fail');
      reporter.stop();

      expect(reporter.infos).toEqual(['Info 1']);
      expect(reporter.warnings).toEqual(['Warn 1', 'Warn 2']);
      expect(reporter.successes).toEqual(['Ok']);
      expect(reporter.failures).toEqual(['Fail']);
    });
  });
});
