import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { placeView } from "../extensions/your-place/src/place.js";

const copy = JSON.parse(
  readFileSync(new URL("../extensions/your-place/locales/en.default.json", import.meta.url)),
);
const member = { number: "400", tier: "premium", status: "held" };

const ending = { ...member, status: "ending", endsOn: "2027-01-17" };
const at = (time) => new Date(time);

test("a member sees the number and the seat", () => {
  assert.deepEqual(placeView(member), {
    title: ["member", { number: "400" }], text: ["held"], ending: false,
  });
});

test("a founder sees the founder wording", () => {
  const view = placeView({ number: "3", tier: "founder", status: "held" });
  assert.deepEqual([view.title[0], view.text[0], view.ending], ["founder", "heldFounder", false]);
});

test("a seat that runs out shows its last day and the way to keep it", () => {
  const view = placeView(ending, at("2027-01-01T12:00:00Z"));
  assert.equal(view.text[0], "ending");
  assert.equal(view.text[1].date.toISOString(), "2027-01-17T00:00:00.000Z");
  assert.equal(view.ending, true);
});

test("the last day counts until midnight Pacific, then the text is gone", () => {
  assert.ok(placeView(ending, at("2027-01-18T07:59:00Z")));
  assert.equal(placeView(ending, at("2027-01-18T08:00:00Z")), null);
});

test("nobody hears that they have no seat, because we cannot know why", () => {
  for (const status of [undefined, null, "", "none", "paused"]) {
    assert.equal(placeView({ status }), null);
    assert.equal(placeView({ ...member, status }), null);
  }
});

test("fields that make no sense show nothing instead of something wrong", () => {
  const now = at("2027-01-01T12:00:00Z");
  assert.equal(placeView({ ...member, number: undefined }), null);
  assert.equal(placeView({ ...ending, endsOn: undefined }, now), null);
  assert.equal(placeView({ ...ending, endsOn: "2027-13-45" }, now), null);
});

test("every text the block asks for exists, in plain words", () => {
  for (const key of ["heading", "member", "founder", "held", "heldFounder", "ending", "endingHelp", "manage", "choose"]) {
    assert.ok(copy[key], key);
    assert.doesNotMatch(copy[key], /[\u2013\u2014]/, key);
  }
});

test("the app asks for the right to read the customer's own fields", () => {
  const config = readFileSync(new URL("../shopify.app.toml", import.meta.url), "utf8");
  const scopes = config.match(/^scopes = "([^"]*)"/m)[1].split(",");
  assert.ok(scopes.includes("customer_read_customers"));
});
