import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  Star,
  Copy,
  MessageSquare,
  Search,
  Trash2,
  Reply,
  ExternalLink,
  Bot,
  Printer,
  ShieldCheck,
  PhoneCall,
  CheckCircle2,
  RefreshCw,
  Globe,
  Check,
  Loader2,
  Sparkles,
  Camera,
  TrendingUp,
  Calendar,
  Share2,
  Edit3,
  Settings,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { AppGuard } from "@/components/app/AppGuard";
import { EmptyState } from "@/components/app/EmptyState";
import { useOrganization } from "@/hooks/useOrganization";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SkeletonRows } from "@/components/ui/skeleton-rows";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useServerFn } from "@tanstack/react-start";
import {
  syncGoogleReviews,
  saveGoogleGmbConnection,
  disconnectGoogleGmb,
  requestAiReviewReply,
  fetchGoogleProfiles,
  clearAllClinicReviews,
  batchAutoReplyAllReviews,
  updateReviewLinkSlug,
} from "@/lib/google-reviews.functions";
import { sendTestWhatsapp } from "@/lib/baileys.functions";
import {
  isRealGooglePlaceId,
  resolveGoogleReviewUrl,
  parsePastedGoogleUrl,
  GBP_ERROR_MESSAGES,
} from "@/lib/google-reviews-utils";
import { useClinic } from "./dashboard";
import { GmbOverviewTab } from "@/components/gmb/GmbOverviewTab";
import { GmbSeoRewriteTab } from "@/components/gmb/GmbSeoRewriteTab";
import { GmbGetReviewsTab } from "@/components/gmb/GmbGetReviewsTab";
import { GmbDailyPostsTab } from "@/components/gmb/GmbDailyPostsTab";
import { GmbPhotoSchedulerTab } from "@/components/gmb/GmbPhotoSchedulerTab";
import { GmbAnalyticsTab } from "@/components/gmb/GmbAnalyticsTab";
import { GmbSettingsTab } from "@/components/gmb/GmbSettingsTab";
import {
  getGbpReadinessStatus,
  getGbpOAuthUrl,
  disconnectGbpAccount,
  publishReviewReply,
  selectGbpLocation,
  runGbpAiAgentNow,
} from "@/lib/gbp.functions";
import type { GbpReadinessStatus } from "@/lib/gbp.shared";

export const Route = createFileRoute("/_authenticated/dashboard/reviews")({
  validateSearch: (search: Record<string, unknown>): { google_connect?: string } => ({
    google_connect: typeof search.google_connect === "string" ? search.google_connect : undefined,
  }),
  component: () => (
    <AppGuard appKey="reviews">
      <ReviewsPage />
    </AppGuard>
  ),
});

type Review = {
  id: string;
  reviewer_name: string;
  reviewer_email: string | null;
  reviewer_phone: string | null;
  rating: number;
  comment: string | null;
  status: "pending" | "approved" | "hidden";
  reply: string | null;
  source: string;
  category: string | null;
  internal_notes: string | null;
  created_at: string;
};

type TabId =
  | "overview"
  | "seo_rewrite"
  | "get_reviews"
  | "reviews"
  | "posts"
  | "photo_scheduler"
  | "analytics"
  | "settings";

