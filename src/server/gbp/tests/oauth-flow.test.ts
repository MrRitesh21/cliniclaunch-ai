import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAuthUrl, BUSINESS_SCOPE, exchangeCode, loadOAuthConfig, refreshAccessToken } from "../oauth.ts";
import { handleOAuthCallback, handleOAuthStart, type AuditEvent, type HandlerDeps } from "../handlers.ts";
import { createTokenService } from "../token-service.ts";
import { decryptToken, encryptToken, tokenAad } from "../crypto.ts";
import { signState, stateKey } from "../state.ts";
import type { GbpError } from "../errors.ts";
import { ENV, json, MemoryAccountStore, oauthCfg, ring } from "./helpers.ts";

test("auth URL asks for offline access + forced consent + business.manage", () => {
  const u = new URL(buildAuthUrl(oauthCfg, "STATE"));
  assert.equal(u.searchParams.get("access_type"), "offline");
  assert.equal(u.searchParams.get("prompt"), "consent");
  assert.equal(u.searchParams.get("state"), "STATE");
  assert.equal(u.searchParams.get("redirect_uri"), oauthCfg.redirectUri);
  assert.ok(u.searchParams.get("scope")!.split(" ").includes(BUSINESS_SCOPE));
});

test("config validation: https required, no query string, all vars required", () => {
  const full = { ...ENV, GOOGLE_CLIENT_ID: "CID", GOOGLE_CLIENT_SECRET: "CSEC" };
  assert.throws(() => loadOAuthConfig({}), (e: GbpError) => e.code === "CONFIG");
  assert.throws(() => loadOAuthConfig({ ...full, GOOGLE_REDIRECT_URI: "http://app.example.com/cb" }), (e: GbpError) => e.code === "CONFIG");
  assert.throws(() => loadOAuthConfig({ ...full, GOOGLE_REDIRECT_URI: "https://app.example.com/cb?x=1" }), (e: GbpError) => e.code === "CONFIG");
  assert.doesNotThrow(() => loadOAuthConfig({ ...full, GOOGLE_REDIRECT_URI: "http://localhost:5173/cb" }));
});

test("refresh: invalid_grant => REAUTH_REQUIRED; invalid_client => CONFIG; 5xx => retryable", async () => {
  const t = (status: number, error: string) => async () => json({ error }, status);
  await assert.rejects(refreshAccessToken("r", oauthCfg, t(400, "invalid_grant") as never), (e: GbpError) => e.code === "REAUTH_REQUIRED");
  await assert.rejects(refreshAccessToken("r", oauthCfg, t(401, "invalid_client") as never), (e: GbpError) => e.code === "CONFIG");
  await assert.rejects(refreshAccessToken("r", oauthCfg, t(503, "backend_error") as never), (e: GbpError) => e.code === "TOKEN_REFRESH_FAILED" && e.retryable);
});

test("token service: caches, single-flights refreshes, and flags dead refresh tokens", async () => {
  const store = new MemoryAccountStore();
  const R = ring();
  store.rows.set("a1", {
    id: "a1", org_id: "o", google_sub: "s", google_email: "e@x.com",
    refresh_token_enc: encryptToken("REFRESH", tokenAad("o", "s", "refresh"), R),
    access_token_enc: null, access_token_expires_at: null, scopes: [], status: "connected", last_error_code: null,
  });
  let calls = 0;
  const svc = createTokenService({
    store, ring: R, oauth: oauthCfg,
    fetchImpl: (async () => { calls++; await new Promise((r) => setTimeout(r, 5)); return json({ access_token: "ACCESS", expires_in: 3600, scope: BUSINESS_SCOPE }); }) as never,
  });
  const [a, b, c] = await Promise.all([svc.getAccessToken("a1"), svc.getAccessToken("a1"), svc.getAccessToken("a1")]);
  assert.deepEqual([a, b, c], ["ACCESS", "ACCESS", "ACCESS"]);
  assert.equal(calls, 1, "three concurrent callers cause one refresh");
  assert.equal(await svc.getAccessToken("a1"), "ACCESS");
  assert.equal(calls, 1, "cached token reused");
  assert.equal(decryptToken(store.rows.get("a1")!.access_token_enc!, tokenAad("o", "s", "access"), R), "ACCESS");

  const dead = createTokenService({ store, ring: R, oauth: oauthCfg, fetchImpl: (async () => json({ error: "invalid_grant" }, 400)) as never });
  await assert.rejects(dead.getAccessToken("a1", { forceRefresh: true }), (e: GbpError) => e.code === "REAUTH_REQUIRED");
  assert.equal(store.rows.get("a1")!.status, "reauth_required");
  await assert.rejects(dead.getAccessToken("a1"), (e: GbpError) => e.code === "REAUTH_REQUIRED", "no more doomed refresh attempts");
});

// ---- OAuth handlers -------------------------------------------------------------------------

function deps(overrides: Partial<HandlerDeps> & { google?: (url: string) => Response } = {}): HandlerDeps & { events: string[] } {
  const events: string[] = [];
  const google = overrides.google ?? ((url: string) => {
    if (url.includes("oauth2.googleapis.com/token"))
      return json({ access_token: "AT", refresh_token: "RT", expires_in: 3600, scope: `openid ${BUSINESS_SCOPE}` });
    if (url.includes("userinfo")) return json({ sub: "sub-1", email: "doc@clinic.com" });
    return json({}, 404);
  });
  return {
    oauth: oauthCfg, stateKey: stateKey(ENV), ring: ring(), store: new MemoryAccountStore(),
    getSession: async () => ({ userId: "u1", orgId: "o1" }),
    appBaseUrl: "https://app.example.com",
    audit: (e: AuditEvent) => { events.push(`${e.type}${e.code ? ":" + e.code : ""}`); },
    fetchImpl: (async (url: string) => google(String(url))) as never,
    now: () => 1_000,
    events,
    ...overrides,
  } as never;
}

