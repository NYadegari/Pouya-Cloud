/**
 * Optional OpenAI-compatible client (OpenAI / GapGPT) for embeddings + intent.
 * Falls back when OPENAI_API_KEY is missing or requests time out.
 */

const OPENAI_BASE = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const EMBED_MODEL = process.env.OPENAI_EMBED_MODEL || "text-embedding-3-small";
const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";

/** Hard timeouts so UI never hangs on slow proxies */
const EMBED_TIMEOUT_MS = Number(process.env.OPENAI_EMBED_TIMEOUT_MS || 5000);
const CHAT_TIMEOUT_MS = Number(process.env.OPENAI_CHAT_TIMEOUT_MS || 4000);

export function openaiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function openaiEmbedModel() {
  return EMBED_MODEL;
}

function timeoutReject(ms, label) {
  return new Promise((_, reject) => {
    setTimeout(() => {
      const err = new Error(`${label} timeout after ${ms}ms`);
      err.code = "TIMEOUT";
      err.status = 408;
      reject(err);
    }, ms);
  });
}

async function openaiFetch(path, body, { timeoutMs = 5000 } = {}) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    const err = new Error("OPENAI_API_KEY not configured");
    err.code = "NO_OPENAI";
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Promise.race: some proxies ignore AbortSignal and hang forever
    const data = await Promise.race([
      (async () => {
        const res = await fetch(`${OPENAI_BASE}${path}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const err = new Error(
            json.error?.message || `OpenAI error ${res.status}`
          );
          err.status = res.status;
          err.details = json;
          throw err;
        }
        return json;
      })(),
      timeoutReject(timeoutMs + 250, path),
    ]);
    return data;
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error(`OpenAI timeout after ${timeoutMs}ms`);
      timeoutErr.code = "TIMEOUT";
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function embedOpenAI(texts) {
  const input = Array.isArray(texts) ? texts : [texts];
  const data = await openaiFetch(
    "/embeddings",
    {
      model: EMBED_MODEL,
      input,
    },
    { timeoutMs: EMBED_TIMEOUT_MS }
  );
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
Normalize typos: ایپد/آیپد → tablets/ipad, مک بوک → laptops/macbook.
Brands in catalog: Apple, Samsung, Xiaomi (also Redmi/POCO under Xiaomi, Galaxy under Samsung).
UI category hint if provided should win when user did not contradict it.`;

  const data = await openaiFetch(
    "/chat/completions",
    {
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
    },
    { timeoutMs: CHAT_TIMEOUT_MS }
  );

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
