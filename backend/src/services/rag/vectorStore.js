/**
 * Vector store abstraction for product embeddings.
 *
 * VECTOR_STORE=sqlite  → scan JSON embeddings in SQLite (default / offline)
 * VECTOR_STORE=qdrant  → Qdrant ANN search (Docker: docker compose up -d qdrant)
 *
 * Product rows stay in SQLite/Prisma; Qdrant holds vectors + light payload for scale.
 */
import { createHash } from "crypto";
import { QdrantClient } from "@qdrant/js-client-rest";
import {
  listSearchableProducts,
  productsByIds,
} from "../catalog/catalogStore.js";
import { parseEmbedding } from "./vectorMath.js";

const COLLECTION =
  process.env.QDRANT_COLLECTION || "pouya_products";

let client = null;
let lastDim = null;
let qdrantHealthy = null;
let lastPingAt = 0;
const PING_TTL_MS = 5000;

export function vectorStoreMode() {
  const mode = String(process.env.VECTOR_STORE || "sqlite").toLowerCase();
  if (mode === "qdrant") return "qdrant";
  // pgvector reserved — same ANN path via Qdrant for now (see README)
  if (mode === "pgvector") return "qdrant";
  if (process.env.QDRANT_URL && mode === "auto") return "qdrant";
  return "sqlite";
}

export function qdrantConfigured() {
  return Boolean(process.env.QDRANT_URL || vectorStoreMode() === "qdrant");
}

function getClient() {
  if (!client) {
    const url = process.env.QDRANT_URL || "http://127.0.0.1:6333";
    client = new QdrantClient({
      url,
      apiKey: process.env.QDRANT_API_KEY || undefined,
      checkCompatibility: false,
    });
  }
  return client;
}

export async function pingQdrant({ force = false } = {}) {
  const now = Date.now();
  if (
    !force &&
    qdrantHealthy != null &&
    now - lastPingAt < PING_TTL_MS
  ) {
    return qdrantHealthy;
  }
  try {
    const c = getClient();
    await c.getCollections();
    qdrantHealthy = true;
    lastPingAt = now;
    return true;
  } catch (err) {
    qdrantHealthy = false;
    lastPingAt = now;
    console.warn("Qdrant unreachable:", err.message);
    return false;
  }
}

async function ensureCollection(dim) {
  const c = getClient();
  const existing = await c.getCollections();
  const found = existing.collections?.find((x) => x.name === COLLECTION);
  if (!found) {
    await c.createCollection(COLLECTION, {
      vectors: {
        size: dim,
        distance: "Cosine",
      },
    });
    console.log(`Qdrant: created collection «${COLLECTION}» (dim=${dim})`);
  } else if (lastDim && lastDim !== dim) {
    // Dimension / model change → recreate
    await c.deleteCollection(COLLECTION);
    await c.createCollection(COLLECTION, {
      vectors: { size: dim, distance: "Cosine" },
    });
    console.log(
      `Qdrant: recreated «${COLLECTION}» for new dim ${dim} (was ${lastDim})`
    );
  }
  lastDim = dim;

  // Payload indexes for filtered search
  try {
    await c.createPayloadIndex(COLLECTION, {
      field_name: "category",
      field_schema: "keyword",
    });
  } catch {
    /* already exists */
  }
  try {
    await c.createPayloadIndex(COLLECTION, {
      field_name: "brand",
      field_schema: "keyword",
    });
  } catch {
    /* already exists */
  }
  try {
    await c.createPayloadIndex(COLLECTION, {
      field_name: "embeddingModel",
      field_schema: "keyword",
    });
  } catch {
    /* already exists */
  }
}

function productPayload(p) {
  return {
    productId: p.id,
    slug: p.slug,
    title: p.title,
    category: p.category || null,
    brand: p.brand || null,
    source: p.source,
    inStock: Boolean(p.inStock),
    price: p.price,
    embeddingModel: p.embeddingModel || null,
  };
}

