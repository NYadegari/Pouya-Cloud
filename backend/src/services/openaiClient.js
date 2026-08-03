/**
 * Optional OpenAI client for embeddings + intent (RAG).
 * Falls back silently when OPENAI_API_KEY is missing.
 */

const OPENAI_BASE = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const EMBED_MODEL = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";
const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";

export function openaiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function openaiEmbedModel() {
  return EMBED_MODEL;
}

async function openaiFetch(path, body) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    const err = new Error("OPENAI_API_KEY not configured");
    err.code = "NO_OPENAI";
    throw err;
  }
  const res = await fetch(`${OPENAI_BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error?.message || `OpenAI error ${res.status}`);
    err.status = res.status;
    err.details = data;
    throw err;
  }
  return data;
}

export async function embedOpenAI(texts) {
  const input = Array.isArray(texts) ? texts : [texts];
  const data = await openaiFetch("/embeddings", {
    model: EMBED_MODEL,
    input,
  });
  return data.data
    .sort((a, b) => a.index - b.index)
    .map((row) => row.embedding);
}

/**
 * LLM intent extraction → structured filters + rewritten query.
 */
export async function parseIntentOpenAI(rawQuery, uiCategory = null) {
  const system = `You extract shopping search intent for an Iranian marketplace (prices in تومان / IRT integers).
Return ONLY valid JSON with keys:
category (one of: audio,accessories,wearables,phones,tablets,laptops,home,tv,gaming,cameras,storage,networking or null),
maxPrice (integer تومان or null), minPrice (integer تومان or null),
keywords (string array), rewrittenQuery (short Persian/English search text for embedding),
summary (one Persian sentence explaining what you understood).
Price slang: "۴۰ میلیون" = 40000000; "۱۰۰ تومن" for laptops/phones usually means 100000000.
Brands in catalog: Apple, Samsung, Xiaomi (also Redmi/POCO under Xiaomi, Galaxy under Samsung).
UI category hint if provided should win when user did not contradict it.`;

  const data = await openaiFetch("/chat/completions", {
    model: CHAT_MODEL,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      {
        role: "user",
        content: JSON.stringify({
          query: rawQuery,
          uiCategory: uiCategory || null,
        }),
      },
    ],
  });

  const content = data.choices?.[0]?.message?.content || "{}";
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }

  return {
    rawQuery,
    category: parsed.category || uiCategory || null,
    maxPrice:
      parsed.maxPrice != null && !Number.isNaN(Number(parsed.maxPrice))
        ? Number(parsed.maxPrice)
        : null,
    minPrice:
      parsed.minPrice != null && !Number.isNaN(Number(parsed.minPrice))
        ? Number(parsed.minPrice)
        : null,
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : [],
    rewrittenQuery: String(parsed.rewrittenQuery || rawQuery),
    summary: String(parsed.summary || ""),
    source: "openai",
  };
}
