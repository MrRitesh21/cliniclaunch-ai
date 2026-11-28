import { GbpError } from "./errors.ts";

export const BUSINESS_SCOPE = "https://www.googleapis.com/auth/business.manage";
export const GBP_SCOPES = [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  BUSINESS_SCOPE,
];

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}
type FetchLike = typeof fetch;
type Env = Record<string, string | undefined>;

export function loadOAuthConfig(env: Env = process.env): OAuthConfig {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, GOOGLE_REDIRECT_URI: redirectUri } = env;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new GbpError("CONFIG", "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI are required");
  }
  let u: URL;
  try {
    u = new URL(redirectUri);
  } catch {
    throw new GbpError("CONFIG", "GOOGLE_REDIRECT_URI is not a valid URL");
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !local) throw new GbpError("CONFIG", "GOOGLE_REDIRECT_URI must be https");
  if (u.search || u.hash) throw new GbpError("CONFIG", "GOOGLE_REDIRECT_URI must not contain a query or fragment");
  return { clientId, clientSecret, redirectUri };
}

/** offline + consent are both required: without them Google omits the refresh token on re-consent. */
export function buildAuthUrl(cfg: OAuthConfig, state: string, loginHint?: string): string {
  const p = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: GBP_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state,
  });
  if (loginHint) p.set("login_hint", loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

export interface TokenResult {
  accessToken: string;
  refreshToken?: string;
  expiresAt: Date;
  scopes: string[];
}

async function postToken(params: Record<string, string>, f: FetchLike, now: number): Promise<TokenResult> {
  let res: Response;
  try {
    res = await f("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
    });
  } catch {
    throw new GbpError("UPSTREAM_ERROR", undefined, { retryable: true });
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = String(data.error ?? "");
    if (err === "invalid_grant") throw new GbpError("REAUTH_REQUIRED", undefined, { status: res.status, detail: { error: err } });
    if (err === "invalid_client" || err === "unauthorized_client" || err === "redirect_uri_mismatch") {
      throw new GbpError("CONFIG", `Google rejected the OAuth client (${err})`, { status: res.status, detail: { error: err } });
    }
    throw new GbpError("TOKEN_REFRESH_FAILED", undefined, {
      status: res.status,
      retryable: res.status >= 500,
      detail: { error: err },
    });
  }
  const expiresIn = Number(data.expires_in ?? 3600);
  return {
    accessToken: String(data.access_token),
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : undefined,
    expiresAt: new Date(now + expiresIn * 1000),
    scopes: String(data.scope ?? "").split(" ").filter(Boolean),
  };
}

export const exchangeCode = (code: string, cfg: OAuthConfig, f: FetchLike = fetch, now = Date.now()) =>
  postToken(
    {
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code",
    },
    f,
    now,
  );

/** invalid_grant here means the refresh token is dead (revoked, expired, or Testing-mode 7-day expiry). */
export const refreshAccessToken = (refreshToken: string, cfg: OAuthConfig, f: FetchLike = fetch, now = Date.now()) =>
  postToken(
    { refresh_token: refreshToken, client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: "refresh_token" },
    f,
    now,
  );

export async function revokeToken(token: string, f: FetchLike = fetch): Promise<void> {
  try {
    await f("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
  } catch {
    // best effort: the local record is removed regardless
  }
}

export async function fetchUserInfo(accessToken: string, f: FetchLike = fetch): Promise<{ sub: string; email: string; name?: string }> {
  const res = await f("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json().catch(() => ({}))) as { sub?: string; email?: string; name?: string };
  if (!res.ok || !data.sub || !data.email) throw new GbpError("TOKEN_REFRESH_FAILED", "Could not read Google account identity", { status: res.status });
  return { sub: data.sub, email: data.email, name: data.name };
}
