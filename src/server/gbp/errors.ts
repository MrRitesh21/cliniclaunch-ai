/**
 * Every failure in the GBP module surfaces as a GbpError with a stable code.
 * The UI maps `code` to a message and a next action; it never shows raw Google
 * errors, and `detail` never contains tokens or secrets.
 */
export type GbpErrorCode =
  | "REAUTH_REQUIRED" // refresh token revoked/expired: user must reconnect
  | "API_NOT_APPROVED" // Google project has quota 0 until GBP API access is approved
  | "API_NOT_ENABLED" // an API is not enabled in the Google Cloud project
  | "MISSING_SCOPE" // consent did not include business.manage
  | "NO_REFRESH_TOKEN" // Google returned no refresh token on first connect
  | "INVALID_STATE" // OAuth state failed signature/expiry/nonce/session checks
  | "RATE_LIMITED" // transient quota exhaustion, safe to retry later
  | "NOT_FOUND"
  | "PERMISSION_DENIED" // the connected Google user cannot access this resource
  | "VALIDATION" // bad input, local or rejected by Google
  | "UPSTREAM_ERROR" // Google 5xx / network failure
  | "TOKEN_REFRESH_FAILED"
  | "DECRYPT_FAILED" // stored token cannot be decrypted (key/config problem)
  | "CONFIG"; // missing or malformed environment configuration

export const USER_MESSAGES: Record<GbpErrorCode, string> = {
  REAUTH_REQUIRED: "Your Google connection expired. Please reconnect your Google Business Profile.",
  API_NOT_APPROVED:
    "Google has not yet approved API access for this app. Profile tools run in Readiness Mode until approval.",
  API_NOT_ENABLED: "A required Google API is not enabled for this app. Contact support.",
  MISSING_SCOPE: "Google Business Profile permission was not granted. Please reconnect and allow access.",
  NO_REFRESH_TOKEN: "Google did not return a long-lived connection. Please reconnect and approve all permissions.",
  INVALID_STATE: "The connection attempt expired or was invalid. Please try connecting again.",
  RATE_LIMITED: "Google is rate limiting requests. Please try again in a few minutes.",
  NOT_FOUND: "That item was not found on Google.",
  PERMISSION_DENIED: "The connected Google account does not have access to this location.",
  VALIDATION: "Google or our checks rejected the submitted content.",
  UPSTREAM_ERROR: "Google is temporarily unavailable. Please try again shortly.",
  TOKEN_REFRESH_FAILED: "We could not refresh your Google connection. Please try again.",
  DECRYPT_FAILED: "A server configuration problem prevents using your Google connection. Contact support.",
  CONFIG: "The Google integration is not configured correctly. Contact support.",
};

export interface GbpErrorOptions {
  status?: number;
  retryable?: boolean;
  detail?: Record<string, unknown>;
}

export class GbpError extends Error {
  code: GbpErrorCode;
  status?: number;
  retryable: boolean;
  detail?: Record<string, unknown>;

  constructor(code: GbpErrorCode, message?: string, opts: GbpErrorOptions = {}) {
    super(message ?? USER_MESSAGES[code]);
    this.name = "GbpError";
    this.code = code;
    this.status = opts.status;
    this.retryable = opts.retryable ?? false;
    this.detail = opts.detail;
  }

  get userMessage(): string {
    return USER_MESSAGES[this.code];
  }
}

export const isGbpError = (e: unknown): e is GbpError => e instanceof GbpError;
