/**
 * Owner round §3/§4 — OpenRouter server-side client (AI translate + AI chat).
 *
 * SECURITY CONTRACT:
 *  - The key lives ONLY in server env (OPENROUTER_API_KEY). It is read here,
 *    on the server, and never shipped to the client bundle.
 *  - Deployment: sms.env (gitignored, copied by build-stage) exports it via
 *    start.sh's allow-list; sandbox dev reads it from gitignored .env.
 *
 * MODEL POLICY: prefer free/cheap models reachable from Iran-friendly
 * routing; if the primary model is unavailable, fall through the list and
 * fail SOFT (callers return a friendly localized error, never a stack).
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** Free/cheap fallback chain (first available wins). */
// NOTE (2026-12 audit): Google free models geo-block Iran-friendly routing
// and the old deepseek free slug was retired upstream — the chain below is
// verified against the live /models list and actual Persian completions;
// reasoning models (flint/nemotron) need extra max_tokens headroom because
// their reasoning tokens consume the budget before content is emitted.
const MODEL_CHAIN = [
  "nvidia/nemotron-3.5-lightning:free",
  "~recursive/flint-latest:free",
  "recursive/flint-v1.1:free",
  "z-ai/glm-5.3:free",
  "openai/gpt-4o-mini",
];

export function hasOpenRouterKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export type OpenRouterResult =
  | { ok: true; content: string; model: string }
  | { ok: false; reason: "NO_KEY" | "ALL_MODELS_FAILED" | "TIMEOUT" };

/**
 * One chat completion, walking the model chain. Soft-fails with a reason
 * instead of throwing so route handlers can answer with localized copy.
 */
export async function openRouterChat(options: {
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens?: number;
  temperature?: number;
}): Promise<OpenRouterResult> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return { ok: false, reason: "NO_KEY" };

  for (const model of MODEL_CHAIN) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 150_000);
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          // Optional attribution headers (OpenRouter dashboards).
          "X-Title": "Banafsheh Dental Clinic",
        },
        body: JSON.stringify({
          model,
          max_tokens: options.maxTokens ?? 2048,
          temperature: options.temperature ?? 0.4,
          messages: [
            { role: "system", content: options.system },
            ...options.messages,
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) continue; // model unavailable/rate-limited — try next
      const json = (await res.json().catch(() => null)) as {
        choices?: { message?: { content?: string } }[];
      } | null;
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.trim()) {
        return { ok: true, content, model };
      }
    } catch {
      // network/timeout on this model — fall through to the next one
    }
  }
  return { ok: false, reason: "ALL_MODELS_FAILED" };
}

/** Strips markdown fences some models wrap JSON in. */
export function unwrapJsonFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1] : trimmed;
}
