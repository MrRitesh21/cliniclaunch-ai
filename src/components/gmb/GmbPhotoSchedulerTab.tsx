import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Camera,
  Copy,
  Check,
  Calendar,
  CheckCircle2,
  Clock,
  Upload,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import {
  getGbpPhotoScheduler,
  listGbpPhotos,
  scheduleGbpPhoto,
  deleteGbpPhoto,
} from "@/lib/gbp.functions";
import type { GbpPhotoRecord } from "@/lib/gbp.server";

interface GmbPhotoSchedulerTabProps {
  clinicId: string;
  clinicName?: string | null;
  doctorName?: string | null;
  specialization?: string | null;
  city?: string | null;
}

export function GmbPhotoSchedulerTab({
  clinicId,
  clinicName,
  doctorName,
  specialization,
  city,
}: GmbPhotoSchedulerTabProps) {
  const [submitting, setSubmitting] = useState(false);
  const [copiedFilename, setCopiedFilename] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadCategory, setUploadCategory] = useState<
    "EXTERIOR" | "INTERIOR" | "AT_WORK" | "TEAMS" | "ADDITIONAL"
  >("INTERIOR");
  const [scheduledDate, setScheduledDate] = useState("");
  const [photos, setPhotos] = useState<GbpPhotoRecord[]>([]);

  type DaySchedule = {
    dayOfWeek: string;
    category: "EXTERIOR" | "INTERIOR" | "AT_WORK" | "TEAMS" | "ADDITIONAL";
    title: string;
    description: string;
    recommendedFilename: string;
    seoTags: string[];
    recommendedTime: string;
  };

  type SchedulerResult = {
    weeklyPlan: DaySchedule[];
    guidelines: string[];
  };

  const clinic = clinicName || "Clinic";
  const doc = doctorName || "Doctor";
  const spec = specialization || "Healthcare";
  const loc = city || "City";

  const [data, setData] = useState<SchedulerResult>({
    weeklyPlan: [
      {
        dayOfWeek: "Monday",
        category: "EXTERIOR",
        title: "Clinic Exterior & Street Signage",
        description:
          "Daylight photo of clinic building, entrance gate, and name board so arriving patients recognize your facility on Google Maps.",
        recommendedFilename: `${clinic.toLowerCase().replace(/\s+/g, "-")}-exterior.jpg`,
        seoTags: [clinic, loc, "Clinic Exterior"],
        recommendedTime: "10:00 AM",
      },
      {
        dayOfWeek: "Wednesday",
        category: "AT_WORK",
        title: "Doctor in Consultation",
        description: `Natural photo of Dr. ${doc} at the consultation desk to build human trust.`,
        recommendedFilename: `dr-${doc.toLowerCase().replace(/\s+/g, "-")}-consultation.jpg`,
        seoTags: [`Dr ${doc}`, spec],
        recommendedTime: "01:00 PM",
      },
      {
        dayOfWeek: "Friday",
        category: "ADDITIONAL",
        title: "Medical Equipment & Diagnostics",
        description: "Clean diagnostic room and sterile medical instruments.",
        recommendedFilename: `${spec.toLowerCase().replace(/\s+/g, "-")}-equipment.jpg`,
        seoTags: ["Diagnostics", clinic],
        recommendedTime: "03:30 PM",
      },
      {
        dayOfWeek: "Sunday",
        category: "INTERIOR",
        title: "Reception & Clean Waiting Lounge",
        description: "Wide angle view of welcoming front desk and comfortable waiting seating.",
        recommendedFilename: `${clinic.toLowerCase().replace(/\s+/g, "-")}-reception.jpg`,
        seoTags: ["Clinic Reception", clinic],
        recommendedTime: "11:00 AM",
      },
    ],
    guidelines: [
      "Always obtain verbal consent before photographing any patient.",
      "Prefer natural daylight and authentic unedited clinic photos.",
      "Upload 2 fresh photos per week so AI keeps your Maps listing ranked active.",
    ],
  });

  const getSchedulerFn = useServerFn(getGbpPhotoScheduler);
  const listPhotosFn = useServerFn(listGbpPhotos);
  const schedulePhotoFn = useServerFn(scheduleGbpPhoto);
  const deletePhotoFn = useServerFn(deleteGbpPhoto);

  const loadAll = useCallback(async () => {
    if (!clinicId) return;
    try {
      const [ideas, savedPhotos] = await Promise.all([
        getSchedulerFn({ data: { clinic_id: clinicId } }).catch(() => null),
        listPhotosFn({ data: { clinic_id: clinicId } }).catch(() => []),
      ]);
      if (ideas) setData(ideas as SchedulerResult);
      if (Array.isArray(savedPhotos)) setPhotos(savedPhotos as GbpPhotoRecord[]);
    } catch {
      // ignore
    }
  }, [clinicId, getSchedulerFn, listPhotosFn]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function copyText(text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopiedFilename(text);
    setTimeout(() => setCopiedFilename(null), 2000);
    toast.success(`${label} copied!`);
  }

  async function handleSchedulePhotoSubmit(publishNow: boolean) {
    if (!uploadedUrl.trim()) {
      toast.error("Please enter a valid photo image URL.");
      return;
    }
    setSubmitting(true);
    try {
      await schedulePhotoFn({
        data: {
          clinic_id: clinicId,
          photo_url: uploadedUrl.trim(),
          category: uploadCategory,
          caption: uploadCaption.trim() || null,
          scheduled_at: scheduledDate ? new Date(scheduledDate).toISOString() : null,
          publish_now: publishNow,
        },
      });
      toast.success(
        publishNow
          ? "Photo published and logged in Google Business Media queue!"
          : "Photo scheduled! GBP AI Agent will publish it automatically.",
      );
      setUploadedUrl("");
      setUploadCaption("");
      setScheduledDate("");
      void loadAll();
    } catch (e) {
      toast.error((e as Error).message || "Failed to schedule photo");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeletePhoto(photoId: string) {
    try {
      await deletePhotoFn({ data: { clinic_id: clinicId, photo_id: photoId } });
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      toast.success("Photo removed from queue");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <Card className="p-5 border-rose-500/20 bg-gradient-to-r from-rose-500/5 via-pink-500/5 to-transparent shadow-xs">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-rose-600/10 text-rose-600">
            <Camera className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Photo Scheduler — Schedule Photos with AI
            </h2>
            <p className="text-xs text-muted-foreground">
              Add your authentic clinic photos below; GBP AI Agent schedules and publishes them at
              optimal times with SEO tags.
            </p>
          </div>
        </div>
      </Card>

      {/* 2. Upload & Schedule Clinic Photo Card */}
      <Card className="p-5 border shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Upload className="size-4 text-rose-600" /> Add Photo to AI Queue
          </h3>
          <Badge variant="outline" className="text-[10px]">
            Auto-Publish Ready
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">Photo URL</label>
            <Input
              value={uploadedUrl}
              onChange={(e) => setUploadedUrl(e.target.value)}
              placeholder="https://.../clinic-reception.jpg"
              className="h-8 text-xs bg-background"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">Clinic Zone</label>
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value as any)}
              className="h-10 w-full rounded-xl border border-input bg-surface px-3.5 text-xs"
            >
              <option value="EXTERIOR">Exterior / Signboard</option>
              <option value="INTERIOR">Interior / Waiting Lounge</option>
              <option value="AT_WORK">Doctor in Consultation</option>
              <option value="TEAMS">Clinic Staff &amp; Team</option>
              <option value="ADDITIONAL">Equipment &amp; Facilities</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">SEO Caption</label>
            <Input
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
              placeholder={`e.g. Modern OPD at ${clinic}`}
              className="h-8 text-xs bg-background"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-foreground">Schedule Date (Optional)</label>
            <Input
              type="datetime-local"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="h-8 text-xs bg-background"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting || !uploadedUrl.trim()}
            onClick={() => handleSchedulePhotoSubmit(false)}
            className="h-8 text-xs cursor-pointer"
          >
            {submitting ? <Loader2 className="size-3.5 animate-spin mr-1" /> : <Clock className="size-3.5 mr-1" />}
            Schedule for AI Agent
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting || !uploadedUrl.trim()}
            onClick={() => handleSchedulePhotoSubmit(true)}
            className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
          >
            Publish Now
          </Button>
        </div>

        {/* Queued / Scheduled Photos List */}
        {photos.length > 0 && (
          <div className="pt-3 border-t space-y-2">
            <p className="text-xs font-semibold text-foreground">Scheduled &amp; Published Photos ({photos.length})</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {photos.map((p) => (
                <div key={p.id} className="p-2.5 rounded-lg border bg-muted/20 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[9px]">
                        {p.category}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[9px] ${
                          p.status === "published"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        }`}
                      >
                        {p.status}
                      </Badge>
                    </div>
                    <p className="text-xs font-medium truncate mt-1">{p.caption || p.photo_url}</p>
                    {p.scheduled_at && (
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {new Date(p.scheduled_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDeletePhoto(p.id)}
                    className="size-7 text-muted-foreground hover:text-destructive shrink-0"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* 3. Weekly AI Shot Calendar */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
          <Calendar className="size-3.5" /> Weekly AI Photography Cadence
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.weeklyPlan.map((day, idx) => (
            <Card key={idx} className="p-4 border shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge className="bg-rose-600 text-white text-[11px] font-bold px-2 py-0.5">
                    {day.dayOfWeek}
                  </Badge>
                  <span className="text-xs font-bold text-foreground">{day.title}</span>
                </div>
                <Badge variant="outline" className="text-[10px] capitalize bg-muted/40">
                  {day.category.toLowerCase().replace("_", " ")}
                </Badge>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">{day.description}</p>

              <div className="p-2.5 rounded-lg bg-muted/30 border space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                    SEO Filename:
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => copyText(day.recommendedFilename, "Filename")}
                    className="h-5 text-[10px] px-1.5 rounded gap-1"
                  >
                    {copiedFilename === day.recommendedFilename ? (
                      <Check className="size-2.5 text-emerald-600" />
                    ) : (
                      <Copy className="size-2.5" />
                    )}
                    <span>{copiedFilename === day.recommendedFilename ? "Copied" : "Copy"}</span>
                  </Button>
                </div>
                <code className="text-[11px] font-mono text-foreground block truncate">
                  {day.recommendedFilename}
                </code>
                <div className="pt-1 border-t border-muted/60 text-[10px] text-muted-foreground flex items-center gap-1">
                  <Clock className="size-3" /> Best time: {day.recommendedTime}
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* 4. Guidelines */}
      <Card className="p-4 border shadow-xs space-y-2.5">
        <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
          <ShieldCheck className="size-4 text-emerald-600" /> Photo Guidelines
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-muted-foreground">
          {data.guidelines.map((g, i) => (
            <div key={i} className="flex items-start gap-2 p-2 rounded-lg bg-muted/20 border">
              <CheckCircle2 className="size-3.5 text-emerald-600 mt-0.5 shrink-0" />
              <span>{g}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
