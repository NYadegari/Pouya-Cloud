/**
 * Local neural embeddings via Transformers.js (multilingual E5).
 * No cloud API / quota — model downloads once into cache, then runs on-device.
 */
import { pipeline, env } from "@huggingface/transformers";

export const NEURAL_EMBED_MODEL =
  process.env.LOCAL_NEURAL_EMBED_MODEL || "Xenova/multilingual-e5-small";

// Allow remote model download on first boot
env.allowLocalModels = true;
env.allowRemoteModels = true;

let extractorPromise = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", NEURAL_EMBED_MODEL, {
      // quantized = faster on CPU / Apple Silicon via WASM/ONNX
      dtype: "q8",
    }).catch((err) => {
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
}

function meanPool(tensor) {
  // tensor.dims: [batch, seq, dim] or [seq, dim]
  const data = Array.from(tensor.data);
  const dims = tensor.dims;
  let seq;
  let dim;
  if (dims.length === 3) {
    seq = dims[1];
    dim = dims[2];
  } else {
    seq = dims[0];
    dim = dims[1];
  }
  const out = new Array(dim).fill(0);
  for (let i = 0; i < seq; i++) {
    for (let j = 0; j < dim; j++) {
      out[j] += data[i * dim + j];
    }
  }
  for (let j = 0; j < dim; j++) out[j] /= seq || 1;
  let norm = 0;
  for (const v of out) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return out.map((v) => v / norm);
}

async function embedOne(text, prefix) {
  const extractor = await getExtractor();
  const input = `${prefix}${String(text || "").trim()}`;
  const output = await extractor(input, { pooling: "mean", normalize: true });
  // transformers.js may already return pooled Float32Array / Tensor
  if (output?.data && output?.dims) {
    if (output.dims.length === 1) return Array.from(output.data);
    return meanPool(output);
  }
  if (ArrayBuffer.isView(output)) return Array.from(output);
  if (Array.isArray(output)) {
    if (typeof output[0] === "number") return output;
    if (Array.isArray(output[0])) return output[0];
  }
  throw new Error("Unexpected embedding output shape");
}

export async function embedNeuralQuery(text) {
  return embedOne(text, "query: ");
}

export async function embedNeuralDocument(text) {
  return embedOne(text, "passage: ");
}

export async function embedNeuralDocuments(texts) {
  const out = [];
  for (const t of texts) {
    out.push(await embedNeuralDocument(t));
  }
  return out;
}

/** Warm up model at boot so first search is not cold */
export async function warmNeuralEmbedder() {
  await embedNeuralQuery("سلام");
  return { model: NEURAL_EMBED_MODEL, ok: true };
}
