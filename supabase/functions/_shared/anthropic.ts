/** Messages API transport, independent of the Edge runtime for regression tests. */
export const DEFAULT_MODEL = "claude-sonnet-4-6";

export interface ModelOptions {
  system: string;
  user: string;
  maxTokens?: number;
  /** Kept for existing callers; sampling parameters are no longer sent. */
  temperature?: number;
  webSearch?: boolean;
}

export async function requestClaude(
  opts: ModelOptions,
  config: { apiKey?: string; model?: string },
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const apiKey = config.apiKey?.trim();
  if (!apiKey) throw new Error("Claude is not configured. Set the ANTHROPIC_API_KEY server secret.");
  const model = config.model?.trim() || DEFAULT_MODEL;
  const res = await fetcher("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: opts.maxTokens ?? 2048,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
      ...(opts.webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }] } : {}),
    }),
  });
  if (!res.ok) {
    // Do not persist raw provider responses (which can echo request data).
    if (res.status === 404) throw new Error(`Claude model '${model}' is unavailable. Update the INTEL_MODEL server secret to a supported model, then retry.`);
    if (res.status === 401 || res.status === 403) throw new Error("Claude authentication failed. Check the ANTHROPIC_API_KEY server secret and model access.");
    if (res.status === 429) throw new Error("Claude rate or usage limit reached. Please retry later; the administrator should check API limits and billing.");
    throw new Error(`Claude request failed (HTTP ${res.status}). Check the model configuration and server logs before retrying.`);
  }
  const data = await res.json();
  const text = (data.content ?? [])
    .filter((block: { type: string }) => block.type === "text")
    .map((block: { text: string }) => block.text)
    .join("\n");
  if (!text.trim()) throw new Error("Claude returned no text. Please retry the scan.");
  return text;
}
