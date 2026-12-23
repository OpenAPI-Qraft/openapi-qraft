import type { Ora } from 'ora';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSpinnerReporter,
  getCliContext,
  getCliReporter,
  reportCliError,
  reportCliWarning,
  runWithCliContext,
} from './cliReporter.js';

describe('cliReporter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to console.warn and console.error outside CLI context', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(getCliContext()).toBeUndefined();
    expect(getCliReporter()).toBeUndefined();

    reportCliWarning('fallback warning');
    reportCliError('fallback error');

    expect(warnSpy).toHaveBeenCalledExactlyOnceWith('fallback warning');
    expect(errorSpy).toHaveBeenCalledExactlyOnceWith('fallback error');
  });

  it('routes warnings and errors to the active reporter inside CLI context', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const reporter = {
      info: vi.fn(),
      warn: vi.fn(),
      fail: vi.fn(),
      succeed: vi.fn(),
      stop: vi.fn(),
    };

    runWithCliContext({ reporter }, () => {
      expect(getCliReporter()).toBe(reporter);
      reportCliWarning('scoped warning');
      reportCliError('scoped error');
    });

    expect(reporter.warn).toHaveBeenCalledExactlyOnceWith('scoped warning');
    expect(reporter.fail).toHaveBeenCalledExactlyOnceWith('scoped error');
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('preserves active spinner state across warn and info calls', () => {
    const spinner = {
      isSpinning: true,
      text: 'Generating code...',
      info: vi.fn(() => {
        spinner.isSpinning = false;
        return spinner;
      }),
      warn: vi.fn(() => {
        spinner.isSpinning = false;
        return spinner;
      }),
      fail: vi.fn(() => {
        spinner.isSpinning = false;
        return spinner;
      }),
      succeed: vi.fn(() => {
        spinner.isSpinning = false;
        return spinner;
      }),
      start: vi.fn((text?: string) => {
        spinner.isSpinning = true;
        if (text !== undefined) spinner.text = text;
        return spinner;
      }),
      stop: vi.fn(() => {
        spinner.isSpinning = false;
        return spinner;
      }),
    };

    const reporter = createSpinnerReporter(spinner as unknown as Ora);

    reporter.warn('legacy separator');
    expect(spinner.warn).toHaveBeenCalledExactlyOnceWith('legacy separator');
    expect(spinner.start).toHaveBeenCalledWith('Generating code...');
    expect(spinner.isSpinning).toBe(true);

    reporter.info('detected version');
    expect(spinner.info).toHaveBeenCalledExactlyOnceWith('detected version');
    expect(spinner.isSpinning).toBe(true);

    reporter.stop();
    expect(spinner.stop).toHaveBeenCalledOnce();
    expect(spinner.isSpinning).toBe(false);

    reporter.fail('failed');
    expect(spinner.fail).toHaveBeenCalledExactlyOnceWith('failed');
  });
});
