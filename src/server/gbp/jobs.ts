import { isGbpError, GbpError } from "./errors.ts";
import type { GbpClient, PerformanceRow } from "./google-client.ts";

/**
 * Background jobs as plain functions with injected dependencies. They do not know about
 * BullMQ, Redis or HTTP; worker.ts wires them to a queue. Every job is safe to re-run.
 */

// ---- Scheduled posts -------------------------------------------------------------------

export interface DuePost {
  id: string;
  clinic_id?: string | null;
  account_id: string | null;
  account_name: string | null; // "accounts/123"
  location_name: string | null; // "locations/456"
  topic_type: "STANDARD" | "EVENT" | "OFFER";
  summary: string;
  cta_type: string | null;
  cta_url: string | null;
  attempts: number;
  google_post_name: string | null;
}
export interface PostStore {
  /** Atomically moves due posts scheduled -> publishing (FOR UPDATE SKIP LOCKED) so two workers never take the same row. */
  claimDuePosts(limit: number): Promise<DuePost[]>;
  markPosted(id: string, googlePostName: string): Promise<void>;
  /** retryAt null => permanent failure, no more attempts. */
  markFailed(id: string, code: string, retryAt: Date | null): Promise<void>;
}

export const MAX_POST_ATTEMPTS = 5;

export interface PublishDeps {
  posts: PostStore;
  clientFor: (accountId: string) => GbpClient;
  now?: () => number;
  limit?: number;
}

export async function publishDuePosts(d: PublishDeps) {
  const stats = { posted: 0, retried: 0, failed: 0 };
  const due = await d.posts.claimDuePosts(d.limit ?? 20);
  for (const p of due) {
    // A previous attempt may have succeeded and crashed before saving: never post twice.
    if (p.google_post_name) {
      await d.posts.markPosted(p.id, p.google_post_name);
      stats.posted++;
      continue;
    }
    if (!p.account_id || !p.account_name || !p.location_name) {
      await d.posts.markFailed(p.id, "NOT_FOUND", null);
      stats.failed++;
      continue;
    }
    try {
      const res = await d.clientFor(p.account_id).createLocalPost(p.account_name, p.location_name, {
        topicType: p.topic_type,
        summary: p.summary,
        ...(p.cta_type ? { callToAction: { actionType: p.cta_type, ...(p.cta_url ? { url: p.cta_url } : {}) } } : {}),
      });
      await d.posts.markPosted(p.id, res.name);
      stats.posted++;
    } catch (e) {
      const err = isGbpError(e) ? e : new GbpError("UPSTREAM_ERROR", undefined, { retryable: true });
      const canRetry = err.retryable && p.attempts < MAX_POST_ATTEMPTS;
      const retryAt = canRetry ? new Date((d.now?.() ?? Date.now()) + 2 ** p.attempts * 5 * 60_000) : null;
      await d.posts.markFailed(p.id, err.code, retryAt);
      canRetry ? stats.retried++ : stats.failed++;
    }
  }
  return stats;
}

// ---- Analytics sync --------------------------------------------------------------------

export interface SyncTarget {
  account_id: string;
  location_id: string; // our row id
  location_name: string; // "locations/456"
}
export interface MetricsStore {
  listSyncTargets(): Promise<SyncTarget[]>;
  /** Upsert keyed on (location_id, metric, date). Re-running the same window changes nothing. */
  upsertDaily(locationId: string, rows: PerformanceRow[]): Promise<void>;
}

export const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Google's performance data lags by a few days, so the window ends 3 days back and re-computes the whole range. */
export function syncWindow(now: number, days = 30): { start: string; end: string } {
  const end = new Date(now - 3 * 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  return { start: ymd(start), end: ymd(end) };
}

export async function syncAnalytics(d: {
  metrics: MetricsStore;
  clientFor: (accountId: string) => GbpClient;
  now?: () => number;
}) {
  const stats = { synced: 0, skipped: 0, errors: {} as Record<string, number> };
  const { start, end } = syncWindow(d.now?.() ?? Date.now());
  for (const t of await d.metrics.listSyncTargets()) {
    try {
      const rows = await d.clientFor(t.account_id).fetchPerformance(t.location_name, start, end);
      await d.metrics.upsertDaily(t.location_id, rows);
      stats.synced++;
    } catch (e) {
      const code = isGbpError(e) ? e.code : "UPSTREAM_ERROR";
      stats.errors[code] = (stats.errors[code] ?? 0) + 1;
      stats.skipped++;
      // Account-level problems repeat for every location of that account; keep going for the rest.
    }
  }
  return stats;
}

// ---- Review-request reminders ---------------------------------------------------------------

export interface ReviewRequestRow {
  id: string;
  clinic_id?: string | null;
  organization_id?: string | null;
  patient_name?: string | null;
  phone?: string | null;
  review_link?: string | null;
  status: "pending" | "sent" | "clicked" | "reviewed" | "failed" | "opted_out" | "expired";
  sent_at: string | null;
  last_reminder_at: string | null;
  reminders_sent: number;
}
export interface ReminderPolicy {
  maxReminders: number;
  intervalDays: number;
}
export const DEFAULT_REMINDER_POLICY: ReminderPolicy = { maxReminders: 2, intervalDays: 3 };

/** Pure decision function: who should get a reminder now. */
export function selectDueReminders(rows: ReviewRequestRow[], now: number, p: ReminderPolicy = DEFAULT_REMINDER_POLICY): ReviewRequestRow[] {
  const gap = p.intervalDays * 86_400_000;
  return rows.filter((r) => {
    if (r.status !== "sent" || !r.sent_at) return false; // clicked/reviewed/opted_out/expired never get nudged
    if (r.reminders_sent >= p.maxReminders) return false;
    const last = Date.parse(r.last_reminder_at ?? r.sent_at);
    return Number.isFinite(last) && now - last >= gap;
  });
}
