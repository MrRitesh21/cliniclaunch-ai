import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { GbpError } from "./errors.ts";

/**
 * AES-256-GCM token encryption.
 *
 * Fixes over the previous design:
 *  - TOKEN_ENCRYPTION_KEY is REQUIRED. No fallback derived from
 *    SUPABASE_SERVICE_ROLE_KEY (rotating that key destroyed every stored token).
 *  - Keys are derived with HKDF, not used raw.
 *  - Ciphertext is versioned and tagged with a key id, so keys can be rotated.
 *  - AAD binds each ciphertext to its owner (org + Google account + token kind),
 *    so a token copied to another clinic's row fails to decrypt.
 *
 * Blob format: gbp1.<keyId>.<iv>.<tag>.<ciphertext>  (base64url parts)
 */
const FORMAT = "gbp1";
const KEY_ID_RE = /^[A-Za-z0-9_-]{1,16}$/;

export interface KeyEntry {
  id: string;
  key: Buffer;
}
export interface Keyring {
  current: KeyEntry;
  previous?: KeyEntry;
}
type Env = Record<string, string | undefined>;

export function deriveKey(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "clinicx-gbp", purpose, 32));
}

function entry(secret: string | undefined, id: string, name: string): KeyEntry {
  if (!secret || secret.length < 32) {
    throw new GbpError("CONFIG", `${name} must be set and at least 32 characters`);
  }
  if (!KEY_ID_RE.test(id)) throw new GbpError("CONFIG", `${name} key id is invalid`);
  return { id, key: deriveKey(secret, "token-encryption") };
}

export function loadKeyring(env: Env = process.env): Keyring {
  const ring: Keyring = {
    current: entry(env.TOKEN_ENCRYPTION_KEY, env.TOKEN_ENCRYPTION_KEY_ID ?? "k1", "TOKEN_ENCRYPTION_KEY"),
  };
  if (env.TOKEN_ENCRYPTION_KEY_PREVIOUS) {
    ring.previous = entry(
      env.TOKEN_ENCRYPTION_KEY_PREVIOUS,
      env.TOKEN_ENCRYPTION_KEY_PREVIOUS_ID ?? "k0",
      "TOKEN_ENCRYPTION_KEY_PREVIOUS",
    );
  }
  return ring;
}

const b64 = (b: Buffer) => b.toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url");

export function encryptToken(plaintext: string, aad: string, ring: Keyring): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", ring.current.key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [FORMAT, ring.current.id, b64(iv), b64(cipher.getAuthTag()), b64(ct)].join(".");
}

export function decryptToken(blob: string, aad: string, ring: Keyring): string {
  const parts = blob.split(".");
  if (parts.length !== 5 || parts[0] !== FORMAT) throw new GbpError("DECRYPT_FAILED");
  const [, keyId, ivB64, tagB64, ctB64] = parts;
  const candidates = [ring.current, ring.previous].filter((k): k is KeyEntry => !!k);
  candidates.sort((a, b) => Number(b.id === keyId) - Number(a.id === keyId)); // matching id first
  for (const k of candidates) {
    try {
      const d = createDecipheriv("aes-256-gcm", k.key, unb64(ivB64));
      d.setAAD(Buffer.from(aad, "utf8"));
      d.setAuthTag(unb64(tagB64));
      return Buffer.concat([d.update(unb64(ctB64)), d.final()]).toString("utf8");
    } catch {
      // wrong key or tampered data: try the next key
    }
  }
  throw new GbpError("DECRYPT_FAILED");
}

/** True when the blob was written with a key other than the current one. */
export function needsReencrypt(blob: string, ring: Keyring): boolean {
  return blob.split(".")[1] !== ring.current.id;
}

export const tokenAad = (orgId: string, googleSub: string, kind: "refresh" | "access") =>
  `gbp:${orgId}:${googleSub}:${kind}`;
