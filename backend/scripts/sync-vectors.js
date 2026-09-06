/**
 * Sync product embeddings from SQLite → Qdrant.
 *
 * Usage:
 *   VECTOR_STORE=qdrant QDRANT_URL=http://127.0.0.1:6333 node scripts/sync-vectors.js
 *   npm run vectors:sync
 */
import "dotenv/config";
import { ensureProductEmbeddings } from "../src/services/rag/embeddingService.js";
import {
  syncSqliteEmbeddingsToQdrant,
  vectorStoreStatus,
  warmVectorStore,
} from "../src/services/rag/vectorStore.js";

async function main() {
  process.env.VECTOR_STORE = process.env.VECTOR_STORE || "qdrant";
  console.log("Warming vector store…");
  await warmVectorStore();

  console.log("Ensuring SQLite embeddings are up to date…");
  const emb = await ensureProductEmbeddings({ force: false });
  console.log(
    `SQLite embeddings: ${emb.updated} updated / ${emb.total} (${emb.model})`
  );

  console.log("Syncing → Qdrant…");
  const sync = await syncSqliteEmbeddingsToQdrant({
    forceCollection: true,
    embeddingModel: emb.model,
  });
  console.log(sync);

  const status = await vectorStoreStatus();
  console.log("Status:", status);

  if (!sync.ok) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
