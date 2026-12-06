export function createTestJwt(payload: { exp: number; iat: number }): string {
  // Token header
  const header = {
    alg: 'none',
    typ: 'JWT',
  };

  // Encode header and payload in base64url
  const encodedHeader = encodeBase64Url(JSON.stringify(header));
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));

  // Create token without signature
  return `${encodedHeader}.${encodedPayload}.`;
}

function encodeBase64Url(source: string): string {
  const bytes = new TextEncoder().encode(source);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary)
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}