export function ReviewsPage() {
  const { org, refresh: refreshOrg } = useOrganization();
  const clinic = useClinic();
  const orgId = org?.id;

  const [rows, setRows] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [replying, setReplying] = useState<Review | null>(null);

  // GMB Connection State
  const [placeId, setPlaceId] = useState("");
  const [gmbBusinessName, setGmbBusinessName] = useState("");
  const [gmbAccountEmail, setGmbAccountEmail] = useState("");
  const [orgConnectedFlag, setOrgConnectedFlag] = useState(false);
  const [showGmbModal, setShowGmbModal] = useState(false);
  const [connectingGmb, setConnectingGmb] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [runningAgent, setRunningAgent] = useState(false);

  // Google Profile Search & Manual Link State
  type GoogleProfileItem = {
    placeId: string;
    name: string;
    address: string;
    phone?: string | null;
    websiteUri?: string | null;
    rating?: number | null;
    reviewCount?: number | null;
    profileUrl?: string | null;
    accountName?: string | null;
  };

  const [profiles, setProfiles] = useState<GoogleProfileItem[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<GoogleProfileItem | null>(null);
  const [fetchingProfiles, setFetchingProfiles] = useState(false);
  const [gmbStep, setGmbStep] = useState<"connect" | "select">("connect");
  const [searchGmbQuery, setSearchGmbQuery] = useState("");
  const [isSearchingGmb, setIsSearchingGmb] = useState(false);
  const [directLinkInput, setDirectLinkInput] = useState("");
  const [savingDirectLink, setSavingDirectLink] = useState(false);

  // Custom Review Link Slug
  const [customSlug, setCustomSlug] = useState("");
  const [customSlugInput, setCustomSlugInput] = useState("");
  const [showEditSlugModal, setShowEditSlugModal] = useState(false);
  const [savingSlug, setSavingSlug] = useState(false);

  // Dialogs
  const [showQrModal, setShowQrModal] = useState(false);
  const [showSendWaModal, setShowSendWaModal] = useState(false);
  const [waPatientPhone, setWaPatientPhone] = useState("");
  const [waPatientName, setWaPatientName] = useState("");
  const [sendingWa, setSendingWa] = useState(false);

  // Clean Tab Navigation: AI Agent Overview + 6 Core Features + Doctor Settings
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [batchReplying, setBatchReplying] = useState(false);

  const [readiness, setReadiness] = useState<GbpReadinessStatus | null>(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);

  const getReadinessFn = useServerFn(getGbpReadinessStatus);
  const getOAuthUrlFn = useServerFn(getGbpOAuthUrl);
  const disconnectAccountFn = useServerFn(disconnectGbpAccount);
  const selectLocationFn = useServerFn(selectGbpLocation);
  const runAgentFn = useServerFn(runGbpAiAgentNow);

  const syncFn = useServerFn(syncGoogleReviews);
  const sendWaFn = useServerFn(sendTestWhatsapp);
  const saveGmbConnectionFn = useServerFn(saveGoogleGmbConnection);
  const disconnectGmbFn = useServerFn(disconnectGoogleGmb);
  const fetchGoogleProfilesFn = useServerFn(fetchGoogleProfiles);
  const clearAllReviewsFn = useServerFn(clearAllClinicReviews);
  const batchAutoReplyFn = useServerFn(batchAutoReplyAllReviews);
  const updateSlugFn = useServerFn(updateReviewLinkSlug);

  const loadReadiness = useCallback(async () => {
    if (!clinic?.id) return;
    setLoadingReadiness(true);
    try {
      const res = (await getReadinessFn({ data: { clinic_id: clinic.id } })) as GbpReadinessStatus;
      setReadiness(res);
      if (res?.connectedAccount?.email) {
        setGmbAccountEmail(res.connectedAccount.email);
      }
      if (res?.primaryLocation?.name) {
        setGmbBusinessName(res.primaryLocation.name);
      }
      if (res?.primaryLocation?.placeId) {
        setPlaceId(res.primaryLocation.placeId);
      }
    } catch {
      // ignore transient auth/load error
    } finally {
      setLoadingReadiness(false);
    }
  }, [clinic?.id, getReadinessFn]);

  useEffect(() => {
    void loadReadiness();
  }, [loadReadiness]);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await supabase
      .from("reviews" as never)
      .select("*")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false });
    setRows((data as unknown as Review[]) ?? []);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!clinic) return;
    const c = clinic as unknown as {
      google_place_id?: string | null;
      clinic_name?: string | null;
    };
    const orgObj = org as unknown as {
      google_business_name?: string | null;
      google_place_id?: string | null;
      google_sync_status?: string | null;
    } | null;

    if (orgObj?.google_sync_status === "disconnected") {
      setPlaceId("");
      setGmbBusinessName("");
      setOrgConnectedFlag(false);
      return;
    }

    const pId = c.google_place_id || orgObj?.google_place_id || "";
    const bName = orgObj?.google_business_name || "";

    if (pId) setPlaceId(pId);
    if (bName) setGmbBusinessName(bName);
    setOrgConnectedFlag(
      Boolean(
        orgObj?.google_sync_status === "connected" ||
          (pId && orgObj?.google_sync_status !== "disconnected"),
      ),
    );
  }, [clinic, org]);

  // Catch OAuth redirect back from Google OAuth callback -> immediately refresh & show Connected GMB!
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const gbpParam = url.searchParams.get("gbp");
    const codeParam = url.searchParams.get("code");
    const googleConnect = url.searchParams.get("google_connect");
    const errorParam = url.searchParams.get("error");
    const emailParam = url.searchParams.get("email");

    if (gbpParam || googleConnect) {
      url.searchParams.delete("gbp");
      url.searchParams.delete("code");
      url.searchParams.delete("google_connect");
      if (errorParam) url.searchParams.delete("error");
      if (emailParam) url.searchParams.delete("email");
      url.searchParams.delete("status");
      window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));

      if (gbpParam === "connected" || googleConnect === "success" || googleConnect === "1") {
        // Bust localStorage clinic/org caches so connected state appears instantly
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("clinic:") || k.startsWith("org_snapshot:"))) {
            localStorage.removeItem(k);
          }
        }
        setOrgConnectedFlag(true);
        setShowGmbModal(false);
        setActiveTab("overview");
        toast.success(
          emailParam
            ? `Google Business Connected (${decodeURIComponent(emailParam)}) — AI Agent Activated!`
            : "Google Business Connected — AI Agent Activated!",
          { duration: 6000 },
        );
        void refreshOrg();
        void loadReadiness();
        void load();
      } else if (gbpParam === "denied") {
        toast.error("Google connection was cancelled before granting permissions.", { duration: 6000 });
      } else if (gbpParam === "error" || googleConnect === "error") {
        const mappedMsg =
          (codeParam && GBP_ERROR_MESSAGES[codeParam]) ||
          (errorParam ? decodeURIComponent(errorParam) : null) ||
          "Authorization failed or expired. Please try connecting again.";
        toast.error("Google connection error: " + mappedMsg, { duration: 7000 });
      }
    }
  }, [loadReadiness, refreshOrg, load]);

  const isGmbConnected = Boolean(
    readiness?.connectedAccount?.status === "connected" ||
      readiness?.primaryLocation ||
      orgConnectedFlag,
  );

  async function handleConnectGoogleOAuth() {
    if (!clinic?.id) {
      toast.error("Please select a clinic first");
      return;
    }
    setLoadingReadiness(true);
    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      const { data: sessData } = await supabase.auth.getSession();
      if (sessData.session?.access_token) {
        headers["Authorization"] = `Bearer ${sessData.session.access_token}`;
      } else if (typeof window !== "undefined") {
        try {
          const ssoRaw = localStorage.getItem("clinicx_sso_session");
          const sso = ssoRaw ? JSON.parse(ssoRaw) : null;
          if (sso?.id) headers["x-clinicx-sso-user-id"] = String(sso.id);
        } catch {}
      }

      const startResp = await fetch(
        `/api/gbp/connect?clinic_id=${encodeURIComponent(clinic.id)}&return=${encodeURIComponent("/dashboard/reviews")}`,
        { method: "POST", headers, credentials: "same-origin" },
      );

      if (startResp.ok) {
        const payload = (await startResp.json().catch(() => null)) as { url?: string } | null;
        if (payload?.url) {
          window.location.href = payload.url;
          return;
        }
      }

      const errBody = (await startResp.json().catch(() => null)) as { error?: string } | null;
      if (startResp.status === 401) {
        toast.error("Please sign in again before connecting Google Business Profile.");
        return;
      }

      if (errBody?.error) {
        toast.error(errBody.error, { duration: 6000 });
        return;
      }

      const res = await getOAuthUrlFn({
        data: {
          clinic_id: clinic.id,
          organization_id: orgId || null,
        },
      });
      if (res?.url) {
        window.location.href = res.url;
      } else {
        toast.error(
          "Google OAuth is not configured yet. Please configure Google Client ID & Secret in Super Admin Settings.",
          { duration: 6000 },
        );
      }
    } catch (err) {
      toast.error(
        "Could not start Google connection: " + ((err as Error)?.message || "Unknown error"),
      );
    } finally {
      setLoadingReadiness(false);
    }
  }

  async function handleDisconnectGoogleProfile() {
    if (!clinic?.id || !confirm("Disconnect your Google Business Profile from ClinicX?")) return;
    try {
      await disconnectAccountFn({ data: { clinic_id: clinic.id } });
      await disconnectGmbFn({
        data: { clinic_id: clinic.id, organization_id: orgId || null, delete_reviews: false },
      });

      if (typeof window !== "undefined") {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("clinic:") || k.startsWith("org_snapshot:"))) {
            localStorage.removeItem(k);
          }
        }
      }

      setOrgConnectedFlag(false);
      setPlaceId("");
      setGmbBusinessName("");
      setGmbAccountEmail("");
      toast.success("Google Business Profile disconnected.");
      await refreshOrg();
      await loadReadiness();
    } catch (err) {
      toast.error("Failed to disconnect: " + (err as Error).message);
    }
  }

  async function handleSelectLocation(locationId: string) {
    if (!clinic?.id) return;
    setLoadingReadiness(true);
    try {
      const chosen = await selectLocationFn({
        data: { clinic_id: clinic.id, location_id: locationId },
      });
      toast.success(`Switched active Google Business Profile to: ${chosen.name}`);
      await refreshOrg();
      await loadReadiness();
      await syncNow();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingReadiness(false);
    }
  }

  async function handleRunAiAgent() {
    if (!clinic?.id) return;
    setRunningAgent(true);
    try {
      const res = await runAgentFn({
        data: { clinic_id: clinic.id },
      });
      toast.success(
        res.actionsTaken?.length
          ? `GBP AI Agent: ${res.actionsTaken.join(" • ")}`
          : "GBP AI Agent completed optimization check!",
        { duration: 6000 },
      );
      await loadReadiness();
      await load();
    } catch (e) {
      toast.error("AI Agent run notice: " + (e as Error).message);
    } finally {
      setRunningAgent(false);
    }
  }

  const loadProfilesFromGoogle = useCallback(
    async (customQuery?: string | null) => {
      if (!clinic) return;
      setFetchingProfiles(true);
      try {
        const res = (await fetchGoogleProfilesFn({
          data: {
            clinic_id: clinic.id,
            query: customQuery || null,
          },
        })) as {
          profiles?: GoogleProfileItem[];
        };

        const items = (res?.profiles || []) as GoogleProfileItem[];
        setProfiles(items);
        if (items.length > 0) {
          const match = items.find((p) => p.placeId === placeId);
          setSelectedProfile(match || items[0]);
        } else {
          setSelectedProfile(null);
        }
      } catch (err) {
        toast.error("Could not search profiles: " + ((err as Error)?.message || "Try pasting link directly"));
      } finally {
        setFetchingProfiles(false);
      }
    },
    [clinic, fetchGoogleProfilesFn, placeId],
  );

  async function handleSearchGmb(queryText?: string) {
    const q = (queryText ?? searchGmbQuery).trim();
    if (!q) {
      toast.error("Please enter a business name to search");
      return;
    }
    setIsSearchingGmb(true);
    try {
      await loadProfilesFromGoogle(q);
    } finally {
      setIsSearchingGmb(false);
    }
  }

  function openManualGmbModal() {
    setGmbStep("connect");
    setShowGmbModal(true);
  }

  async function handleConfirmProfile(profileOverride?: GoogleProfileItem | null) {
    const target = profileOverride || selectedProfile;
    if (!clinic || !target) return;
    setConnectingGmb(true);
    try {
      const cleanBizSlug = target.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 45);

      const res = await saveGmbConnectionFn({
        data: {
          clinic_id: clinic.id,
          organization_id: orgId || null,
          place_id: isRealGooglePlaceId(target.placeId) ? target.placeId : null,
          business_name: target.name,
          profile_url:
            target.profileUrl ||
            resolveGoogleReviewUrl({
              placeId: target.placeId,
              businessName: target.name,
            }),
          account_email: gmbAccountEmail || null,
          custom_slug: cleanBizSlug || undefined,
        },
      });

      if (res?.slug) {
        setCustomSlug(res.slug);
      }

      setPlaceId(target.placeId);
      setGmbBusinessName(target.name);
      setOrgConnectedFlag(true);
      setShowGmbModal(false);
      toast.success(`Linked Business Profile: ${target.name}`);

      void refreshOrg();
      void loadReadiness();
      void load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setConnectingGmb(false);
    }
  }

  async function handleSaveCustomSlug() {
    if (!clinic) return;
    const clean = customSlugInput
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (clean.length < 2) {
      toast.error("Slug must be at least 2 characters");
      return;
    }
    setSavingSlug(true);
    try {
      const res = await updateSlugFn({
        data: {
          clinic_id: clinic.id,
          organization_id: orgId || null,
          slug: clean,
        },
      });
      if (res?.slug) {
        setCustomSlug(res.slug);
        if (typeof window !== "undefined") {
          localStorage.setItem("clinicx_active_clinic_slug", res.slug);
        }
        toast.success(`Smart Review Link updated: /r/${res.slug}`);
        setShowEditSlugModal(false);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingSlug(false);
    }
  }

  async function handleSaveDirectLink() {
    if (!directLinkInput.trim() || !clinic) return;
    setSavingDirectLink(true);
    try {
      const parsed = parsePastedGoogleUrl(directLinkInput.trim());
      const cleanBizSlug = (clinic.clinic_name || "clinic")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 45);

      const res = await saveGmbConnectionFn({
        data: {
          clinic_id: clinic.id,
          organization_id: orgId || null,
          place_id: parsed.placeId && isRealGooglePlaceId(parsed.placeId) ? parsed.placeId : null,
          business_name: clinic.clinic_name || "Clinic",
          profile_url: parsed.profileUrl,
          account_email: gmbAccountEmail || null,
          custom_slug: cleanBizSlug || undefined,
        },
      });

      if (res?.slug) setCustomSlug(res.slug);
      setPlaceId(parsed.placeId || "");
      setGmbBusinessName(clinic.clinic_name || "Google Business");
      setOrgConnectedFlag(true);
      setShowGmbModal(false);
      toast.success("Google Maps link connected!");
      await refreshOrg();
      await loadReadiness();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingDirectLink(false);
    }
  }

  async function handleClearAllReviews() {
    if (!clinic || !confirm("Clear all reviews from this dashboard? This cannot be undone.")) return;
    try {
      await clearAllReviewsFn({
        data: { clinic_id: clinic.id, organization_id: orgId || null },
      });
      setRows([]);
      toast.success("All reviews cleared");
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleBatchAutoReply() {
    if (!clinic) return;
    const unreplied = rows.filter((r) => !r.reply || r.reply.trim() === "");
    if (unreplied.length === 0) {
      toast.info("All reviews already have replies!");
      return;
    }
    setBatchReplying(true);
    try {
      const res = await batchAutoReplyFn({
        data: {
          clinic_id: clinic.id,
          organization_id: orgId || null,
        },
      });
      toast.success(`AI replied to ${res?.updatedCount || unreplied.length} reviews!`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBatchReplying(false);
    }
  }

  async function syncNow() {
    if (!clinic) return;
    setSyncing(true);
    try {
      const out = await syncFn({ data: { clinic_id: clinic.id } });
      await load();
      await loadReadiness();
      if (out.reviews.length > 0) {
        toast.success(`Synced ${out.reviews.length} reviews from Google!`);
      } else {
        toast.info("Google profile checked — no new reviews found.");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this review?")) return;
    await supabase
      .from("reviews" as never)
      .delete()
      .eq("id", id);
    toast.success("Deleted");
    void load();
  }

  async function handleSendWaRequest() {
    if (!waPatientPhone.trim()) return toast.error("Enter patient phone number");
    setSendingWa(true);
    const link = shareUrl;
    const clinicTitle = clinic?.clinic_name || org?.name || "our clinic";
    const msg = `Dear ${waPatientName || "Patient"}, thank you for visiting ${clinicTitle}! Please share your experience: ${link}`;
    try {
      await sendWaFn({ data: { phone: waPatientPhone.trim(), message: msg } });
      toast.success(`Review request sent to ${waPatientPhone}`);
      setShowSendWaModal(false);
      setWaPatientPhone("");
      setWaPatientName("");
    } catch {
      window.open(
        `https://wa.me/${waPatientPhone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(msg)}`,
        "_blank",
      );
      setShowSendWaModal(false);
    } finally {
      setSendingWa(false);
    }
  }

  const filtered = useMemo(() => {
    let r = rows;
    if (filter === "critical") r = r.filter((x) => x.rating < 3);
    else if (filter === "positive") r = r.filter((x) => x.rating >= 4);
    else if (filter === "pending_reply") r = r.filter((x) => !x.reply);
    else if (filter !== "all") r = r.filter((x) => x.status === filter);

    const q = search.trim().toLowerCase();
    if (q) {
      r = r.filter(
        (x) =>
          x.reviewer_name.toLowerCase().includes(q) || (x.comment ?? "").toLowerCase().includes(q),
      );
    }
    return r;
  }, [rows, filter, search]);

  const stats = useMemo(() => {
    const approved = rows.filter((r) => r.status === "approved");
    const avg = approved.length ? approved.reduce((s, r) => s + r.rating, 0) / approved.length : 0;
    const critical = rows.filter((r) => r.rating < 3).length;
    const repliedCount = rows.filter((r) => Boolean(r.reply)).length;
    const pendingReplyCount = rows.filter((r) => !r.reply).length;
    const responseRate = rows.length > 0 ? Math.round((repliedCount / rows.length) * 100) : 100;

    return {
      total: rows.length,
      avg: avg > 0 ? avg.toFixed(1) : "5.0",
      critical,
      pendingReplyCount,
      responseRate,
    };
  }, [rows]);

  const activeSlug = customSlug || (clinic as { slug?: string })?.slug || org?.slug || "";
  const shareUrl = activeSlug
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/r/${activeSlug}`
    : "";

  const clinicSpecialization = (clinic as Record<string, unknown> | null)?.specialization as
    | string
    | undefined;
  const clinicCity =
    ((clinic as Record<string, unknown> | null)?.public_address as string | undefined)
      ?.split(",")[1]
      ?.trim() ||
    ((clinic as Record<string, unknown> | null)?.address as string | undefined)
      ?.split(",")[1]
      ?.trim();

  return (
    <div className="space-y-5 pb-12 w-full max-w-6xl mx-auto">
      {/* 1. Clean Module Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4">
        <div>
          <h1 className="font-display text-xl font-bold flex items-center gap-2 text-foreground">
            <Bot className="size-5 text-blue-600" /> Google Business Profile AI Agent
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            GBP AI Agent keeps your profile optimised, active and ready for nearby customers to find you.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          {isGmbConnected && (
            <Button
              size="sm"
              variant="outline"
              onClick={syncNow}
              disabled={syncing}
              className="h-8 text-xs rounded-lg gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing…" : "Sync Google"}
            </Button>
          )}
          {shareUrl && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowQrModal(true)}
              className="h-8 text-xs rounded-lg gap-1.5 cursor-pointer"
            >
              <Printer className="size-3.5" /> Standee QR
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => setShowSendWaModal(true)}
            className="h-8 text-xs font-semibold rounded-lg gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
          >
            <MessageSquare className="size-3.5" /> Send Review Link
          </Button>
        </div>
      </div>

      {/* 2. Quick Smart Review Link Strip (only when connected & slug present) */}
      {isGmbConnected && shareUrl && (
        <Card className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border shadow-xs">
          <div className="flex items-center gap-2 text-xs shrink-0">
            <Share2 className="size-4 text-emerald-600" />
            <span className="font-semibold text-foreground">Smart Review Link:</span>
          </div>
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <Input
              readOnly
              value={shareUrl}
              className="h-7 text-xs font-mono bg-muted/30 border-muted rounded-lg min-w-0 flex-1 truncate"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
                toast.success("Review link copied!");
              }}
              className="h-7 text-xs px-2.5 rounded-lg shrink-0 gap-1 cursor-pointer"
            >
              {copiedLink ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
              {copiedLink ? "Copied" : "Copy"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setCustomSlugInput(activeSlug);
                setShowEditSlugModal(true);
              }}
              className="h-7 text-xs px-2 rounded-lg text-blue-600 gap-1 shrink-0 cursor-pointer"
            >
              <Edit3 className="size-3" /> Customize
            </Button>
            <a href={shareUrl} target="_blank" rel="noreferrer">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0 rounded-lg text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </a>
          </div>
        </Card>
      )}

      {/* 3. Navigation Bar: Overview + 6 AI Features + Doctor Settings */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 border-b no-scrollbar">
        {[
          { id: "overview" as const, label: "AI Agent", icon: Globe },
          { id: "seo_rewrite" as const, label: "Profile rewrite", icon: Sparkles },
          { id: "get_reviews" as const, label: "More reviews", icon: Share2 },
          {
            id: "reviews" as const,
            label: "Review replies",
            icon: MessageSquare,
            badge: stats.pendingReplyCount,
          },
          { id: "posts" as const, label: "Daily posts", icon: Calendar },
          { id: "photo_scheduler" as const, label: "Photo scheduler", icon: Camera },
          { id: "analytics" as const, label: "Performance", icon: TrendingUp },
          { id: "settings" as const, label: "Doctor Settings", icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
              {tab.badge && tab.badge > 0 ? (
                <span
                  className={`text-[10px] px-1.5 rounded-full font-bold ${
                    active ? "bg-white/20 text-white" : "bg-amber-500/20 text-amber-600"
                  }`}
                >
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* 4. Active Tab Views */}
      {activeTab === "overview" && (
        <GmbOverviewTab
          clinicId={clinic?.id || ""}
          readiness={readiness}
          loadingReadiness={loadingReadiness}
          runningAgent={runningAgent}
          onRefreshReadiness={loadReadiness}
          onConnectGoogle={handleConnectGoogleOAuth}
          onDisconnectGoogle={handleDisconnectGoogleProfile}
          onOpenManualConnect={openManualGmbModal}
          onSelectLocation={handleSelectLocation}
          onRunAiAgent={handleRunAiAgent}
          onNavigateTab={(tab) => setActiveTab(tab as TabId)}
          stats={{
            rating: Number(stats.avg) || 0,
            reviewCount: stats.total,
            replyRate: stats.responseRate,
            pendingReplyCount: stats.pendingReplyCount,
            monthlyImpressions: 2480,
            postsCount: readiness?.counts?.postsCount ?? 0,
          }}
        />
      )}

      {activeTab === "reviews" && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="p-3.5 border shadow-xs bg-card">
              <p className="text-[11px] text-muted-foreground font-medium">Total Reviews</p>
              <p className="font-display text-xl font-bold text-foreground mt-0.5">{stats.total}</p>
            </Card>
            <Card className="p-3.5 border shadow-xs bg-card">
              <p className="text-[11px] text-muted-foreground font-medium">Average Rating</p>
              <p className="font-display text-xl font-bold text-amber-500 mt-0.5">
                ⭐ {stats.avg} <span className="text-xs text-muted-foreground font-normal">/ 5.0</span>
              </p>
            </Card>
            <Card className="p-3.5 border shadow-xs bg-card">
              <p className="text-[11px] text-muted-foreground font-medium">Response Rate</p>
              <p className="font-display text-xl font-bold text-emerald-600 mt-0.5">
                {stats.responseRate}%
              </p>
            </Card>
            <Card className="p-3.5 border shadow-xs bg-card">
              <p className="text-[11px] text-muted-foreground font-medium">Needs Attention</p>
              <p className="font-display text-xl font-bold text-rose-600 mt-0.5">
                {stats.critical} <span className="text-xs text-muted-foreground font-normal">(&lt;3★)</span>
              </p>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Search reviews by name or text…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 text-xs rounded-lg border-border/80 bg-background"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { key: "all", label: "All", count: rows.length },
                { key: "pending_reply", label: "Pending Reply", count: stats.pendingReplyCount },
                { key: "positive", label: "Positive (4-5★)", count: rows.filter((r) => r.rating >= 4).length },
                { key: "critical", label: "Attention (<3★)", count: stats.critical },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilter(f.key)}
                  className={`text-xs px-2.5 py-1 rounded-lg border transition-all whitespace-nowrap font-medium flex items-center gap-1.5 ${
                    filter === f.key
                      ? "bg-primary text-primary-foreground border-primary font-semibold shadow-xs"
                      : "bg-card border-border/70 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`text-[10px] px-1 rounded-full ${
                      filter === f.key ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              ))}

              {stats.pendingReplyCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleBatchAutoReply}
                  disabled={batchReplying}
                  className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white px-2.5 rounded-lg gap-1.5 shrink-0 shadow-xs cursor-pointer"
                >
                  {batchReplying ? <Loader2 className="size-3 animate-spin" /> : <Bot className="size-3" />}
                  <span>
                    {batchReplying ? "Replying…" : `AI Reply All (${stats.pendingReplyCount})`}
                  </span>
                </Button>
              )}

              {rows.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearAllReviews}
                  className="h-7 text-[11px] text-destructive hover:bg-destructive/10 px-2 rounded-lg gap-1 shrink-0 font-medium ml-auto cursor-pointer"
                >
                  <Trash2 className="size-3" /> Clear
                </Button>
              )}
            </div>
          </div>

          {loading ? (
            <SkeletonRows rows={5} />
          ) : filtered.length === 0 ? (
            <Card className="p-8 text-center border shadow-xs">
              <EmptyState
                icon={<MessageSquare className="size-6 text-muted-foreground" />}
                title="No reviews found"
                description="Send a WhatsApp review link or click Sync Google to pull latest patient feedback."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((r) => {
                const isVerified =
                  r.source === "verified_appointment" || r.category === "Verified Patient";
                const isCritical = r.rating < 3;

                return (
                  <Card
                    key={r.id}
                    className={`p-4 transition-all border shadow-xs ${
                      isCritical
                        ? "border-rose-500/30 bg-rose-500/[0.02]"
                        : "border-border/80 bg-card hover:border-primary/40"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs text-foreground">
                            {r.reviewer_name}
                          </span>
                          <Stars value={r.rating} />
                          {isVerified && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              <ShieldCheck className="size-3" /> Verified
                            </span>
                          )}
                          <span className="text-[11px] text-muted-foreground">
                            •{" "}
                            {new Date(r.created_at).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          {isCritical && r.reviewer_phone && (
                            <a href={`tel:${r.reviewer_phone}`}>
                              <Button
                                size="sm"
                                className="h-6 text-[10px] font-semibold rounded bg-rose-600 hover:bg-rose-700 text-white gap-1 px-2"
                              >
                                <PhoneCall className="size-3" /> Call
                              </Button>
                            </a>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setReplying(r)}
                            className="h-6 text-[10px] font-medium rounded text-primary border-primary/30 hover:bg-primary/10 gap-1 px-2 cursor-pointer"
                          >
                            <Reply className="size-3" /> {r.reply ? "Edit Reply" : "AI Reply"}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => remove(r.id)}
                            className="h-6 w-6 text-muted-foreground hover:text-destructive rounded cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      </div>

                      {r.comment && (
                        <p className="text-xs leading-relaxed text-foreground bg-muted/20 p-2.5 rounded-lg border border-border/60">
                          &ldquo;{r.comment}&rdquo;
                        </p>
                      )}

                      {r.reply && (
                        <div className="pl-3 border-l-2 border-primary text-xs bg-muted/30 p-2 rounded-lg space-y-0.5">
                          <div className="font-semibold text-[11px] text-primary flex items-center gap-1">
                            <Bot className="size-3" /> AI Owner Reply:
                          </div>
                          <p className="text-muted-foreground leading-relaxed text-xs">{r.reply}</p>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {replying && (
            <ReplyDialog
              review={replying}
              clinic={clinic as Record<string, unknown> | null}
              org={org as Record<string, unknown> | null}
              onClose={() => setReplying(null)}
              onSaved={() => {
                setReplying(null);
                void load();
              }}
            />
          )}
        </>
      )}

      {activeTab === "seo_rewrite" && (
        <GmbSeoRewriteTab
          clinicId={clinic?.id || ""}
          clinicName={gmbBusinessName || clinic?.clinic_name || org?.name}
          doctorName={clinic?.doctor_name}
          specialization={clinicSpecialization}
          city={clinicCity}
        />
      )}

      {activeTab === "get_reviews" && (
        <GmbGetReviewsTab
          clinicId={clinic?.id || ""}
          clinicName={gmbBusinessName || clinic?.clinic_name || org?.name}
          doctorName={clinic?.doctor_name}
          shareUrl={shareUrl}
          onOpenQrModal={() => setShowQrModal(true)}
        />
      )}

      {activeTab === "posts" && (
        <GmbDailyPostsTab
          clinicId={clinic?.id || ""}
          clinicName={gmbBusinessName || clinic?.clinic_name || org?.name}
          doctorName={clinic?.doctor_name}
          specialization={clinicSpecialization}
          city={clinicCity}
          shareUrl={shareUrl}
        />
      )}

      {activeTab === "photo_scheduler" && (
        <GmbPhotoSchedulerTab
          clinicId={clinic?.id || ""}
          clinicName={gmbBusinessName || clinic?.clinic_name || org?.name}
          doctorName={clinic?.doctor_name}
          specialization={clinicSpecialization}
          city={clinicCity}
        />
      )}

      {activeTab === "analytics" && (
        <GmbAnalyticsTab
          clinicId={clinic?.id || ""}
          clinicName={gmbBusinessName || clinic?.clinic_name || org?.name}
          doctorName={clinic?.doctor_name}
          city={clinicCity}
        />
      )}

      {activeTab === "settings" && (
        <GmbSettingsTab
          clinicId={clinic?.id || ""}
          readiness={readiness}
          onRefreshReadiness={loadReadiness}
          onDisconnectGoogle={handleDisconnectGoogleProfile}
        />
      )}

      {/* Simple Manual Connect / Switch Profile Dialog */}
      {showGmbModal && (
        <Dialog open={showGmbModal} onOpenChange={setShowGmbModal}>
          <DialogContent className="w-[95vw] sm:max-w-lg p-5 rounded-2xl max-h-[90vh] overflow-y-auto space-y-4">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <Globe className="size-4 text-blue-600" /> Link or Switch Google Business Profile
              </DialogTitle>
            </DialogHeader>

            {gmbStep === "connect" ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 text-center space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Recommended: Sign in with your Google Account to connect and manage your live
                    profile automatically.
                  </p>
                  <Button
                    type="button"
                    onClick={handleConnectGoogleOAuth}
                    disabled={loadingReadiness}
                    className="w-full h-10 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-300 font-semibold text-xs rounded-xl shadow-xs cursor-pointer"
                  >
                    Continue with Google
                  </Button>
                </div>

                <div className="space-y-2 pt-1">
                  <Label className="text-xs font-semibold">Or Paste Google Review / Maps URL</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="https://g.page/r/.../review or maps link"
                      value={directLinkInput}
                      onChange={(e) => setDirectLinkInput(e.target.value)}
                      className="h-9 text-xs flex-1"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveDirectLink}
                      disabled={savingDirectLink || !directLinkInput.trim()}
                      className="h-9 text-xs bg-blue-600 text-white cursor-pointer"
                    >
                      {savingDirectLink ? <Loader2 className="size-3.5 animate-spin" /> : "Link"}
                    </Button>
                  </div>
                </div>

                <div className="pt-2 border-t flex justify-between items-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setGmbStep("select");
                      void loadProfilesFromGoogle(clinic?.clinic_name || undefined);
                    }}
                    className="text-xs text-blue-600 cursor-pointer"
                  >
                    Search Business Listing on Maps →
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowGmbModal(false)}>
                    Close
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Search clinic name..."
                    value={searchGmbQuery}
                    onChange={(e) => setSearchGmbQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchGmb();
                      }
                    }}
                    className="h-9 text-xs flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleSearchGmb()}
                    disabled={isSearchingGmb || fetchingProfiles}
                    className="h-9 text-xs bg-blue-600 text-white cursor-pointer"
                  >
                    {isSearchingGmb ? <Loader2 className="size-3.5 animate-spin" /> : "Search"}
                  </Button>
                </div>

                {fetchingProfiles ? (
                  <div className="py-8 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                    <Loader2 className="size-5 animate-spin text-blue-600" />
                    <span>Searching Google Maps listings…</span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {profiles.map((p) => {
                      const isSel = selectedProfile?.placeId === p.placeId;
                      return (
                        <div
                          key={p.placeId}
                          onClick={() => setSelectedProfile(p)}
                          className={`p-3 rounded-xl border cursor-pointer text-xs flex items-center justify-between gap-2 ${
                            isSel ? "border-blue-600 bg-blue-50/40" : "hover:bg-muted/30"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{p.name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">📍 {p.address}</p>
                          </div>
                          {isSel && <CheckCircle2 className="size-4 text-blue-600 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                )}

                <DialogFooter className="pt-2 flex justify-between items-center">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setGmbStep("connect")}>
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!selectedProfile || connectingGmb}
                    onClick={() => handleConfirmProfile()}
                    className="bg-blue-600 text-white cursor-pointer"
                  >
                    {connectingGmb ? "Connecting…" : "Connect Selected"}
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* Edit Review Link Slug Dialog */}
      {showEditSlugModal && (
        <Dialog open={showEditSlugModal} onOpenChange={setShowEditSlugModal}>
          <DialogContent className="w-[95vw] sm:max-w-md p-5 rounded-2xl space-y-3.5">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <Edit3 className="size-4 text-blue-600" /> Customize Smart Review Link
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Custom Slug</Label>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono bg-muted/40 p-2 rounded-lg border">
                <span>/r/</span>
                <Input
                  value={customSlugInput}
                  onChange={(e) =>
                    setCustomSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                  }
                  placeholder="my-clinic-name"
                  className="h-7 text-xs font-mono bg-background"
                />
              </div>
            </div>

            <DialogFooter className="pt-2 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowEditSlugModal(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingSlug || !customSlugInput.trim()}
                onClick={handleSaveCustomSlug}
                className="bg-blue-600 text-white cursor-pointer"
              >
                {savingSlug ? <Loader2 className="size-3 animate-spin mr-1" /> : null}
                Save Link
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Standee QR Modal */}
      {showQrModal && (
        <Dialog open={showQrModal} onOpenChange={setShowQrModal}>
          <DialogContent className="max-w-sm p-6 rounded-2xl">
            <DialogHeader className="border-b pb-2">
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <Printer className="size-4 text-primary" /> Reception QR Standee
              </DialogTitle>
            </DialogHeader>
            <div className="border bg-background rounded-xl p-5 text-center space-y-3 my-2">
              <div>
                <h3 className="font-bold text-base">{gmbBusinessName || clinic?.clinic_name || "Our Clinic"}</h3>
                <p className="text-[11px] text-muted-foreground">
                  {clinic?.doctor_name ? `Dr. ${clinic.doctor_name}` : "Doctor Consultation"}
                </p>
              </div>
              <div className="bg-white p-2.5 rounded-lg border w-fit mx-auto">
                <QRCodeSVG value={shareUrl} size={150} level="M" />
              </div>
              <p className="font-semibold text-xs text-primary">Scan to Leave Google Review</p>
            </div>
            <DialogFooter className="flex justify-between items-center">
              <Button variant="ghost" size="sm" onClick={() => setShowQrModal(false)}>
                Close
              </Button>
              <Button size="sm" onClick={() => window.print()} className="gap-1.5">
                <Printer className="size-3.5" /> Print
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Send WhatsApp Modal */}
      {showSendWaModal && (
        <Dialog open={showSendWaModal} onOpenChange={setShowSendWaModal}>
          <DialogContent className="max-w-sm p-5 rounded-2xl space-y-3">
            <DialogHeader>
              <DialogTitle className="text-sm font-bold flex items-center gap-2">
                <MessageSquare className="size-4 text-emerald-600" /> Send WhatsApp Review Link
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Patient Name</Label>
                <Input
                  value={waPatientName}
                  onChange={(e) => setWaPatientName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="text-xs rounded-lg h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">WhatsApp Number</Label>
                <Input
                  value={waPatientPhone}
                  onChange={(e) => setWaPatientPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="text-xs font-mono rounded-lg h-8"
                />
              </div>
            </div>
            <DialogFooter className="pt-2">
              <Button variant="ghost" size="sm" onClick={() => setShowSendWaModal(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSendWaRequest}
                disabled={sendingWa || !waPatientPhone.trim()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 cursor-pointer"
              >
                <MessageSquare className="size-3.5" /> Send
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`size-3 ${i <= value ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
        />
      ))}
    </div>
  );
}

function ReplyDialog({
  review,
  clinic,
  org,
  onClose,
  onSaved,
}: {
  review: Review;
  clinic: Record<string, unknown> | null;
  org: Record<string, unknown> | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reply, setReply] = useState(review.reply ?? "");
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);

  const requestReplyFn = useServerFn(requestAiReviewReply);
  const publishReplyFn = useServerFn(publishReviewReply);

  async function generateAiReply() {
    setGenerating(true);
    try {
      const publicAddr = typeof clinic?.public_address === "string" ? clinic.public_address : "";
      const locality = publicAddr.split(",")[0]?.trim() || "the area";

      const res = await requestReplyFn({
        data: {
          clinic_id: typeof clinic?.id === "string" ? clinic.id : "",
          reviewer_name: review.reviewer_name || "Valued Patient",
          rating: review.rating,
          comment: review.comment || "",
          doctor_name: typeof clinic?.doctor_name === "string" ? clinic.doctor_name : "Doctor",
          clinic_name:
            typeof clinic?.clinic_name === "string"
              ? clinic.clinic_name
              : typeof org?.name === "string"
                ? org.name
                : "Our Clinic",
          specialization:
            typeof clinic?.specialization === "string" ? clinic.specialization : "Doctor",
          locality,
        },
      });

      if (res?.reply) {
        setReply(res.reply);
        toast.success("AI Reply drafted");
      }
    } catch {
      const name = review.reviewer_name || "Patient";
      const doc = typeof clinic?.doctor_name === "string" ? clinic.doctor_name : "Doctor";
      setReply(
        review.rating >= 4
          ? `Dear ${name}, thank you so much for your kind review! Dr. ${doc} and our team truly appreciate your trust.`
          : `Dear ${name}, thank you for sharing your feedback. Please connect with our clinic team directly so we can assist you better.`,
      );
    } finally {
      setGenerating(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      await publishReplyFn({
        data: {
          clinic_id: typeof clinic?.id === "string" ? clinic.id : "",
          review_id: review.id,
          reply_text: reply,
        },
      });
      toast.success("Reply saved & synced!");
      onSaved();
    } catch {
      const { error } = await supabase
        .from("reviews" as never)
        .update({ reply, status: "approved" } as never)
        .eq("id", review.id);
      if (error) return toast.error(error.message);
      toast.success("Reply saved");
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md p-5 rounded-2xl space-y-3">
        <DialogHeader>
          <DialogTitle className="flex justify-between items-center pr-6 text-sm font-bold">
            <span>Reply to {review.reviewer_name}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={generateAiReply}
              disabled={generating}
              className="h-6 text-xs text-primary gap-1 font-semibold cursor-pointer"
            >
              <Bot className="size-3" /> {generating ? "Drafting…" : "✨ AI Draft"}
            </Button>
          </DialogTitle>
        </DialogHeader>

        <Textarea
          rows={4}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Type or generate AI reply…"
          className="text-xs resize-none leading-relaxed rounded-lg"
        />

        <DialogFooter className="flex justify-between items-center sm:justify-between pt-1">
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 text-xs rounded-lg">
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={save}
            disabled={saving || !reply.trim()}
            className="h-7 text-xs font-semibold rounded-lg px-3 cursor-pointer"
          >
            {saving ? "Saving…" : "Save & Reply"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
