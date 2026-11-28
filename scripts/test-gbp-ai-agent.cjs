const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const gbpServer = fs.readFileSync(path.join(root, "src/lib/gbp.server.ts"), "utf8");
const gbpShared = fs.readFileSync(path.join(root, "src/lib/gbp.shared.ts"), "utf8");
const gbpFunctions = fs.readFileSync(path.join(root, "src/lib/gbp.functions.ts"), "utf8");
const overviewTab = fs.readFileSync(path.join(root, "src/components/gmb/GmbOverviewTab.tsx"), "utf8");
const settingsTab = fs.readFileSync(path.join(root, "src/components/gmb/GmbSettingsTab.tsx"), "utf8");
const photoTab = fs.readFileSync(path.join(root, "src/components/gmb/GmbPhotoSchedulerTab.tsx"), "utf8");
const seoTab = fs.readFileSync(path.join(root, "src/components/gmb/GmbSeoRewriteTab.tsx"), "utf8");
const reviewsPage = fs.readFileSync(path.join(root, "src/routes/_authenticated/dashboard.reviews.tsx"), "utf8");

test("gbp.server.ts uses valid callAI signature and zero broken onConflict upserts", () => {
  assert.ok(!gbpServer.includes("messages: ["), "Must not pass deprecated messages array to callAI()");
  assert.ok(!gbpServer.includes('onConflict: "clinic_id"'), "Must use safe select-then-update/insert instead of non-unique onConflict");
  assert.ok(!gbpServer.includes("sendWhatsApp({"), "Must use server-side dispatchServerWhatsApp instead of client wa.me logger");
  assert.ok(gbpServer.includes("export async function runGbpAiAgentForClinic"), "Must export autonomous GBP AI Agent runner");
  assert.ok(gbpServer.includes("export async function selectGbpPrimaryLocation"), "Must export location switcher");
  assert.ok(gbpServer.includes("export async function saveGbpAgentSettings"), "Must export doctor settings persistence");
});

test("GBP AI Agent defaults enable all 6 autonomous features", () => {
  const src = gbpShared + "\n" + gbpServer;
  assert.ok(src.includes("aiAgentEnabled: true"));
  assert.ok(src.includes("autoSeoOptimize: true"));
  assert.ok(src.includes("autoReviewRequests: true"));
  assert.ok(src.includes('autoReplyMode: "all"'));
  assert.ok(src.includes("autoDailyPosts: true"));
  assert.ok(src.includes("autoPhotoSchedule: true"));
  assert.ok(src.includes("weeklyAnalyticsDigest: true"));
});

test("Continue with Google & Connected GMB flow + 6 Features UI", () => {
  // Exact 6 features & tagline requested by user
  for (const phrase of [
    "GBP AI Agent keeps your profile optimised, active and ready for nearby customers to find you.",
    "Profile rewrite",
    "SEO with top keywords",
    "More reviews",
    "grow your review count",
    "Review replies",
    "respond to all reviews",
    "Daily posts",
    "SEO-optimized updates",
    "Photo scheduler",
    "schedule photos with AI",
    "Performance",
    "analytics for your profile",
    "Continue with Google",
  ]) {
    assert.ok(
      overviewTab.includes(phrase) || reviewsPage.includes(phrase),
      `Missing UI label/tagline: ${phrase}`,
    );
  }

  // OAuth redirect busts stale caches & shows connected GMB immediately
  assert.ok(reviewsPage.includes('localStorage.removeItem(k)'), "OAuth callback handler must clear stale clinic/org cache");
  assert.ok(reviewsPage.includes('setOrgConnectedFlag(true)'), "Must immediately mark connected after OAuth return");
  assert.ok(reviewsPage.includes("readiness?.connectedAccount?.status === \"connected\""), "Connection check must honor OAuth readiness");

  // Settings & Photo Scheduler persist to backend
  assert.ok(settingsTab.includes("saveGbpAgentSettingsFn"), "Doctor settings must persist via server function");
  assert.ok(!settingsTab.includes("setCopiedRedirect"), "Fixed stale setCopiedRedirect reference error");
  assert.ok(photoTab.includes("scheduleGbpPhoto"), "Photo scheduler must persist photos via server function");
  assert.ok(seoTab.includes("applyGbpSeoOptimization"), "SEO rewrite tab supports applying optimization");
  assert.ok(gbpFunctions.includes("runGbpAiAgentNow"), "Server functions expose 1-click AI agent trigger");
});
