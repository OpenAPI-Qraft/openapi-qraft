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
    throw new InvalidTokenError('Invalid token specified: must be a string');
  }

  const pos = options?.header === true ? 0 : 1;
  const part = token.split('.')[pos];

  if (typeof part !== 'string') {
    throw new InvalidTokenError(
      `Invalid token specified: missing part #${pos + 1}`
    );
  }

  let decoded: string;
  try {
    decoded = decodeBase64Url(part);
  } catch (error) {
    throw new InvalidTokenError(
      `Invalid token specified: invalid base64 for part #${pos + 1} (${getErrorMessage(error)})`
    );
  }

  try {
    return JSON.parse(decoded) as T;
  } catch (error) {
    throw new InvalidTokenError(
      `Invalid token specified: invalid json for part #${pos + 1} (${getErrorMessage(error)})`
    );
  }
}

function decodeBase64Url(input: string): string {
  const bytes = decodeBase64UrlToBytes(input);
  return decodeBytes(bytes);
}

function decodeBase64UrlToBytes(input: string): Uint8Array {
  if (input.length % 4 === 1) {
    throw new Error('Base64URL string has an invalid length');
  }

  if (/[^A-Za-z0-9_-]/.test(input)) {
    throw new Error('Invalid Base64URL character');
  }

  const padding = '='.repeat((4 - (input.length % 4)) % 4);
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/') + padding;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

function decodeBytes(bytes: Uint8Array): string {
  const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

  try {
    return utf8Decoder.decode(bytes);
  } catch (error) {
    if (!(error instanceof TypeError)) {
      throw error;
    }
  }

  // Legacy tokens may encode non-UTF-8 Latin-1/ISO-8859-1 bytes, which cause
  // strict UTF-8 decoding to throw a TypeError. Falling back to Latin-1 is
  // safe because TextDecoder was already constructed above, bytes is a freshly
  // decoded Uint8Array, and JSON.parse validates the decoded string next.
  let result = '';
  for (let i = 0; i < bytes.length; i++) {
    result += String.fromCharCode(bytes[i]);
  }
  return result;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
