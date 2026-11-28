import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Settings,
  ShieldCheck,
  Bot,
  CheckCircle2,
  Play,
  Info,
  Loader2,
  Save,
  Sparkles,
  MessageSquare,
  Star,
  Calendar,
  Camera,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import {
  saveGbpAgentSettingsFn,
  runGbpAiAgentNow,
} from "@/lib/gbp.functions";
import {
  DEFAULT_GBP_AGENT_SETTINGS,
  type GbpAgentSettings,
  type GbpReadinessStatus,
} from "@/lib/gbp.shared";

interface GmbSettingsTabProps {
  clinicId: string;
  readiness: GbpReadinessStatus | null;
  onRefreshReadiness: () => void;
  onDisconnectGoogle: () => void;
}

export function GmbSettingsTab({
  clinicId,
  readiness,
  onRefreshReadiness,
  onDisconnectGoogle,
}: GmbSettingsTabProps) {
  const [form, setForm] = useState<GbpAgentSettings>(
    readiness?.agentSettings || DEFAULT_GBP_AGENT_SETTINGS,
  );
  const [saving, setSaving] = useState(false);
  const [runningAgent, setRunningAgent] = useState(false);

  const saveSettingsFn = useServerFn(saveGbpAgentSettingsFn);
  const runAgentFn = useServerFn(runGbpAiAgentNow);

  useEffect(() => {
    if (readiness?.agentSettings) {
      setForm({ ...DEFAULT_GBP_AGENT_SETTINGS, ...readiness.agentSettings });
    }
  }, [readiness?.agentSettings]);

  async function handleSaveSettings() {
    if (!clinicId) return;
    setSaving(true);
    try {
      await saveSettingsFn({
        data: {
          clinic_id: clinicId,
          aiAgentEnabled: form.aiAgentEnabled,
          autoSeoOptimize: form.autoSeoOptimize,
          seoFocusKeywords: form.seoFocusKeywords,
          seoTone: form.seoTone,
          autoReviewRequests: form.autoReviewRequests,
          reviewRequestDelayHours: form.reviewRequestDelayHours,
          autoReviewFollowup: form.autoReviewFollowup,
          autoReplyMode: form.autoReplyMode,
          replyCustomInstructions: form.replyCustomInstructions,
          autoDailyPosts: form.autoDailyPosts,
          dailyPostFrequency: form.dailyPostFrequency,
          dailyPostTime: form.dailyPostTime,
          dailyPostCta: form.dailyPostCta,
          dailyPostTopics: form.dailyPostTopics,
          autoPhotoSchedule: form.autoPhotoSchedule,
          photoCadence: form.photoCadence,
          weeklyAnalyticsDigest: form.weeklyAnalyticsDigest,
        },
      });
      toast.success("Doctor AI Agent settings saved!");
      onRefreshReadiness();
    } catch (e) {
      toast.error("Failed to save settings: " + (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRunAgentNow() {
    if (!clinicId) return;
    setRunningAgent(true);
    try {
      const res = await runAgentFn({
        data: { clinic_id: clinicId },
      });
      toast.success(
        res.actionsTaken?.[0] ||
          `AI Agent finished: ${res.repliesPublished} replies, ${res.reviewInvitesSent} invites.`,
      );
      onRefreshReadiness();
    } catch (e) {
      toast.error("Agent run failed: " + (e as Error).message);
    } finally {
      setRunningAgent(false);
    }
  }

  const isConnected =
    readiness?.connectedAccount?.status === "connected" ||
    Boolean(readiness?.primaryLocation);

  return (
    <div className="space-y-6">
      {/* 1. Master AI Agent Toggle & Save Header */}
      <Card className="p-5 border-primary/20 bg-gradient-to-r from-primary/5 via-card to-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
              <Bot className="size-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base">GBP AI Agent Autopilot</h3>
                <Badge
                  variant="outline"
                  className={
                    form.aiAgentEnabled
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                      : "bg-muted text-muted-foreground text-[10px]"
                  }
                >
                  {form.aiAgentEnabled ? "Active" : "Paused"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                GBP AI Agent keeps your profile optimised, active and ready for nearby customers to
                find you. Toggle features or customize instructions below.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-background">
              <span className="text-xs font-medium">Autopilot</span>
              <Switch
                checked={form.aiAgentEnabled}
                onCheckedChange={(v) => setForm({ ...form, aiAgentEnabled: v })}
              />
            </div>

            <Button
              size="sm"
              onClick={handleSaveSettings}
              disabled={saving}
              className="h-9 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              <span>{saving ? "Saving…" : "Save Settings"}</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* 2. Review Replies & Tone Settings */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 border-b pb-2.5">
          <Star className="size-4 text-amber-500" />
          <h4 className="font-semibold text-sm">Review Replies &amp; Voice Controls</h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">AI Reply Mode</Label>
            <select
              value={form.autoReplyMode}
              onChange={(e) =>
                setForm({
                  ...form,
                  autoReplyMode: e.target.value as GbpAgentSettings["autoReplyMode"],
                })
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="all">Respond to ALL Reviews Automatically (Recommended)</option>
              <option value="positive_only">Auto-Reply 4-5★, Hold 1-3★ for Doctor Review</option>
              <option value="draft_only">Draft Only (Require Doctor Approval for All)</option>
            </select>
            <p className="text-[11px] text-muted-foreground">
              AI replies never disclose patient diagnoses or private health details.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Clinic Brand Voice / Tone</Label>
            <select
              value={form.seoTone}
              onChange={(e) =>
                setForm({
                  ...form,
                  seoTone: e.target.value as GbpAgentSettings["seoTone"],
                })
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="warm_professional">Warm &amp; Professional (Default)</option>
              <option value="empathetic_family">Caring &amp; Family-Friendly</option>
              <option value="clinical_expert">Authoritative Clinical Specialist</option>
              <option value="hinglish_friendly">Friendly Hinglish &amp; Local Connect</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-medium">
            Custom Reply Instructions for AI (Optional)
          </Label>
          <Textarea
            rows={2}
            value={form.replyCustomInstructions}
            onChange={(e) => setForm({ ...form, replyCustomInstructions: e.target.value })}
            placeholder="e.g. Always mention free clinic parking and evening OPD timings 5 PM - 8 PM"
            className="text-xs bg-background"
          />
        </div>
      </Card>

      {/* 3. SEO Rewrite, More Reviews, Daily Posts, Photo Scheduler Controls */}
      <Card className="p-5 space-y-5">
        <div className="flex items-center gap-2 border-b pb-2.5">
          <Settings className="size-4 text-primary" />
          <h4 className="font-semibold text-sm">Feature-by-Feature Doctor Preferences</h4>
        </div>

        <div className="divide-y divide-border/60 space-y-4">
          {/* Profile Rewrite */}
          <div className="pt-1 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-blue-600" />
                <div>
                  <Label className="text-sm font-medium">SEO Profile Rewrite with Top Keywords</Label>
                  <p className="text-xs text-muted-foreground">
                    Keep your Google profile title, description & services optimized weekly.
                  </p>
                </div>
              </div>
              <Switch
                checked={form.autoSeoOptimize}
                onCheckedChange={(v) => setForm({ ...form, autoSeoOptimize: v })}
              />
            </div>

            <div className="pl-6">
              <Input
                value={form.seoFocusKeywords}
                onChange={(e) => setForm({ ...form, seoFocusKeywords: e.target.value })}
                placeholder="Focus keywords (e.g. skin specialist Lucknow, laser treatment, acne clinic)"
                className="h-8 text-xs bg-background"
              />
            </div>
          </div>

          {/* More Reviews */}
          <div className="pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="size-4 text-emerald-600" />
                <div>
                  <Label className="text-sm font-medium">Get More Reviews (Auto WhatsApp Invites)</Label>
                  <p className="text-xs text-muted-foreground">
                    Automatically send Google review links after completed appointments.
                  </p>
                </div>
              </div>
              <Switch
                checked={form.autoReviewRequests}
                onCheckedChange={(v) => setForm({ ...form, autoReviewRequests: v })}
              />
            </div>

            <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Delay After Consultation</Label>
                <select
                  value={form.reviewRequestDelayHours}
                  onChange={(e) =>
                    setForm({ ...form, reviewRequestDelayHours: Number(e.target.value) || 2 })
                  }
                  className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value={1}>1 hour after OPD completion</option>
                  <option value={2}>2 hours after OPD completion (Recommended)</option>
                  <option value={4}>4 hours after OPD completion</option>
                  <option value={24}>Next day (24 hours)</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20">
                <span className="text-xs font-medium">3-Day Gentle Reminder</span>
                <Switch
                  checked={form.autoReviewFollowup}
                  onCheckedChange={(v) => setForm({ ...form, autoReviewFollowup: v })}
                />
              </div>
            </div>
          </div>

          {/* Daily Posts */}
          <div className="pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="size-4 text-purple-600" />
                <div>
                  <Label className="text-sm font-medium">Daily SEO-Optimized Posts</Label>
                  <p className="text-xs text-muted-foreground">
                    AI creates & publishes health tips and clinic updates to keep Google Maps active.
                  </p>
                </div>
              </div>
              <Switch
                checked={form.autoDailyPosts}
                onCheckedChange={(v) => setForm({ ...form, autoDailyPosts: v })}
              />
            </div>

            <div className="pl-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Post Frequency</Label>
                <select
                  value={form.dailyPostFrequency}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dailyPostFrequency: e.target.value as GbpAgentSettings["dailyPostFrequency"],
                    })
                  }
                  className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="daily">Daily (7 posts/week)</option>
                  <option value="3x_week">3 times a week</option>
                  <option value="weekly">Weekly digest</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Action Button (CTA)</Label>
                <select
                  value={form.dailyPostCta}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dailyPostCta: e.target.value as GbpAgentSettings["dailyPostCta"],
                    })
                  }
                  className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="BOOK">Book Online</option>
                  <option value="CALL">Call Clinic</option>
                  <option value="LEARN_MORE">Learn More</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Preferred Topics</Label>
                <Input
                  value={form.dailyPostTopics}
                  onChange={(e) => setForm({ ...form, dailyPostTopics: e.target.value })}
                  placeholder="e.g. Preventive care, seasonal wellness"
                  className="h-8 text-xs bg-background"
                />
              </div>
            </div>
          </div>

          {/* Photo Scheduler */}
          <div className="pt-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="size-4 text-rose-600" />
                <div>
                  <Label className="text-sm font-medium">AI Photo Scheduler Cadence</Label>
                  <p className="text-xs text-muted-foreground">
                    Automatically publish queued clinic photos with geo-friendly SEO tags.
                  </p>
                </div>
              </div>
              <Switch
                checked={form.autoPhotoSchedule}
                onCheckedChange={(v) => setForm({ ...form, autoPhotoSchedule: v })}
              />
            </div>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2 border-t">
          <Button
            size="sm"
            onClick={handleSaveSettings}
            disabled={saving}
            className="h-9 text-xs font-semibold gap-1.5 bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            <span>{saving ? "Saving…" : "Save Doctor Settings"}</span>
          </Button>
        </div>
      </Card>

      {/* 4. Run Agent Immediately & Account Connection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm flex items-center gap-1.5">
              <Play className="size-3.5 text-primary" /> Execute AI Agent Cycle Now
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Sync Google reviews, publish pending AI replies & check scheduled posts right now.
            </p>
          </div>
          <Button
            onClick={handleRunAgentNow}
            disabled={runningAgent}
            size="sm"
            variant="outline"
            className="gap-1.5 shrink-0 cursor-pointer"
          >
            {runningAgent ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            Run Now
          </Button>
        </Card>

        <Card className="p-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-semibold text-sm flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-emerald-600" /> Google Connection
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              {isConnected
                ? `Connected: ${readiness?.connectedAccount?.email || readiness?.primaryLocation?.name || "Google Business"}`
                : "Not currently linked to a Google Account."}
            </p>
          </div>
          {isConnected && (
            <Button
              variant="destructive"
              size="sm"
              onClick={onDisconnectGoogle}
              className="gap-1.5 shrink-0 text-xs cursor-pointer"
            >
              <Unlink className="size-3.5" /> Disconnect
            </Button>
          )}
        </Card>
      </div>

      {/* 5. Google Medical Compliance */}
      <Card className="p-4 bg-muted/20 border-border/60 space-y-2">
        <div className="flex items-center gap-2">
          <Info className="size-4 text-primary" />
          <h4 className="font-semibold text-xs">Medical &amp; Google Policy Guardrails Active</h4>
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          AI enforces HIPAA confidentiality in public replies, prohibits review gating or incentives,
          keeps profile descriptions within Google&apos;s 750-character limit, and avoids misleading
          medical claims in daily posts.
        </p>
      </Card>
    </div>
  );
}
