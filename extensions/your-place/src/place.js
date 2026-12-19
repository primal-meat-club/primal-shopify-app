const HOUR = 60 * 60 * 1000;
// The last day counts in Pacific time. It is over 32 hours after it starts in UTC.
const LAST_DAY_ENDS_AFTER = 32 * HOUR;

/**
 * What the account shows about a member's seat.
 *
 * The fields come from aura-shopify (backend/app/services/members/shopify_place.py), which
 * writes them on the Shopify customer. Returns null unless the fields clearly say that this
 * member has a seat. "none" and a missing status also cover people who wait in line, were
 * suspended or could not be matched, so any text for them would be wrong for some.
 */
export function placeView({ number, tier, status, endsOn }, now = new Date()) {
  if (!/^\d+$/.test(number ?? "")) return null;

  const founder = tier === "founder";
  const title = [founder ? "founder" : "member", { number }];
  if (status === "held") {
    return { title, text: [founder ? "heldFounder" : "held"], ending: false };
  }
  const end = /^\d{4}-\d{2}-\d{2}$/.test(endsOn ?? "")
    ? new Date(`${endsOn}T00:00:00Z`)
    : null;
  if (status === "ending" && end && now.getTime() < end.getTime() + LAST_DAY_ENDS_AFTER) {
    return { title, text: ["ending", { date: end }], ending: true };
  }
  return null;
}
