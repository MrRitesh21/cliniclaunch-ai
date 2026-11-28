import { GbpError } from "./errors.ts";

type FetchLike = typeof fetch;

export interface ClientOptions {
  /** Returns a valid access token. `forceRefresh` is set after a 401 to bypass the cached token. */
  getAccessToken: (opts?: { forceRefresh?: boolean }) => Promise<string>;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
}

const HOSTS = {
  accounts: "https://mybusinessaccountmanagement.googleapis.com",
  info: "https://mybusinessbusinessinformation.googleapis.com",
  v4: "https://mybusiness.googleapis.com", // reviews, local posts, media still live on v4
  perf: "https://businessprofileperformance.googleapis.com",
};

export const LOCATION_READ_MASK =
  "name,title,storeCode,storefrontAddress,phoneNumbers,websiteUri,regularHours,categories,profile,metadata";

interface GoogleErrorBody {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{ ["@type"]?: string; reason?: string; metadata?: Record<string, string> }>;
  };
}

/**
 * Turns a Google error response into a typed GbpError. The quota-zero branch is the
 * important one: a project without approved GBP API access gets quota 0, which looks
 * like rate limiting but must NEVER be retried.
 */
export function mapGoogleError(status: number, body: GoogleErrorBody | undefined): GbpError {
  const e = body?.error;
  const msg = e?.message ?? "";
  const info = e?.details?.find((d) => d.reason || d.metadata);
  const reason = info?.reason ?? "";
  const meta = info?.metadata ?? {};
  const detail = { status, googleStatus: e?.status, reason };

  if (reason === "SERVICE_DISABLED" || /has not been used in project|is disabled/i.test(msg)) {
    return new GbpError("API_NOT_ENABLED", undefined, { status, detail: { ...detail, activationUrl: meta.activationUrl } });
  }
  if (reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT" || /insufficient authentication scopes/i.test(msg)) {
    return new GbpError("MISSING_SCOPE", undefined, { status, detail });
  }
  if (status === 429 || e?.status === "RESOURCE_EXHAUSTED") {
    const zero = meta.quota_limit_value === "0" || /limit value is 0|quota limit.*\b0\b/i.test(msg);
    return zero
      ? new GbpError("API_NOT_APPROVED", undefined, { status, detail })
      : new GbpError("RATE_LIMITED", undefined, { status, retryable: true, detail });
  }
  if (status === 401) return new GbpError("REAUTH_REQUIRED", undefined, { status, detail });
  if (status === 403) return new GbpError("PERMISSION_DENIED", undefined, { status, detail });
  if (status === 404) return new GbpError("NOT_FOUND", undefined, { status, detail });
  if (status === 400 || status === 409 || status === 422) {
    return new GbpError("VALIDATION", msg || undefined, { status, detail });
  }
  return new GbpError("UPSTREAM_ERROR", undefined, { status, retryable: status >= 500, detail });
}

export interface Page<T> {
  items: T[];
  nextPageToken?: string;
}

