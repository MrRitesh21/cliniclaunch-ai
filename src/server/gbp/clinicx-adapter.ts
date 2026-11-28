import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { serverEnv } from "@/lib/env.server";
import { getGoogleOAuthConfig } from "@/lib/gbp-client.server";
import { isRealGooglePlaceId, resolveGoogleReviewUrl } from "@/lib/google-reviews-utils";
import { isValidUuid } from "@/lib/sso-uuid";
import {
  assertClinicAccess,
  DEFAULT_GBP_AGENT_SETTINGS,
  type GbpActivityItem,
  type GbpAgentSettings,
  type GbpLocationItem,
} from "@/lib/gbp.server";
import {
  createGbpClient,
  createSupabaseAccountStore,
  createSupabaseMetricsStore,
  createSupabasePostStore,
  createTokenService,
  GbpError,
  isGbpError,
  loadKeyring,
  stateKey,
  type AuditEvent,
  type HandlerDeps,
  type OAuthConfig,
  type Session,
  type SupabaseLike,
} from "./index.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const dbAny = supabaseAdmin as any;

/**
 * Validates OAuth client credentials resolved from env OR system_settings.
 * Enforces HTTPS (except localhost/127.0.0.1) and rejects query/fragment in redirect_uri.
 */
export async function loadClinicxOAuthConfig(): Promise<OAuthConfig> {
  const cfg = await getGoogleOAuthConfig();
  if (!cfg.clientId || !cfg.clientSecret || !cfg.redirectUri) {
    throw new GbpError(
      "CONFIG",
      "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI are required",
    );
  }
  let u: URL;
  try {
    u = new URL(cfg.redirectUri);
  } catch {
    throw new GbpError("CONFIG", "GOOGLE_REDIRECT_URI is not a valid URL");
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !local) {
    throw new GbpError("CONFIG", "GOOGLE_REDIRECT_URI must be https");
  }
  if (u.search || u.hash) {
    throw new GbpError("CONFIG", "GOOGLE_REDIRECT_URI must not contain a query or fragment");
  }
  return {
    clientId: cfg.clientId,
    clientSecret: cfg.clientSecret,
    redirectUri: cfg.redirectUri,
  };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match =
    cookieHeader.match(/sb-[^;]+-auth-token=([^;]+)/) ||
    cookieHeader.match(/supabase-auth-token=([^;]+)/);
  if (match?.[1]) {
    try {
      const parsed = JSON.parse(decodeURIComponent(match[1]));
      if (typeof parsed?.access_token === "string") return parsed.access_token;
      if (Array.isArray(parsed) && typeof parsed[0] === "string") return parsed[0];
    } catch {
      // ignore malformed cookie
    }
  }
  return null;
}

/**
 * Resolves and authorizes the caller session for OAuth start / callback.
 * Never trusts client-supplied orgId/userId without verifying membership via Supabase + assertClinicAccess.
 */
export async function resolveClinicxSession(
  req: Request,
  opts: { allowSsoHeader?: boolean } = {},
): Promise<Session | null> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY;

  let userId: string | null = null;
  const token = extractBearerToken(req);

  if (token && supabaseUrl && supabaseKey) {
    try {
      const sb = createClient<Database>(supabaseUrl, supabaseKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await sb.auth.getClaims(token);
      if (!error && typeof data?.claims?.sub === "string") {
        userId = data.claims.sub;
      }
    } catch {
      userId = null;
    }
  }

  // WhatsApp/OTP SSO fallback only for OAuth initiation when explicitly enabled
  if (!userId && opts.allowSsoHeader) {
    const ssoUserId = req.headers.get("x-clinicx-sso-user-id");
    if (ssoUserId && isValidUuid(ssoUserId)) {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", ssoUserId)
        .maybeSingle();
      if (prof?.id) userId = prof.id;
    }
  }

  if (!userId) return null;

  const url = new URL(req.url);
  const requestedClinicId = url.searchParams.get("clinic_id");
  let clinicId = requestedClinicId && isValidUuid(requestedClinicId) ? requestedClinicId : null;
  let orgId: string | null = null;

  if (clinicId) {
    const clinic = await assertClinicAccess(clinicId, userId);
    orgId = clinic.organization_id;
  } else {
    // Fallback to user's primary clinic / organization membership
    const { data: ownedClinic } = await supabaseAdmin
      .from("clinics")
      .select("id, organization_id")
      .eq("owner_id", userId)
      .limit(1)
      .maybeSingle();
    if (ownedClinic?.id && ownedClinic.organization_id) {
      clinicId = ownedClinic.id;
      orgId = ownedClinic.organization_id;
    } else {
      const { data: member } = await supabaseAdmin
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();
      if (member?.organization_id) {
        orgId = member.organization_id;
        const { data: orgClinic } = await supabaseAdmin
          .from("clinics")
          .select("id")
          .eq("organization_id", orgId)
          .limit(1)
          .maybeSingle();
        clinicId = orgClinic?.id ?? null;
      }
    }
  }

  if (!orgId) return null;
  return { userId, orgId, ...(clinicId ? { clinicId } : {}) };
}

