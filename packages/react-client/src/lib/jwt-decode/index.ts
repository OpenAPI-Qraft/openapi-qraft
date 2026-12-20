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

const INVALID_JWT_ERROR_SYMBOL = /*#__PURE__*/ Symbol.for(
  '@qraft/InvalidJwtError'
);

export class InvalidJwtError extends Error {
  override readonly name = 'InvalidJwtError';
  readonly [INVALID_JWT_ERROR_SYMBOL] = true;

  static [Symbol.hasInstance](instance: unknown): instance is InvalidJwtError {
    if (this !== InvalidJwtError) {
      return Function.prototype[Symbol.hasInstance].call(this, instance);
    }

    return (
      typeof instance === 'object' &&
      instance !== null &&
      Reflect.get(instance, INVALID_JWT_ERROR_SYMBOL) === true
    );
  }
}

/**
 * Decodes the header of a JWT without verifying its signature.
 *
 * @returns The decoded JWT header object.
 * @throws {@link InvalidJwtError} When the token is not a string, is missing the header part, or contains invalid Base64URL or JSON.
 */
export function jwtDecode<T = JwtHeader>(
  token: string,
  options: JwtDecodeOptions & { header: true }
): T;
/**
 * Decodes the payload of a JWT without verifying its signature.
 *
 * @returns The decoded JWT payload object.
 * @throws {@link InvalidJwtError} When the token is not a string, is missing the payload part, or contains invalid Base64URL or JSON.
 */
export function jwtDecode<T = JwtPayload>(
  token: string,
  options?: JwtDecodeOptions
): T;
/**
 * Decodes either the header or payload of a JWT without verifying its signature.
 *
 * @returns The decoded JWT header or payload object.
 * @throws {@link InvalidJwtError} When the token is not a string, is missing the requested part, or contains invalid Base64URL or JSON.
 */
export function jwtDecode<T = JwtHeader | JwtPayload>(
  token: string,
  options?: JwtDecodeOptions
): T {
  if (typeof token !== 'string') {
    throw new InvalidJwtError('Invalid token specified: must be a string');
  }

  const pos = options?.header === true ? 0 : 1;
  const part = token.split('.')[pos];

  if (typeof part !== 'string') {
    throw new InvalidJwtError(
      `Invalid token specified: missing part #${pos + 1}`
    );
  }

  let decoded: string;
  try {
    decoded = decodeBase64Url(part);
  } catch (error) {
    throw new InvalidJwtError(
      `Invalid token specified: invalid base64 for part #${pos + 1} (${getErrorMessage(error)})`
    );
  }

  try {
    return JSON.parse(decoded) as T;
  } catch (error) {
    throw new InvalidJwtError(
      `Invalid token specified: invalid json for part #${pos + 1} (${getErrorMessage(error)})`
    );
  }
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

  const utf8Decoder = createFatalUtf8Decoder();

  if (utf8Decoder) {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    try {
      return utf8Decoder.decode(bytes);
    } catch (error) {
      if (!(error instanceof TypeError)) {
        throw error;
      }
    }
  } else {
    let percentEncoded = '';
    for (let i = 0; i < binary.length; i++) {
      percentEncoded += `%${binary.charCodeAt(i).toString(16).padStart(2, '0')}`;
    }

    try {
      return decodeURIComponent(percentEncoded);
    } catch (error) {
      if (!(error instanceof URIError)) {
        throw error;
      }
    }
  }

  // atob already returns a Latin-1 binary string (1 byte per code unit), used
  // here as the fallback for legacy non-UTF-8 tokens when strict UTF-8
  // decoding fails (safe because JSON.parse validates the output next).
  return binary;
}

function createFatalUtf8Decoder(): TextDecoder | undefined {
  if (typeof TextDecoder !== 'function') {
    return undefined;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  } catch {
    return undefined;
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