export function createGbpClient(opts: ClientOptions) {
  const f = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const maxRetries = opts.maxRetries ?? 3;

  async function request<T>(
    method: string,
    url: string,
    init: { body?: unknown; query?: URLSearchParams } = {},
  ): Promise<T> {
    const full = init.query ? `${url}?${init.query.toString()}` : url;
    let forceRefresh = false;
    let refreshedOn401 = false;

    for (let attempt = 0; ; attempt++) {
      const token = await opts.getAccessToken({ forceRefresh });
      forceRefresh = false;
      let res: Response;
      try {
        res = await f(full, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
          },
          body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        });
      } catch {
        if (attempt >= maxRetries) throw new GbpError("UPSTREAM_ERROR", undefined, { retryable: true });
        await sleep(backoff(attempt));
        continue;
      }

      if (res.ok) {
        if (res.status === 204) return {} as T;
        return (await res.json().catch(() => ({}))) as T;
      }

      const body = (await res.json().catch(() => undefined)) as GoogleErrorBody | undefined;
      const err = mapGoogleError(res.status, body);

      if (res.status === 401 && !refreshedOn401) {
        refreshedOn401 = true; // one forced refresh, then give up as REAUTH_REQUIRED
        forceRefresh = true;
        continue;
      }
      if (err.retryable && attempt < maxRetries) {
        const ra = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 30_000) : backoff(attempt));
        continue;
      }
      throw err;
    }
  }

  const backoff = (n: number) => Math.min(8000, 500 * 2 ** n) + Math.floor(Math.random() * 250);

  async function paginate<T>(
    fetchPage: (pageToken?: string) => Promise<Page<T>>,
    maxPages = 50,
  ): Promise<T[]> {
    const out: T[] = [];
    let token: string | undefined;
    for (let i = 0; i < maxPages; i++) {
      const page = await fetchPage(token);
      out.push(...page.items);
      token = page.nextPageToken;
      if (!token) break;
    }
    return out;
  }

  return {
    request,
    paginate,

    listAccounts: () =>
      paginate(async (pageToken) => {
        const q = new URLSearchParams({ pageSize: "20" });
        if (pageToken) q.set("pageToken", pageToken);
        const r = await request<{ accounts?: GbpAccount[]; nextPageToken?: string }>("GET", `${HOSTS.accounts}/v1/accounts`, { query: q });
        return { items: r.accounts ?? [], nextPageToken: r.nextPageToken };
      }),

    /** accountName is "accounts/123". */
    listLocations: (accountName: string) =>
      paginate(async (pageToken) => {
        const q = new URLSearchParams({ readMask: LOCATION_READ_MASK, pageSize: "100" });
        if (pageToken) q.set("pageToken", pageToken);
        const r = await request<{ locations?: GbpLocation[]; nextPageToken?: string }>("GET", `${HOSTS.info}/v1/${accountName}/locations`, { query: q });
        return { items: r.locations ?? [], nextPageToken: r.nextPageToken };
      }),

    /** updateMask is mandatory on Google's side, e.g. "profile.description". */
    updateLocation: (locationName: string, patch: Record<string, unknown>, updateMask: string) =>
      request<GbpLocation>("PATCH", `${HOSTS.info}/v1/${locationName}`, { body: patch, query: new URLSearchParams({ updateMask }) }),

    /** accountName "accounts/1", locationName "locations/2". */
    listReviews: (accountName: string, locationName: string) =>
      paginate(async (pageToken) => {
        const q = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc" });
        if (pageToken) q.set("pageToken", pageToken);
        const r = await request<{ reviews?: GbpReview[]; nextPageToken?: string }>("GET", `${HOSTS.v4}/v4/${accountName}/${locationName}/reviews`, { query: q });
        return { items: r.reviews ?? [], nextPageToken: r.nextPageToken };
      }),

    /** reviewName is the full "accounts/../locations/../reviews/.." resource name. PUT is an upsert, so retries are safe. */
    replyToReview: (reviewName: string, comment: string) =>
      request<{ comment: string; updateTime?: string }>("PUT", `${HOSTS.v4}/v4/${reviewName}/reply`, { body: { comment } }),

    deleteReviewReply: (reviewName: string) => request<Record<string, never>>("DELETE", `${HOSTS.v4}/v4/${reviewName}/reply`),

    /** Not idempotent on Google's side: callers must guard against double-publish (see jobs.ts). */
    createLocalPost: (accountName: string, locationName: string, post: LocalPostInput) =>
      request<{ name: string }>("POST", `${HOSTS.v4}/v4/${accountName}/${locationName}/localPosts`, { body: { languageCode: "en", ...post } }),

    /** Upload a photo to Google Business Profile via v4 Media API. */
    createMedia: (
      accountName: string,
      locationName: string,
      media: {
        mediaFormat: "PHOTO";
        locationAssociation: { category: "EXTERIOR" | "INTERIOR" | "AT_WORK" | "TEAMS" | "ADDITIONAL" };
        sourceUrl: string;
        description?: string;
      },
    ) => request<{ name: string }>("POST", `${HOSTS.v4}/v4/${accountName}/${locationName}/media`, { body: media }),

    fetchPerformance: async (locationName: string, startDate: string, endDate: string, metrics: readonly PerformanceMetric[] = PERFORMANCE_METRICS) => {
      const q = new URLSearchParams();
      for (const m of metrics) q.append("dailyMetrics", m);
      const [sy, sm, sd] = startDate.split("-").map(Number);
      const [ey, em, ed] = endDate.split("-").map(Number);
      q.set("dailyRange.startDate.year", String(sy));
      q.set("dailyRange.startDate.month", String(sm));
      q.set("dailyRange.startDate.day", String(sd));
      q.set("dailyRange.endDate.year", String(ey));
      q.set("dailyRange.endDate.month", String(em));
      q.set("dailyRange.endDate.day", String(ed));
      const r = await request<PerformanceResponse>("GET", `${HOSTS.perf}/v1/${locationName}:fetchMultiDailyMetricsTimeSeries`, { query: q });
      return parsePerformance(r);
    },
  };
}

export type GbpClient = ReturnType<typeof createGbpClient>;

export const PERFORMANCE_METRICS = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  "CALL_CLICKS",
  "WEBSITE_CLICKS",
  "BUSINESS_DIRECTION_REQUESTS",
] as const;
export type PerformanceMetric = (typeof PERFORMANCE_METRICS)[number];

export interface PerformanceRow {
  date: string; // YYYY-MM-DD
  metric: string;
  value: number;
}
interface PerformanceResponse {
  multiDailyMetricTimeSeries?: Array<{
    dailyMetricTimeSeries?: Array<{
      dailyMetric?: string;
      timeSeries?: { datedValues?: Array<{ date?: { year: number; month: number; day: number }; value?: string }> };
    }>;
  }>;
}

/** Google omits `value` for days with zero activity: those become explicit 0 rows. */
export function parsePerformance(r: PerformanceResponse): PerformanceRow[] {
  const rows: PerformanceRow[] = [];
  for (const group of r.multiDailyMetricTimeSeries ?? []) {
    for (const s of group.dailyMetricTimeSeries ?? []) {
      for (const v of s.timeSeries?.datedValues ?? []) {
        if (!s.dailyMetric || !v.date) continue;
        const { year, month, day } = v.date;
        rows.push({
          date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
          metric: s.dailyMetric,
          value: Number(v.value ?? 0) || 0,
        });
      }
    }
  }
  return rows;
}

export interface GbpAccount {
  name: string;
  accountName?: string;
  type?: string;
  verificationState?: string;
}
export interface GbpLocation {
  name: string;
  title?: string;
  storeCode?: string;
  websiteUri?: string;
  profile?: { description?: string };
  [k: string]: unknown;
}
export interface GbpReview {
  name: string;
  reviewId?: string;
  starRating?: "ONE" | "TWO" | "THREE" | "FOUR" | "FIVE";
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  reviewReply?: { comment: string; updateTime?: string };
}
export interface LocalPostInput {
  topicType: "STANDARD" | "EVENT" | "OFFER";
  summary: string;
  callToAction?: { actionType: string; url?: string };
  event?: { title: string; schedule: { startDate: DateParts; endDate: DateParts } };
  offer?: { couponCode?: string; redeemOnlineUrl?: string; termsConditions?: string };
}
export interface DateParts {
  year: number;
  month: number;
  day: number;
}
