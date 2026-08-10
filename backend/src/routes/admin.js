import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { CATEGORY_META } from "../services/seed.js";
import {
  verifyPassword,
  signAdminToken,
  requireAdmin,
} from "../middleware/adminAuth.js";
import {
  setAdminCookie,
  clearAdminCookie,
} from "../config/cookies.js";
import {
  ensureProductEmbeddings,
  embedDocuments,
  activeEmbedModel,
  removeVector,
  syncSqliteEmbeddingsToQdrant,
} from "../services/embeddingService.js";
import { productEmbedText } from "../services/localEmbedder.js";
import {
  upsertVectors,
  vectorStoreStatus,
  vectorStoreMode,
} from "../services/vectorStore.js";

const router = Router();

const productBody = z.object({
  slug: z.string().min(2).max(120).optional(),
  title: z.string().min(2).max(200),
  description: z.string().max(4000).optional(),
  price: z.coerce.number().int().nonnegative(),
  currency: z.string().max(8).optional(),
  inStock: z.boolean().optional(),
  imageUrl: z.string().max(1000).nullable().optional(),
  source: z.enum(["owned", "external"]).optional(),
  category: z.string().max(64).nullable().optional(),
  brand: z.string().max(64).nullable().optional(),
});

function slugify(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, "-")
    .replace(/[^\w\u0600-\u06FF-]+/g, "")
    .replace(/-+/g, "-")
    .slice(0, 80) || `product-${Date.now()}`;
}

function labelFor(category) {
  return CATEGORY_META.find((c) => c.key === category)?.labelFa || category;
}

