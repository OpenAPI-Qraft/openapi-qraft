import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvalidTokenError, jwtDecode } from '../lib/jwt-decode/index.js';
import { createTestJwt } from './createTestJwt.js';

function encodeWithBuffer(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf-8').toString('base64url');
}

describe('createTestJwt', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates valid jwt', () => {
    expect(jwtDecode(createTestJwt({ exp: 123, iat: 100 }))).toEqual({
      exp: 123,
      iat: 100,
    });
  });

  it('produces the exact same Base64URL output as Buffer.from', () => {
    const payload = { exp: Number.MAX_SAFE_INTEGER, iat: 0 };
    const token = createTestJwt(payload);
    const [headerPart, payloadPart, signaturePart] = token.split('.');

    expect(headerPart).toBe(encodeWithBuffer({ alg: 'none', typ: 'JWT' }));
    expect(payloadPart).toBe(encodeWithBuffer(payload));
    expect(signaturePart).toBe('');
    expect(
      JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf-8'))
    ).toEqual(payload);
  });

  describe.each([
    { label: 'with TextDecoder', disableTextDecoder: false },
    { label: 'without TextDecoder', disableTextDecoder: true },
  ])(
    'Buffer cross-compatibility and corner cases ($label)',
    ({ disableTextDecoder }) => {
      function setupDecoderMode() {
        if (disableTextDecoder) {
          vi.stubGlobal('TextDecoder', undefined);
        }
      }

      it('decodes Buffer-encoded corner-case JSON payloads identically', () => {
        setupDecoderMode();

        const payloads: unknown[] = [
          {},
          { exp: 0, iat: -1, float: 3.14159, max: Number.MAX_SAFE_INTEGER },
          { nested: { arr: [true, false, null, ''] } },
          {
            escaped: 'quote" backslash\\ slash/ nl\n cr\r tab\t nul\u0000',
          },
          // Boundary between 0x7f (last ASCII) and 0x80 (first 2-byte UTF-8)
          { asciiEnd: '\u007f', nonAsciiStart: '\u0080' },
          {
            cyrillic: 'Привет мир',
            cjk: '你好世界',
            rtl: 'مرحبا بالعالم',
            combining: 'e\u0301',
            zwjEmoji: '👨‍👩‍👧‍👦🏳️‍🌈🚀',
            math: '𝔘𝔫𝔦𝔠𝔬𝔡𝔢',
          },
          { large: 'a'.repeat(10_000) },
          { largeUtf8: 'я🚀'.repeat(2_500) },
        ];

        for (const payload of payloads) {
          const header = { alg: 'HS256', typ: 'JWT', kid: 'k-1' };
          const token = `${encodeWithBuffer(header)}.${encodeWithBuffer(payload)}.sig`;

          expect(jwtDecode(token, { header: true })).toEqual(header);
          expect(jwtDecode(token)).toEqual(payload);
        }
      });

      it('handles Buffer-encoded tokens with 2 parts, 5 parts, and trailing dot', () => {
        setupDecoderMode();
        const header = encodeWithBuffer({ alg: 'none' });
        const payload = encodeWithBuffer({ sub: 'edge' });

        expect(jwtDecode(`${header}.${payload}`)).toEqual({ sub: 'edge' });
        expect(jwtDecode(`${header}.${payload}.`)).toEqual({ sub: 'edge' });
        expect(jwtDecode(`${header}.${payload}.a.b.c`)).toEqual({
          sub: 'edge',
        });
      });

      it('matches Buffer latin1 decoding for legacy non-UTF-8 and invalid UTF-8 bytes inside JSON strings', () => {
        setupDecoderMode();

        // Raw bytes for {"s":"<bytes>"} containing 0x80, 0xa0, 0xe9, 0xff and truncated UTF-8 0xe2 0x82
        const rawBytes = Buffer.from([
          0x7b, 0x22, 0x73, 0x22, 0x3a, 0x22, 0x80, 0xa0, 0xe9, 0xff, 0xe2,
          0x82, 0x22, 0x7d,
        ]);
        const token = `${encodeWithBuffer({ alg: 'HS256' })}.${rawBytes.toString('base64url')}.sig`;

        const expected = JSON.parse(rawBytes.toString('latin1')) as {
          s: string;
        };
        expect(jwtDecode<{ s: string }>(token)).toEqual(expected);
      });

      it('accepts padded and standard Base64 payloads consistently', () => {
        setupDecoderMode();
        const validHeader = encodeWithBuffer({ alg: 'HS256' });
        const payload = { a: '??>>??', b: '12' };
        const standardBase64 = Buffer.from(
          JSON.stringify(payload),
          'utf-8'
        ).toString('base64');

        expect(standardBase64).toContain('+');
        expect(standardBase64).toContain('/');
        expect(standardBase64.endsWith('=')).toBe(true);
        expect(
          jwtDecode<{ a: string; b: string }>(
            `${validHeader}.${standardBase64}.sig`
          )
        ).toEqual(payload);
      });

      it('rejects invalid Base64 characters and invalid lengths consistently', () => {
        setupDecoderMode();
        const validHeader = encodeWithBuffer({ alg: 'HS256' });

        const invalidParts = ['a', 'abcde', 'ab=d', 'ab!d', 'abéd', 'abécd'];

        for (const badPart of invalidParts) {
          expect(() => jwtDecode(`${validHeader}.${badPart}.sig`)).toThrow(
            InvalidTokenError
          );
          expect(() => jwtDecode(`${validHeader}.${badPart}.sig`)).toThrow(
            /Invalid token specified: invalid base64 for part #2/
          );
        }
      });
    }
  );
});
