/**
 * @module token-crypto.server
 * @description Hardened AES-256-GCM encryption for Google Business Profile OAuth tokens.
 *
 * Delegates to `src/server/gbp/crypto.ts`:
 *  - Requires `TOKEN_ENCRYPTION_KEY` (>= 32 chars). Never falls back to `SUPABASE_SERVICE_ROLE_KEY`.
 *  - Derives keys with HKDF-SHA256 (`clinicx-gbp`).
 *  - Tags ciphertext with version + key id (`gbp1.<keyId>.<iv>.<tag>.<ct>`) for rotation.
 *  - Supports optional AAD binding tokens to their owning organization/account/token kind.
 */

import {
  decryptToken as gbpDecryptToken,
  encryptToken as gbpEncryptToken,
  loadKeyring,
  needsReencrypt,
  tokenAad,
} from "@/server/gbp/crypto";

export { loadKeyring, needsReencrypt, tokenAad };

/**
 * Encrypts a plaintext token string using TOKEN_ENCRYPTION_KEY (no fallback).
 */
export function encryptToken(plaintext: string, aad = "gbp:default"): string {
  if (!plaintext) return "";
  return gbpEncryptToken(plaintext, aad, loadKeyring());
}

/**
 * Decrypts a `gbp1.<keyId>...` ciphertext string back to plaintext.
 * Returns null if decryption fails or TOKEN_ENCRYPTION_KEY is missing/invalid.
 */
export function decryptToken(encryptedString: string, aad = "gbp:default"): string | null {
  if (!encryptedString) return null;
  try {
    return gbpDecryptToken(encryptedString, aad, loadKeyring());
  } catch (err) {
    console.error("[token-crypto] Token decryption failed:", (err as Error).message);
    return null;
  }
}
