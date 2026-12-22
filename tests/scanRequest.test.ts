import test from "node:test";
import assert from "node:assert/strict";
import { requestScan } from "../src/lib/scanRequest.ts";

test("scan dispatch accepts 202 and sends the user's session", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://example.test/functions/v1/triangulate");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer session-token");
    assert.deepEqual(JSON.parse(init.body), { build_signal_id: "signal-id" });
    return new Response(null, { status: 202 });
  });
  await requestScan("https://example.test/functions/v1", "session-token", "signal-id");
});

test("missing session fails before dispatch", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", () => assert.fail("no request expected"));
  await assert.rejects(requestScan("https://example.test", undefined, "id"), /sign in/);
  assert.equal(mock.mock.callCount(), 0);
});

for (const status of [401, 403, 404, 500]) {
  test(`failed dispatch HTTP ${status} is surfaced to the UI`, async (t) => {
    t.mock.method(globalThis, "fetch", async () => new Response("", { status }));
    await assert.rejects(requestScan("https://example.test", "token", "id"));
  });
}

test("network failure propagates to the caller's failed-state handler", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Network unavailable"); });
  await assert.rejects(requestScan("https://example.test", "token", "id"), /Network unavailable/);
});