export function createClinicxGbpServices(oauth: OAuthConfig) {
  const sb = supabaseAdmin as unknown as SupabaseLike;
  const store = createSupabaseAccountStore(sb);
  const posts = createSupabasePostStore(sb);
  const metrics = createSupabaseMetricsStore(sb);
  const ring = loadKeyring();
  const tokens = createTokenService({ store, ring, oauth });
  const clientFor = (accountId: string) =>
    createGbpClient({
      getAccessToken: (opts) => tokens.getAccessToken(accountId, opts),
    });

  return { store, posts, metrics, ring, tokens, clientFor };
}

async function syncPostConnectMetadata(event: AuditEvent, services: ReturnType<typeof createClinicxGbpServices>) {
  if (event.type !== "gbp.connect.succeeded" || !event.orgId || !event.accountId) return;
  const orgId = event.orgId;
  const email = event.email ?? "";
  const nowIso = new Date().toISOString();

  // Resolve target clinic within the org
  let clinic: {
    id: string;
    organization_id: string;
    clinic_name: string;
    doctor_name?: string | null;
    public_address?: string | null;
    address?: string | null;
    google_place_id?: string | null;
    seo_config?: unknown;
  } | null = null;

  if (event.clinicId) {
    const { data } = await supabaseAdmin
      .from("clinics")
      .select("id, organization_id, clinic_name, doctor_name, public_address, address, google_place_id, seo_config")
      .eq("id", event.clinicId)
      .eq("organization_id", orgId)
      .maybeSingle();
    clinic = data;
  }
  if (!clinic) {
    const { data } = await supabaseAdmin
      .from("clinics")
      .select("id, organization_id, clinic_name, doctor_name, public_address, address, google_place_id, seo_config")
      .eq("organization_id", orgId)
      .limit(1)
      .maybeSingle();
    clinic = data;
  }

  const client = services.clientFor(event.accountId);
  let apiApprovalStatus: "approved" | "pending_approval" = "pending_approval";
  let lastErrorCode: string | null = null;
  let accounts: Awaited<ReturnType<typeof client.listAccounts>> = [];

  try {
    accounts = await client.listAccounts();
    if (accounts.length > 0) {
      apiApprovalStatus = "approved";
    }
  } catch (err) {
    if (isGbpError(err)) {
      lastErrorCode = err.code;
      if (err.code === "API_NOT_APPROVED" || err.code === "PERMISSION_DENIED") {
        apiApprovalStatus = "pending_approval";
      }
    }
  }

  const primaryAccount = accounts[0];
  await dbAny
    .from("gbp_accounts")
    .update({
      ...(clinic?.id ? { clinic_id: clinic.id } : {}),
      google_account_id: primaryAccount?.name ?? null,
      google_account_name: primaryAccount?.accountName ?? (email || "Google Business Account"),
      api_approval_status: apiApprovalStatus,
      last_error_code: lastErrorCode,
      last_error: lastErrorCode,
      updated_at: nowIso,
    })
    .eq("id", event.accountId);

  if (!clinic) return;

  const discoveredLocations: GbpLocationItem[] = [];
  const clinicNameLower = (clinic.clinic_name || "").toLowerCase();

  for (const acc of accounts) {
    try {
      const locs = await client.listLocations(acc.name);
      for (const loc of locs) {
        const sf = loc.storefrontAddress as
          | { addressLines?: string[]; locality?: string; administrativeArea?: string; postalCode?: string }
          | undefined;
        const sfAddr = [
          ...(sf?.addressLines || []),
          sf?.locality,
          sf?.administrativeArea,
          sf?.postalCode,
        ]
          .filter(Boolean)
          .join(", ");

        const meta = loc.metadata as { placeId?: string; mapsUri?: string; newReviewUri?: string } | undefined;
        const phones = loc.phoneNumbers as { primaryPhone?: string; additionalPhones?: string[] } | undefined;
        const cats = loc.categories as { primaryCategory?: unknown; additionalCategories?: unknown[] } | undefined;

        const pId = meta?.placeId || null;
        const mapsUri =
          meta?.newReviewUri ||
          meta?.mapsUri ||
          resolveGoogleReviewUrl({ placeId: pId, businessName: loc.title || clinic.clinic_name, address: sfAddr });

        const item: GbpLocationItem = {
          id: loc.name || `loc-${discoveredLocations.length + 1}`,
          googleAccountId: acc.name,
          googleLocationId: loc.name,
          name: loc.title || clinic.clinic_name || "Google Business Profile",
          placeId: pId && isRealGooglePlaceId(pId) ? pId : null,
          address: sfAddr || clinic.public_address || clinic.address || null,
          phone: phones?.primaryPhone || null,
          websiteUri: loc.websiteUri || null,
          mapsUri,
          syncStatus: "synced",
          isPrimary: false,
          lastSyncedAt: nowIso,
        };
        discoveredLocations.push(item);

        const { data: existingLoc } = await dbAny
          .from("gbp_locations")
          .select("id")
          .eq("clinic_id", clinic.id)
          .eq("google_location_id", loc.name)
          .limit(1)
          .maybeSingle();

        const locPayload = {
          organization_id: orgId,
          clinic_id: clinic.id,
          account_id: event.accountId,
          google_location_id: loc.name,
          place_id: item.placeId,
          location_name: item.name,
          store_code: loc.storeCode || null,
          address: sf || {},
          phone_numbers: [phones?.primaryPhone || "", ...(phones?.additionalPhones || [])].filter(Boolean),
          website_uri: loc.websiteUri || null,
          primary_category: cats?.primaryCategory || {},
          additional_categories: cats?.additionalCategories || [],
          profile: loc.profile || {},
          is_primary: false,
          sync_status: "synced",
          last_synced_at: nowIso,
        };

        if (existingLoc?.id) {
          await dbAny.from("gbp_locations").update(locPayload).eq("id", existingLoc.id);
        } else {
          await dbAny.from("gbp_locations").insert(locPayload);
        }
      }
    } catch {
      // keep scanning other accounts
    }
  }

  let primaryItem =
    discoveredLocations.find((l) => {
      const ln = l.name.toLowerCase();
      const firstWord = clinicNameLower.split(/\s+/)[0] || "";
      return ln === clinicNameLower || (firstWord.length > 2 && ln.includes(firstWord));
    }) || discoveredLocations[0];

  if (!primaryItem) {
    const resolvedPlaceId =
      clinic.google_place_id && isRealGooglePlaceId(clinic.google_place_id) ? clinic.google_place_id : null;
    primaryItem = {
      id: `loc-${clinic.id}`,
      googleAccountId: primaryAccount?.name || null,
      googleLocationId: null,
      name: clinic.clinic_name || "Connected Google Business",
      placeId: resolvedPlaceId,
      address: clinic.public_address || clinic.address || null,
      mapsUri: resolveGoogleReviewUrl({
        placeId: resolvedPlaceId,
        businessName: clinic.clinic_name,
        address: clinic.public_address || clinic.address,
      }),
      syncStatus: "synced",
      isPrimary: true,
      lastSyncedAt: nowIso,
    };
    discoveredLocations.push(primaryItem);
  } else {
    primaryItem.isPrimary = true;
    if (primaryItem.googleLocationId) {
      await dbAny
        .from("gbp_locations")
        .update({ is_primary: true })
        .eq("clinic_id", clinic.id)
        .eq("google_location_id", primaryItem.googleLocationId);
    }
  }

  const finalPlaceId =
    primaryItem.placeId && isRealGooglePlaceId(primaryItem.placeId) ? primaryItem.placeId : null;
  const finalMapsUrl =
    primaryItem.mapsUri ||
    resolveGoogleReviewUrl({
      placeId: finalPlaceId,
      businessName: primaryItem.name,
      address: primaryItem.address,
    });

  // Never store tokens in seo_config: non-secret metadata only.
  const existingSeo = ((clinic.seo_config || {}) as Record<string, any>) ?? {};
  const existingAgentSettings: GbpAgentSettings = {
    ...DEFAULT_GBP_AGENT_SETTINGS,
    ...((existingSeo.gbp_agent_settings || {}) as Partial<GbpAgentSettings>),
  };
  const nextActivity: GbpActivityItem = {
    id: `act_${Date.now()}`,
    feature: "connection",
    title: "Google Business Connected",
    detail: `Linked ${primaryItem.name}${email ? ` (${email})` : ""}. AI Agent activated.`,
    at: nowIso,
  };
  const prevLog: GbpActivityItem[] = Array.isArray(existingSeo.gbp_activity_log)
    ? existingSeo.gbp_activity_log
    : [];

  await supabaseAdmin
    .from("clinics")
    .update({
      google_place_id: finalPlaceId,
      google_reviews_synced_at: nowIso,
      seo_config: {
        ...existingSeo,
        gbp_account: {
          id: event.accountId,
          account_email: email,
          google_email: email,
          google_account_id: primaryAccount?.name || null,
          google_account_name: primaryAccount?.accountName || primaryItem.name,
          status: "connected",
          api_approval_status: apiApprovalStatus,
          scopes: event.scopes || [],
          updated_at: nowIso,
        },
        gbp_location: {
          id: primaryItem.id,
          google_account_id: primaryItem.googleAccountId || null,
          google_location_id: primaryItem.googleLocationId || null,
          location_name: primaryItem.name,
          place_id: finalPlaceId,
          address: primaryItem.address,
          profile_url: finalMapsUrl,
          sync_status: "synced",
          last_synced_at: nowIso,
        },
        gbp_locations_list: discoveredLocations,
        gbp_agent_settings: existingAgentSettings,
        gbp_activity_log: [nextActivity, ...prevLog].slice(0, 25),
      },
    } as never)
    .eq("id", clinic.id);

  await supabaseAdmin
    .from("organizations")
    .update({
      google_sync_status: "connected",
      google_business_name: primaryItem.name,
      google_place_id: finalPlaceId,
      google_business_profile_url: finalMapsUrl,
      google_business_profile_connected_at: nowIso,
    } as never)
    .eq("id", orgId);

  try {
    const { syncClinicGoogleReviews } = await import("@/lib/google-reviews.server");
    await syncClinicGoogleReviews(clinic.id);
  } catch {
    // non-fatal
  }
}

