import { randomBytes, timingSafeEqual } from "node:crypto";
import { encryptToken, tokenAad, type Keyring } from "./crypto.ts";
import { GbpError, isGbpError } from "./errors.ts";
import { BUSINESS_SCOPE, buildAuthUrl, exchangeCode, fetchUserInfo, type OAuthConfig } from "./oauth.ts";
import { safeReturnPath, signState, STATE_TTL_MS, verifyState } from "./state.ts";
import type { AccountStore } from "./store.ts";

/**
 * Framework-agnostic OAuth route handlers (Web Request -> Response).
 * Mount them from TanStack Start server routes.
 */
export interface Session {
  userId: string;
  orgId: string;
  clinicId?: string;
}
export interface AuditEvent {
  type: "gbp.connect.started" | "gbp.connect.succeeded" | "gbp.connect.failed";
  orgId?: string;
  clinicId?: string;
  userId?: string;
  accountId?: string;
  email?: string;
  accessToken?: string;
  scopes?: string[];
  code?: string;
}

export interface HandlerDeps {
  oauth: OAuthConfig;
  stateKey: Buffer;
  ring: Keyring;
  store: AccountStore;
  /** Reads the app's own login session. It must NOT trust unverified client claims. */
  getSession: (req: Request) => Promise<Session | null>;
  appBaseUrl: string; // e.g. https://app.example.com
  defaultReturnPath?: string;
  audit?: (e: AuditEvent) => Promise<void> | void;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const NONCE_COOKIE = "gbp_oauth_nonce";

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

function nonceCookie(value: string, maxAge: number, secure: boolean): string {
  // SameSite=Lax is required: the callback is a top-level GET navigation from Google.
  return `${NONCE_COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

const isSecure = (base: string) => base.startsWith("https://");

function redirect(location: string, cookie?: string): Response {
  const h = new Headers({ Location: location, "Cache-Control": "no-store" });
  if (cookie) h.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers: h });
}

const eq = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function handleOAuthStart(req: Request, d: HandlerDeps): Promise<Response> {
  const session = await d.getSession(req);
  if (!session) return new Response("Unauthorized", { status: 401 });

  const url = new URL(req.url);
  const nonce = randomBytes(16).toString("base64url");
  const fallbackRet = d.defaultReturnPath ?? "/dashboard/google-business";
  const state = signState(
    {
      org: session.orgId,
      ...(session.clinicId ? { clinic: session.clinicId } : {}),
      usr: session.userId,
      nonce,
      exp: (d.now?.() ?? Date.now()) + STATE_TTL_MS,
      ret: safeReturnPath(url.searchParams.get("return"), fallbackRet),
    },
    d.stateKey,
  );
  await d.audit?.({
    type: "gbp.connect.started",
    orgId: session.orgId,
    clinicId: session.clinicId,
    userId: session.userId,
  });

  const authUrl = buildAuthUrl(d.oauth, state);
  const cookie = nonceCookie(nonce, STATE_TTL_MS / 1000, isSecure(d.appBaseUrl));

  // If called via authenticated fetch POST (e.g. from SPA storing JWT in localStorage),
  // return JSON { url } alongside Set-Cookie so the client navigates cleanly.
  if (req.method === "POST" || req.headers.get("accept")?.includes("application/json")) {
    const h = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
    h.append("Set-Cookie", cookie);
    return new Response(JSON.stringify({ url: authUrl }), { status: 200, headers: h });
  }

  return redirect(authUrl, cookie);
}

export async function handleOAuthCallback(req: Request, d: HandlerDeps): Promise<Response> {
  const url = new URL(req.url);
  const clearCookie = nonceCookie("", 0, isSecure(d.appBaseUrl));
  const fallbackRet = d.defaultReturnPath ?? "/dashboard/google-business";
  const back = (ret: string, q: Record<string, string>) => {
    const target = new URL(ret, d.appBaseUrl);
    for (const [k, v] of Object.entries(q)) target.searchParams.set(k, v);
    return redirect(target.toString(), clearCookie);
  };

  let ret = safeReturnPath(null, fallbackRet);
  let orgId: string | undefined;
  let clinicId: string | undefined;
  let userId: string | undefined;
  try {
    const stateParam = url.searchParams.get("state");
    if (!stateParam) throw new GbpError("INVALID_STATE");
    const st = verifyState(stateParam, d.stateKey, d.now?.() ?? Date.now());
    ret = safeReturnPath(st.ret, fallbackRet);
    orgId = st.org;
    clinicId = st.clinic;
    userId = st.usr;

    // Login-CSRF: the browser that finishes the flow must be the one that started it.
    const cookieNonce = readCookie(req, NONCE_COOKIE);
    if (!cookieNonce || !eq(cookieNonce, st.nonce)) throw new GbpError("INVALID_STATE");

    // If the app session is readable here it must agree with the signed state.
    const session = await d.getSession(req);
    if (session && (session.userId !== st.usr || session.orgId !== st.org)) throw new GbpError("INVALID_STATE");

    if (url.searchParams.get("error")) {
      await d.audit?.({ type: "gbp.connect.failed", orgId, clinicId, userId, code: "access_denied" });
      return back(ret, { gbp: "denied" });
    }
    const code = url.searchParams.get("code");
    if (!code) throw new GbpError("INVALID_STATE");

    const f = d.fetchImpl ?? fetch;
    const tokens = await exchangeCode(code, d.oauth, f, d.now?.());
    if (!tokens.scopes.includes(BUSINESS_SCOPE)) throw new GbpError("MISSING_SCOPE");

    const who = await fetchUserInfo(tokens.accessToken, f);
    const existing = await d.store.findAccount(st.org, who.sub);
    if (!tokens.refreshToken && !existing) throw new GbpError("NO_REFRESH_TOKEN");

    const saved = await d.store.upsertAccount({
      org_id: st.org,
      clinic_id: st.clinic,
      google_sub: who.sub,
      google_email: who.email,
      google_name: who.name ?? null,
      refresh_token_enc: tokens.refreshToken
        ? encryptToken(tokens.refreshToken, tokenAad(st.org, who.sub, "refresh"), d.ring)
        : null,
      access_token_enc: encryptToken(tokens.accessToken, tokenAad(st.org, who.sub, "access"), d.ring),
      access_token_expires_at: tokens.expiresAt.toISOString(),
      scopes: tokens.scopes,
    });
    await d.audit?.({
      type: "gbp.connect.succeeded",
      orgId,
      clinicId,
      userId,
      accountId: saved.id,
      email: who.email,
      accessToken: tokens.accessToken,
      scopes: tokens.scopes,
    });
    return back(ret, { gbp: "connected", email: who.email });
  } catch (e) {
    const code = isGbpError(e) ? e.code : "UPSTREAM_ERROR";
    await d.audit?.({ type: "gbp.connect.failed", orgId, clinicId, userId, code });
    return back(ret, { gbp: "error", code });
  }
}
