import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hasArrowSeparator,
  splitOnArrowSeparator,
  splitOperationOptionEntry,
  warnAmbiguousLegacyColonSeparator,
} from './splitOperationOptionEntry.js';

describe('splitOperationOptionEntry utils', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('hasArrowSeparator', () => {
    it('matches whitespace-padded => and trailing => separators', () => {
      expect(hasArrowSeparator('/files/** => queryOptions')).toBe(true);
      expect(hasArrowSeparator('/files/**\t=>\tqueryOptions')).toBe(true);
      expect(hasArrowSeparator('/files/** => ')).toBe(true);
      expect(hasArrowSeparator('/files/** =>')).toBe(true);
      expect(hasArrowSeparator('/** => ^get => ')).toBe(true);
    });

    it('rejects unspaced =>, legacy ==>, and colon separators', () => {
      expect(hasArrowSeparator('foo=>bar')).toBe(false);
      expect(hasArrowSeparator('foo =>bar')).toBe(false);
      expect(hasArrowSeparator('foo=> bar')).toBe(false);
      expect(hasArrowSeparator('foo ==> bar')).toBe(false);
      expect(hasArrowSeparator('/files/**:queryOptions')).toBe(false);
    });
  });

  describe('splitOnArrowSeparator', () => {
    it('splits on the first => separator and preserves colons on both sides', () => {
      expect(
        splitOnArrowSeparator(
          'post /v1/items:query => (?:get|fetch)(.+) => find$1'
        )
      ).toEqual(['post /v1/items:query', '(?:get|fetch)(.+) => find$1']);
    });

    it('handles empty right-hand sides with or without trailing spaces', () => {
      expect(splitOnArrowSeparator('/** => ^get => ')).toEqual([
        '/**',
        '^get => ',
      ]);
      expect(splitOnArrowSeparator('^get => ')).toEqual(['^get', '']);
      expect(splitOnArrowSeparator('^get =>')).toEqual(['^get', '']);
    });

    it('returns undefined when => separator is absent', () => {
      expect(splitOnArrowSeparator('/files/**:queryOptions')).toBeUndefined();
      expect(
        splitOnArrowSeparator('/files/** ==> queryOptions')
      ).toBeUndefined();
    });
  });

  describe('splitOperationOptionEntry', () => {
    it('prefers => separator over colons in the entry', () => {
      expect(
        splitOperationOptionEntry('post /v1/items:query => useQuery')
      ).toEqual({
        separator: 'arrow',
        left: 'post /v1/items:query',
        right: 'useQuery',
        ambiguousLegacyColon: false,
      });
    });

    it('parses single legacy colon without ambiguity', () => {
      expect(splitOperationOptionEntry('/files/**:queryOptions')).toEqual({
        separator: 'legacy-colon',
        left: '/files/**',
        right: 'queryOptions',
        ambiguousLegacyColon: false,
      });
    });

    it('splits multiple legacy colons on the last colon and flags ambiguity', () => {
      expect(splitOperationOptionEntry('/v1/items:query:useQuery')).toEqual({
        separator: 'legacy-colon',
        left: '/v1/items:query',
        right: 'useQuery',
        ambiguousLegacyColon: true,
      });
    });

    it('returns none when neither => nor : is present', () => {
      expect(splitOperationOptionEntry('/files/**')).toEqual({
        separator: 'none',
        left: '/files/**',
        right: undefined,
        ambiguousLegacyColon: false,
      });
    });

    it('supports first-colon legacy splitting via legacyColonStrategy: first', () => {
      expect(
        splitOperationOptionEntry('/**:query.filter:status', {
          legacyColonStrategy: 'first',
        })
      ).toEqual({
        separator: 'legacy-colon',
        left: '/**',
        right: 'query.filter:status',
        ambiguousLegacyColon: true,
      });

      expect(
        splitOperationOptionEntry('/files/**:queryOptions', {
          legacyColonStrategy: 'first',
        })
      ).toEqual({
        separator: 'legacy-colon',
        left: '/files/**',
        right: 'queryOptions',
        ambiguousLegacyColon: false,
      });

      expect(
        splitOperationOptionEntry('post /v1/items:query => useQuery', {
          legacyColonStrategy: 'first',
        })
      ).toEqual({
        separator: 'arrow',
        left: 'post /v1/items:query',
        right: 'useQuery',
        ambiguousLegacyColon: false,
      });

      expect(
        splitOperationOptionEntry('/files/**', {
          legacyColonStrategy: 'first',
        })
      ).toEqual({
        separator: 'none',
        left: '/files/**',
        right: undefined,
        ambiguousLegacyColon: false,
      });
    });
  });

  describe('warnAmbiguousLegacyColonSeparator', () => {
    it('emits a warning via console.warn suggesting => syntax', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      warnAmbiguousLegacyColonSeparator({
        optionName: '--filter-callbacks',
        rawEntry: '/v1/items:query:useQuery',
        suggestedEntry: '/v1/items:query => useQuery',
      });

      expect(warnSpy).toHaveBeenCalledOnce();
      const message = String(warnSpy.mock.calls[0]?.[0]);
      expect(message).toContain('--filter-callbacks');
      expect(message).toContain('/v1/items:query:useQuery');
      expect(message).toContain("Use ' => ' instead");
      expect(message).toContain('/v1/items:query => useQuery');
    });
  });
});
