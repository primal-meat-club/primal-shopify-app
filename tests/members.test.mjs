import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  ALL, APPSTLE_KEEPS_CHARGING, EVERYONE, STATUSES, actionResult, dateLabel, durationLabel, isFiltered, placeOf, plainError,
  possibleActions, selectMembers, statusOf, tierForNumber, toHistoryEntry, toMember,
} from "../app/members.ts";

const NOW = Date.parse("2027-01-31T12:00:00Z");
const daysAgo = (days) => new Date(NOW - days * 86_400_000).toISOString();
const person = (fields = {}) => toMember({
  id: "1", first_name: "Ann", last_name: "Sample", email: "ann@example.com", member_number: 113,
  tier: "premium", status: "active", place_state: "kept", created_at: daysAgo(100),
  last_active: daysAgo(1), last_purchase_at: daysAgo(1), ...fields,
});
const find = (members, view) =>
  selectMembers(members, { ...EVERYONE, ...view }, NOW).map((member) => member.id);

test("only what the pages show leaves the server", () => {
  const member = person({ phone: "555", created_by: "x", shopify_customer_id: "gid://shopify/Customer/42" });
  assert.equal(member.customerId, "42");
  assert.equal(person({ shopify_customer_id: "42" }).customerId, "42");
  assert.equal(person({ shopify_customer_id: null }).customerId, "");
  assert.ok(!("phone" in member) && !("created_by" in member));
  assert.equal(person({ first_name: null, last_name: null }).name, "ann@example.com");
});

test("search finds names, emails and numbers", () => {
  const all = [
    person({ id: "a", member_number: 13 }),
    person({ id: "b", first_name: "Bob", email: "bob@example.com", member_number: 113 }),
    person({ id: "c", first_name: "Cy", email: "cy@example.com", member_number: null }),
  ];
  assert.deepEqual(find(all, { search: "ann SAM" }), ["a"]);
  assert.deepEqual(find(all, { search: "bob@" }), ["b"]);
  assert.deepEqual(find(all, { search: "13" }), ["a", "b"]);
  for (const search of ["#13", "#013", "013", " #13 "]) assert.deepEqual(find(all, { search }), ["a"], search);
  assert.deepEqual(find(all, { search: "" }), ["a", "b", "c"], "no number comes last");
});

test("filters by status and tier, and knows when none is set", () => {
  const all = [person({ id: "a" }), person({ id: "b", status: "suspended" }), person({ id: "c", tier: "founder" })];
  assert.deepEqual(find(all, { status: "suspended" }), ["b"]);
  assert.deepEqual(find(all, { tier: "founder" }), ["c"]);
  assert.equal(isFiltered(EVERYONE), false);
  assert.equal(isFiltered({ ...EVERYONE, sort: "name" }), false);
  assert.equal(isFiltered({ ...EVERYONE, tier: "founder" }), true);
  assert.notEqual(ALL, "", "Polaris cannot select an option without a value again");
});

test("the review lists follow the rules of the old admin", () => {
  const is = (attention, fields) => find([person(fields)], { attention }).length === 1;
  const noOrder = { last_purchase_at: null };
  assert.ok(is("no_first_order", noOrder));
  assert.ok(!is("no_first_order", { ...noOrder, tier: "founder" }));
  assert.ok(!is("no_first_order", { ...noOrder, status: "suspended" }));
  assert.ok(!is("no_first_order", { ...noOrder, invitation_sent_at: daysAgo(6) }), "the invite counts, not the joining");
  assert.ok(!is("no_first_order", { ...noOrder, reactivated_at: daysAgo(2) }));
  assert.ok(is("no_recent_order", { last_purchase_at: daysAgo(31) }));
  assert.ok(!is("no_recent_order", { last_purchase_at: daysAgo(29) }));
  assert.ok(!is("no_recent_order", { last_purchase_at: daysAgo(60), reactivated_at: daysAgo(40) }));
  assert.ok(is("no_recent_order", { last_purchase_at: daysAgo(35), reactivated_at: daysAgo(40) }));
  assert.ok(is("not_seen", { last_active: null }));
  assert.ok(is("not_seen", { last_active: daysAgo(15) }));
  assert.ok(!is("not_seen", { last_active: daysAgo(13) }));
  assert.ok(is("just_back", { reactivated_at: daysAgo(6) }));
  assert.ok(!is("just_back", { reactivated_at: daysAgo(8) }));
});

test("dates do not depend on where the page is drawn", () => {
  assert.equal(dateLabel("2027-01-17T03:00:00"), "Jan 16, 2027", "no zone means UTC, shown in shop time");
  assert.equal(dateLabel("2027-01-17T03:00:00+00:00"), "Jan 16, 2027");
  assert.equal(dateLabel(""), "");
  assert.equal(durationLabel(0), "Less than an hour");
  assert.equal(durationLabel(86_400), "1 day");
  assert.equal(durationLabel(null), "");
});