export async function createClinicxGbpHandlerDeps(
  opts: { allowSsoHeader?: boolean } = {},
): Promise<HandlerDeps> {
  const oauth = await loadClinicxOAuthConfig();
  const services = createClinicxGbpServices(oauth);
  const appBaseUrl = serverEnv.APP_URL || new URL(oauth.redirectUri).origin || "https://clinicx.digiwil.com";

  return {
    oauth,
    stateKey: stateKey(),
    ring: services.ring,
    store: services.store,
    getSession: (req) => resolveClinicxSession(req, opts),
    appBaseUrl,
    defaultReturnPath: "/dashboard/reviews",
    audit: async (event) => {
      if (event.type === "gbp.connect.succeeded") {
        await syncPostConnectMetadata(event, services).catch((err) =>
          console.error("[GBP Connect] Post-connect metadata sync warning:", (err as Error).message),
        );
      }
      if (event.clinicId && event.orgId) {
        await dbAny
          .from("gbp_audit_logs")
          .insert({
            clinic_id: event.clinicId,
            organization_id: event.orgId,
            user_id: event.userId || null,
            action: event.type,
            details: {
              ...(event.accountId ? { accountId: event.accountId } : {}),
              ...(event.code ? { code: event.code } : {}),
            },
          })
          .then(() => undefined, () => undefined);
      }
    },
  };
}
