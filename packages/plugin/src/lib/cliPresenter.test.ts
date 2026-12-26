import { stripVTControlCharacters } from 'node:util';
import c from 'ansi-colors';
import { CommanderError } from 'commander';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QraftCliError } from './cliErrors.js';
import {
  createNoopPresenter,
  createNoopTaskReporter,
  createTerminalPresenter,
  getCliSymbols,
} from './cliPresenter.js';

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
    plainOutput: () => stripVTControlCharacters(chunks.join('')),
  };
}

describe('cliPresenter', () => {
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

  describe('createTerminalPresenter', () => {
    it('writes only persistent lines in non-TTY mode across info, warn, phase, runSingle, and error', async () => {
      const { stream, chunks } = createFakeStream({ isTTY: false });
      const presenter = createTerminalPresenter({ stream });

      await presenter.phase('Loading Redocly configuration...', async () => {
        return 'loaded';
      });
      presenter.info('Standalone note');
      presenter.warn('Deprecated option');

      const result = await presenter.runSingle(
        { subtitle: 'redocly.yaml → main' },
        async (task) => {
          task.begin('OpenAPI Qraft 1.0.0');
          task.step('Reading OpenAPI Document...');
          task.info('Using @tanstack/react-query 5.108.1');
          task.warn('Legacy separator used');
          task.pluginDone({
            name: 'openapi-typescript',
            filesCount: 1,
            durationMs: 12,
          });
          return { filesWritten: 1, outputDir: 'src/api', durationMs: 25 };
        }
      );

      expect(result).toEqual({
        filesWritten: 1,
        outputDir: 'src/api',
        durationMs: 25,
      });

      presenter.error(new QraftCliError('Something failed'));
      presenter.stop();

      const symbols = getCliSymbols();
      expect(chunks.map((chunk) => stripVTControlCharacters(chunk))).toEqual([
        `${symbols.info} Standalone note\n`,
        `${symbols.warn} Deprecated option\n`,
        `${symbols.info} OpenAPI Qraft 1.0.0 (redocly.yaml → main)\n`,
        `${symbols.info} Using @tanstack/react-query 5.108.1\n`,
        `${symbols.warn} Legacy separator used\n`,
        `${symbols.succeed} openapi-typescript (1 file, 12ms)\n`,
        `${symbols.succeed} Generated 1 file in src/api (25ms)\n`,
        `${symbols.fail} Something failed\n`,
      ]);
    });

    it('animates spinner in interactive TTY without hiding cursor and calls unref on the interval timer', async () => {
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
      const presenter = createTerminalPresenter({ stream });

      await presenter.runSingle({}, async (task) => {
        task.begin('OpenAPI Qraft 1.0.0');
        expect(unrefSpy).toHaveBeenCalledOnce();

        vi.advanceTimersByTime(160);
        task.step('Generating services...');
        task.info('Detected TanStack Query 5.108.1');
        task.warn('Legacy separator used');
        task.pluginDone({
          name: 'tanstack-query-react',
          filesCount: 3,
          durationMs: 18,
        });
        // Second plugin restarts spinner via step()
        task.step('Generating OpenAPI Document Types...');
        vi.advanceTimersByTime(80);
        task.pluginDone({
          name: 'openapi-typescript',
          filesCount: 1,
          durationMs: 7,
        });

        return { filesWritten: 4, outputDir: 'src/api', durationMs: 30 };
      });

      const combined = output();
      expect(combined).not.toContain('\x1b[?25l');
      expect(combined).not.toContain('\x1b[?25h');

      const plainChunks = chunks.map((chunk) =>
        stripVTControlCharacters(chunk)
      );
      expect(
        plainChunks.some((chunk) => chunk.includes('Initializing...'))
      ).toBe(true);
      expect(
        plainChunks.some((chunk) => chunk.includes('Generating services...'))
      ).toBe(true);
      expect(
        plainChunks.some((chunk) =>
          chunk.includes('Generating OpenAPI Document Types...')
        )
      ).toBe(true);
      expect(
        plainChunks.some((chunk) =>
          chunk.includes('Detected TanStack Query 5.108.1\n')
        )
      ).toBe(true);
      expect(
        plainChunks.some((chunk) => chunk.includes('Legacy separator used\n'))
      ).toBe(true);
      expect(plainChunks.at(-1)).toBe(
        `${getCliSymbols().succeed} Generated 4 files in src/api (30ms)\n`
      );

      // Timer should be cleared after runSingle completes
      const countAfterRun = chunks.length;
      vi.advanceTimersByTime(240);
      expect(chunks).toHaveLength(countAfterRun);
    });

    it('truncates active spinner text to 1 line within (columns || 80) - 6 accounting for ANSI codes', async () => {
      delete process.env.CI;
      process.env.TERM = 'xterm-256color';
      vi.useFakeTimers();

      const { stream, chunks } = createFakeStream({
        isTTY: true,
        columns: 26, // maxWidth = 20
      });
      const presenter = createTerminalPresenter({ stream });

      const styledLongText = `${[
        `${c.magenta('Generating')} ${c.cyan('very-long-service-name-that-exceeds-width')}`,
        'second',
      ].join('\r')}\n${'line'}`;

      await presenter.phase(styledLongText, async () => {
        const rendered = stripVTControlCharacters(chunks[0] ?? '').replace(
          /^\r/,
          ''
        );
        expect(rendered).not.toContain('\n');
        expect(rendered).not.toContain('\r');
        // Frame (1 char) + space (1 char) + truncated text (<= 20 chars)
        expect(rendered.length).toBeLessThanOrEqual(22);
        expect(rendered.endsWith(getCliSymbols().ellipsis)).toBe(true);
      });
    });

    it('ignores stale step() calls after runSingle completes so spinner cannot be resurrected', async () => {
      delete process.env.CI;
      process.env.TERM = 'xterm-256color';
      vi.useFakeTimers();

      const { stream, chunks } = createFakeStream({
        isTTY: true,
        columns: 80,
      });
      const presenter = createTerminalPresenter({ stream });

      let capturedTask:
        | { step(message: string): void; begin(title: string): void }
        | undefined;

      await presenter.runSingle({}, async (task) => {
        capturedTask = task;
        task.begin('Qraft');
        return { filesWritten: 1, outputDir: '.', durationMs: 5 };
      });

      const afterRunCount = chunks.length;
      capturedTask?.step('Stale step after completion');
      capturedTask?.begin('Stale begin');
      presenter.info('Informational note');
      vi.advanceTimersByTime(320);

      const subsequentPlain = chunks
        .slice(afterRunCount)
        .map((chunk) => stripVTControlCharacters(chunk));
      expect(subsequentPlain).toEqual([
        `${getCliSymbols().info} Informational note\n`,
      ]);
    });

    it('disables interactive spinner when CI is true/1 or TERM=dumb, and allows CI=false/0', async () => {
      process.env.TERM = 'xterm-256color';

      for (const ciValue of ['true', '1', 'TRUE']) {
        process.env.CI = ciValue;
        const ciStream = createFakeStream({ isTTY: true, columns: 80 });
        const ciPresenter = createTerminalPresenter({
          stream: ciStream.stream,
        });
        await ciPresenter.phase('Working...', async () => {});
        ciPresenter.stop();
        expect(ciStream.chunks).toEqual([]);
      }

      for (const ciValue of ['false', '0', '']) {
        process.env.CI = ciValue;
        const nonCiStream = createFakeStream({ isTTY: true, columns: 80 });
        const nonCiPresenter = createTerminalPresenter({
          stream: nonCiStream.stream,
        });
        await nonCiPresenter.phase('Working...', async () => {});
        nonCiPresenter.stop();
        expect(nonCiStream.chunks.length).toBeGreaterThan(0);
      }

      delete process.env.CI;
      process.env.TERM = 'dumb';
      const dumbStream = createFakeStream({ isTTY: true, columns: 80 });
      const dumbPresenter = createTerminalPresenter({
        stream: dumbStream.stream,
      });
      await dumbPresenter.phase('Working...', async () => {});
      dumbPresenter.stop();
      expect(dumbStream.chunks).toEqual([]);
    });

    it('renders runBatch atomically with nested warnings, debug info, error details, and summary', async () => {
      const successStream = createFakeStream({ isTTY: false });
      const successPresenter = createTerminalPresenter({
        stream: successStream.stream,
        debug: false,
      });

      const okBatch = await successPresenter.runBatch(
        [
          { apiName: 'main', outputDir: './out' },
          { apiName: 'admin', outputDir: './admin-out' },
        ],
        async (item, task) => {
          task.begin('Ignored in batch');
          task.step('Ignored in batch');
          task.info('Debug-only note');
          if (item.apiName === 'main') {
            task.warn('Legacy syntax used');
            return { filesWritten: 5, outputDir: './out', durationMs: 10 };
          }
          return { filesWritten: 2, outputDir: './admin-out', durationMs: 8 };
        }
      );

      expect(okBatch.errors).toEqual([]);
      expect(okBatch.results).toHaveLength(2);
      const okOutput = successStream.plainOutput();
      expect(okOutput).toContain('main → ./out (5 files,');
      expect(okOutput).toContain('Legacy syntax used');
      expect(okOutput).not.toContain('Debug-only note');
      expect(okOutput).toContain('admin → ./admin-out (2 files,');
      expect(okOutput).toMatch(/Generated 2 APIs \(7 files, \d+ms\)/);

      // Partial failure + debug mode + silent exitCode 0 vs non-zero
      const failStream = createFakeStream({ isTTY: false });
      const failPresenter = createTerminalPresenter({
        stream: failStream.stream,
        debug: true,
      });

      const failBatch = await failPresenter.runBatch(
        [
          { apiName: 'ok-api', outputDir: './ok' },
          { apiName: 'help-api', outputDir: './help' },
          { apiName: 'broken-api', outputDir: './broken' },
          { apiName: 'non-zero-help-api', outputDir: './nz' },
        ],
        async (item, task) => {
          if (item.apiName === 'ok-api') {
            task.info('Debug info for ok-api');
            return { filesWritten: 1, outputDir: './ok', durationMs: 3 };
          }
          if (item.apiName === 'help-api') {
            throw new CommanderError(0, 'commander.helpDisplayed', '(help)');
          }
          if (item.apiName === 'non-zero-help-api') {
            throw new CommanderError(1, 'commander.help', '(help)');
          }
          throw new QraftCliError('Failed to read schema', {
            code: 'ERR_INVALID_OPENAPI_SCHEMA',
            cause: new Error('ENOENT: missing broken.yaml'),
          });
        }
      );

      expect(failBatch.errors.map((entry) => entry.apiName)).toEqual([
        'broken-api',
        'non-zero-help-api',
      ]);
      const failOutput = failStream.plainOutput();
      expect(failOutput).toContain('Debug info for ok-api');
      expect(failOutput).toContain('broken-api → ./broken');
      expect(failOutput).toContain('Failed to read schema');
      expect(failOutput).toContain('Caused by:');
      expect(failOutput).toContain('ENOENT: missing broken.yaml');
      // Non-zero silent commander.help is recorded in errors without rendering "(help)"
      expect(failOutput).not.toContain('(help)');
      // runBatch does not duplicate the batch failure summary (thrown by caller)
      expect(failOutput).not.toContain('Generated 4 APIs');

      // Silent exitCode === 0 items are not counted in Generated N APIs summary
      const silentStream = createFakeStream({ isTTY: false });
      const silentPresenter = createTerminalPresenter({
        stream: silentStream.stream,
      });
      await silentPresenter.runBatch(
        [
          { apiName: 'real-api', outputDir: './real' },
          { apiName: 'help-api', outputDir: './help' },
        ],
        async (item) => {
          if (item.apiName === 'help-api') {
            throw new CommanderError(0, 'commander.helpDisplayed', '(help)');
          }
          return { filesWritten: 2, outputDir: './real', durationMs: 4 };
        }
      );
      expect(silentStream.plainOutput()).toMatch(
        /Generated 1 API \(2 files, \d+ms\)/
      );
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

  describe('noop helpers', () => {
    it('implements noop task reporter and presenter without throwing', async () => {
      const taskReporter = createNoopTaskReporter();
      expect(() => {
        taskReporter.begin('title');
        taskReporter.step('a');
        taskReporter.info('b');
        taskReporter.warn('c');
        taskReporter.pluginDone({ name: 'p', filesCount: 1, durationMs: 2 });
      }).not.toThrow();

      const presenter = createNoopPresenter();
      presenter.info('i');
      presenter.warn('w');
      presenter.error(new Error('e'));
      presenter.stop();

      await expect(presenter.phase('p', async () => 42)).resolves.toBe(42);
      await expect(
        presenter.runSingle({}, async () => ({
          filesWritten: 1,
          outputDir: '.',
          durationMs: 1,
        }))
      ).resolves.toEqual({ filesWritten: 1, outputDir: '.', durationMs: 1 });

      const batch = await presenter.runBatch(
        [{ apiName: 'a' }, { apiName: 'b' }, { apiName: 'c' }],
        async (item) => {
          if (item.apiName === 'b') {
            throw new CommanderError(0, 'commander.helpDisplayed', '(help)');
          }
          if (item.apiName === 'c') {
            throw new Error('boom');
          }
          return { filesWritten: 2, outputDir: '.', durationMs: 3 };
        }
      );
      expect(batch.results[0]).toEqual({
        filesWritten: 2,
        outputDir: '.',
        durationMs: 3,
      });
      expect(batch.results[1]).toBeUndefined();
      expect(batch.errors).toHaveLength(1);
      expect(batch.errors[0].apiName).toBe('c');
    });
  });
});
