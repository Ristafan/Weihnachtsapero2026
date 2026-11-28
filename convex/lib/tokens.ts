const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export const CARD_TOKEN_LENGTH = 12;
export const SESSION_TOKEN_LENGTH = 32;

/**
 * Random URL-safe (base64url alphabet) token. The alphabet has exactly 64
 * characters, so `byte & 63` is uniform and needs no rejection sampling.
 */
export function randomToken(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b & 63];
  return out;
}

export const newCardToken = () => randomToken(CARD_TOKEN_LENGTH);
export const newSessionToken = () => randomToken(SESSION_TOKEN_LENGTH);

/** Cheap shape check before touching the database with a client-supplied token. */
export function looksLikeToken(token: string, maxLength = SESSION_TOKEN_LENGTH): boolean {
  return token.length > 0 && token.length <= maxLength && /^[A-Za-z0-9_-]+$/.test(token);
}
