import { decryptToken, encryptToken, tokenAad, type Keyring } from "./crypto.ts";
import { GbpError } from "./errors.ts";
import { refreshAccessToken, type OAuthConfig } from "./oauth.ts";
import type { AccountStore, GbpAccountRow } from "./store.ts";

const SKEW_MS = 60_000; // refresh a minute early

export interface TokenServiceDeps {
  store: AccountStore;
  ring: Keyring;
  oauth: OAuthConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

/**
 * Hands out valid access tokens for a stored Google account.
 * - Uses the cached access token while it is still valid.
 * - Single-flight per account inside one process, so a burst of API calls causes
 *   one refresh, not many.
 * - On invalid_grant it flips the account to `reauth_required` so the UI can show
 *   "Reconnect Google" instead of failing silently forever.
 * - A DECRYPT_FAILED is a server config problem, so it never disconnects the user.
 */
export function createTokenService(deps: TokenServiceDeps) {
  const now = deps.now ?? Date.now;
  const inflight = new Map<string, Promise<string>>();

  async function refresh(acct: GbpAccountRow): Promise<string> {
    if (!acct.refresh_token_enc) {
      throw new GbpError("REAUTH_REQUIRED", "No encrypted refresh token stored for this account");
    }
    const refreshToken = decryptToken(acct.refresh_token_enc, tokenAad(acct.org_id, acct.google_sub, "refresh"), deps.ring);
    try {
      const t = await refreshAccessToken(refreshToken, deps.oauth, deps.fetchImpl ?? fetch, now());
      const enc = encryptToken(t.accessToken, tokenAad(acct.org_id, acct.google_sub, "access"), deps.ring);
      await deps.store.saveAccessToken(acct.id, enc, t.expiresAt.toISOString());
      return t.accessToken;
    } catch (e) {
      if (e instanceof GbpError && e.code === "REAUTH_REQUIRED") {
        await deps.store.setStatus(acct.id, "reauth_required", "invalid_grant");
      }
      throw e;
    }
  }

  return {
    async getAccessToken(accountId: string, opts: { forceRefresh?: boolean } = {}): Promise<string> {
      const acct = await deps.store.getAccount(accountId);
      if (!acct) throw new GbpError("NOT_FOUND");
      if (acct.status === "reauth_required" || acct.status === "disconnected") throw new GbpError("REAUTH_REQUIRED");

      if (!opts.forceRefresh && acct.access_token_enc && acct.access_token_expires_at) {
        const exp = Date.parse(acct.access_token_expires_at);
        if (exp - SKEW_MS > now()) {
          try {
            return decryptToken(acct.access_token_enc, tokenAad(acct.org_id, acct.google_sub, "access"), deps.ring);
          } catch {
            // cached token unreadable: fall through and mint a new one
          }
        }
      }

      const existing = inflight.get(accountId);
      if (existing) return existing;
      const p = refresh(acct).finally(() => inflight.delete(accountId));
      inflight.set(accountId, p);
      return p;
    },
  };
}
export type TokenService = ReturnType<typeof createTokenService>;
