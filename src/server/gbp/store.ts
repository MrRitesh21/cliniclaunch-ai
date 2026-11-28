/**
 * Persistence boundary. Everything the module needs from Supabase goes through these
 * interfaces, so logic is testable without a database. Use the SERVICE-ROLE client:
 * token columns are deliberately unreadable by `authenticated` (see the SQL migration).
 */
export type AccountStatus = "connected" | "reauth_required" | "pending_approval" | "disconnected";

export interface GbpAccountRow {
  id: string;
  org_id: string;
  clinic_id?: string | null;
  google_sub: string;
  google_email: string;
  refresh_token_enc: string;
  access_token_enc: string | null;
  access_token_expires_at: string | null;
  scopes: string[];
  status: AccountStatus;
  last_error_code: string | null;
}

export interface UpsertAccountInput {
  org_id: string;
  clinic_id?: string | null;
  google_sub: string;
  google_email: string;
  google_name?: string | null;
  /** null => keep the stored refresh token (reconnect where Google issued none). */
  refresh_token_enc: string | null;
  access_token_enc: string;
  access_token_expires_at: string;
  scopes: string[];
}

export interface AccountStore {
  getAccount(id: string): Promise<GbpAccountRow | null>;
  findAccount(orgId: string, googleSub: string): Promise<GbpAccountRow | null>;
  upsertAccount(input: UpsertAccountInput): Promise<{ id: string }>;
  saveAccessToken(id: string, enc: string, expiresAt: string): Promise<void>;
  setStatus(id: string, status: AccountStatus, errorCode?: string | null): Promise<void>;
}

/** The minimal slice of supabase-js used here, so no type import is needed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SupabaseLike = { from(table: string): any; rpc(fn: string, args?: Record<string, unknown>): any };

function must<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`gbp store: ${what} failed: ${r.error.message}`);
  return r.data;
}

function normalizeAccountRow(raw: Record<string, any> | null): GbpAccountRow | null {
  if (!raw) return null;
  return {
    id: String(raw.id),
    org_id: String(raw.organization_id ?? raw.org_id ?? ""),
    clinic_id: raw.clinic_id ?? null,
    google_sub: String(raw.google_sub ?? ""),
    google_email: String(raw.google_email ?? raw.account_email ?? ""),
    refresh_token_enc: String(raw.refresh_token_enc ?? ""),
    access_token_enc: raw.access_token_enc ?? null,
    access_token_expires_at: raw.access_token_expires_at ?? null,
    scopes: Array.isArray(raw.scopes) ? raw.scopes : [],
    status: (raw.status ?? "connected") as AccountStatus,
    last_error_code: raw.last_error_code ?? null,
  };
}

export function createSupabaseAccountStore(sb: SupabaseLike): AccountStore {
  const T = "gbp_accounts";
  return {
    async getAccount(id) {
      const data = must(await sb.from(T).select("*").eq("id", id).maybeSingle(), "getAccount");
      return normalizeAccountRow(data as Record<string, any> | null);
    },
    async findAccount(orgId, googleSub) {
      const data = must(
        await sb.from(T).select("*").eq("organization_id", orgId).eq("google_sub", googleSub).maybeSingle(),
        "findAccount",
      );
      return normalizeAccountRow(data as Record<string, any> | null);
    },
    async upsertAccount(i) {
      const row: Record<string, unknown> = {
        organization_id: i.org_id,
        ...(i.clinic_id ? { clinic_id: i.clinic_id } : {}),
        google_sub: i.google_sub,
        google_email: i.google_email,
        account_email: i.google_email,
        ...(i.google_name ? { google_account_name: i.google_name } : {}),
        access_token: null, // Never store plaintext access tokens
        access_token_enc: i.access_token_enc,
        access_token_expires_at: i.access_token_expires_at,
        scopes: i.scopes,
        status: "connected",
        last_error: null,
        last_error_code: null,
        last_error_at: null,
        updated_at: new Date().toISOString(),
      };
      if (i.refresh_token_enc) row.refresh_token_enc = i.refresh_token_enc;
      const data = must(
        await sb.from(T).upsert(row, { onConflict: "organization_id,google_sub" }).select("id").single(),
        "upsertAccount",
      );
      return { id: (data as { id: string }).id };
    },
    async saveAccessToken(id, enc, expiresAt) {
      must(
        await sb.from(T).update({ access_token: null, access_token_enc: enc, access_token_expires_at: expiresAt }).eq("id", id),
        "saveAccessToken",
      );
    },
    async setStatus(id, status, errorCode = null) {
      must(
        await sb
          .from(T)
          .update({
            status,
            last_error: errorCode,
            last_error_code: errorCode,
            last_error_at: errorCode ? new Date().toISOString() : null,
          })
          .eq("id", id),
        "setStatus",
      );
    },
  };
}
