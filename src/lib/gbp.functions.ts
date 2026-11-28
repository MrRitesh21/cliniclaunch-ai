/**
 * @module gbp.functions
 * @description TanStack Start server functions for Google Business Profile AI Agent & Automation.
 *
 * All functions validate input with Zod and enforce user authentication & clinic ownership.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function getAuthUserId(context: unknown): string {
  const ctx = context as { userId?: string } | undefined;
  if (!ctx?.userId) throw new Error("Unauthorized");
  return ctx.userId;
}

// ============================================================================
// 1. Integration Readiness, OAuth, Multi-Location Switching & Doctor Settings
// ============================================================================

export const getGbpReadinessStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { getGbpReadiness } = await import("@/lib/gbp.server");
    return await getGbpReadiness(data.clinic_id, userId);
  });

export const getGbpOAuthUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        organization_id: z.string().uuid().optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { generateGoogleOAuthUrl } = await import("@/lib/gbp.server");
    const url = await generateGoogleOAuthUrl(data.clinic_id, userId, data.organization_id);
    return { url };
  });

export const selectGbpLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        location_id: z.string().min(1).max(300),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { selectGbpPrimaryLocation } = await import("@/lib/gbp.server");
    return await selectGbpPrimaryLocation(data.clinic_id, userId, data.location_id);
  });

export const getGbpAgentSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { assertClinicAccess, getGbpAgentSettings } = await import("@/lib/gbp.server");
    await assertClinicAccess(data.clinic_id, userId);
    return await getGbpAgentSettings(data.clinic_id);
  });

export const saveGbpAgentSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        aiAgentEnabled: z.boolean().optional(),
        autoSeoOptimize: z.boolean().optional(),
        seoFocusKeywords: z.string().max(400).optional(),
        seoTone: z
          .enum(["warm_professional", "empathetic_family", "clinical_expert", "hinglish_friendly"])
          .optional(),
        autoReviewRequests: z.boolean().optional(),
        reviewRequestDelayHours: z.number().int().min(0).max(72).optional(),
        autoReviewFollowup: z.boolean().optional(),
        autoReplyMode: z.enum(["all", "positive_only", "draft_only"]).optional(),
        replyCustomInstructions: z.string().max(500).optional(),
        autoDailyPosts: z.boolean().optional(),
        dailyPostFrequency: z.enum(["daily", "3x_week", "weekly"]).optional(),
        dailyPostTime: z.string().max(10).optional(),
        dailyPostCta: z.enum(["BOOK", "CALL", "LEARN_MORE"]).optional(),
        dailyPostTopics: z.string().max(400).optional(),
        autoPhotoSchedule: z.boolean().optional(),
        photoCadence: z.enum(["2x_week", "weekly"]).optional(),
        weeklyAnalyticsDigest: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { clinic_id, ...updates } = data;
    const { saveGbpAgentSettings } = await import("@/lib/gbp.server");
    return await saveGbpAgentSettings(clinic_id, userId, updates);
  });

export const runGbpAiAgentNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        force_daily_post: z.boolean().optional(),
        force_seo: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { runGbpAiAgentForClinic } = await import("@/lib/gbp.server");
    return await runGbpAiAgentForClinic(data.clinic_id, userId, {
      forceDailyPost: data.force_daily_post,
      forceSeo: data.force_seo,
    });
  });

export const getGbpCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { getGoogleOAuthConfigForClient } = await import("@/lib/gbp.server");
    return await getGoogleOAuthConfigForClient(data.clinic_id, userId);
  });

export const saveGbpCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        google_client_id: z.string().trim(),
        google_client_secret: z.string().trim().optional(),
        google_maps_api_key: z.string().trim().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { saveGoogleOAuthConfig } = await import("@/lib/gbp.server");
    return await saveGoogleOAuthConfig(data.clinic_id, userId, {
      clientId: data.google_client_id,
      clientSecret: data.google_client_secret,
      mapsApiKey: data.google_maps_api_key,
    });
  });

export const disconnectGbpAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { disconnectGoogleProfile } = await import("@/lib/gbp.server");
    return await disconnectGoogleProfile(data.clinic_id, userId);
  });

// ============================================================================
// 2. AI SEO Profile Optimizer
// ============================================================================

export const getLatestGbpSeoOptimization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { getLatestSeoOptimizationForClinic } = await import("@/lib/gbp.server");
    return await getLatestSeoOptimizationForClinic(data.clinic_id, userId);
  });

export const generateGbpSeoOptimization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        focus_keywords: z.string().max(300).optional().nullable(),
        tone: z.string().max(80).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { generateSeoProfileOptimization } = await import("@/lib/gbp.server");
    return await generateSeoProfileOptimization({
      clinicId: data.clinic_id,
      userId,
      focusKeywords: data.focus_keywords,
      tone: data.tone,
    });
  });

export const applyGbpSeoOptimization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        optimized_title: z.string().max(200).optional(),
        meta_description: z.string().min(10).max(800),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { applySeoOptimizationToGbp } = await import("@/lib/gbp.server");
    return await applySeoOptimizationToGbp({
      clinicId: data.clinic_id,
      userId,
      optimizedTitle: data.optimized_title,
      metaDescription: data.meta_description,
    });
  });

// ============================================================================
// 3. Review Growth Manager
// ============================================================================

export const getReviewGrowthLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { assertClinicAccess, buildClinicReviewLinks } = await import("@/lib/gbp.server");
    const clinic = await assertClinicAccess(data.clinic_id, userId);
    return buildClinicReviewLinks({
      placeId: clinic.google_place_id,
      slug: clinic.slug,
      clinicName: clinic.clinic_name,
    });
  });

export const sendPatientReviewRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        patient_name: z.string().trim().min(1).max(100),
        phone: z.string().trim().min(10).max(20),
        patient_id: z.string().uuid().optional().nullable(),
        appointment_id: z.string().uuid().optional().nullable(),
        custom_message: z.string().max(500).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { createAndSendReviewRequest } = await import("@/lib/gbp.server");
    return await createAndSendReviewRequest({
      clinicId: data.clinic_id,
      userId,
      patientName: data.patient_name,
      phone: data.phone,
      patientId: data.patient_id,
      appointmentId: data.appointment_id,
      customMessage: data.custom_message,
    });
  });

export const listReviewRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { listReviewRequestsForClinic } = await import("@/lib/gbp.server");
    return await listReviewRequestsForClinic(data.clinic_id, userId);
  });

export const trackReviewClick = createServerFn({ method: "POST" })
  .validator((i: unknown) => z.object({ request_id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { enforcePolicy, callerIp } = await import("./scale.server");
    await enforcePolicy("consult_ip", `${await callerIp()}:${data.request_id}`);

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const dbAny = supabaseAdmin as any;
      const { data: row } = await dbAny
        .from("review_requests")
        .select("id, click_count")
        .eq("id", data.request_id)
        .maybeSingle();

      if (row) {
        await dbAny
          .from("review_requests")
          .update({
            click_count: (row.click_count || 0) + 1,
            last_clicked_at: new Date().toISOString(),
            status: "clicked",
          })
          .eq("id", data.request_id);
      }
    } catch {
      // ignore if review_requests table not migrated
    }
    return { ok: true };
  });

// ============================================================================
// 4. AI Review Management & Responses
// ============================================================================

export const generateAiReviewReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        reviewer_name: z.string().trim().max(100),
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(2000).optional().nullable(),
        doctor_name: z.string().max(100).optional().nullable(),
        clinic_name: z.string().max(150).optional().nullable(),
        tone: z.string().max(80).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { assertClinicAccess, generateSmartReviewReply } = await import("@/lib/gbp.server");
    await assertClinicAccess(data.clinic_id, userId);

    return await generateSmartReviewReply({
      clinicId: data.clinic_id,
      reviewerName: data.reviewer_name,
      rating: data.rating,
      comment: data.comment,
      doctorName: data.doctor_name,
      clinicName: data.clinic_name,
      tone: data.tone,
    });
  });

export const publishReviewReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        review_id: z.string().uuid(),
        reply_text: z.string().trim().min(2).max(2000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { publishReviewReplyToGoogle } = await import("@/lib/gbp.server");
    return await publishReviewReplyToGoogle({
      clinicId: data.clinic_id,
      userId,
      reviewId: data.review_id,
      replyText: data.reply_text,
    });
  });

// ============================================================================
// 5. Daily AI SEO Posts
// ============================================================================

export const generateGbpDailyPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        post_type: z.enum(["STANDARD", "OFFER", "EVENT"]),
        custom_topic: z.string().max(300).optional().nullable(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { generateDailyGmbPostAi } = await import("@/lib/gbp.server");
    return await generateDailyGmbPostAi({
      clinicId: data.clinic_id,
      userId,
      postType: data.post_type,
      customTopic: data.custom_topic,
    });
  });

export const saveGbpPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        post_type: z.enum(["STANDARD", "OFFER", "EVENT"]),
        title: z.string().max(200).optional().nullable(),
        summary: z.string().min(5).max(1500),
        call_to_action: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
        event_data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
        offer_data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
        media_urls: z.array(z.string().url()).optional(),
        hashtags: z.array(z.string()).optional(),
        scheduled_at: z.string().datetime().optional().nullable(),
        status: z.enum(["draft", "scheduled", "published"]),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { createGbpPostRecord } = await import("@/lib/gbp.server");
    return await createGbpPostRecord({
      clinicId: data.clinic_id,
      userId,
      postType: data.post_type,
      title: data.title,
      summary: data.summary,
      callToAction: data.call_to_action,
      eventData: data.event_data,
      offerData: data.offer_data,
      mediaUrls: data.media_urls,
      hashtags: data.hashtags,
      scheduledAt: data.scheduled_at,
      status: data.status,
    });
  });

export const listGbpPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { listGbpPostsForClinic } = await import("@/lib/gbp.server");
    return await listGbpPostsForClinic(data.clinic_id, userId);
  });

// ============================================================================
// 6. AI Photo Scheduler
// ============================================================================

export const getGbpPhotoScheduler = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { getPhotoSchedulerIdeas } = await import("@/lib/gbp.server");
    return await getPhotoSchedulerIdeas(data.clinic_id, userId);
  });

export const listGbpPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { listGbpPhotosForClinic } = await import("@/lib/gbp.server");
    return await listGbpPhotosForClinic(data.clinic_id, userId);
  });

export const scheduleGbpPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        photo_url: z.string().url(),
        category: z.enum(["EXTERIOR", "INTERIOR", "AT_WORK", "TEAMS", "ADDITIONAL"]),
        caption: z.string().max(300).optional().nullable(),
        scheduled_at: z.string().optional().nullable(),
        publish_now: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { scheduleGbpPhotoRecord } = await import("@/lib/gbp.server");
    return await scheduleGbpPhotoRecord({
      clinicId: data.clinic_id,
      userId,
      photoUrl: data.photo_url,
      category: data.category,
      caption: data.caption,
      scheduledAt: data.scheduled_at,
      publishNow: data.publish_now,
    });
  });

export const deleteGbpPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z.object({ clinic_id: z.string().uuid(), photo_id: z.string().min(1) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { deleteGbpPhotoRecord } = await import("@/lib/gbp.server");
    return await deleteGbpPhotoRecord(data.clinic_id, userId, data.photo_id);
  });

// ============================================================================
// 7. Performance Analytics
// ============================================================================

export const getGbpAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        period: z.enum(["7d", "30d", "90d"]).optional().default("30d"),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { getGbpPerformanceReport } = await import("@/lib/gbp.server");
    return await getGbpPerformanceReport(data.clinic_id, userId, data.period);
  });

// ============================================================================
// 8. Background Jobs
// ============================================================================

export const triggerGbpBackgroundJobs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ clinic_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const userId = getAuthUserId(context);
    const { assertClinicAccess, executeGbpScheduledJobs } = await import("@/lib/gbp.server");
    await assertClinicAccess(data.clinic_id, userId);
    return await executeGbpScheduledJobs();
  });
