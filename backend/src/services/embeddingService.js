import { prisma } from "../db.js";
import { CATEGORY_META } from "./seed.js";
import {
  embedLocal,
  productEmbedText,
  LOCAL_EMBED_MODEL,
} from "./localEmbedder.js";
import {
  openaiConfigured,
  openaiEmbedModel,
  embedOpenAI,
} from "./openaiClient.js";
import { parseEmbedding } from "./vectorMath.js";

function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

export function activeEmbedModel() {
  return openaiConfigured() ? openaiEmbedModel() : LOCAL_EMBED_MODEL;
}

export async function embedQuery(text) {
  if (openaiConfigured()) {
    try {
      const [vec] = await embedOpenAI([text]);
      return { vector: vec, model: openaiEmbedModel() };
    } catch (err) {
      console.warn("Query embed fallback to local:", err.message);
      return { vector: embedLocal(text), model: LOCAL_EMBED_MODEL, degraded: true };
    }
  }
  return { vector: embedLocal(text), model: LOCAL_EMBED_MODEL };
}

export async function embedDocuments(texts) {
  if (openaiConfigured()) {
    // Small batches — GapGPT / proxies often 502 on large embedding payloads
    const batchSize = Number(process.env.OPENAI_EMBED_BATCH || 8);
    const out = [];
    for (let i = 0; i < texts.length; i += batchSize) {
      const chunk = texts.slice(i, i + batchSize);
      const vecs = await embedOpenAI(chunk);
      out.push(...vecs);
      if (i + batchSize < texts.length) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    return { vectors: out, model: openaiEmbedModel() };
  }
  return {
    vectors: texts.map((t) => embedLocal(t)),
    model: LOCAL_EMBED_MODEL,
  };
}

/**
 * Ensure every product has an embedding for the active model.
 * Local model is instant; OpenAI runs in batches on first boot.
 * Saves progress per batch so a mid-run failure does not lose work.
 */
export async function ensureProductEmbeddings({ force = false } = {}) {
  const model = activeEmbedModel();
  const products = await prisma.product.findMany();
  const need = products.filter(
    (p) =>
      force ||
      !p.embedding ||
      p.embeddingModel !== model ||
      !p.embeddingText
  );

  if (!need.length) {
    return { updated: 0, model, total: products.length };
  }

  let updated = 0;
  const batchSize = openaiConfigured()
    ? Number(process.env.OPENAI_EMBED_BATCH || 8)
    : need.length;

  for (let i = 0; i < need.length; i += batchSize) {
    const slice = need.slice(i, i + batchSize);
    const texts = slice.map((p) =>
      productEmbedText(p, labelFor(p.category))
    );
    const { vectors } = await embedDocuments(texts);
    for (let j = 0; j < slice.length; j++) {
      await prisma.product.update({
        where: { id: slice[j].id },
        data: {
          embedding: JSON.stringify(vectors[j]),
          embeddingModel: model,
          embeddingText: texts[j],
        },
      });
      updated += 1;
    }
    console.log(
      `Embeddings progress: ${updated}/${need.length} (${model})`
    );
  }

  return { updated, model, total: products.length };
}

export async function loadEmbeddedCatalog() {
  const model = activeEmbedModel();
  const products = await prisma.product.findMany();
  return products
    .map((p) => ({
      product: p,
      vector: parseEmbedding(p.embedding),
      model: p.embeddingModel,
    }))
    .filter((row) => row.vector && row.model === model);
}
