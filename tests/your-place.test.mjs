import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { placeView } from "../extensions/your-place/src/place.js";

const copy = JSON.parse(
  readFileSync(new URL("../extensions/your-place/locales/en.default.json", import.meta.url)),
);
const member = { number: "400", tier: "premium", status: "held" };

test("a member sees the number and the place", () => {
  assert.deepEqual(placeView(member), {
    title: ["member", { number: "400" }], text: ["held"], offerBox: false,
  });
});

test("a founder sees the founder wording and no box offer", () => {
  const view = placeView({ number: "3", tier: "founder", status: "held" });
  assert.deepEqual([view.title[0], view.text[0], view.offerBox], ["founder", "heldFounder", false]);
});

test("a place that runs out shows its last day and the way to keep it", () => {
  const view = placeView({ ...member, status: "ending", endsOn: "2027-01-17" });
  assert.equal(view.text[0], "ending");
  assert.equal(view.text[1].date.toISOString(), "2027-01-17T00:00:00.000Z");
  assert.equal(view.offerBox, true);
});

test("a customer without a place learns how to get one", () => {
  for (const status of [undefined, null, "none"]) {
    assert.deepEqual(placeView({ status }), { title: null, text: ["none"], offerBox: true });
  }
});

test("fields that make no sense show nothing instead of something wrong", () => {
  assert.equal(placeView({ ...member, number: undefined }), null);
  assert.equal(placeView({ ...member, status: "ending" }), null);
  assert.equal(placeView({ ...member, status: "ending", endsOn: "2027-13-45" }), null);
  assert.equal(placeView({ ...member, status: "paused" }), null);
});

test("every text the block asks for exists, in plain words", () => {
  for (const key of ["heading", "member", "founder", "held", "heldFounder", "ending", "none", "button"]) {
    assert.ok(copy[key], key);
    assert.doesNotMatch(copy[key], /[\u2013\u2014]/, key);
  }
});