function serializeProduct(p) {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    price: p.price,
    currency: p.currency,
    inStock: p.inStock,
    imageUrl: p.imageUrl,
    source: p.source,
    category: p.category,
    categoryLabel: labelFor(p.category),
    brand: p.brand,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

async function refreshEmbedding(product) {
  try {
    const text = productEmbedText(product, labelFor(product.category));
    const { vectors, model } = await embedDocuments([text]);
    const updated = await prisma.product.update({
      where: { id: product.id },
      data: {
        embedding: JSON.stringify(vectors[0]),
        embeddingModel: model || activeEmbedModel(),
        embeddingText: text,
      },
    });
    if (vectorStoreMode() === "qdrant") {
      await upsertVectors([{ product: updated, vector: vectors[0] }]);
    }
  } catch (err) {
    console.warn("Admin product embedding refresh failed:", err.message);
  }
}

/** POST /api/admin/login */
router.post("/login", async (req, res, next) => {
  try {
    const username = String(req.body?.username || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      const err = new Error("نام کاربری و رمز عبور لازم است");
      err.status = 400;
      throw err;
    }

    const admin = await prisma.admin.findUnique({ where: { username } });
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      const err = new Error("نام کاربری یا رمز عبور نادرست است");
      err.status = 401;
      throw err;
    }

    const token = await signAdminToken(admin.id);
    setAdminCookie(res, token);
    res.json({
      ok: true,
      admin: { id: admin.id, username: admin.username },
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/logout */
router.post("/logout", (_req, res) => {
  clearAdminCookie(res);
  res.json({ ok: true });
});

/** GET /api/admin/me */
router.get("/me", requireAdmin, (req, res) => {
  res.json({ ok: true, authenticated: true, admin: req.admin });
});

/** GET /api/admin/meta — categories for form selects */
router.get("/meta", requireAdmin, (_req, res) => {
  res.json({
    ok: true,
    categories: CATEGORY_META,
    sources: [
      { key: "owned", label: "موجودی خودی" },
      { key: "external", label: "پیشنهاد بیرونی" },
    ],
  });
});

/** GET /api/admin/products */
router.get("/products", requireAdmin, async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const category = req.query.category
      ? String(req.query.category)
      : null;
    const take = Math.min(Number(req.query.limit) || 300, 500);

    const products = await prisma.product.findMany({
      where: {
        AND: [
          category ? { category } : {},
          q
            ? {
                OR: [
                  { title: { contains: q } },
                  { brand: { contains: q } },
                  { slug: { contains: q } },
                  { description: { contains: q } },
                ],
              }
            : {},
        ],
      },
      orderBy: { updatedAt: "desc" },
      take,
    });

    res.json({
      ok: true,
      total: products.length,
      products: products.map(serializeProduct),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/products/reindex — rebuild all embeddings (+ Qdrant sync) */
router.post("/products/reindex", requireAdmin, async (_req, res, next) => {
  try {
    const result = await ensureProductEmbeddings({ force: true });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/vectors/sync — push SQLite embeddings → Qdrant */
router.post("/vectors/sync", requireAdmin, async (_req, res, next) => {
  try {
    const result = await syncSqliteEmbeddingsToQdrant({
      forceCollection: true,
      embeddingModel: activeEmbedModel(),
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/vectors/status */
router.get("/vectors/status", requireAdmin, async (_req, res, next) => {
  try {
    const status = await vectorStoreStatus();
    res.json({ ok: true, status });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/products/:id */
router.get("/products/:id", requireAdmin, async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
    });
    if (!product) {
      const err = new Error("کالا پیدا نشد");
      err.status = 404;
      throw err;
    }
    res.json({ ok: true, product: serializeProduct(product) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/products */
router.post("/products", requireAdmin, async (req, res, next) => {
  try {
    const body = productBody.parse(req.body);
    let slug = (body.slug || slugify(body.title)).trim();

    const clash = await prisma.product.findUnique({ where: { slug } });
    if (clash) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const product = await prisma.product.create({
      data: {
        slug,
        title: body.title,
        description: body.description || "",
        price: body.price,
        currency: body.currency || "IRT",
        inStock: body.inStock ?? true,
        imageUrl: body.imageUrl || null,
        source: body.source || "owned",
        category: body.category || null,
        brand: body.brand || null,
      },
    });

    await refreshEmbedding(product);

    const fresh = await prisma.product.findUnique({ where: { id: product.id } });
    res.status(201).json({ ok: true, product: serializeProduct(fresh) });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = "داده‌های کالا نامعتبر است";
      err.details = err.flatten?.() || err.issues;
    }
    next(err);
  }
});

/** PATCH /api/admin/products/:id */
router.patch("/products/:id", requireAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.product.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      const err = new Error("کالا پیدا نشد");
      err.status = 404;
      throw err;
    }

    const body = productBody.partial().parse(req.body);
    const data = {};
    for (const key of [
      "title",
      "description",
      "price",
      "currency",
      "inStock",
      "imageUrl",
      "source",
      "category",
      "brand",
    ]) {
      if (body[key] !== undefined) data[key] = body[key];
    }

    if (body.slug !== undefined && body.slug !== existing.slug) {
      const clash = await prisma.product.findUnique({
        where: { slug: body.slug },
      });
      if (clash && clash.id !== existing.id) {
        const err = new Error("این slug قبلاً استفاده شده است");
        err.status = 409;
        throw err;
      }
      data.slug = body.slug;
    }

    // Invalidate embedding so it gets rebuilt
    data.embedding = null;
    data.embeddingModel = null;
    data.embeddingText = null;

    const product = await prisma.product.update({
      where: { id: existing.id },
      data,
    });

    await refreshEmbedding(product);
    const fresh = await prisma.product.findUnique({ where: { id: product.id } });
    res.json({ ok: true, product: serializeProduct(fresh) });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = "داده‌های کالا نامعتبر است";
      err.details = err.flatten?.() || err.issues;
    }
    next(err);
  }
});

/** DELETE /api/admin/products/:id */
router.delete("/products/:id", requireAdmin, async (req, res, next) => {
  try {
    const existing = await prisma.product.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      const err = new Error("کالا پیدا نشد");
      err.status = 404;
      throw err;
    }
    await prisma.product.delete({ where: { id: existing.id } });
    await removeVector(existing.id).catch(() => {});
    res.json({ ok: true, deletedId: existing.id });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/orders — recent orders for status management */
router.get("/orders", requireAdmin, async (_req, res, next) => {
  try {
    const { serializeOrder, ORDER_STATUS_META } = await import("./orders.js");
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    res.json({
      ok: true,
      statuses: ORDER_STATUS_META,
      orders: orders.map(serializeOrder),
    });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/admin/orders/:id — advance / set order status */
router.patch("/orders/:id", requireAdmin, async (req, res, next) => {
  try {
    const { serializeOrder, ORDER_STATUSES } = await import("./orders.js");
    const status = String(req.body?.status || "");
    if (!ORDER_STATUSES.includes(status)) {
      const err = new Error("وضعیت نامعتبر است");
      err.status = 400;
      throw err;
    }
    const existing = await prisma.order.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      const err = new Error("سفارش پیدا نشد");
      err.status = 404;
      throw err;
    }
    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: { status },
    });
    res.json({ ok: true, order: serializeOrder(updated) });
  } catch (err) {
    next(err);
  }
});

export default router;
