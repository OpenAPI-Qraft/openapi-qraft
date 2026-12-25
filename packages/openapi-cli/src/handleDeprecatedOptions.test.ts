import { describe, expect, it, vi } from 'vitest';
import { handleDeprecatedOptions } from './handleDeprecatedOptions.js';

describe('handleDeprecatedOptions', () => {
  it('should replace -rm with -c without calling console.warn when no callback is provided', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const result = handleDeprecatedOptions(['-rm']);
      expect(result).toEqual(['-c']);
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('should emit deprecation warning for -rm via onWarning', () => {
    const onWarning = vi.fn();
    handleDeprecatedOptions(['-rm'], onWarning);
    expect(onWarning).toHaveBeenCalledTimes(1);
    expect(onWarning.mock.calls[0][0]).toContain('-rm');
    expect(onWarning.mock.calls[0][0]).toContain('-c');
    expect(onWarning.mock.calls[0][0]).toContain('v3.0');
  });

  it('should not modify other arguments', () => {
    const onWarning = vi.fn();
    const result = handleDeprecatedOptions(
      ['--output-dir', 'src/api', '-o'],
      onWarning
    );
    expect(result).toEqual(['--output-dir', 'src/api', '-o']);
    expect(onWarning).not.toHaveBeenCalled();
  });

  it('should handle mixed arguments with deprecated option', () => {
    const onWarning = vi.fn();
    const result = handleDeprecatedOptions(
      ['--plugin', 'tanstack-query-react', '-rm', '-o', 'src/api'],
      onWarning
    );
    expect(result).toEqual([
      '--plugin',
      'tanstack-query-react',
      '-c',
      '-o',
      'src/api',
    ]);
    expect(onWarning).toHaveBeenCalledTimes(1);
  });

  it('routes warnings to a custom onWarning callback', () => {
    const customWarn = vi.fn();
    const result = handleDeprecatedOptions(
      ['-rm', '-o', 'src/api'],
      customWarn
    );
    expect(result).toEqual(['-c', '-o', 'src/api']);
    expect(customWarn).toHaveBeenCalledTimes(1);
    expect(customWarn.mock.calls[0][0]).toContain('-rm');
  });
});
