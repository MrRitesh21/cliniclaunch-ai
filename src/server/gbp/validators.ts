/** Local content checks that run BEFORE anything is sent to Google or shown to a patient. */

export interface Check {
  ok: boolean;
  errors: string[];
  warnings: string[];
}
const result = (errors: string[], warnings: string[] = []): Check => ({ ok: errors.length === 0, errors, warnings });

export const DESCRIPTION_MAX = 750;
export const POST_SUMMARY_MAX = 1500;
export const REPLY_MAX = 4000;

const URL_RE = /(https?:\/\/|www\.)\S+/i;
const PHONE_RE = /(\+?\d[\d\s().-]{8,}\d)/;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const HTML_RE = /<\/?[a-z][^>]*>/i;
const GUARANTEE_RE = /\b(guarantee[d]?|#1|number one|best in (town|city|india)|100% (cure|success)|miracle|cure[sd]?)\b/i;

export function validateDescription(text: string): Check {
  const t = text.trim();
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!t) errors.push("Description is empty");
  if (t.length > DESCRIPTION_MAX) errors.push(`Description is ${t.length} characters; Google allows ${DESCRIPTION_MAX}`);
  if (URL_RE.test(t)) errors.push("Descriptions must not contain links");
  if (HTML_RE.test(t)) errors.push("Descriptions must not contain HTML");
  if (GUARANTEE_RE.test(t)) errors.push("Remove guarantees, superlatives and cure claims; they violate Google and medical-advertising rules");
  if (t.length > 0 && t.length < 250) warnings.push("Descriptions under 250 characters rarely rank well");
  if (t.length > 0 && t === t.toUpperCase()) warnings.push("Avoid all-caps text");
  return result(errors, warnings);
}

export const CTA_TYPES = ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"] as const;

export interface PostDraft {
  topicType: "STANDARD" | "EVENT" | "OFFER";
  summary: string;
  callToAction?: { actionType: string; url?: string };
  event?: { title?: string; startDate?: string; endDate?: string };
}

export function validateLocalPost(p: PostDraft): Check {
  const errors: string[] = [];
  const s = p.summary.trim();
  if (!s) errors.push("Post text is empty");
  if (s.length > POST_SUMMARY_MAX) errors.push(`Post is ${s.length} characters; Google allows ${POST_SUMMARY_MAX}`);
  if (PHONE_RE.test(s)) errors.push("Posts must not contain phone numbers; use the CALL button instead");
  if (GUARANTEE_RE.test(s)) errors.push("Remove guarantees and cure claims");
  const cta = p.callToAction;
  if (cta) {
    if (!(CTA_TYPES as readonly string[]).includes(cta.actionType)) errors.push(`Unsupported button type ${cta.actionType}`);
    else if (cta.actionType === "CALL") {
      if (cta.url) errors.push("CALL buttons must not include a URL");
    } else if (!cta.url || !/^https:\/\//i.test(cta.url)) errors.push("Button URL must be an https link");
  }
  if (p.topicType === "EVENT") {
    if (!p.event?.title) errors.push("Event posts need a title");
    if (!p.event?.startDate || !p.event?.endDate) errors.push("Event posts need start and end dates");
  }
  return result(errors);
}

/**
 * Heuristic privacy guard for PUBLIC review replies. It blocks wording that confirms
 * someone is a patient or discloses care details, and contact details. It is a
 * safety net, not a compliance guarantee: replies to negative or clinical
 * reviews should be human-approved before publishing.
 */
const CONFIRMATION_PATTERNS: Array<[RegExp, string]> = [
  [/\byour (appointment|visit|treatment|procedure|diagnosis|prescription|medication|surgery|test results?|reports?|consultation|therapy|condition|records?)\b/i, "refers to the reviewer's care"],
  [/\bwe (treated|diagnosed|operated|prescribed|examined|saw you|checked you)\b/i, "confirms treatment"],
  [/\b(as your (doctor|dentist|physician|therapist))\b/i, "confirms a patient relationship"],
  [/\bwhen you (came|visited|were) (in|to|at) (our|the) (clinic|hospital|office)\b/i, "confirms a visit"],
  [/\b(diabetes|cancer|hiv|pregnan\w*|depress\w*|anxiety|std|infection|fracture)\b/i, "names a medical condition"],
];

export function checkReplySafety(reply: string): Check {
  const errors: string[] = [];
  const r = reply.trim();
  if (!r) errors.push("Reply is empty");
  if (r.length > REPLY_MAX) errors.push(`Reply is ${r.length} characters; Google allows about ${REPLY_MAX}`);
  if (EMAIL_RE.test(r)) errors.push("Do not include email addresses in public replies");
  if (PHONE_RE.test(r)) errors.push("Do not include phone numbers in public replies");
  for (const [re, why] of CONFIRMATION_PATTERNS) if (re.test(r)) errors.push(`Reply ${why}; keep public replies generic`);
  return result(errors);
}