async function start(d: HandlerDeps) {
  const res = await handleOAuthStart(new Request("https://app.example.com/api/gbp/connect?return=/dashboard/gbp"), d);
  const state = new URL(res.headers.get("location")!).searchParams.get("state")!;
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  return { res, state, cookie };
}
const cb = (state: string, cookie?: string, extra = "code=CODE") =>
  new Request(`https://app.example.com/api/public/google-oauth-callback?state=${encodeURIComponent(state)}&${extra}`, { headers: cookie ? { cookie } : {} });

test("start requires a logged-in session and sets an HttpOnly nonce cookie", async () => {
  const d = deps({ getSession: async () => null });
  assert.equal((await handleOAuthStart(new Request("https://app.example.com/x"), d)).status, 401);
  const ok = await start(deps());
  assert.equal(ok.res.status, 302);
  assert.match(ok.res.headers.get("set-cookie")!, /HttpOnly; SameSite=Lax/);
  assert.match(ok.res.headers.get("location")!, /^https:\/\/accounts\.google\.com\//);
});

test("callback happy path stores ENCRYPTED tokens and redirects with gbp=connected", async () => {
  const d = deps();
  const { state, cookie } = await start(d);
  const res = await handleOAuthCallback(cb(state, cookie), d);
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get("location")!);
  assert.equal(loc.pathname, "/dashboard/gbp");
  assert.equal(loc.searchParams.get("gbp"), "connected");
  const row = [...(d.store as MemoryAccountStore).rows.values()][0];
  assert.equal(row.org_id, "o1");
  assert.ok(!row.refresh_token_enc.includes("RT") || row.refresh_token_enc.startsWith("gbp1."));
  assert.equal(decryptToken(row.refresh_token_enc, tokenAad("o1", "sub-1", "refresh"), d.ring), "RT");
  assert.ok(d.events.includes("gbp.connect.succeeded"));
});

test("callback rejects: missing cookie (login CSRF), bad state, other user's session", async () => {
  const d = deps();
  const { state, cookie } = await start(d);
  const loc = async (r: Promise<Response>) => new URL((await r).headers.get("location")!).searchParams;
  assert.equal((await loc(handleOAuthCallback(cb(state), d))).get("code"), "INVALID_STATE");
  assert.equal((await loc(handleOAuthCallback(cb(state, "gbp_oauth_nonce=wrong"), d))).get("code"), "INVALID_STATE");
  assert.equal((await loc(handleOAuthCallback(cb("forged.state", cookie), d))).get("code"), "INVALID_STATE");
  const other = deps({ getSession: async () => ({ userId: "u2", orgId: "o1" }) });
  assert.equal((await loc(handleOAuthCallback(cb(state, cookie), other))).get("code"), "INVALID_STATE");
  assert.equal((d.store as MemoryAccountStore).rows.size, 0, "nothing stored on any rejection");
});

test("callback rejects state signed for a different org than the session", async () => {
  const d = deps();
  const key = stateKey(ENV);
  const state = signState({ org: "victim", usr: "u1", nonce: "n", exp: 9_999, ret: "/x" }, key);
  const res = await handleOAuthCallback(cb(state, "gbp_oauth_nonce=n"), d); // session says o1
  assert.equal(new URL(res.headers.get("location")!).searchParams.get("code"), "INVALID_STATE");
});

test("callback: user denied consent, missing business scope, and no refresh token", async () => {
  const d = deps();
  const a = await start(d);
  const denied = await handleOAuthCallback(cb(a.state, a.cookie, "error=access_denied"), d);
  assert.equal(new URL(denied.headers.get("location")!).searchParams.get("gbp"), "denied");

  const noScope = deps({ google: (u) => u.includes("token") ? json({ access_token: "AT", refresh_token: "RT", expires_in: 3600, scope: "openid email" }) : json({ sub: "s", email: "e@x.com" }) });
  const b = await start(noScope);
  assert.equal(new URL((await handleOAuthCallback(cb(b.state, b.cookie), noScope)).headers.get("location")!).searchParams.get("code"), "MISSING_SCOPE");

  const noRefresh = deps({ google: (u) => u.includes("token") ? json({ access_token: "AT", expires_in: 3600, scope: BUSINESS_SCOPE }) : json({ sub: "s", email: "e@x.com" }) });
  const c = await start(noRefresh);
  assert.equal(new URL((await handleOAuthCallback(cb(c.state, c.cookie), noRefresh)).headers.get("location")!).searchParams.get("code"), "NO_REFRESH_TOKEN");
});

test("reconnect without a new refresh token keeps the stored one and clears reauth_required", async () => {
  const d = deps();
  const first = await start(d);
  await handleOAuthCallback(cb(first.state, first.cookie), d);
  const store = d.store as MemoryAccountStore;
  const id = [...store.rows.keys()][0];
  const before = store.rows.get(id)!.refresh_token_enc;
  await store.setStatus(id, "reauth_required", "invalid_grant");

  const noRt = { ...d, fetchImpl: (async (u: string) => String(u).includes("token") ? json({ access_token: "AT2", expires_in: 3600, scope: BUSINESS_SCOPE }) : json({ sub: "sub-1", email: "doc@clinic.com" })) as never };
  const second = await start(noRt);
  await handleOAuthCallback(cb(second.state, second.cookie), noRt);
  assert.equal(store.rows.get(id)!.refresh_token_enc, before);
  assert.equal(store.rows.get(id)!.status, "connected");
});
