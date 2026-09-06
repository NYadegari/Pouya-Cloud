import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseIntentLocal } from "../src/services/rag/intentParser.js";
import { cosineSimilarity } from "../src/services/rag/vectorMath.js";
import { embedLocal } from "../src/services/rag/localEmbedder.js";

describe("intent parser", () => {
  it("maps common iPhone misspelling to Apple phones", () => {
    const intent = parseIntentLocal("ایفون ۱۶ پرو");
    assert.equal(intent.category, "phones");
    assert.equal(intent.brand, "Apple");
  });

  it("maps آیفون spelling to Apple phones", () => {
    const intent = parseIntentLocal("آیفون ۱۶ پرو");
    assert.equal(intent.category, "phones");
    assert.equal(intent.brand, "Apple");
  });

  it("parses student laptop under 100 toman slang", () => {
    const intent = parseIntentLocal(
      "من یه لپتاپ دانشجویی زیر ۱۰۰ تومن میخوام"
    );
    assert.equal(intent.category, "laptops");
    assert.equal(intent.maxPrice, 100_000_000);
    assert.ok(intent.rewrittenQuery.includes("لپتاپ") || intent.keywords.includes("لپتاپ"));
  });

  it("parses explicit millions", () => {
    const intent = parseIntentLocal("هدفون زیر ۴ میلیون");
    assert.equal(intent.category, "audio");
    assert.equal(intent.maxPrice, 4_000_000);
  });
});

describe("local embeddings", () => {
  it("ranks similar Persian phrases higher", () => {
    const q = embedLocal("لپتاپ دانشجویی سبک");
    const a = embedLocal("لپ‌تاپ دانشجویی — مناسب دانشگاه");
    const b = embedLocal("جارو رباتیک خانه");
    assert.ok(cosineSimilarity(q, a) > cosineSimilarity(q, b));
  });
});
