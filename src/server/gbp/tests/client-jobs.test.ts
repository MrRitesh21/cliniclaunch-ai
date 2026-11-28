import { test } from "node:test";
import assert from "node:assert/strict";
import { createGbpClient, mapGoogleError, parsePerformance } from "../google-client.ts";
import { checkReplySafety, validateDescription, validateLocalPost } from "../validators.ts";
import { publishDuePosts, selectDueReminders, syncAnalytics, syncWindow, type DuePost, type PostStore } from "../jobs.ts";
import { GbpError } from "../errors.ts";
import { json } from "./helpers.ts";

const noSleep = async () => {};
const mk = (handler: (url: string, init: RequestInit, n: number) => Response, tokens: string[] = []) => {
  let n = 0;
  return createGbpClient({
    getAccessToken: async (o) => { const t = o?.forceRefresh ? "FRESH" : "TOKEN"; tokens.push(t); return t; },
    fetchImpl: (async (url: string, init: RequestInit) => handler(String(url), init, n++)) as never,
    sleep: noSleep,
  });
};

test("error mapping: quota 0 => API_NOT_APPROVED (never retried), other 429 => RATE_LIMITED", () => {
  const zero = mapGoogleError(429, { error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded", details: [{ reason: "RATE_LIMIT_EXCEEDED", metadata: { quota_limit_value: "0" } }] } });
  assert.equal(zero.code, "API_NOT_APPROVED");
  assert.equal(zero.retryable, false);
  const rate = mapGoogleError(429, { error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded", details: [{ reason: "RATE_LIMIT_EXCEEDED", metadata: { quota_limit_value: "60" } }] } });
  assert.equal(rate.code, "RATE_LIMITED");
  assert.equal(rate.retryable, true);
});

test("error mapping: disabled API, insufficient scope, 403/404/400/5xx", () => {
  const dis = mapGoogleError(403, { error: { status: "PERMISSION_DENIED", message: "x", details: [{ reason: "SERVICE_DISABLED", metadata: { activationUrl: "https://console.cloud.google.com/apis/api/x" } }] } });
  assert.equal(dis.code, "API_NOT_ENABLED");
  assert.equal(dis.detail?.activationUrl, "https://console.cloud.google.com/apis/api/x");
  assert.equal(mapGoogleError(403, { error: { message: "Request had insufficient authentication scopes." } }).code, "MISSING_SCOPE");
  assert.equal(mapGoogleError(403, { error: { status: "PERMISSION_DENIED" } }).code, "PERMISSION_DENIED");
  assert.equal(mapGoogleError(404, undefined).code, "NOT_FOUND");
  assert.equal(mapGoogleError(400, { error: { message: "bad" } }).code, "VALIDATION");
  assert.equal(mapGoogleError(503, undefined).retryable, true);
});

test("client retries 503 then succeeds; honours maxRetries; never retries quota-0", async () => {
  let c = mk((_u, _i, n) => (n < 2 ? json({ error: { message: "x" } }, 503) : json({ accounts: [{ name: "accounts/1" }] })));
  assert.deepEqual(await c.listAccounts(), [{ name: "accounts/1" }]);

  let calls = 0;
  c = mk(() => { calls++; return json({ error: {} }, 503); });
  await assert.rejects(c.listAccounts(), (e: GbpError) => e.code === "UPSTREAM_ERROR");
  assert.equal(calls, 4, "1 try + 3 retries");

  calls = 0;
  c = mk(() => { calls++; return json({ error: { status: "RESOURCE_EXHAUSTED", details: [{ reason: "RATE_LIMIT_EXCEEDED", metadata: { quota_limit_value: "0" } }] } }, 429); });
  await assert.rejects(c.listAccounts(), (e: GbpError) => e.code === "API_NOT_APPROVED");
  assert.equal(calls, 1);
});

test("client: one forced token refresh on 401, then REAUTH_REQUIRED", async () => {
  const tokens: string[] = [];
  const auths: string[] = [];
  let c = mk((_u, init, n) => { auths.push((init.headers as Record<string, string>).Authorization); return n === 0 ? json({ error: {} }, 401) : json({ accounts: [] }); }, tokens);
  await c.listAccounts();
  assert.deepEqual(tokens, ["TOKEN", "FRESH"]);
  assert.deepEqual(auths, ["Bearer TOKEN", "Bearer FRESH"]);

  c = mk(() => json({ error: {} }, 401));
  await assert.rejects(c.listAccounts(), (e: GbpError) => e.code === "REAUTH_REQUIRED");
});

test("client paginates locations and sends the required readMask", async () => {
  const urls: string[] = [];
  const c = mk((url, _i, n) => { urls.push(url); return n === 0 ? json({ locations: [{ name: "locations/1" }], nextPageToken: "P2" }) : json({ locations: [{ name: "locations/2" }] }); });
  const locs = await c.listLocations("accounts/9");
  assert.deepEqual(locs.map((l) => l.name), ["locations/1", "locations/2"]);
  assert.match(urls[0], /mybusinessbusinessinformation\.googleapis\.com\/v1\/accounts\/9\/locations\?/);
  assert.match(urls[0], /readMask=/);
  assert.match(urls[1], /pageToken=P2/);
});

test("client: review reply uses PUT on v4; performance query is well-formed and parsed", async () => {
  let seen = { url: "", method: "", body: "" };
  const c = mk((url, init) => { seen = { url, method: String(init.method), body: String(init.body) }; return json({ multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: [{ dailyMetric: "CALL_CLICKS", timeSeries: { datedValues: [{ date: { year: 2026, month: 11, day: 5 }, value: "3" }, { date: { year: 2026, month: 11, day: 6 } }] } }] }], comment: "ok" }); });
  await c.replyToReview("accounts/1/locations/2/reviews/3", "Thank you for your feedback.");
  assert.equal(seen.method, "PUT");
  assert.match(seen.url, /mybusiness\.googleapis\.com\/v4\/accounts\/1\/locations\/2\/reviews\/3\/reply$/);
  assert.deepEqual(JSON.parse(seen.body), { comment: "Thank you for your feedback." });

  const rows = await c.fetchPerformance("locations/2", "2026-11-01", "2026-11-30", ["CALL_CLICKS"]);
  assert.match(seen.url, /locations\/2:fetchMultiDailyMetricsTimeSeries\?/);
  assert.match(seen.url, /dailyRange\.startDate\.month=11/);
  assert.deepEqual(rows, [{ date: "2026-11-05", metric: "CALL_CLICKS", value: 3 }, { date: "2026-11-06", metric: "CALL_CLICKS", value: 0 }]);
  assert.deepEqual(parsePerformance({}), []);
});

// ---- validators ------------------------------------------------------------------------------

test("description: 750 cap, no links/html/guarantees", () => {
  assert.equal(validateDescription("a".repeat(751)).ok, false);
  assert.equal(validateDescription("a ".repeat(200).trim()).ok, true);
  assert.equal(validateDescription("Visit https://x.com " + "a".repeat(300)).ok, false);
  assert.equal(validateDescription("<b>Clinic</b> " + "a".repeat(300)).ok, false);
  assert.equal(validateDescription("We guarantee a cure. " + "a".repeat(300)).ok, false);
  assert.equal(validateDescription("").ok, false);
});

test("local posts: CTA rules, phone numbers, events", () => {
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "Flu shots available this week.", callToAction: { actionType: "BOOK", url: "https://clinic.com/book" } }).ok, true);
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "Hi", callToAction: { actionType: "BOOK" } }).ok, false);
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "Hi", callToAction: { actionType: "BOOK", url: "http://insecure" } }).ok, false);
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "Hi", callToAction: { actionType: "CALL" } }).ok, true);
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "Hi", callToAction: { actionType: "CALL", url: "https://x.com" } }).ok, false);
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "Call +91 98765 43210 now" }).ok, false);
  assert.equal(validateLocalPost({ topicType: "STANDARD", summary: "x".repeat(1501) }).ok, false);
  assert.equal(validateLocalPost({ topicType: "EVENT", summary: "Camp" }).ok, false);
});

