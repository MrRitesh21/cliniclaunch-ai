import type { DuePost, MetricsStore, PostStore, SyncTarget } from "./jobs.ts";
import type { PerformanceRow } from "./google-client.ts";
import type { SupabaseLike } from "./store.ts";

/** Supabase implementations of the job stores. Service-role client only. */
function must<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`gbp store: ${what} failed: ${r.error.message}`);
  return r.data;
}

export function createSupabasePostStore(sb: SupabaseLike): PostStore {
  return {
    async claimDuePosts(limit) {
      const rows = must(await sb.rpc("gbp_claim_due_posts", { p_limit: limit }), "claimDuePosts") as
        | Array<Record<string, any>>
        | null;
      if (!rows?.length) return [];

      // Enrich legacy rows that only carry clinic_id / location_id / post_type / call_to_action jsonb
      const enriched: DuePost[] = [];
      for (const r of rows) {
        let accountId: string | null = r.account_id ?? null;
        let accountName: string | null = r.account_name ?? null;
        let locationName: string | null = r.location_name ?? null;

        if ((!accountId || !locationName) && r.clinic_id) {
          const { data: loc } = await sb
            .from("gbp_locations")
            .select("account_id, google_location_id")
            .eq("clinic_id", r.clinic_id)
            .eq("is_primary", true)
            .limit(1)
            .maybeSingle();
          if (loc) {
            if (!accountId && loc.account_id) accountId = String(loc.account_id);
            if (!locationName && loc.google_location_id) locationName = String(loc.google_location_id);
          }
        }
        if (accountId && !accountName) {
          const { data: acc } = await sb
            .from("gbp_accounts")
            .select("google_account_id")
            .eq("id", accountId)
            .maybeSingle();
          if (acc?.google_account_id) accountName = String(acc.google_account_id);
        }

        const cta = (r.call_to_action ?? {}) as { actionType?: string; url?: string };
        enriched.push({
          id: String(r.id),
          clinic_id: r.clinic_id ?? null,
          account_id: accountId,
          account_name: accountName,
          location_name: locationName,
          topic_type: (r.topic_type ?? r.post_type ?? "STANDARD") as DuePost["topic_type"],
          summary: String(r.summary ?? ""),
          cta_type: r.cta_type ?? cta.actionType ?? null,
          cta_url: r.cta_url ?? cta.url ?? null,
          attempts: Number(r.attempts ?? r.retry_count ?? 1),
          google_post_name: r.google_post_name ?? r.gbp_post_id ?? null,
        });
      }
      return enriched;
    },
    async markPosted(id, name) {
      must(
        await sb
          .from("gbp_posts")
          .update({
            status: "published",
            google_post_name: name,
            gbp_post_id: name,
            published_at: new Date().toISOString(),
            last_error_code: null,
            error_message: null,
          })
          .eq("id", id),
        "markPosted",
      );
    },
    async markFailed(id, code, retryAt) {
      const patch = retryAt
        ? { status: "scheduled", scheduled_at: retryAt.toISOString(), last_error_code: code, error_message: code }
        : { status: "failed", last_error_code: code, error_message: code };
      must(await sb.from("gbp_posts").update(patch).eq("id", id), "markFailed");
    },
  };
}

export function createSupabaseMetricsStore(sb: SupabaseLike): MetricsStore {
  return {
    async listSyncTargets() {
      // Only connected accounts with real Google location names: reauth_required accounts are skipped cleanly.
      const rows = must(
        await sb
          .from("gbp_locations")
          .select("id, account_id, google_location_id, gbp_accounts!inner(status)")
          .eq("gbp_accounts.status", "connected"),
        "listSyncTargets",
      ) as Array<{ id: string; account_id: string | null; google_location_id: string | null }> | null;
      return (rows ?? [])
        .filter((r): r is { id: string; account_id: string; google_location_id: string } =>
          Boolean(r.account_id && r.google_location_id && r.google_location_id.startsWith("locations/")),
        )
        .map<SyncTarget>((r) => ({
          account_id: r.account_id,
          location_id: r.id,
          location_name: r.google_location_id,
        }));
    },
    async upsertDaily(locationId, rows: PerformanceRow[]) {
      if (!rows.length) return;
      const nowIso = new Date().toISOString();
      const payload = rows.map((r) => ({
        location_id: locationId,
        metric: r.metric,
        date: r.date,
        value: r.value,
        updated_at: nowIso,
      }));
      for (let i = 0; i < payload.length; i += 500) {
        must(
          await sb.from("gbp_metrics_daily").upsert(payload.slice(i, i + 500), { onConflict: "location_id,metric,date" }),
          "upsertDaily",
        );
      }
    },
  };
}
