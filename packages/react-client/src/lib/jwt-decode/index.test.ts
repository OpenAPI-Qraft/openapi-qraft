import type { JwtHeader, JwtPayload } from './index.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidJwtError, jwtDecode } from './index.js';

function encodeWithBuffer(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf-8').toString('base64url');
}

function expectInvalidJwtError(
  fn: () => unknown,
  messagePattern: RegExp
): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(InvalidJwtError);
  if (caught instanceof InvalidJwtError) {
    expect(caught.message).toMatch(messagePattern);
  }
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function encodeJsonBase64Url(value: unknown): string {
  return encodeBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function createJwt(
  header: unknown,
  payload: unknown,
  signature = 'sig'
): string {
  return `${encodeJsonBase64Url(header)}.${encodeJsonBase64Url(payload)}.${signature}`;
}

describe('jwtDecode', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodes standard and custom payload claims', () => {
    const token = createJwt(
      { typ: 'JWT', alg: 'HS256' },
      {
        iss: 'issuer',
        sub: 'subject',
        aud: ['a', 'b'],
        exp: 1700000100,
        nbf: 1700000000,
        iat: 1700000000,
        jti: 'id-1',
        role: 'admin',
      }
    );

    const decoded = jwtDecode<JwtPayload & { role: string }>(token);
    expect(decoded).toEqual({
      iss: 'issuer',
      sub: 'subject',
      aud: ['a', 'b'],
      exp: 1700000100,
      nbf: 1700000000,
      iat: 1700000000,
      jti: 'id-1',
      role: 'admin',
    });
  });

  it('decodes header when header option is true', () => {
    const token = createJwt(
      { typ: 'JWT', alg: 'RS256', kid: 'key-1' },
      { sub: 'user-1' }
    );

    const decoded = jwtDecode(token, { header: true });
    const expected: JwtHeader = { typ: 'JWT', alg: 'RS256', kid: 'key-1' };
    expect(decoded).toEqual(expected);
  });

  describe.each([
    {
      label: 'with TextDecoder',
      setup: () => {},
    },
    {
      label: 'without TextDecoder (decodeURIComponent fallback)',
      setup: () => {
        vi.stubGlobal('TextDecoder', undefined);
      },
    },
    {
      label:
        'when TextDecoder constructor throws (decodeURIComponent fallback)',
      setup: () => {
        vi.stubGlobal(
          'TextDecoder',
          vi.fn(function () {
            throw new RangeError('fatal option is not supported');
          })
        );
      },
    },
  ])('UTF-8 and Latin-1 decoding $label', ({ setup }) => {
    beforeEach(() => {
      setup();
    });

    it('decodes UTF-8 payloads including multi-byte and emoji characters', () => {
      const token = createJwt(
        { alg: 'HS256' },
        { name: 'José', greeting: '你好', icon: '🚀' }
      );

      const decoded = jwtDecode<
        JwtPayload & { name: string; greeting: string; icon: string }
      >(token);
      expect(decoded).toEqual({ name: 'José', greeting: '你好', icon: '🚀' });
    });

    it('decodes Buffer-encoded corner-case JSON payloads identically', () => {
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

    it('falls back to Latin-1 decoding for legacy non-UTF-8 tokens', () => {
      // JSON bytes for {"name":"José"} using Latin-1 byte 0xe9 for 'é'
      const latin1JsonBytes = new Uint8Array([
        0x7b, 0x22, 0x6e, 0x61, 0x6d, 0x65, 0x22, 0x3a, 0x22, 0x4a, 0x6f, 0x73,
        0xe9, 0x22, 0x7d,
      ]);
      const headerPart = encodeJsonBase64Url({ alg: 'HS256' });
      const payloadPart = encodeBase64Url(latin1JsonBytes);
      const token = `${headerPart}.${payloadPart}.sig`;

      const decoded = jwtDecode<JwtPayload & { name: string }>(token);
      expect(decoded.name).toEqual('José');
    });

    it('matches Buffer latin1 decoding for invalid and truncated UTF-8 bytes inside JSON strings', () => {
      // Raw bytes for {"s":"<bytes>"} containing 0x80, 0xa0, 0xe9, 0xff and truncated UTF-8 0xe2 0x82
      const rawBytes = Buffer.from([
        0x7b, 0x22, 0x73, 0x22, 0x3a, 0x22, 0x80, 0xa0, 0xe9, 0xff, 0xe2, 0x82,
        0x22, 0x7d,
      ]);
      const token = `${encodeWithBuffer({ alg: 'HS256' })}.${rawBytes.toString('base64url')}.sig`;

      const expected = JSON.parse(rawBytes.toString('latin1')) as {
        s: string;
      };
      expect(jwtDecode<{ s: string }>(token)).toEqual(expected);
    });

    it('preserves leading UTF-8 BOM and rejects BOM-prefixed JSON consistently', () => {
      const jsonBytes = new TextEncoder().encode(
        JSON.stringify({ sub: 'bom' })
      );
      const bomPrefixedBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...jsonBytes]);
      const token = `${encodeJsonBase64Url({ alg: 'HS256' })}.${encodeBase64Url(bomPrefixedBytes)}.sig`;

      expectInvalidJwtError(
        () => jwtDecode(token),
        /Invalid token specified: invalid json for part #2/
      );
    });
  });

  it('handles tokens with 2 parts, 5 parts, and trailing dot', () => {
    const header = encodeWithBuffer({ alg: 'none' });
    const payload = encodeWithBuffer({ sub: 'edge' });

    expect(jwtDecode(`${header}.${payload}`)).toEqual({ sub: 'edge' });
    expect(jwtDecode(`${header}.${payload}.`)).toEqual({ sub: 'edge' });
    expect(jwtDecode(`${header}.${payload}.a.b.c`)).toEqual({ sub: 'edge' });
  });

  it('handles Base64URL payloads with 0, 1, and 2 implicit padding bytes', () => {
    const header = { alg: 'HS256' };

    // Construct payloads whose JSON byte lengths yield base64url lengths mod 4 === 0, 2, 3
    const cases = [{ a: '1' }, { a: '12' }, { a: '123' }, { a: '1234' }];
    const modValues = new Set<number>();

    for (const payload of cases) {
      const encodedPayload = encodeJsonBase64Url(payload);
      modValues.add(encodedPayload.length % 4);
      const token = `${encodeJsonBase64Url(header)}.${encodedPayload}.sig`;
      expect(jwtDecode<JwtPayload & { a: string }>(token)).toEqual(payload);
    }

    expect(modValues).toEqual(new Set([0, 2, 3]));
  });

  it('decodes Base64URL URL-safe characters (- and _)', () => {
    const payload = { a: '??>>??' };
    const encoded = encodeJsonBase64Url(payload);
    expect(encoded).not.toContain('+');
    expect(encoded).not.toContain('/');
    expect(encoded).toContain('-');
    expect(encoded).toContain('_');

    const token = `${encodeJsonBase64Url({ alg: 'HS256' })}.${encoded}.sig`;
    expect(jwtDecode<JwtPayload & { a: string }>(token)).toEqual(payload);
  });

  it('decodes standard Base64 (+, /), padded (=, ==), and atob-accepted whitespace', () => {
    const headerPart = encodeJsonBase64Url({ alg: 'HS256' });

    // Standard Base64 with '+' and '/'
    const standardPayload = { a: '??>>??' };
    const standardBase64 = btoa(JSON.stringify(standardPayload));
    expect(standardBase64).toContain('+');
    expect(standardBase64).toContain('/');
    expect(
      jwtDecode<JwtPayload & { a: string }>(
        `${headerPart}.${standardBase64}.sig`
      )
    ).toEqual(standardPayload);

    // Explicitly padded Base64URL with '=' and '=='
    const paddedCases = [{ a: '1' }, { a: '12' }, { a: '123' }];
    const paddingSuffixes = new Set<string>();
    for (const payload of paddedCases) {
      const paddedBase64Url = btoa(JSON.stringify(payload))
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
      const match = paddedBase64Url.match(/=+$/);
      paddingSuffixes.add(match ? match[0] : '');
      expect(
        jwtDecode<JwtPayload & { a: string }>(
          `${headerPart}.${paddedBase64Url}.sig`
        )
      ).toEqual(payload);
    }
    expect(paddingSuffixes).toEqual(new Set(['', '=', '==']));

    // Whitespace accepted by atob when length % 4 === 0
    const whitespacePayload = { a: '1' };
    const base64Url = encodeJsonBase64Url(whitespacePayload);
    const withWhitespace = ` ${base64Url.slice(0, 4)}\n${base64Url.slice(4)}\t `;
    expect(withWhitespace.length % 4).toBe(0);
    expect(
      jwtDecode<JwtPayload & { a: string }>(
        `${headerPart}.${withWhitespace}.sig`
      )
    ).toEqual(whitespacePayload);
  });

  it('works without global Buffer', () => {
    vi.stubGlobal('Buffer', undefined);
    const token = createJwt(
      { alg: 'HS256' },
      { sub: 'no-buffer', name: 'José', icon: '🚀', exp: 42 }
    );

    expect(jwtDecode(token)).toEqual({
      sub: 'no-buffer',
      name: 'José',
      icon: '🚀',
      exp: 42,
    });
  });

  it('skips TextDecoder for pure ASCII payloads', () => {
    const decodeSpy = vi.spyOn(TextDecoder.prototype, 'decode');
    const token = createJwt({ alg: 'HS256' }, { sub: 'ascii-only' });

    expect(jwtDecode(token)).toEqual({ sub: 'ascii-only' });
    expect(decodeSpy).not.toHaveBeenCalled();
  });

  it('rethrows non-TypeError errors from TextDecoder.decode', () => {
    vi.spyOn(TextDecoder.prototype, 'decode').mockImplementation(() => {
      throw new RangeError('unexpected decoder failure');
    });

    const token = createJwt({ alg: 'HS256' }, { sub: 'José' });

    expectInvalidJwtError(
      () => jwtDecode(token),
      /Invalid token specified: invalid base64 for part #2 \(unexpected decoder failure\)/
    );
  });

  it('rethrows non-URIError errors from decodeURIComponent', () => {
    vi.stubGlobal('TextDecoder', undefined);
    vi.stubGlobal('decodeURIComponent', () => {
      throw new RangeError('unexpected decodeURIComponent failure');
    });

    const token = createJwt({ alg: 'HS256' }, { sub: 'José' });

    expectInvalidJwtError(
      () => jwtDecode(token),
      /Invalid token specified: invalid base64 for part #2 \(unexpected decodeURIComponent failure\)/
    );
  });

  it('creates InvalidJwtError with expected name, prototype chain, and cross-bundle instanceof support', () => {
    const error = new InvalidJwtError('bad');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(InvalidJwtError);
    expect(error.name).toBe('InvalidJwtError');

    const crossBundleError = Object.assign(new Error('from another bundle'), {
      [Symbol.for('@qraft/InvalidJwtError')]: true,
    });
    expect(crossBundleError instanceof InvalidJwtError).toBe(true);

    expect(new Error('plain') instanceof InvalidJwtError).toBe(false);
    expect(({} as unknown) instanceof InvalidJwtError).toBe(false);
    expect((null as unknown) instanceof InvalidJwtError).toBe(false);
    expect(('bad' as unknown) instanceof InvalidJwtError).toBe(false);

    class SubInvalidJwtError extends InvalidJwtError {}
    const subError = new SubInvalidJwtError('sub');
    expect(subError instanceof InvalidJwtError).toBe(true);
    expect(subError instanceof SubInvalidJwtError).toBe(true);
    expect(error instanceof SubInvalidJwtError).toBe(false);
  });

  it('throws InvalidJwtError when token is not a string', () => {
    expect(() => jwtDecode(null as unknown as string)).toThrow(
      new InvalidJwtError('Invalid token specified: must be a string')
    );
    expect(() =>
      jwtDecode(undefined as unknown as string, { header: true })
    ).toThrow(new InvalidJwtError('Invalid token specified: must be a string'));
  });

  it('throws InvalidJwtError when part #2 is missing', () => {
    expect(() => jwtDecode('headerOnly')).toThrow(
      new InvalidJwtError('Invalid token specified: missing part #2')
    );
  });

  it('throws InvalidJwtError when part #1 has invalid length or characters', () => {
    expectInvalidJwtError(
      () => jwtDecode('a.b', { header: true }),
      /Invalid token specified: invalid base64 for part #1/
    );
    expectInvalidJwtError(
      () => jwtDecode('ab!d.b', { header: true }),
      /Invalid token specified: invalid base64 for part #1/
    );
  });

  it('throws InvalidJwtError when part #2 has invalid length or characters', () => {
    for (const badPart of ['a', 'abcde', 'ab=d', 'ab!d', 'abéd', 'abécd']) {
      expectInvalidJwtError(
        () => jwtDecode(`header.${badPart}`),
        /Invalid token specified: invalid base64 for part #2/
      );
    }
  });

  it('throws InvalidJwtError when part #1 is empty or invalid JSON', () => {
    expectInvalidJwtError(
      () => jwtDecode('.payload', { header: true }),
      /Invalid token specified: invalid json for part #1/
    );
    const notJson = encodeBase64Url(new TextEncoder().encode('not-json'));
    expectInvalidJwtError(
      () => jwtDecode(`${notJson}.payload`, { header: true }),
      /Invalid token specified: invalid json for part #1/
    );
  });

  it('throws InvalidJwtError when part #2 is empty or invalid JSON', () => {
    expectInvalidJwtError(
      () => jwtDecode('header.'),
      /Invalid token specified: invalid json for part #2/
    );
    const notJson = encodeBase64Url(new TextEncoder().encode('not-json'));
    expectInvalidJwtError(
      () => jwtDecode(`header.${notJson}`),
      /Invalid token specified: invalid json for part #2/
    );
  });
});
