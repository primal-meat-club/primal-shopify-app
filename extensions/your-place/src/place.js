/**
 * What the account shows about a member's place.
 *
 * The fields come from aura-shopify (backend/app/services/members/shopify_place.py), which
 * writes them on the Shopify customer. Returns null when the fields make no sense, so the
 * block stays away instead of telling a member something wrong.
 */
export function placeView({ number, tier, status, endsOn }) {
  if (!status || status === "none") {
    return { title: null, text: ["none"], offerBox: true };
  }
  if (!/^\d+$/.test(number ?? "")) return null;

  const founder = tier === "founder";
  const title = [founder ? "founder" : "member", { number }];
  if (status === "held") {
    return { title, text: [founder ? "heldFounder" : "held"], offerBox: false };
  }
  const end = /^\d{4}-\d{2}-\d{2}$/.test(endsOn ?? "")
    ? new Date(`${endsOn}T00:00:00Z`)
    : null;
  if (status === "ending" && end && !Number.isNaN(end.getTime())) {
    return { title, text: ["ending", { date: end }], offerBox: true };
  }
  return null;
}
