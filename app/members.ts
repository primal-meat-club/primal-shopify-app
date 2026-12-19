/**
 * What staff read and filter on the Members pages. No React and no network in here, so the tests
 * can load it as it is. All rules about members live in the backend.
 */
export interface Member {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  number: number | null;
  tier: string;
  status: string;
  place: string;
  placeReason: string;
  placeEndsOn: string;
  endedReason: string;
  joinedAt: string;
  invitedAt: string;
  lastActiveAt: string;
  lastPurchaseAt: string;
  firstPurchaseAfterSeconds: number | null;
  reactivatedAt: string;
  customerId: string;
}

export interface HistoryEntry {
  at: string;
  what: string;
  who: string;
  why: string;
}

export type Tone = "success" | "warning" | "critical" | "neutral" | "info";

type Row = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (typeof value === "number" ? value : null);

/** Keeps only what the pages show. Nothing else the backend knows reaches the browser. */
export function toMember(record: unknown): Member {
  const row = record as Row;
  const firstName = text(row.first_name);
  const lastName = text(row.last_name);
  return {
    id: text(row.id),
    firstName,
    lastName,
    name: `${firstName} ${lastName}`.trim() || text(row.full_name) || text(row.email) || "No name",
    email: text(row.email),
    number: num(row.member_number),
    tier: text(row.tier).toLowerCase(),
    status: text(row.status),
    place: text(row.place_state),
    placeReason: text(row.place_window_reason),
    placeEndsOn: text(row.place_window_ends_on),
    endedReason: text(row.kick_reason),
    joinedAt: text(row.created_at),
    invitedAt: text(row.invitation_sent_at),
    lastActiveAt: text(row.last_active),
    lastPurchaseAt: text(row.last_purchase_at),
    firstPurchaseAfterSeconds: num(row.first_purchase_lag_seconds),
    reactivatedAt: text(row.reactivated_at),
    customerId: String(row.shopify_customer_id ?? "").match(/(\d+)$/)?.[1] ?? "",
  };
}

// ---------------------------------------------------------------- words

export const STATUSES: Record<string, { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  pending: { label: "Waiting for approval", tone: "info" },
  waitlisted_re_apply: { label: "Waiting for a free place", tone: "info" },
  kicked: { label: "Membership ended", tone: "neutral" },
  suspended: { label: "Suspended", tone: "warning" },
  removed_by_admin: { label: "Removed", tone: "critical" },
};

export const TIERS: Record<string, string> = {
  founder: "Founder",
  ambassador: "Ambassador",
  premium: "Premium",
};

