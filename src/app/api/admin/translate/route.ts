import { NextResponse } from "next/server";
import { guardAdminApi } from "@/lib/auth/admin-guard";
import { openRouterChat, hasOpenRouterKey } from "@/lib/ai/openrouter";

export const runtime = "nodejs";

/**
 * Owner round §3 — admin multilingual content auto-translate.
 *
 * POST /api/admin/translate
 *   body: { sourceLocale: "fa"|"en"|"ar", fields: { title, excerpt, body } }
 *   → returns translations for BOTH other locales so the admin editor can
 *     paste them into the fa/en/ar tabs (user can edit after).
 *
 * The OpenRouter key never leaves the server (env only). In-memory per-IP
 * rate limit protects the free-tier quota; key/model failures answer with a
 * stable error code the editor maps to a localized toast — never a raw 500.
 */

const SOURCE_LOCALES = ["fa", "en", "ar"] as const;
type SourceLocale = (typeof SOURCE_LOCALES)[number];

const LOCALE_NAMES: Record<SourceLocale, string> = {
  fa: "Persian (Farsi)",
  en: "English",
  ar: "Arabic",
};

type Fields = { title: string; excerpt: string; body: string };

/** In-memory sliding-window rate limit: 12 requests / hour / IP. */
const WINDOW_MS = 60 * 60 * 1000;
const WINDOW_LIMIT = 12;
const rateMap = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rateMap.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= WINDOW_LIMIT) return true;
  hits.push(now);
  rateMap.set(ip, hits);
  // opportunistic cleanup so the map cannot grow unbounded
  if (rateMap.size > 500) {
    for (const [k, v] of rateMap) {
      if (!v.some((t) => now - t < WINDOW_MS)) rateMap.delete(k);
    }
  }
  return false;
}

function systemPrompt(): string {
  return [
    "You are the translation assistant for the Banafsheh Dental Clinic website.",
    "You receive website content fields in one source language and must translate them into the two other site languages.",
    "Rules:",
    "- Preserve the tone: warm, professional, patient-friendly dental clinic copy.",
    "- Keep formatting: newlines in body stay newlines; no markdown additions.",
    "- Translate naturally for the TARGET language (do not transliterate).",
    '- Answer with STRICT JSON only, no code fences, exactly this shape:',
    '{"en":{"title":string,"excerpt":string,"body":string},"ar":{"title":string,"excerpt":string,"body":string}}',
  ].join("\n");
}

function userPrompt(source: SourceLocale, fields: Fields): string {
  return [
    `Source language: ${LOCALE_NAMES[source]}.`,
    `Translate the following fields into English (en) and Arabic (ar).`,
    "",
    `title: ${fields.title}`,
    `excerpt: ${fields.excerpt}`,
    `body: ${fields.body}`,
  ].join("\n");
}

function parseTranslations(raw: string): Record<"en" | "ar", Fields> | null {
  try {
    // Owner round (2026-12-22): free-tier models on the live egress returned
    // 502s with usable-looking responses — reasoning models sometimes wrap
    // the JSON in <think>…</think> blocks or lead with a short preamble, and
    // JSON.parse rejects both. Extract the OUTERMOST JSON object before
    // parsing; the strict shape check below still guards semantics.
    let text = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first < 0 || last <= first) return null;
    text = text.slice(first, last + 1);
    const parsed: unknown = JSON.parse(text);
    const shape = (
      obj: unknown
    ): obj is { title: string; excerpt: string; body: string } => {
      if (typeof obj !== "object" || obj === null) return false;
      const o = obj as Record<string, unknown>;
      return (
        typeof o.title === "string" &&
        typeof o.excerpt === "string" &&
        typeof o.body === "string"
      );
    };
    if (typeof parsed !== "object" || parsed === null) return null;
    const root = parsed as Record<string, unknown>;
    if (!shape(root.en) || !shape(root.ar)) return null;
    return {
      en: { title: root.en.title, excerpt: root.en.excerpt, body: root.en.body },
      ar: { title: root.ar.title, excerpt: root.ar.excerpt, body: root.ar.body },
    };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const denied = await guardAdminApi();
  if (denied) return denied;

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  if (!hasOpenRouterKey()) {
    // Clear, stable failure code — the editor shows a localized message.
    return NextResponse.json({ error: "KEY_MISSING" }, { status: 503 });
  }

  const bodyJson = (await request.json().catch(() => null)) as {
    sourceLocale?: string;
    fields?: Partial<Fields>;
  } | null;

  const sourceLocale = bodyJson?.sourceLocale as SourceLocale;
  const fields = bodyJson?.fields;
  if (
    !sourceLocale ||
    !SOURCE_LOCALES.includes(sourceLocale) ||
    !fields ||
    typeof fields.title !== "string" ||
    typeof fields.excerpt !== "string" ||
    typeof fields.body !== "string" ||
    !fields.title.trim()
  ) {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  const result = await openRouterChat({
    system: systemPrompt(),
    messages: [
      {
        role: "user",
        content: userPrompt(sourceLocale, {
          title: fields.title,
          excerpt: fields.excerpt,
          body: fields.body,
        }),
      },
    ],
    maxTokens: 3600,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.reason === "NO_KEY" ? "KEY_MISSING" : "MODEL_FAILED" },
      { status: 503 }
    );
  }

  const translations = parseTranslations(result.content);
  if (!translations) {
    return NextResponse.json({ error: "MODEL_FAILED" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, data: translations });
}
