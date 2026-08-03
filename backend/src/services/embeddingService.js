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
    const [vec] = await embedOpenAI([text]);
    return { vector: vec, model: openaiEmbedModel() };
  }
  return { vector: embedLocal(text), model: LOCAL_EMBED_MODEL };
}

export async function embedDocuments(texts) {
  if (openaiConfigured()) {
    // batch in chunks of 50
    const out = [];
    for (let i = 0; i < texts.length; i += 50) {
      const chunk = texts.slice(i, i + 50);
      const vecs = await embedOpenAI(chunk);
      out.push(...vecs);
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

  const texts = need.map((p) =>
    productEmbedText(p, labelFor(p.category))
  );
  const { vectors } = await embedDocuments(texts);

  for (let i = 0; i < need.length; i++) {
    await prisma.product.update({
      where: { id: need[i].id },
      data: {
        embedding: JSON.stringify(vectors[i]),
        embeddingModel: model,
        embeddingText: texts[i],
      },
    });
  }

  return { updated: need.length, model, total: products.length };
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