test("review replies keep patient information private", () => {
  assert.equal(checkReplySafety("Thank you for your kind words. We appreciate your feedback.").ok, true);
  for (const bad of [
    "We are sorry about your appointment last week.",
    "We treated you for diabetes and it went well.",
    "Please email us at care@clinic.com",
    "Call 9876543210 to discuss.",
    "As your doctor, I recommend rest.",
  ]) assert.equal(checkReplySafety(bad).ok, false, bad);
});

// ---- jobs ------------------------------------------------------------------------------------

const due = (over: Partial<DuePost> = {}): DuePost => ({ id: "p1", account_id: "a1", account_name: "accounts/1", location_name: "locations/2", topic_type: "STANDARD", summary: "Hello", cta_type: null, cta_url: null, attempts: 1, google_post_name: null, ...over });
const postStore = (rows: DuePost[]) => {
  const log: string[] = [];
  const s: PostStore = {
    claimDuePosts: async () => rows.splice(0),
    markPosted: async (id, name) => { log.push(`posted:${id}:${name}`); },
    markFailed: async (id, code, retryAt) => { log.push(`failed:${id}:${code}:${retryAt ? "retry" : "final"}`); },
  };
  return { s, log };
};

test("publish: posts once; never re-posts when Google already has it", async () => {
  let created = 0;
  const client = { createLocalPost: async () => { created++; return { name: "accounts/1/locations/2/localPosts/9" }; } } as never;
  const { s, log } = postStore([due(), due({ id: "p2", google_post_name: "existing/1" })]);
  const stats = await publishDuePosts({ posts: s, clientFor: () => client });
  assert.deepEqual(stats, { posted: 2, retried: 0, failed: 0 });
  assert.equal(created, 1);
  assert.deepEqual(log, ["posted:p1:accounts/1/locations/2/localPosts/9", "posted:p2:existing/1"]);
  const again = await publishDuePosts({ posts: s, clientFor: () => client });
  assert.deepEqual(again, { posted: 0, retried: 0, failed: 0 }, "second run finds nothing to claim");
});

