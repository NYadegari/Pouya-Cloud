import { catalogDb, externalDb } from "../../db.js";

function markCatalog(p) {
  return { ...p, source: p.source || "owned", _store: "catalog" };
}

/** Map an external-db row into the Product shape the storefront already uses. */
export function offerToProduct(offer) {
  if (!offer) return null;
  return {
    id: offer.id,
    slug: offer.slug || `ext-${offer.id}`,
    title: offer.title,
    subtitle: offer.subtitle || "",
    description: offer.description || "",
    longDescription: "",
    price: offer.price,
    currency: offer.currency || "IRT",
    inStock: offer.inStock,
    imageUrl: offer.imageUrl,
    images: offer.images || "[]",
    highlights: "[]",
    specs: "{}",
    warranty: "",
    rating: 0,
    reviewCount: 0,
    featured: false,
    colorVariants: "[]",
    source: "external",
    category: offer.category,
    brand: offer.brand,
    sellerId: null,
    embedding: offer.embedding,
    embeddingModel: offer.embeddingModel,
    embeddingText: offer.embeddingText,
    createdAt: offer.createdAt,
    updatedAt: offer.updatedAt,
    _store: "external",
  };
}

export async function listSearchableProducts({ category, q, take } = {}) {
  const where = category ? { category } : undefined;
  const [internal, offers] = await Promise.all([
    catalogDb.product.findMany({ where }),
    externalDb.externalOffer.findMany({ where }),
  ]);
  let rows = [...internal.map(markCatalog), ...offers.map(offerToProduct)];
  if (q) {
    const needle = String(q).toLowerCase();
    rows = rows.filter((p) =>
      [p.title, p.description, p.brand, p.category, p.slug].some((s) =>
        String(s || "")
          .toLowerCase()
          .includes(needle)
      )
    );
  }
  if (take) rows = rows.slice(0, take);
  return rows;
}

export async function findSearchableProduct(key) {
  if (!key) return null;
  const bySlug = await catalogDb.product.findUnique({ where: { slug: key } });
  if (bySlug) return markCatalog(bySlug);
  const byId = await catalogDb.product.findUnique({ where: { id: key } });
  if (byId) return markCatalog(byId);

  if (String(key).startsWith("ext-")) {
    const offer = await externalDb.externalOffer.findUnique({
      where: { id: String(key).slice(4) },
    });
    if (offer) return offerToProduct(offer);
  }

  const byOfferSlug = await externalDb.externalOffer.findUnique({
    where: { slug: key },
  });
  if (byOfferSlug) return offerToProduct(byOfferSlug);

  const byOfferId = await externalDb.externalOffer.findUnique({
    where: { id: key },
  });
  if (byOfferId) return offerToProduct(byOfferId);
  return null;
}

export async function productsByIds(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return [];
  const [internal, offers] = await Promise.all([
    catalogDb.product.findMany({ where: { id: { in: uniq } } }),
    externalDb.externalOffer.findMany({ where: { id: { in: uniq } } }),
  ]);
  return [...internal.map(markCatalog), ...offers.map(offerToProduct)];
}

export async function saveProductEmbedding(product, data) {
  if (product?._store === "external") {
    return externalDb.externalOffer.update({
      where: { id: product.id },
      data,
    });
  }
  return catalogDb.product.update({
    where: { id: product.id },
    data,
  });
}
