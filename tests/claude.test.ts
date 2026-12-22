import test from "node:test";
import assert from "node:assert/strict";
import { requestClaude } from "../supabase/functions/_shared/anthropic.ts";

const prompt = { system: "Return JSON.", user: "Test idea", temperature: 0.4 };

test("default request uses supported Sonnet, preserves search and excludes removed sampling controls", async () => {
  const result = await requestClaude({ ...prompt, webSearch: true, maxTokens: 4096 }, { apiKey: "test-key" }, async (url, init) => {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(new Headers(init?.headers).get("anthropic-version"), "2023-06-01");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "claude-sonnet-4-6");
    assert.equal(body.max_tokens, 4096);
    assert.deepEqual(body.messages, [{ role: "user", content: prompt.user }]);
    assert.equal(body.system, prompt.system);
    for (const key of ["temperature", "top_p", "top_k"]) assert.equal(key in body, false);
    assert.deepEqual(body.tools, [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }]);
    return Response.json({ content: [{ type: "thinking", thinking: "internal" }, { type: "text", text: '{"ok":true}' }] });
  });
  assert.equal(result, '{"ok":true}');
});

test("configured model is honoured and no search tool is sent for ordinary stages", async () => {
  await requestClaude(prompt, { apiKey: "test-key", model: " claude-sonnet-5-5 " }, async (_, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "claude-sonnet-5-5");
    assert.equal("temperature" in body, false);
    assert.equal("tools" in body, false);
    return Response.json({ content: [{ type: "text", text: "OK" }] });
  });
});

test("missing API key fails before any network request", async () => {
  await assert.rejects(requestClaude(prompt, { apiKey: " " }, async () => {
    assert.fail("must not call the API without a key");
  }), /ANTHROPIC_API_KEY/);
});

for (const [status, message] of [[404, /INTEL_MODEL/], [401, /authentication/], [403, /authentication/], [429, /limit/], [500, /HTTP 500/]] as const) {
  test(`HTTP ${status} yields a safe, actionable error without retrying`, async () => {
    let calls = 0;
    await assert.rejects(requestClaude(prompt, { apiKey: "test-key" }, async () => {
      calls++;
      return new Response("private customer input", { status });
    }), (error: Error) => message.test(error.message) && !error.message.includes("private customer input"));
    assert.equal(calls, 1);
  });
}

test("empty text output is a failure, not a successful blank scan", async () => {
  await assert.rejects(requestClaude(prompt, { apiKey: "test-key" }, async () => Response.json({ content: [] })), /no text/);
});