test("the place says until when, with the shop's own day", () => {
  const place = (fields) => placeOf(person(fields));
  const ending = { place_state: "running_out", place_window_ends_on: "2027-01-17", place_window_reason: "paused" };
  assert.deepEqual(place(ending), { label: "Runs out Jan 17, 2027", tone: "warning", why: "Their Auto Ship is paused." });
  assert.equal(place({ ...ending, place_state: "over" }).label, "Ran out Jan 17, 2027");
  assert.equal(place({ place_state: "kept" }).label, "Has a place");
  assert.equal(place({ place_state: null }).label, "No place");
});

test("staff only get the actions that can work", () => {
  const can = (fields) => Object.entries(possibleActions(person(fields))).filter(([, yes]) => yes).map(([name]) => name);
  assert.deepEqual(can({}), ["suspend", "remove"]);
  assert.deepEqual(can({ last_active: null }), ["suspend", "remove", "resendInvite"]);
  for (const status of ["suspended", "kicked", "waitlisted_re_apply"]) assert.deepEqual(can({ status }), ["bringBack"], status);
  for (const status of ["removed_by_admin", "pending"]) assert.deepEqual(can({ status }), [], status);
});

test("the number decides the tier", () => {
  assert.deepEqual([1, 8, 9, 50, 51, 500].map(tierForNumber),
    ["founder", "founder", "ambassador", "ambassador", "premium", "premium"]);
  assert.deepEqual([0, 501, 1.5, NaN].map(tierForNumber), ["", "", "", ""]);
});

test("the history says who did it and why", () => {
  const event = (fields) => toHistoryEntry({ created_at: daysAgo(1), metadata: {}, ...fields });
  const staff = event({
    event_type: "admin_suspend", reason: "admin_suspended", actor_type: "admin",
    metadata: { shopify_staff_id: "77", operator_reason: "Asked for a break" },
  });
  assert.deepEqual([staff.what, staff.who, staff.why], ["Suspended", "Shopify staff user 77", "Asked for a break"]);
  const automatic = event({ event_type: "kick", reason: "subscription_ended", actor_type: "system" });
  assert.deepEqual([automatic.what, automatic.who, automatic.why], ["Membership ended", "Automatic", "Their Auto Ship ended"]);
  assert.match(event({ event_type: "reactivate", new_status: "waitlisted_re_apply" }).what, /no place was free/);
  assert.equal(event({ event_type: "reactivate", reason: "self_reactivated" }).why, "");
});

test("errors are plain words and never the backend's own text", () => {
  const detail = "Failed: asyncpg ann@example.com";
  for (const task of ["list", "history", "create", "update", "suspend", "remove", "bring-back", "resend-invite"]) {
    for (const status of [0, 400, 401, 403, 404, 409, 422, 500, 502, 503]) {
      const message = plainError(task, { status, detail });
      assert.ok(message.endsWith("."), `${task} ${status}`);
      assert.doesNotMatch(message, /asyncpg|ann@|undefined/);
    }
  }
  assert.match(plainError("create", { status: 409, detail: "No seats available." }), /All places are taken/);
  assert.match(plainError("create", { status: 409, detail: "Member number 7 is already assigned" }), /already taken/);
  assert.match(plainError("suspend", { status: 0, detail: "" }), /do not know if this worked/);
});

test("half done is not reported as done", () => {
  const tone = (task, result) => actionResult(task, result).tone;
  assert.equal(tone("suspend", { auth_action: "banned" }), "success");
  assert.equal(tone("suspend", { auth_action: "ban_failed" }), "warning");
  assert.equal(tone("remove", { auth_action: "ban_failed" }), "warning");
  assert.equal(tone("bring-back", { new_status: "active" }), "success");
  assert.equal(tone("bring-back", { new_status: "active", auth_action: "unban_failed" }), "warning");
  assert.equal(tone("bring-back", { new_status: "waitlisted_re_apply" }), "warning");
  assert.equal(tone("bring-back", { new_status: "suspended", skipped_reason: "not_reactivatable_status" }), "warning");
});

test("staff are told that Appstle keeps charging", () => {
  for (const task of ["suspend", "remove"]) {
    assert.ok(actionResult(task, { auth_action: "banned" }).text.includes(APPSTLE_KEEPS_CHARGING));
  }
  const page = readFileSync(new URL("../app/routes/app.members.$id.tsx", import.meta.url), "utf8");
  assert.equal(page.split("{APPSTLE_KEEPS_CHARGING}").length - 1, 2);
  assert.doesNotMatch(page, /Their Auto Ship is cancelled/);
});

test("an unknown status is shown, not hidden", () => {
  assert.equal(statusOf("brand_new").label, "Brand new");
  assert.ok(Object.values(STATUSES).every(({ label }) => label));
});

test("no long dashes in anything staff can read", () => {
  const routes = new URL("../app/routes/", import.meta.url);
  const pages = readdirSync(routes).filter((name) => /^app\..*tsx$/.test(name));
  assert.ok(pages.includes("app.members.$id.tsx"));
  for (const file of [...pages.map((name) => new URL(encodeURIComponent(name), routes)), new URL("../app/members.ts", import.meta.url)]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /[\u2013\u2014]|&[mn]dash;/, file.pathname);
  }
});

test("no public page shows settings or touches the database", () => {
  assert.equal(existsSync(new URL("../app/routes/debug.tsx", import.meta.url)), false);
});
