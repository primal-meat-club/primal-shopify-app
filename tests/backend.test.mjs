import assert from "node:assert/strict";
import test from "node:test";
import { backendForShop, callBackend, rawSessionToken } from "../app/backend.server.ts";

const REAL = "primal500-dev.myshopify.com";
const STAGING = "aura-ai-shopping-assistant.myshopify.com";
const answer = (status, body) => new Response(JSON.stringify(body), { status });

test("each shop has its own backend", () => {
  assert.equal(backendForShop(REAL), "https://api.primal500.com");
  assert.equal(backendForShop(STAGING), "https://api-staging.primal500.com");
});

test("nothing links to the old member site, which only forwards now", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const files = ["README.md", "shopify.app.toml"];
  for (const dir of ["app", "app/routes", "extensions/your-place/src"]) {
    for (const name of await readdir(new URL(`../${dir}/`, import.meta.url)).catch(() => [])) {
      if (/\.(ts|tsx|mjs|js|jsx)$/.test(name)) files.push(`${dir}/${name}`);
    }
  }
  for (const file of files) {
    const text = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /members(-staging)?\.primal500\.com/, file);
  }
});

test("an unknown shop gets nothing, least of all production", async () => {
  const unknown = [
    "other.myshopify.com", "primal500.myshopify.com", `${REAL}.evil.com`, REAL.toUpperCase(),
    "", "constructor", "__proto__",
  ];
  for (const shop of unknown) {
    assert.equal(backendForShop(shop), null, shop);
    const result = await callBackend({ shop, token: "t" }, "/x", { fetcher: () => assert.fail("was called") });
    assert.deepEqual([result.ok, result.status], [false, 403], shop);
  }
});

test("the token is read from the header, or from the address on the first load", () => {
  const read = (url, headers) => rawSessionToken(new Request(url, { headers }));
  assert.equal(read("https://app.test/app", { Authorization: "Bearer a.b.c" }), "a.b.c");
  assert.equal(read("https://app.test/app?id_token=d.e.f"), "d.e.f");
  assert.equal(read("https://app.test/app?id_token=d.e.f", { Authorization: "Bearer a.b.c" }), "a.b.c");
  assert.equal(read("https://app.test/app"), null);
  assert.equal(read("https://app.test/app", { Authorization: "Basic abc" }), null);
});

test("the token goes to the backend of the shop, under its own name, and follows no redirect", async () => {
  let call;
  const fetcher = async (url, options) => {
    call = { url, ...options };
    return answer(200, { fine: true });
  };
  const result = await callBackend({ shop: STAGING, token: "a.b.c" }, "/api/admin/members", {
    method: "POST", body: { email: "ann@example.com" }, fetcher,
  });
  assert.deepEqual(result, { ok: true, data: { fine: true } });
  assert.equal(call.url, "https://api-staging.primal500.com/api/admin/members");
  assert.equal(call.headers.Authorization, "ShopifySession a.b.c");
  assert.equal(call.redirect, "error");
  assert.equal(call.body, '{"email":"ann@example.com"}');
});

test("without a token nothing is sent", async () => {
  const result = await callBackend({ shop: REAL, token: null }, "/x", { fetcher: () => assert.fail("was called") });
  assert.equal(result.status, 401);
});

test("a refusal and a missing answer come back as such, and the log names nobody", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const caller = { shop: REAL, token: "secret.token.value" };
  const path = "/api/admin/members/some-member-id";

  const refused = await callBackend(caller, path, {
    fetcher: async () => answer(409, { detail: "ann@example.com is taken" }),
  });
  assert.deepEqual(refused, { ok: false, status: 409, detail: "ann@example.com is taken" });

  const page = await callBackend(caller, path, { fetcher: async () => new Response("<html>", { status: 502 }) });
  assert.deepEqual(page, { ok: false, status: 502, detail: "" });

  const invalid = await callBackend(caller, path, {
    fetcher: async () => answer(422, { detail: [{ loc: ["body", "email"] }] }),
  });
  assert.deepEqual(invalid, { ok: false, status: 422, detail: "" });

  const silent = await callBackend(caller, path, {
    fetcher: async () => { throw new TypeError("failed for ann@example.com"); },
  });
  assert.deepEqual(silent, { ok: false, status: 0, detail: "" });

  assert.equal(log.mock.callCount(), 4);
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map((call) => call.arguments)), /ann@|secret|some-member-id/);
});
