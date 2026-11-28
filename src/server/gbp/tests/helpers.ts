import { loadKeyring } from "../crypto.ts";
import type { OAuthConfig } from "../oauth.ts";
import type { AccountStatus, AccountStore, GbpAccountRow, UpsertAccountInput } from "../store.ts";

export const ENV = { TOKEN_ENCRYPTION_KEY: "a".repeat(48), TOKEN_ENCRYPTION_KEY_ID: "k1" };
export const ring = () => loadKeyring(ENV);
export const oauthCfg: OAuthConfig = { clientId: "CID", clientSecret: "CSEC", redirectUri: "https://app.example.com/api/public/google-oauth-callback" };

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export class MemoryAccountStore implements AccountStore {
  rows = new Map<string, GbpAccountRow>();
  private seq = 1;
  async getAccount(id: string) {
    return this.rows.get(id) ?? null;
  }
  async findAccount(orgId: string, googleSub: string) {
    return [...this.rows.values()].find((r) => r.org_id === orgId && r.google_sub === googleSub) ?? null;
  }
  async upsertAccount(i: UpsertAccountInput) {
    const existing = await this.findAccount(i.org_id, i.google_sub);
    const id = existing?.id ?? `acct_${this.seq++}`;
    const refresh_token_enc = i.refresh_token_enc ?? existing?.refresh_token_enc ?? "";
    this.rows.set(id, {
      id,
      org_id: i.org_id,
      google_sub: i.google_sub,
      google_email: i.google_email,
      refresh_token_enc,
      access_token_enc: i.access_token_enc,
      access_token_expires_at: i.access_token_expires_at,
      scopes: i.scopes,
      status: "connected",
      last_error_code: null,
    });
    return { id };
  }
  async saveAccessToken(id: string, enc: string, expiresAt: string) {
    const r = this.rows.get(id);
    if (r) { r.access_token_enc = enc; r.access_token_expires_at = expiresAt; }
  }
  async setStatus(id: string, status: AccountStatus, errorCode: string | null = null) {
    const r = this.rows.get(id);
    if (r) { r.status = status; r.last_error_code = errorCode; }
  }
}