const tidy = (value: string) => {
  const words = value.replaceAll("_", " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "";
};

export const statusOf = (status: string) =>
  STATUSES[status] ?? { label: tidy(status) || "Unknown", tone: "neutral" as Tone };
export const tierLabel = (tier: string) => TIERS[tier] ?? tidy(tier);
export const numberLabel = (number: number | null) =>
  number === null ? "" : `#${String(number).padStart(3, "0")}`;

/** Numbers 1 to 8 are founders and 9 to 50 ambassadors. The backend decides, this is a preview. */
export function tierForNumber(number: number): string {
  if (!Number.isInteger(number) || number < 1 || number > 500) return "";
  return number <= 8 ? "founder" : number <= 50 ? "ambassador" : "premium";
}

const PLACE_REASONS: Record<string, string> = {
  paused: "Their Auto Ship is paused.",
  payment_failed: "A payment failed.",
  cancelled: "Their Auto Ship was cancelled.",
};

export function placeOf(member: Member): { label: string; tone: Tone; why: string } {
  const why = PLACE_REASONS[member.placeReason] ?? "";
  const last = dayLabel(member.placeEndsOn);
  switch (member.place) {
    case "permanent":
      return { label: "Theirs for good", tone: "success", why: "Founders never lose their place." };
    case "kept":
      return { label: "Has a place", tone: "success", why: "" };
    case "running_out":
      return { label: last ? `Runs out ${last}` : "Running out", tone: "warning", why };
    case "over":
      return { label: last ? `Ran out ${last}` : "Ran out", tone: "critical", why };
    default:
      return { label: "No place", tone: "neutral", why: "" };
  }
}

const REASONS: Record<string, string> = {
  never_purchased_7d: "No order in the first 7 days",
  inactive_30d: "No order for 30 days",
  reactivated_no_purchase_7d: "No order in the 7 days after coming back",
  subscription_ended: "Their Auto Ship ended",
  admin_suspended: "Suspended by staff",
  admin_removed: "Removed by staff",
  admin_erased: "Deleted by staff",
};
export const reasonLabel = (reason: string) => REASONS[reason] ?? tidy(reason);

const EVENTS: Record<string, string> = {
  kick: "Membership ended",
  admin_suspend: "Suspended",
  admin_remove: "Removed",
  soft_delete: "Deleted",
  erase: "Deleted",
  waitlist_refill: "Got a free place from the waiting list",
};

export function toHistoryEntry(event: unknown): HistoryEntry {
  const row = event as Row;
  const meta = (row.metadata ?? {}) as Row;
  const type = text(row.event_type);
  const what = type === "reactivate"
    ? row.new_status === "waitlisted_re_apply" ? "Put on the waiting list, no place was free" : "Brought back"
    : EVENTS[type] ?? tidy(type);
  const staffId = text(meta.shopify_staff_id);
  const who = staffId ? `Shopify staff user ${staffId}`
    : row.actor_type === "admin" ? "Staff in the old admin"
    : row.actor_type === "self" ? "The member"
    : "Automatic";
  // The reason staff typed says more than our own code for it.
  const code = text(row.reason);
  const why = text(meta.operator_reason)
    || (type === "reactivate" || code.startsWith("admin_") ? "" : reasonLabel(code));
  return { at: text(row.created_at), what, who, why };
}

// ---------------------------------------------------------------- dates

/** The backend sends UTC. Some of its times come without a zone, and a browser would guess one. */
function parse(value: string): number | null {
  if (!value) return null;
  const zoned = /(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`;
  const time = Date.parse(zoned);
  return Number.isNaN(time) ? null : time;
}

// One fixed zone, the shop's. Server and browser then write the same text.
const DAY = { year: "numeric", month: "short", day: "numeric" } as const;
const SHOP_ZONE = "America/Los_Angeles";

export function dateLabel(value: string): string {
  const time = parse(value);
  return time === null ? "" : new Intl.DateTimeFormat("en-US", { ...DAY, timeZone: SHOP_ZONE }).format(time);
}

export function timeLabel(value: string): string {
  const time = parse(value);
  return time === null ? "" : new Intl.DateTimeFormat("en-US", {
    ...DAY, hour: "numeric", minute: "2-digit", timeZone: SHOP_ZONE, timeZoneName: "short",
  }).format(time).replace(/[\u202f\u00a0]/g, " ");
}

/** A plain date like 2027-01-17 is already the shop's day. */
function dayLabel(value: string): string {
  const time = /^\d{4}-\d\d-\d\d$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  return Number.isNaN(time) ? "" : new Intl.DateTimeFormat("en-US", { ...DAY, timeZone: "UTC" }).format(time);
}

export function durationLabel(seconds: number | null): string {
  if (seconds === null || seconds < 0) return "";
  const days = Math.floor(seconds / 86_400);
  if (days >= 1) return days === 1 ? "1 day" : `${days} days`;
  const hours = Math.floor(seconds / 3_600);
  if (hours < 1) return "Less than an hour";
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

// ---------------------------------------------------------------- list

/** The four review lists of the old admin, by the same rules. Nothing acts on them by itself. */
export const ATTENTION: Record<string, string> = {
  no_first_order: "No first order after 7 days",
  no_recent_order: "No order for 30 days",
  not_seen: "Not signed in for 14 days",
  just_back: "Came back in the last 7 days",
};

const SORTS: Record<string, { label: string; compare: (a: Member, b: Member) => number }> = {
  number: { label: "Member number", compare: (a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || 0 },
  name: { label: "Name", compare: (a, b) => a.name.localeCompare(b.name, "en") },
  email: { label: "Email", compare: (a, b) => a.email.localeCompare(b.email, "en") },
  joined: { label: "Newest first", compare: (a, b) => (parse(b.joinedAt) ?? 0) - (parse(a.joinedAt) ?? 0) },
  order: { label: "Latest order first", compare: (a, b) => (parse(b.lastPurchaseAt) ?? 0) - (parse(a.lastPurchaseAt) ?? 0) },
};
export const SORT_LABELS = Object.fromEntries(
  Object.entries(SORTS).map(([key, sort]) => [key, sort.label]),
);

export interface ListView {
  search: string;
  status: string;
  tier: string;
  attention: string;
  sort: string;
}
/** "No filter" needs a word: Polaris cannot go back to an option whose value is empty. */
export const ALL = "all";
export const EVERYONE: ListView = { search: "", status: ALL, tier: ALL, attention: ALL, sort: "number" };
export const isFiltered = ({ search, status, tier, attention }: ListView) =>
  Boolean(search.trim()) || [status, tier, attention].some((choice) => choice !== ALL);

function needsAttention(member: Member, kind: string, now: number): boolean {
  const daysAgo = (days: number) => now - days * 86_400_000;
  const reactivated = parse(member.reactivatedAt);
  const purchased = parse(member.lastPurchaseAt);
  const activePremium = member.status === "active" && member.tier === "premium";
  switch (kind) {
    case "no_first_order": {
      const since = reactivated ?? parse(member.invitedAt) ?? parse(member.joinedAt);
      return activePremium && purchased === null && since !== null && since < daysAgo(7);
    }
    case "no_recent_order":
      if (!activePremium || purchased === null) return false;
      if (reactivated !== null && (reactivated > daysAgo(7) || purchased < reactivated)) return false;
      return purchased < daysAgo(30);
    case "not_seen":
      return (parse(member.lastActiveAt) ?? 0) < daysAgo(14);
    case "just_back":
      return reactivated !== null && reactivated > daysAgo(7);
    default:
      return true;
  }
}

export function selectMembers(members: Member[], view: ListView, now: number): Member[] {
  const wanted = view.search.trim().toLowerCase();
  // "#13" or "013" is exactly that number, "13" is every number with a 13 in it.
  const exact = wanted.match(/^(?:#0*|0+)(\d+)$/)?.[1];
  const hasNumber = (number: number | null) =>
    number !== null && (exact ? String(number) === exact : String(number).includes(wanted));
  return members
    .filter((member) =>
      (view.status === ALL || member.status === view.status)
      && (view.tier === ALL || member.tier === view.tier)
      && needsAttention(member, view.attention, now)
      && (!wanted
        || member.name.toLowerCase().includes(wanted)
        || member.email.toLowerCase().includes(wanted)
        || hasNumber(member.number)))
    .sort((SORTS[view.sort] ?? SORTS.number).compare);
}

// ---------------------------------------------------------------- actions

/** The same conditions as in the old admin, so staff only see what will work. */
export function possibleActions(member: Member) {
  return {
    suspend: member.status === "active",
    remove: member.status === "active",
    bringBack: ["suspended", "kicked", "waitlisted_re_apply"].includes(member.status),
    resendInvite: member.status === "active" && !member.lastActiveAt,
  };
}

export type Task = "list" | "history" | "create" | "update" | "suspend" | "remove" | "bring-back" | "resend-invite";

/** Says in plain words what went wrong. The backend's own text can be technical, so it stays out. */
export function plainError(task: Task, { status, detail }: { status: number; detail: string }): string {
  const reading = task === "list" || task === "history";
  if (status === 0) {
    return reading
      ? "The member system did not answer. Please try again in a minute."
      : "The member system did not answer, so we do not know if this worked. Reload the page and check before you try again.";
  }
  if (status === 401) return "Your Shopify sign-in has run out. Reload the page and try again.";
  if (status === 403 && detail === "unknown shop") return "This shop is not connected to the member system.";
  if (status === 403) return "You are not allowed to do this here. An owner can do it in the old admin.";
  if (status === 404 && task !== "create") return "This member no longer exists. Go back to the list and reload it.";
  if (task === "create") {
    if (status === 409 && /seats|limit/i.test(detail)) return "All places are taken. Free a place first.";
    if (status === 409) return "This member number is already taken. Pick another one or leave it empty.";
    if (status === 400 && /private chef/i.test(detail)) return "This email belongs to a private chef, who cannot be a member too.";
    if (status === 400 && /role/i.test(detail)) return "This email belongs to an admin, who cannot be a member too.";
    if (status === 400) return "Someone with this email already exists. Search for them in the list.";
  }
  if (task === "update" && status === 409) return "Someone else already uses this email.";
  if (status === 400 || status === 422) return "Please check the name and the email. Something is missing or not valid.";
  if (task === "suspend" && status === 409) return "Only active members can be suspended. Reload the page to see the current status.";
  if (task === "resend-invite") return "The email could not be sent. Please try again in a few minutes.";
  return reading
    ? "The member system has a problem right now. Please try again in a few minutes."
    : "This did not work. Reload the page, check the member and try again.";
}

/** Our backend cannot see or cancel contracts that run in Appstle, so staff must. */
export const APPSTLE_KEEPS_CHARGING =
  "A Build Your Box subscription keeps running and keeps charging them until you cancel it in Appstle.";

/** What to tell staff after an action, including what is still left to check. */
export function actionResult(
  task: "suspend" | "remove" | "bring-back" | "resend-invite",
  result: { new_status?: string; skipped_reason?: string | null; auth_action?: string | null },
): { tone: "success" | "warning"; text: string } {
  if (task === "resend-invite") return { tone: "success", text: "The invite is on its way." };
  if (task === "bring-back") {
    if (result.new_status === "waitlisted_re_apply") {
      return { tone: "warning", text: "No place is free, so they are waiting for one. Bring them back again once a place is free." };
    }
    if (result.auth_action === "unban_failed") {
      return { tone: "warning", text: "They have a place again, but they cannot sign in yet. Please tell the developer." };
    }
    if (result.skipped_reason === "already_active") return { tone: "success", text: "They are already active." };
    if (result.skipped_reason) return { tone: "warning", text: "Nothing was changed. This member cannot be brought back here." };
    return { tone: "success", text: "They are back and can sign in again. An Auto Ship from the old app stays cancelled, so they need to start a new one." };
  }
  const done = task === "suspend" ? "suspended" : "removed";
  if (result.auth_action === "ban_failed") {
    return { tone: "warning", text: `The member is ${done}, but they may still be able to sign in. Please tell the developer.` };
  }
  if (result.skipped_reason) return { tone: "success", text: `The member was already ${done}.` };
  return { tone: "success", text: `The member is ${done}. If they had an Auto Ship, check in Shopify that it is cancelled. ${APPSTLE_KEEPS_CHARGING}` };
}