test("publish: permanent errors fail fast, transient errors retry with backoff until the cap", async () => {
  const fail = (code: ConstructorParameters<typeof GbpError>[0], retryable: boolean) => ({ createLocalPost: async () => { throw new GbpError(code, undefined, { retryable }); } }) as never;
  let r = postStore([due()]);
  await publishDuePosts({ posts: r.s, clientFor: () => fail("API_NOT_APPROVED", false) });
  assert.deepEqual(r.log, ["failed:p1:API_NOT_APPROVED:final"]);
  r = postStore([due()]);
  await publishDuePosts({ posts: r.s, clientFor: () => fail("RATE_LIMITED", true) });
  assert.deepEqual(r.log, ["failed:p1:RATE_LIMITED:retry"]);
  r = postStore([due({ attempts: 5 })]);
  await publishDuePosts({ posts: r.s, clientFor: () => fail("RATE_LIMITED", true) });
  assert.deepEqual(r.log, ["failed:p1:RATE_LIMITED:final"]);
});

test("analytics sync recomputes a fixed window, isolates failures, and reports error codes", async () => {
  const w = syncWindow(Date.parse("2026-11-28T12:00:00Z"));
  assert.deepEqual(w, { start: "2026-10-27", end: "2026-11-25" });
  const upserts: string[] = [];
  const stats = await syncAnalytics({
    now: () => Date.parse("2026-11-28T12:00:00Z"),
    metrics: {
      listSyncTargets: async () => [{ account_id: "bad", location_id: "l1", location_name: "locations/1" }, { account_id: "ok", location_id: "l2", location_name: "locations/2" }],
      upsertDaily: async (id, rows) => { upserts.push(`${id}:${rows.length}`); },
    },
    clientFor: (id) => ({ fetchPerformance: async () => { if (id === "bad") throw new GbpError("REAUTH_REQUIRED"); return [{ date: "2026-11-01", metric: "CALL_CLICKS", value: 1 }]; } }) as never,
  });
  assert.deepEqual(upserts, ["l2:1"]);
  assert.deepEqual(stats, { synced: 1, skipped: 1, errors: { REAUTH_REQUIRED: 1 } });
});

test("review reminders: capped, spaced, and never sent after click/review/opt-out", () => {
  const day = 86_400_000;
  const now = Date.parse("2026-11-28T00:00:00Z");
  const iso = (daysAgo: number) => new Date(now - daysAgo * day).toISOString();
  const rows = [
    { id: "due", status: "sent" as const, sent_at: iso(4), last_reminder_at: null, reminders_sent: 0 },
    { id: "tooSoon", status: "sent" as const, sent_at: iso(1), last_reminder_at: null, reminders_sent: 0 },
    { id: "capped", status: "sent" as const, sent_at: iso(30), last_reminder_at: iso(10), reminders_sent: 2 },
    { id: "clicked", status: "clicked" as const, sent_at: iso(10), last_reminder_at: null, reminders_sent: 0 },
    { id: "optout", status: "opted_out" as const, sent_at: iso(10), last_reminder_at: null, reminders_sent: 0 },
    { id: "secondDue", status: "sent" as const, sent_at: iso(20), last_reminder_at: iso(4), reminders_sent: 1 },
  ];
  assert.deepEqual(selectDueReminders(rows, now).map((r) => r.id), ["due", "secondDue"]);
});
