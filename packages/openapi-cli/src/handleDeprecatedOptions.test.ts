import { describe, expect, it } from 'vitest';
import { handleDeprecatedOptions } from './handleDeprecatedOptions.js';

describe('handleDeprecatedOptions', () => {
  it('should replace -rm with -c and return a deprecation warning', () => {
    const { argv, warnings } = handleDeprecatedOptions(['-rm']);
    expect(argv).toEqual(['-c']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('-rm');
    expect(warnings[0]).toContain('-c');
    expect(warnings[0]).toContain('v3.0');
  });

  it('should not modify other arguments', () => {
    const { argv, warnings } = handleDeprecatedOptions([
      '--output-dir',
      'src/api',
      '-o',
    ]);
    expect(argv).toEqual(['--output-dir', 'src/api', '-o']);
    expect(warnings).toEqual([]);
  });

  it('should handle mixed arguments with deprecated option', () => {
    const { argv, warnings } = handleDeprecatedOptions([
      '--plugin',
      'tanstack-query-react',
      '-rm',
      '-o',
      'src/api',
    ]);
    expect(argv).toEqual([
      '--plugin',
      'tanstack-query-react',
      '-c',
      '-o',
      'src/api',
    ]);
    expect(warnings).toHaveLength(1);
  });
});
