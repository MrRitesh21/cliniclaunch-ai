export interface GbpAgentSettings {
  aiAgentEnabled: boolean;
  autoSeoOptimize: boolean;
  seoFocusKeywords: string;
  seoTone: "warm_professional" | "empathetic_family" | "clinical_expert" | "hinglish_friendly";
  autoReviewRequests: boolean;
  reviewRequestDelayHours: number;
  autoReviewFollowup: boolean;
  autoReplyMode: "all" | "positive_only" | "draft_only";
  replyCustomInstructions: string;
  autoDailyPosts: boolean;
  dailyPostFrequency: "daily" | "3x_week" | "weekly";
  dailyPostTime: string;
  dailyPostCta: "BOOK" | "CALL" | "LEARN_MORE";
  dailyPostTopics: string;
  autoPhotoSchedule: boolean;
  photoCadence: "2x_week" | "weekly";
  weeklyAnalyticsDigest: boolean;
  lastAgentRunAt?: string | null;
}

export const DEFAULT_GBP_AGENT_SETTINGS: GbpAgentSettings = {
  aiAgentEnabled: true,
  autoSeoOptimize: true,
  seoFocusKeywords: "",
  seoTone: "warm_professional",
  autoReviewRequests: true,
  reviewRequestDelayHours: 2,
  autoReviewFollowup: true,
  autoReplyMode: "all",
  replyCustomInstructions: "",
  autoDailyPosts: true,
  dailyPostFrequency: "daily",
  dailyPostTime: "09:30",
  dailyPostCta: "BOOK",
  dailyPostTopics: "",
  autoPhotoSchedule: true,
  photoCadence: "2x_week",
  weeklyAnalyticsDigest: true,
  lastAgentRunAt: null,
};

export interface GbpLocationItem {
  id: string;
  googleAccountId?: string | null;
  googleLocationId?: string | null;
  name: string;
  placeId?: string | null;
  address?: string | null;
  phone?: string | null;
  websiteUri?: string | null;
  mapsUri?: string | null;
  syncStatus: string;
  isPrimary?: boolean;
  lastSyncedAt?: string | null;
}

export interface GbpActivityItem {
  id: string;
  feature: "seo_rewrite" | "more_reviews" | "review_replies" | "daily_posts" | "photo_scheduler" | "analytics" | "connection";
  title: string;
  detail: string;
  at: string;
}

export interface GbpReadinessStatus {
  isConfigured: boolean;
  oauthClientConfigured: boolean;
  placesApiConfigured: boolean;
  connectedAccount: {
    id: string;
    email?: string | null;
    accountName?: string | null;
    status: string;
    apiApprovalStatus: string;
    tokenExpired: boolean;
    lastErrorCode?: string | null;
  } | null;
  primaryLocation: {
    id: string;
    name: string;
    placeId?: string | null;
    address?: string | null;
    mapsUri?: string | null;
    syncStatus: string;
  } | null;
  locations: GbpLocationItem[];
  agentSettings: GbpAgentSettings;
  activityLog: GbpActivityItem[];
  counts: {
    postsCount: number;
    scheduledPostsCount: number;
    photosCount: number;
    reviewRequestsCount: number;
    hasSeoOptimization: boolean;
  };
  scopes: string[];
  lastSyncAt?: string | null;
  readinessLevel: "ready_active" | "pending_approval" | "places_fallback" | "unconfigured";
  guidance: string[];
}
