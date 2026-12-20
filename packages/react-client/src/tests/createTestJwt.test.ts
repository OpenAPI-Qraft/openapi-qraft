import { describe, expect, it } from 'vitest';
import { jwtDecode } from '../lib/jwt-decode/index.js';
import { createTestJwt } from './createTestJwt.js';

function encodeWithBuffer(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf-8').toString('base64url');
}

describe('createTestJwt', () => {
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
});
