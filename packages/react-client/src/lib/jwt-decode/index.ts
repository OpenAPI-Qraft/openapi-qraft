export interface JwtDecodeOptions {
  header?: boolean;
}

export interface JwtHeader {
  typ?: string;
  alg?: string;
  kid?: string;
}

export interface JwtPayload {
  iss?: string;
  sub?: string;
  aud?: string[] | string;
  exp?: number;
  nbf?: number;
  iat?: number;
  jti?: string;
}

export class InvalidTokenError extends Error {}

InvalidTokenError.prototype.name = 'InvalidTokenError';

/**
 * Decodes the header of a JWT without verifying its signature.
 *
 * @returns The decoded JWT header object.
 * @throws {@link InvalidTokenError} When the token is not a string, is missing the header part, or contains invalid Base64URL or JSON.
 */
export function jwtDecode<T = JwtHeader>(
  token: string,
  options: JwtDecodeOptions & { header: true }
): T;
/**
 * Decodes the payload of a JWT without verifying its signature.
 *
 * @returns The decoded JWT payload object.
 * @throws {@link InvalidTokenError} When the token is not a string, is missing the payload part, or contains invalid Base64URL or JSON.
 */
export function jwtDecode<T = JwtPayload>(
  token: string,
  options?: JwtDecodeOptions
): T;
/**
 * Decodes either the header or payload of a JWT without verifying its signature.
 *
 * @returns The decoded JWT header or payload object.
 * @throws {@link InvalidTokenError} When the token is not a string, is missing the requested part, or contains invalid Base64URL or JSON.
 */
export function jwtDecode<T = JwtHeader | JwtPayload>(
  token: string,
  options?: JwtDecodeOptions
): T {
  if (typeof token !== 'string') {
    throw invalidToken('must be a string');
  }

  const pos = options?.header === true ? 0 : 1;
  const part = token.split('.')[pos];

  if (typeof part !== 'string') {
    throw invalidToken(`missing part #${pos + 1}`);
  }

  let decoded: string;
  try {
    decoded = decodeBase64Url(part);
  } catch (error) {
    throw invalidToken(
      `invalid base64 for part #${pos + 1} (${getErrorMessage(error)})`
    );
  }

  try {
    return JSON.parse(decoded) as T;
  } catch (error) {
    throw invalidToken(
      `invalid json for part #${pos + 1} (${getErrorMessage(error)})`
    );
  }
}

function invalidToken(reason: string): InvalidTokenError {
  return new InvalidTokenError(`Invalid token specified: ${reason}`);
}

function decodeBase64Url(input: string): string {
  const remainder = input.length % 4;
  if (remainder === 1) {
    throw new Error('base64 string is not of the correct length');
  }

  const padding = remainder === 0 ? '' : '='.repeat(4 - remainder);
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/') + padding;
  const binary = atob(base64);

  // Pure ASCII bytes are identical in UTF-8 and Latin-1, so skip Uint8Array/TextDecoder.
  if (!/[\x80-\xff]/.test(binary)) {
    return binary;
  }

  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));

  // Requires standard `TextDecoder('utf-8', { fatal: true })` (all modern browsers,
  // Node 11+, Deno, Bun, Workers). Runtimes lacking it (e.g. React Native / Hermes
  // without a polyfill) must polyfill `TextDecoder` to decode non-ASCII JWT payloads.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    if (!(error instanceof TypeError)) {
      throw error;
    }
  }

  // atob already returns a Latin-1 binary string (1 byte per code unit), used
  // here as the fallback for legacy non-UTF-8 tokens when strict UTF-8
  // decoding fails (safe because JSON.parse validates the output next).
  return binary;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