function pointId(productId) {
  // Qdrant accepts UUID — derive stable UUID from product cuid
  const hex = createHash("sha256").update(String(productId)).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export async function upsertVectors(rows) {
  if (vectorStoreMode() !== "qdrant" || !rows?.length) return { upserted: 0 };
  if (!(await pingQdrant())) return { upserted: 0, skipped: true };

  const dim = rows[0].vector.length;
  await ensureCollection(dim);

  const points = rows.map(({ product, vector }) => ({
    id: pointId(product.id),
    vector,
    payload: productPayload(product),
  }));

  const c = getClient();
  // Upsert in chunks
  const chunk = 64;
  let upserted = 0;
  for (let i = 0; i < points.length; i += chunk) {
    await c.upsert(COLLECTION, {
      wait: true,
      points: points.slice(i, i + chunk),
    });
    upserted += Math.min(chunk, points.length - i);
  }
  return { upserted };
}

export async function removeVector(productId) {
  if (vectorStoreMode() !== "qdrant") return;
  if (!(await pingQdrant())) return;
  try {
    await getClient().delete(COLLECTION, {
      wait: true,
      points: [pointId(productId)],
    });
  } catch (err) {
    console.warn("Qdrant delete failed:", err.message);
  }
}

/**
 * ANN search in Qdrant. Returns [{ productId, score, payload }].
 */
export async function searchVectors(queryVector, { limit = 48, filter = null } = {}) {
  if (vectorStoreMode() !== "qdrant") return null;
  if (!(await pingQdrant())) return null;

  await ensureCollection(queryVector.length);

  const must = [];
  if (filter?.category) {
    must.push({
      key: "category",
      match: { value: filter.category },
    });
  }
  if (filter?.brand) {
    must.push({
      key: "brand",
      match: { value: filter.brand },
    });
  }
  if (filter?.embeddingModel) {
    must.push({
      key: "embeddingModel",
      match: { value: filter.embeddingModel },
    });
  }

  const result = await getClient().query(COLLECTION, {
    query: queryVector,
    limit,
    with_payload: true,
    filter: must.length ? { must } : undefined,
  });

  const hits = result?.points || [];
  return hits.map((hit) => ({
    productId: hit.payload?.productId,
    score: hit.score,
    payload: hit.payload,
  }));
}

/**
 * Load catalog for RAG:
 * - qdrant mode: ANN candidates then hydrate products from SQLite
 * - sqlite mode: all products with parsed embeddings (legacy)
 */
export async function loadCatalogForSearch(
  queryVector,
  { limit = 120, filter = null, embeddingModel = null } = {}
) {
  const model = embeddingModel;

  if (vectorStoreMode() === "qdrant" && queryVector?.length) {
    const hits = await searchVectors(queryVector, {
      limit,
      filter: model ? { ...filter, embeddingModel: model } : filter,
    });
    if (hits?.length) {
      const ids = hits.map((h) => h.productId).filter(Boolean);
      const products = await productsByIds(ids);
      const byId = Object.fromEntries(products.map((p) => [p.id, p]));
      return {
        backend: "qdrant",
        rows: hits
          .map((h) => ({
            product: byId[h.productId],
            vector: null,
            score: h.score,
          }))
          .filter((r) => r.product),
      };
    }
  }

  const products = await listSearchableProducts();
  const rows = products
    .map((p) => ({
      product: p,
      vector: parseEmbedding(p.embedding),
      model: p.embeddingModel,
      score: null,
    }))
    .filter((row) => row.vector && (!model || row.model === model));

  return { backend: "sqlite", rows };
}

/** Push all SQLite embeddings into Qdrant (full sync). */
export async function syncSqliteEmbeddingsToQdrant({
  forceCollection = false,
  embeddingModel = null,
} = {}) {
  if (vectorStoreMode() !== "qdrant") {
    return { ok: false, reason: "VECTOR_STORE is not qdrant" };
  }
  if (!(await pingQdrant())) {
    return { ok: false, reason: "Qdrant unreachable" };
  }

  const products = await listSearchableProducts();
  const rows = [];
  for (const p of products) {
    const vector = parseEmbedding(p.embedding);
    if (!vector) continue;
    if (embeddingModel && p.embeddingModel !== embeddingModel) continue;
    rows.push({ product: p, vector });
  }
  if (!rows.length) {
    return {
      ok: true,
      upserted: 0,
      total: products.length,
      model: embeddingModel,
    };
  }

  if (forceCollection) {
    try {
      await getClient().deleteCollection(COLLECTION);
    } catch {
      /* missing ok */
    }
    lastDim = null;
  }

  const { upserted } = await upsertVectors(rows);
  return {
    ok: true,
    upserted,
    total: products.length,
    indexed: rows.length,
    model: embeddingModel || rows[0]?.product?.embeddingModel,
    collection: COLLECTION,
  };
}

export async function vectorStoreStatus() {
  const mode = vectorStoreMode();
  const status = {
    mode,
    collection: COLLECTION,
    qdrantUrl: process.env.QDRANT_URL || "http://127.0.0.1:6333",
    healthy: false,
    points: null,
  };
  if (mode !== "qdrant") {
    status.healthy = true;
    return status;
  }
  status.healthy = await pingQdrant();
  if (status.healthy) {
    try {
      const info = await getClient().getCollection(COLLECTION);
      status.points = info.points_count ?? info.indexed_vectors_count ?? null;
    } catch {
      status.points = 0;
    }
  }
  return status;
}

/** Call once at boot when VECTOR_STORE=qdrant */
export async function warmVectorStore() {
  if (vectorStoreMode() !== "qdrant") return { mode: "sqlite" };
  const ok = await pingQdrant();
  if (!ok) {
    console.warn(
      "VECTOR_STORE=qdrant but Qdrant is down — falling back to SQLite vectors"
    );
    return { mode: "qdrant", healthy: false };
  }
  console.log(`Vector store: Qdrant @ ${process.env.QDRANT_URL || "http://127.0.0.1:6333"}`);
  return { mode: "qdrant", healthy: true };
}
