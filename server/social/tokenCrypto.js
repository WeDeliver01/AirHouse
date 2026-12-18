/**
 * Sealing for OAuth tokens and OAuth state.
 *
 * Tokens for a creator's Instagram, TikTok or YouTube account are as good as
 * their password for reading that account's data, so they are stored as
 * AES-256-GCM ciphertext and the database never holds one in the clear. The
 * same sealing protects the OAuth `state` round-trip: it carries the PKCE
 * verifier, which must not be readable by the platform it is sent through.
 *
 * Format: "v1.<iv>.<tag>.<ciphertext>", each part base64url.
 */

import crypto from 'crypto';

const VERSION = 'v1';

/** Accepts a 32-byte key as base64, base64url or hex. Returns a Buffer or null. */
export function parseKey(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(trimmed)) return Buffer.from(trimmed, 'hex');
  try {
    const buf = Buffer.from(trimmed.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    return buf.length === 32 ? buf : null;
  } catch {
    return null;
  }
}

export function seal(plaintext, key) {
  if (!key) throw new Error('No encryption key configured');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), body.toString('base64url')].join('.');
}

/** Returns the plaintext, or null if the value was tampered with or sealed under another key. */
export function unseal(sealed, key) {
  if (!key || typeof sealed !== 'string') return null;
  const parts = sealed.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) return null;
  try {
    const [, iv, tag, body] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function sealJson(value, key) {
  return seal(JSON.stringify(value), key);
}

export function unsealJson(sealed, key) {
  const text = unseal(sealed, key);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** PKCE (RFC 7636) verifier and S256 challenge. */
export function pkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function randomNonce() {
  return crypto.randomBytes(16).toString('base64url');
}

/** Constant-time string comparison. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
