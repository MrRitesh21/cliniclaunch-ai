import { createHmac, timingSafeEqual } from "node:crypto";
import { deriveKey } from "./crypto.ts";
import { GbpError } from "./errors.ts";

/**
 * Signed OAuth `state`. The callback route is public, so state is the only thing
 * tying a Google redirect to the clinic/user who started it. It carries the org,
 * user, a nonce (also stored in an HttpOnly cookie => login-CSRF protection),
 * an expiry and a validated return path.
 */
export interface OAuthStatePayload {
  org: string;
  clinic?: string;
  usr: string;
  nonce: string;
  exp: number; // epoch ms
  ret: string; // same-origin return path
}

export const STATE_TTL_MS = 10 * 60 * 1000;

export function stateKey(env: Record<string, string | undefined> = process.env): Buffer {
  const secret = env.TOKEN_ENCRYPTION_KEY;
  if (!secret || secret.length < 32) throw new GbpError("CONFIG", "TOKEN_ENCRYPTION_KEY missing");
  return deriveKey(secret, "oauth-state");
}

const mac = (data: string, key: Buffer) => createHmac("sha256", key).update(data).digest("base64url");

export function signState(p: OAuthStatePayload, key: Buffer): string {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${mac(body, key)}`;
}

export function verifyState(token: string, key: Buffer, now = Date.now()): OAuthStatePayload {
  const bad = () => new GbpError("INVALID_STATE");
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) throw bad();
  const expected = Buffer.from(mac(body, key));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw bad();
  let p: OAuthStatePayload;
  try {
    p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    throw bad();
  }
  if (!p || typeof p.exp !== "number" || p.exp < now) throw bad();
  if (!p.org || !p.usr || !p.nonce) throw bad();
  return p;
}

/** Only same-origin absolute paths. Blocks open redirects such as //evil.com or /\evil.com. */
export function safeReturnPath(input: string | null | undefined, fallback = "/dashboard/google-business"): string {
  if (!input || !input.startsWith("/") || input.startsWith("//") || /[\\\u0000-\u001f]/.test(input)) {
    return fallback;
  }
  return input;
}
