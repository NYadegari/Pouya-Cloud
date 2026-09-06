import {
  listSearchableProducts,
  saveProductEmbedding,
} from "../catalog/catalogStore.js";
import { CATEGORY_META } from "../catalog/seed.js";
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
import {
  NEURAL_EMBED_MODEL,
  embedNeuralQuery,
  embedNeuralDocuments,
  warmNeuralEmbedder,
} from "./neuralEmbedder.js";
import { parseEmbedding } from "./vectorMath.js";
import {
  vectorStoreMode,
  upsertVectors,
  removeVector,
  syncSqliteEmbeddingsToQdrant,
  warmVectorStore,
} from "./vectorStore.js";

function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

/**
 * Backend priority:
 * 1) OPENAI_API_KEY → cloud embeddings
 * 2) EMBED_BACKEND=hash → old hashed TF (tests / emergency)
 * 3) default → local neural multilingual-e5 (no quota)
 */
export function embedBackend() {
  if (openaiConfigured()) return "openai";
  const forced = String(process.env.EMBED_BACKEND || "neural").toLowerCase();
  if (forced === "hash" || forced === "local-hash") return "hash";
  return "neural";
}

export function activeEmbedModel() {
  const b = embedBackend();
  if (b === "openai") return openaiEmbedModel();
  if (b === "hash") return LOCAL_EMBED_MODEL;
  return NEURAL_EMBED_MODEL;
}

export async function embedQuery(text) {
  const b = embedBackend();
  if (b === "openai") {
    try {
      const [vec] = await embedOpenAI([text]);
      return { vector: vec, model: openaiEmbedModel() };
    } catch (err) {
      console.warn("Query embed fallback to neural:", err.message);
      try {
        return {
          vector: await embedNeuralQuery(text),
          model: NEURAL_EMBED_MODEL,
          degraded: true,
        };
      } catch (err2) {
        console.warn("Neural fallback to hash:", err2.message);
        return {
          vector: embedLocal(text),
          model: LOCAL_EMBED_MODEL,
          degraded: true,
        };
      }
    }
  }
  if (b === "hash") {
    return { vector: embedLocal(text), model: LOCAL_EMBED_MODEL };
  }
  try {
    return {
      vector: await embedNeuralQuery(text),
      model: NEURAL_EMBED_MODEL,
    };
  } catch (err) {
    console.warn("Neural query embed failed, hash fallback:", err.message);
    return {
      vector: embedLocal(text),
      model: LOCAL_EMBED_MODEL,
      degraded: true,
    };
  }
}

export async function embedDocuments(texts) {
  const b = embedBackend();
  if (b === "openai") {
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
  if (b === "hash") {
    return {
      vectors: texts.map((t) => embedLocal(t)),
      model: LOCAL_EMBED_MODEL,
    };
  }
  try {
    const vectors = await embedNeuralDocuments(texts);
    return { vectors, model: NEURAL_EMBED_MODEL };
  } catch (err) {
    console.warn("Neural doc embed failed, hash fallback:", err.message);
    return {
      vectors: texts.map((t) => embedLocal(t)),
      model: LOCAL_EMBED_MODEL,
    };
  }
}

/**
 * Ensure every product has an embedding for the active model.
 */
export async function ensureProductEmbeddings({ force = false } = {}) {
  const model = activeEmbedModel();
  const backend = embedBackend();

  if (backend === "neural") {
    try {
      console.log(`Warming neural embedder (${NEURAL_EMBED_MODEL})…`);
      await warmNeuralEmbedder();
    } catch (err) {
      console.warn(
        "Neural warm-up failed; will fall back per-call:",
        err.message
      );
    }
  }

  const products = await listSearchableProducts();
  const need = products.filter(
    (p) =>
      force ||
      !p.embedding ||
      p.embeddingModel !== model ||
      !p.embeddingText
  );

  if (!need.length) {
    return { updated: 0, model, total: products.length, backend };
  }

  let updated = 0;
  const batchSize =
    backend === "openai"
      ? Number(process.env.OPENAI_EMBED_BATCH || 8)
      : backend === "neural"
        ? Number(process.env.NEURAL_EMBED_BATCH || 4)
        : need.length;

  for (let i = 0; i < need.length; i += batchSize) {
    const slice = need.slice(i, i + batchSize);
    const texts = slice.map((p) =>
      productEmbedText(p, labelFor(p.category))
    );
    const { vectors } = await embedDocuments(texts);
    const qdrantRows = [];
    for (let j = 0; j < slice.length; j++) {
      const product = await saveProductEmbedding(slice[j], {
        embedding: JSON.stringify(vectors[j]),
        embeddingModel: model,
        embeddingText: texts[j],
      });
      qdrantRows.push({ product, vector: vectors[j] });
      updated += 1;
    }
    if (vectorStoreMode() === "qdrant") {
      await upsertVectors(qdrantRows).catch((err) =>
        console.warn("Qdrant upsert during embed:", err.message)
      );
    }
    console.log(
      `Embeddings progress: ${updated}/${need.length} (${model})`
    );
  }

  let vectorSync = null;
  if (vectorStoreMode() === "qdrant" && force) {
    vectorSync = await syncSqliteEmbeddingsToQdrant({
      forceCollection: true,
      embeddingModel: model,
    });
  }

  return {
    updated,
    model,
    total: products.length,
    backend,
    vectorStore: vectorStoreMode(),
    vectorSync,
  };
}

export async function loadEmbeddedCatalog() {
  const model = activeEmbedModel();
  const products = await listSearchableProducts();
  return products
    .map((p) => ({
      product: p,
      vector: parseEmbedding(p.embedding),
      model: p.embeddingModel,
    }))
    .filter((row) => row.vector && row.model === model);
}

export { warmVectorStore, syncSqliteEmbeddingsToQdrant, removeVector };
