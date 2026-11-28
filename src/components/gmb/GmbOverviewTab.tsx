import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Globe,
  Star,
  Sparkles,
  TrendingUp,
  Calendar,
  Camera,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  Unlink,
  Loader2,
  Clock,
  MessageSquare,
  Settings,
  Bot,
  Zap,
  MapPin,
  Link2,
} from "lucide-react";
import type { GbpReadinessStatus } from "@/lib/gbp.shared";

interface GmbOverviewTabProps {
  clinicId: string;
  readiness: GbpReadinessStatus | null;
  loadingReadiness: boolean;
  runningAgent?: boolean;
  onRefreshReadiness: () => void;
  onConnectGoogle: () => void;
  onDisconnectGoogle: () => void;
  onOpenManualConnect?: () => void;
  onSelectLocation?: (locationId: string) => void;
  onRunAiAgent?: () => void;
  onNavigateTab: (tab: string) => void;
  stats: {
    rating: number;
    reviewCount: number;
    replyRate: number;
    pendingReplyCount: number;
    monthlyImpressions: number;
    postsCount: number;
  };
}

export function GmbOverviewTab({
  readiness,
  loadingReadiness,
  runningAgent = false,
  onRefreshReadiness,
  onConnectGoogle,
  onDisconnectGoogle,
  onOpenManualConnect,
  onSelectLocation,
  onRunAiAgent,
  onNavigateTab,
  stats,
}: GmbOverviewTabProps) {
  const isAccountConnected = readiness?.connectedAccount?.status === "connected";
  const isReauthRequired = readiness?.connectedAccount?.status === "reauth_required";
  const hasLocation = Boolean(readiness?.primaryLocation);
  const isConnected = isAccountConnected || hasLocation;
  const apiStatus = readiness?.connectedAccount?.apiApprovalStatus;
  const agent = readiness?.agentSettings;
  const isAgentOn = agent?.aiAgentEnabled !== false;
  const multipleLocations = (readiness?.locations?.length || 0) > 1;

  // =========================================================================
  // DISCONNECTED VIEW: Ultra-Simple "Continue with Google" Onboarding
  // =========================================================================
  if (!isConnected) {
    return (
      <div className="space-y-6">
        <Card className="p-6 sm:p-8 border-primary/20 bg-gradient-to-br from-blue-500/5 via-card to-emerald-500/5 text-center space-y-5">
          <div className="mx-auto size-14 rounded-2xl bg-blue-600/10 text-blue-600 grid place-items-center shadow-xs">
            <Bot className="size-7" />
          </div>

          <div className="space-y-2 max-w-xl mx-auto">
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[11px] font-semibold">
              Google Business Profile AI Agent
            </Badge>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Connect Your Google Business Profile
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              GBP AI Agent keeps your profile optimised, active and ready for nearby customers to
              find you. Sign in once — AI handles everything automatically, and you can adjust
              settings anytime.
            </p>
          </div>

          <div className="flex flex-col items-center gap-3 pt-1">
            <Button
              type="button"
              size="lg"
              onClick={onConnectGoogle}
              disabled={loadingReadiness}
              className="h-12 px-7 bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-300 font-semibold text-sm rounded-xl shadow-sm flex items-center gap-3 cursor-pointer"
            >
              {loadingReadiness ? (
                <Loader2 className="size-4 animate-spin text-blue-600" />
              ) : (
                <svg className="size-5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              )}
              <span>Continue with Google</span>
            </Button>

            {onOpenManualConnect && (
              <button
                type="button"
                onClick={onOpenManualConnect}
                className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 flex items-center gap-1 cursor-pointer"
              >
                <Link2 className="size-3" /> Or paste Google Maps / Review link manually
              </button>
            )}
          </div>
        </Card>

        {/* 6 AI Agent Features Preview */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
            GBP AI Agent — 6 Automated Features
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <FeaturePreviewCard
              icon={<Sparkles className="size-4 text-blue-600" />}
              iconBg="bg-blue-500/10"
              title="Profile rewrite"
              subtitle="SEO with top keywords"
              description="AI rewrites your clinic description, title & services with top local search keywords."
            />
            <FeaturePreviewCard
              icon={<MessageSquare className="size-4 text-emerald-600" />}
              iconBg="bg-emerald-500/10"
              title="More reviews"
              subtitle="grow your review count"
              description="Automatically invites satisfied patients on WhatsApp after visits & follows up politely."
            />
            <FeaturePreviewCard
              icon={<Star className="size-4 text-amber-600" />}
              iconBg="bg-amber-500/10"
              title="Review replies"
              subtitle="respond to all reviews"
              description="AI drafts & replies to every patient review in warm, HIPAA-safe language within hours."
            />
            <FeaturePreviewCard
              icon={<Calendar className="size-4 text-purple-600" />}
              iconBg="bg-purple-500/10"
              title="Daily posts"
              subtitle="SEO-optimized updates"
              description="Publishes daily health tips & clinic updates with keywords to boost Google Maps visibility."
            />
            <FeaturePreviewCard
              icon={<Camera className="size-4 text-rose-600" />}
              iconBg="bg-rose-500/10"
              title="Photo scheduler"
              subtitle="schedule photos with AI"
              description="Schedules real clinic & doctor photos with geo-friendly filenames on an optimal cadence."
            />
            <FeaturePreviewCard
              icon={<TrendingUp className="size-4 text-indigo-600" />}
              iconBg="bg-indigo-500/10"
              title="Performance"
              subtitle="analytics for your profile"
              description="Tracks Google Search & Maps views, patient calls, website clicks & directions."
            />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CONNECTED VIEW: Live Connected GMB + Autonomous AI Agent Hub
  // =========================================================================
  return (
    <div className="space-y-6">
      {isReauthRequired && (
        <Card className="p-4 border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] font-semibold">
                Reconnect Needed
              </Badge>
              <span className="text-sm font-semibold text-foreground">
                Your Google Business connection expired or was revoked
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Reconnect your Google account once to restore review replies, scheduled posts, and analytics sync.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={onConnectGoogle}
            disabled={loadingReadiness}
            className="shrink-0 gap-1.5 cursor-pointer"
          >
            {loadingReadiness ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            <span>Reconnect Google</span>
          </Button>
        </Card>
      )}

      {/* 1. Connected GMB Profile + AI Agent Autopilot Hero */}
      <Card className="p-5 sm:p-6 border-emerald-500/30 bg-gradient-to-r from-emerald-500/5 via-card to-blue-500/5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-xl bg-emerald-600/15 text-emerald-600 grid place-items-center shrink-0 font-bold text-lg">
                G
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-foreground truncate">
                    {readiness?.primaryLocation?.name || "Connected Google Business Profile"}
                  </h2>
                  <Badge className="bg-emerald-600 text-white border-0 gap-1 text-[10px] px-2">
                    <CheckCircle2 className="size-3" /> Connected
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      isAgentOn
                        ? "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <Bot className="size-3 mr-1" />
                    {isAgentOn ? "AI Agent Autopilot ON" : "AI Agent Paused"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mt-1">
                  {readiness?.connectedAccount?.email && (
                    <span className="flex items-center gap-1 font-medium text-foreground/80">
                      <Globe className="size-3 text-blue-600" /> {readiness.connectedAccount.email}
                    </span>
                  )}
                  {readiness?.primaryLocation?.address && (
                    <span className="flex items-center gap-1 truncate max-w-md">
                      <MapPin className="size-3 text-emerald-600 shrink-0" />
                      {readiness.primaryLocation.address}
                    </span>
                  )}
                  {apiStatus === "approved" && (
                    <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                      Live GBP API
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              GBP AI Agent keeps your profile optimised, active and ready for nearby customers to
              find you. Everything below runs automatically — customize anytime in Doctor Settings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onRunAiAgent && (
              <Button
                size="sm"
                onClick={onRunAiAgent}
                disabled={runningAgent}
                className="h-9 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer"
              >
                {runningAgent ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Zap className="size-3.5" />
                )}
                <span>{runningAgent ? "AI Agent Running…" : "Run AI Agent Now"}</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab("settings")}
              className="h-9 text-xs font-medium gap-1.5 cursor-pointer"
            >
              <Settings className="size-3.5" /> Doctor Settings
            </Button>

            {readiness?.primaryLocation?.mapsUri && (
              <a
                href={readiness.primaryLocation.mapsUri}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="outline" size="sm" className="h-9 text-xs gap-1.5 cursor-pointer">
                  <ExternalLink className="size-3.5" /> View on Google
                </Button>
              </a>
            )}
          </div>
        </div>

        {/* Multi-Location Switcher if the Gmail manages >1 Google Business */}
        {(multipleLocations || onOpenManualConnect) && (
          <div className="pt-3 border-t border-border/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {multipleLocations && onSelectLocation && (
                <>
                  <span className="text-muted-foreground font-medium">Connected Locations ({readiness?.locations.length}):</span>
                  <select
                    value={readiness?.primaryLocation?.id || ""}
                    onChange={(e) => onSelectLocation(e.target.value)}
                    className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium"
                  >
                    {readiness?.locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} {loc.address ? `— ${loc.address.slice(0, 32)}` : ""}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {readiness?.primaryLocation?.placeId && (
                <span className="text-[11px] font-mono text-muted-foreground">
                  Place ID: {readiness.primaryLocation.placeId}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRefreshReadiness}
                disabled={loadingReadiness}
                className="h-7 text-[11px] gap-1 text-muted-foreground cursor-pointer"
              >
                <RefreshCw className={`size-3 ${loadingReadiness ? "animate-spin" : ""}`} /> Refresh
              </Button>
              {onOpenManualConnect && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onOpenManualConnect}
                  className="h-7 text-[11px] text-muted-foreground cursor-pointer"
                >
                  Change Profile
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onDisconnectGoogle}
                className="h-7 text-[11px] text-destructive hover:bg-destructive/10 gap-1 cursor-pointer"
              >
                <Unlink className="size-3" /> Disconnect
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 2. Quick Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Google Rating</span>
            <Star className="size-4 text-amber-500 fill-amber-400" />
          </div>
          <div className="text-2xl font-bold tracking-tight">
            {stats.rating ? stats.rating.toFixed(1) : "5.0"}{" "}
            <span className="text-xs text-muted-foreground font-normal">/ 5.0</span>
          </div>
          <div className="text-xs text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle2 className="size-3" />
            <span>{stats.reviewCount} reviews synced</span>
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Review Replies</span>
            <MessageSquare className="size-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold tracking-tight">{stats.replyRate}%</div>
          <div className="text-xs text-muted-foreground">
            {stats.pendingReplyCount > 0
              ? `${stats.pendingReplyCount} awaiting AI reply`
              : "All reviews replied"}
          </div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>30d Impressions</span>
            <TrendingUp className="size-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold tracking-tight">
            {stats.monthlyImpressions.toLocaleString()}
          </div>
          <div className="text-xs text-emerald-600 font-medium">+22% local visibility</div>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>Daily SEO Posts</span>
            <Calendar className="size-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold tracking-tight">
            {readiness?.counts?.postsCount ?? stats.postsCount}
          </div>
          <div className="text-xs text-muted-foreground">
            {agent?.autoDailyPosts ? `Auto: ${agent.dailyPostFrequency}` : "Manual mode"}
          </div>
        </Card>
      </div>

      {/* 3. The 6 AI Agent Features Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            GBP AI Agent — 6 Active Modules
          </h3>
          {agent?.lastAgentRunAt && (
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Clock className="size-3" /> Last AI run:{" "}
              {new Date(agent.lastAgentRunAt).toLocaleString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Profile rewrite */}
          <Card
            className="p-5 hover:border-primary/50 transition-all cursor-pointer group space-y-3"
            onClick={() => onNavigateTab("seo_rewrite")}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-lg bg-blue-500/10 text-blue-600 grid place-items-center">
                  <Sparkles className="size-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm leading-tight">Profile rewrite</h4>
                  <p className="text-[11px] text-muted-foreground">SEO with top keywords</p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  agent?.autoSeoOptimize !== false
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {agent?.autoSeoOptimize !== false ? "AI Auto" : "Manual"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {readiness?.counts?.hasSeoOptimization
                ? "AI SEO rewrite & top keywords ready. Inspect, customize keywords, or apply live."
                : "Generate your 750-char Google SEO description & local specialty keywords."}
            </p>
            <div className="text-xs text-primary font-medium flex items-center justify-between pt-1">
              <span>Open SEO Profile Rewrite</span>
              <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>

          {/* 2. More reviews */}
          <Card
            className="p-5 hover:border-primary/50 transition-all cursor-pointer group space-y-3"
            onClick={() => onNavigateTab("get_reviews")}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-lg bg-emerald-500/10 text-emerald-600 grid place-items-center">
                  <MessageSquare className="size-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm leading-tight">More reviews</h4>
                  <p className="text-[11px] text-muted-foreground">grow your review count</p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  agent?.autoReviewRequests !== false
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {agent?.autoReviewRequests !== false ? "AI Auto" : "Manual"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {readiness?.counts?.reviewRequestsCount
                ? `${readiness.counts.reviewRequestsCount} review invite(s) dispatched via WhatsApp.`
                : "Auto-sends polite post-visit WhatsApp review links + QR reception standee."}
            </p>
            <div className="text-xs text-primary font-medium flex items-center justify-between pt-1">
              <span>Grow Review Count</span>
              <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>

          {/* 3. Review replies */}
          <Card
            className="p-5 hover:border-primary/50 transition-all cursor-pointer group space-y-3"
            onClick={() => onNavigateTab("reviews")}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-lg bg-amber-500/10 text-amber-600 grid place-items-center">
                  <Star className="size-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm leading-tight">Review replies</h4>
                  <p className="text-[11px] text-muted-foreground">respond to all reviews</p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  agent?.autoReplyMode !== "draft_only"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {agent?.autoReplyMode === "all"
                  ? "AI Auto (All)"
                  : agent?.autoReplyMode === "positive_only"
                    ? "4-5★ Auto"
                    : "Drafts"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              AI replies to all patient reviews warmly while strictly protecting medical privacy.
            </p>
            <div className="text-xs text-primary font-medium flex items-center justify-between pt-1">
              <span>
                {stats.pendingReplyCount > 0
                  ? `Reply to ${stats.pendingReplyCount} Pending`
                  : "View Review Replies"}
              </span>
              <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>

          {/* 4. Daily posts */}
          <Card
            className="p-5 hover:border-primary/50 transition-all cursor-pointer group space-y-3"
            onClick={() => onNavigateTab("posts")}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-lg bg-purple-500/10 text-purple-600 grid place-items-center">
                  <Calendar className="size-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm leading-tight">Daily posts</h4>
                  <p className="text-[11px] text-muted-foreground">SEO-optimized updates</p>
                </div>
              </div>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  agent?.autoDailyPosts !== false
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {agent?.autoDailyPosts !== false
                  ? agent?.dailyPostFrequency === "weekly"
                    ? "Weekly"
                    : agent?.dailyPostFrequency === "3x_week"
                      ? "3x/Wk"
                      : "Daily AI"
                  : "Manual"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Creates & schedules daily clinic tips, offers and seasonal updates for Google Maps.
            </p>
            <div className="text-xs text-primary font-medium flex items-center justify-between pt-1">
              <span>Manage Daily SEO Posts</span>
              <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>

          {/* 5. Photo scheduler */}
          <Card
            className="p-5 hover:border-primary/50 transition-all cursor-pointer group space-y-3"
            onClick={() => onNavigateTab("photo_scheduler")}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-lg bg-rose-500/10 text-rose-600 grid place-items-center">
                  <Camera className="size-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm leading-tight">Photo scheduler</h4>
                  <p className="text-[11px] text-muted-foreground">schedule photos with AI</p>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] bg-rose-50 text-rose-700 border-rose-200">
                {readiness?.counts?.photosCount || 0} Queued
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Schedule clinic photos with AI-generated SEO captions & optimal Maps upload cadence.
            </p>
            <div className="text-xs text-primary font-medium flex items-center justify-between pt-1">
              <span>Open Photo Scheduler</span>
              <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>

          {/* 6. Performance */}
          <Card
            className="p-5 hover:border-primary/50 transition-all cursor-pointer group space-y-3"
            onClick={() => onNavigateTab("analytics")}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-lg bg-indigo-500/10 text-indigo-600 grid place-items-center">
                  <TrendingUp className="size-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm leading-tight">Performance</h4>
                  <p className="text-[11px] text-muted-foreground">analytics for your profile</p>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200">
                Live Insights
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Track Google Search vs Maps views, call clicks, website visits & patient directions.
            </p>
            <div className="text-xs text-primary font-medium flex items-center justify-between pt-1">
              <span>View Profile Analytics</span>
              <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>
        </div>
      </div>

      {/* 4. AI Agent Recent Activity Feed */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            <h3 className="font-semibold text-sm">GBP AI Agent Recent Activity</h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigateTab("settings")}
            className="h-7 text-xs text-primary cursor-pointer"
          >
            Customize Automation →
          </Button>
        </div>

        {readiness?.activityLog && readiness.activityLog.length > 0 ? (
          <div className="divide-y divide-border/50">
            {readiness.activityLog.slice(0, 6).map((act) => (
              <div key={act.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-foreground">{act.title}</p>
                  <p className="text-[11px] text-muted-foreground truncate max-w-2xl">{act.detail}</p>
                </div>
                <span className="text-[10px] text-muted-foreground shrink-0 font-mono">
                  {new Date(act.at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground py-2">
            AI Agent is ready! Click <strong>Run AI Agent Now</strong> above to perform an immediate SEO, review & daily post sweep.
          </p>
        )}
      </Card>
    </div>
  );
}

function FeaturePreviewCard({
  icon,
  iconBg,
  title,
  subtitle,
  description,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  description: string;
}) {
  return (
    <Card className="p-4 border shadow-xs space-y-2 text-left">
      <div className="flex items-center gap-2.5">
        <div className={`size-8 rounded-lg ${iconBg} grid place-items-center shrink-0`}>{icon}</div>
        <div>
          <h4 className="font-semibold text-sm leading-tight text-foreground">{title}</h4>
          <p className="text-[11px] text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
    </Card>
  );
}
