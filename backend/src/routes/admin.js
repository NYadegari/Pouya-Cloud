import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { withUsers, hydrateQuestions } from "../db/hydrate.js";
import { CATEGORY_META } from "../services/seed.js";
import {
  verifyPassword,
  signAdminToken,
  requireAdmin,
  requirePermission,
} from "../middleware/adminAuth.js";
import {
  setAdminCookie,
  clearAdminCookie,
} from "../config/cookies.js";
import {
  PERMISSIONS,
  serializeStaff,
  publicRegisterRoles,
} from "../services/permissions.js";
import {
  registerPublicStaff,
  createManagedStaff,
  listStaff,
  updateStaff,
  roleCatalog,
  listPublicShops,
} from "../services/staffAccounts.js";
import rateLimit from "express-rate-limit";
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

import {
  serializeProductDetail,
  labelFor,
} from "../services/productDetail.js";

const router = Router();

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "تعداد تلاش ثبت‌نام زیاد است. کمی بعد دوباره امتحان کنید." },
});

const productBody = z.object({
  slug: z.string().min(2).max(120).optional(),
  title: z.string().min(2).max(200),
  subtitle: z.string().max(200).optional(),
  description: z.string().max(4000).optional(),
  longDescription: z.string().max(20000).optional(),
  price: z.coerce.number().int().nonnegative(),
  currency: z.string().max(8).optional(),
  inStock: z.boolean().optional(),
  imageUrl: z.string().max(1000).nullable().optional(),
  images: z.array(z.string().max(1000)).max(12).optional(),
  highlights: z.array(z.string().max(200)).max(12).optional(),
  specs: z
    .object({
      groups: z
        .array(
          z.object({
            title: z.string().max(120),
            items: z.array(
              z.object({
                key: z.string().max(120),
                value: z.string().max(500),
              })
            ),
          })
        )
        .optional(),
    })
    .optional(),
  warranty: z.string().max(200).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  reviewCount: z.coerce.number().int().nonnegative().optional(),
  featured: z.boolean().optional(),
  colorVariants: z
    .array(
      z.object({
        id: z.string().max(64).optional(),
        name: z.string().min(1).max(64),
        hex: z.string().max(32).optional(),
        price: z.coerce.number().int().nonnegative(),
        inStock: z.boolean().optional(),
        imageUrl: z.string().max(1000).nullable().optional(),
      })
    )
    .max(20)
    .optional(),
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

function serializeProduct(p) {
  return {
    ...serializeProductDetail(p),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function mapProductInput(parsed) {
  const data = {};
  if (parsed.title !== undefined) data.title = parsed.title;
  if (parsed.slug !== undefined) data.slug = parsed.slug;
  if (parsed.subtitle !== undefined) data.subtitle = parsed.subtitle;
  if (parsed.description !== undefined) data.description = parsed.description;
  if (parsed.longDescription !== undefined)
    data.longDescription = parsed.longDescription;
  if (parsed.price !== undefined) data.price = parsed.price;
  if (parsed.currency !== undefined) data.currency = parsed.currency;
  if (parsed.inStock !== undefined) data.inStock = parsed.inStock;
  if (parsed.imageUrl !== undefined) data.imageUrl = parsed.imageUrl;
  if (parsed.images !== undefined) data.images = JSON.stringify(parsed.images);
  if (parsed.highlights !== undefined)
    data.highlights = JSON.stringify(parsed.highlights);
  if (parsed.specs !== undefined) data.specs = JSON.stringify(parsed.specs);
  if (parsed.warranty !== undefined) data.warranty = parsed.warranty;
  if (parsed.rating !== undefined) data.rating = parsed.rating;
  if (parsed.reviewCount !== undefined) data.reviewCount = parsed.reviewCount;
  if (parsed.featured !== undefined) data.featured = parsed.featured;
  if (parsed.colorVariants !== undefined) {
    data.colorVariants = JSON.stringify(
      parsed.colorVariants.map((v, i) => ({
        id: (v.id || `color-${i + 1}`).toString().slice(0, 64),
        name: v.name,
        hex: v.hex || "#64748b",
        price: v.price,
        inStock: v.inStock ?? true,
        imageUrl: v.imageUrl || null,
      }))
    );
    if (parsed.colorVariants.length > 0 && parsed.price === undefined) {
      data.price = parsed.colorVariants[0].price;
    }
    if (
      parsed.colorVariants.length > 0 &&
      parsed.inStock === undefined
    ) {
      data.inStock = parsed.colorVariants.some((v) => v.inStock !== false);
    }
  }
  if (parsed.source !== undefined) data.source = parsed.source;
  if (parsed.category !== undefined) data.category = parsed.category;
  if (parsed.brand !== undefined) data.brand = parsed.brand;
  return data;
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

    const admin = await prisma.admin.findUnique({
      where: { username },
      include: { seller: true },
    });
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      const err = new Error("نام کاربری یا رمز عبور نادرست است");
      err.status = 401;
      throw err;
    }
    if (admin.isActive === false) {
      const shopHint = admin.seller?.name
        ? ` سوپرفروشنده «${admin.seller.name}»`
        : " سوپرفروشنده همان فروشگاه";
      const err = new Error(
        `حساب شما هنوز تأیید نشده است.${shopHint} باید نقش‌تان را تأیید کند.`
      );
      err.status = 403;
      throw err;
    }

    const token = await signAdminToken(admin.id, admin.role);
    setAdminCookie(res, token);
    res.json({
      ok: true,
      admin: serializeStaff(admin),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/register-options — public role picker for signup panel */
router.get("/register-options", async (_req, res, next) => {
  try {
    const shops = await listPublicShops();
    res.json({ ok: true, roles: publicRegisterRoles(), shops });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/register — self-serve staff / seller signup */
router.post("/register", registerLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        username: z.string().min(3).max(32),
        password: z.string().min(8).max(128),
        displayName: z.string().max(80).optional(),
        role: z.string().min(2).max(32),
        shopName: z.string().max(80).optional(),
        sellerId: z.string().max(64).optional(),
      })
      .parse(req.body);

    const admin = await registerPublicStaff(body);
    if (admin.pendingApproval) {
      return res.status(201).json({
        ok: true,
        pendingApproval: true,
        admin,
        message: admin.shopName
          ? `حساب ساخته شد. پس از تأیید سوپرفروشنده «${admin.shopName}» می‌توانید وارد شوید.`
          : "حساب ساخته شد و در انتظار تأیید سوپرفروشنده است.",
      });
    }
    const token = await signAdminToken(admin.id, admin.role);
    setAdminCookie(res, token);
    res.status(201).json({ ok: true, pendingApproval: false, admin });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = "نام کاربری، رمز و نقش را کامل وارد کنید";
    }
    next(err);
  }
});

/** GET /api/admin/staff */
router.get(
  "/staff",
  requireAdmin,
  requirePermission(PERMISSIONS.STAFF_MANAGE, PERMISSIONS.SHOP_STAFF_MANAGE),
  async (req, res, next) => {
    try {
      const staff = await listStaff(req.admin);
      res.json({ ok: true, staff, roles: roleCatalog(req.admin) });
    } catch (err) {
      next(err);
    }
  }
);

/** POST /api/admin/staff — platform or shop manager creates an account */
router.post(
  "/staff",
  requireAdmin,
  requirePermission(PERMISSIONS.STAFF_MANAGE, PERMISSIONS.SHOP_STAFF_MANAGE),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          username: z.string().min(3).max(32),
          password: z.string().min(8).max(128),
          displayName: z.string().max(80).optional(),
          role: z.string().min(2).max(32),
          shopName: z.string().max(80).optional(),
          sellerId: z.string().max(64).optional(),
          isActive: z.boolean().optional(),
        })
        .parse(req.body);
      const admin = await createManagedStaff(req.admin, body);
      res.status(201).json({ ok: true, admin });
    } catch (err) {
      if (err.name === "ZodError") {
        err.status = 400;
        err.message = "اطلاعات حساب کامل نیست";
      }
      next(err);
    }
  }
);

/** PATCH /api/admin/staff/:id */
router.patch(
  "/staff/:id",
  requireAdmin,
  requirePermission(PERMISSIONS.STAFF_MANAGE, PERMISSIONS.SHOP_STAFF_MANAGE),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          isActive: z.boolean().optional(),
          role: z.string().min(2).max(32).optional(),
          displayName: z.string().max(80).optional(),
        })
        .parse(req.body);
      const admin = await updateStaff(req.admin, req.params.id, body);
      res.json({ ok: true, admin });
    } catch (err) {
      if (err.name === "ZodError") {
        err.status = 400;
        err.message = "درخواست نامعتبر است";
      }
      next(err);
    }
  }
);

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
router.get("/meta", requireAdmin, requirePermission(PERMISSIONS.META_READ), (_req, res) => {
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
router.get("/products", requireAdmin, requirePermission(PERMISSIONS.PRODUCTS_READ), async (req, res, next) => {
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

/** GET /api/admin/external-offers — crawled / marketplace rows */
router.get(
  "/external-offers",
  requireAdmin,
  requirePermission(PERMISSIONS.EXTERNAL_READ),
  async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim();
      const take = Math.min(Number(req.query.limit) || 300, 500);
      const offers = await prisma.externalOffer.findMany({
        orderBy: { updatedAt: "desc" },
        take,
      });
      const filtered = q
        ? offers.filter((o) =>
            [o.title, o.brand, o.source, o.slug].some((s) =>
              String(s || "").includes(q)
            )
          )
        : offers;
      res.json({ ok: true, total: filtered.length, offers: filtered });
    } catch (err) {
      next(err);
    }
  }
);

/** POST /api/admin/products/reindex — rebuild all embeddings (+ Qdrant sync) */
router.post("/products/reindex", requireAdmin, requirePermission(PERMISSIONS.VECTORS_MANAGE), async (_req, res, next) => {
  try {
    const result = await ensureProductEmbeddings({ force: true });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/vectors/sync — push SQLite embeddings → Qdrant */
router.post("/vectors/sync", requireAdmin, requirePermission(PERMISSIONS.VECTORS_MANAGE), async (_req, res, next) => {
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
router.get("/vectors/status", requireAdmin, requirePermission(PERMISSIONS.VECTORS_MANAGE), async (_req, res, next) => {
  try {
    const status = await vectorStoreStatus();
    res.json({ ok: true, status });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/products/:id */
router.get("/products/:id", requireAdmin, requirePermission(PERMISSIONS.PRODUCTS_READ), async (req, res, next) => {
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
router.post("/products", requireAdmin, requirePermission(PERMISSIONS.PRODUCTS_WRITE), async (req, res, next) => {
  try {
    const body = productBody.parse(req.body);
    let slug = (body.slug || slugify(body.title)).trim();

    const clash = await prisma.product.findUnique({ where: { slug } });
    if (clash) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const mapped = mapProductInput(body);
    const product = await prisma.product.create({
      data: {
        slug,
        title: body.title,
        price: body.price,
        currency: body.currency || "IRT",
        inStock: body.inStock ?? true,
        source: body.source || "owned",
        description: body.description || "",
        subtitle: body.subtitle || "",
        longDescription: body.longDescription || "",
        warranty: body.warranty || "",
        imageUrl: body.imageUrl || null,
        images: mapped.images || JSON.stringify(body.imageUrl ? [body.imageUrl] : []),
        highlights: mapped.highlights || "[]",
        specs: mapped.specs || "{}",
        rating: body.rating ?? 0,
        reviewCount: body.reviewCount ?? 0,
        featured: body.featured ?? false,
        colorVariants: mapped.colorVariants || "[]",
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
router.patch("/products/:id", requireAdmin, requirePermission(PERMISSIONS.PRODUCTS_WRITE), async (req, res, next) => {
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
    const patchData = mapProductInput(body);

    if (body.slug !== undefined && body.slug !== existing.slug) {
      const clash = await prisma.product.findUnique({
        where: { slug: body.slug },
      });
      if (clash && clash.id !== existing.id) {
        const err = new Error("این slug قبلاً استفاده شده است");
        err.status = 409;
        throw err;
      }
      patchData.slug = body.slug;
    }

    // Invalidate embedding so it gets rebuilt
    patchData.embedding = null;
    patchData.embeddingModel = null;
    patchData.embeddingText = null;

    const product = await prisma.product.update({
      where: { id: existing.id },
      data: patchData,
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
router.delete("/products/:id", requireAdmin, requirePermission(PERMISSIONS.PRODUCTS_DELETE), async (req, res, next) => {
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
router.get("/orders", requireAdmin, requirePermission(PERMISSIONS.ORDERS_READ), async (_req, res, next) => {
  try {
    const { serializeOrder, ORDER_STATUS_META } = await import("./orders.js");
    const orders = await withUsers(
      await prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
    res.json({
      ok: true,
      statuses: ORDER_STATUS_META,
      orders: orders.map((o) => {
        const base = serializeOrder(o);
        const u = o.user;
        const name = u
          ? [u.firstName, u.lastName].filter(Boolean).join(" ").trim() ||
            (u.phone ? `کاربر ${String(u.phone).slice(-4)}` : null) ||
            u.email ||
            "کاربر"
          : "کاربر";
        return {
          ...base,
          customer: u
            ? {
                id: u.id,
                name,
                phone: u.phone || null,
                email: u.email || null,
                address: u.address || null,
              }
            : null,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/admin/orders/:id — advance / set order status */
router.patch("/orders/:id", requireAdmin, requirePermission(PERMISSIONS.ORDERS_UPDATE), async (req, res, next) => {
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

function publicAskerName(user) {
  if (!user) return "کاربر";
  const full = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  if (full) return full;
  if (user.phone) return `کاربر ${String(user.phone).slice(-4)}`;
  if (user.email) return String(user.email).split("@")[0];
  return "کاربر";
}

function serializeAdminReview(row) {
  return {
    id: row.id,
    rating: row.rating,
    body: row.body,
    createdAt: row.createdAt,
    user: {
      id: row.user.id,
      name: publicAskerName(row.user),
    },
  };
}

function serializeAdminQuestion(q) {
  return {
    id: q.id,
    body: q.body,
    createdAt: q.createdAt,
    product: q.product
      ? {
          id: q.product.id,
          slug: q.product.slug,
          title: q.product.title,
        }
      : undefined,
    user: {
      id: q.user.id,
      name: publicAskerName(q.user),
    },
    answers: (q.answers || []).map((a) => ({
      id: a.id,
      body: a.body,
      createdAt: a.createdAt,
      admin: a.admin
        ? { id: a.admin.id, username: a.admin.username }
        : null,
    })),
  };
}

/** GET /api/admin/products/:id/social — reviews + Q&A for one product */
router.get("/products/:id/social", requireAdmin, requirePermission(PERMISSIONS.QA_READ), async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
    });
    if (!product) {
      const err = new Error("کالا پیدا نشد");
      err.status = 404;
      throw err;
    }

    const [reviewRows, questionRows] = await Promise.all([
      prisma.productReview.findMany({
        where: { productId: product.id },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.productQuestion.findMany({
        where: { productId: product.id },
        include: {
          product: true,
          answers: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);
    const [reviews, questions] = await Promise.all([
      withUsers(reviewRows),
      hydrateQuestions(questionRows),
    ]);

    const unanswered = questions.filter((q) => (q.answers || []).length === 0)
      .length;

    res.json({
      ok: true,
      product: {
        id: product.id,
        slug: product.slug,
        title: product.title,
        rating: product.rating,
        reviewCount: product.reviewCount,
      },
      reviews: reviews.map(serializeAdminReview),
      questions: questions.map(serializeAdminQuestion),
      counts: {
        reviews: reviews.length,
        questions: questions.length,
        unanswered,
      },
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/questions — product Q&A inbox */
router.get("/questions", requireAdmin, requirePermission(PERMISSIONS.QA_READ), async (req, res, next) => {
  try {
    const unansweredOnly = String(req.query.unanswered || "") === "1";
    const productId = req.query.productId
      ? String(req.query.productId)
      : null;
    const questions = await hydrateQuestions(
      await prisma.productQuestion.findMany({
        where: productId ? { productId } : undefined,
        include: {
          product: true,
          answers: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );
    const rows = unansweredOnly
      ? questions.filter((q) => (q.answers || []).length === 0)
      : questions;

    res.json({
      ok: true,
      questions: rows.map(serializeAdminQuestion),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/reviews — product reviews inbox */
router.get("/reviews", requireAdmin, requirePermission(PERMISSIONS.REVIEWS_READ), async (req, res, next) => {
  try {
    const productId = req.query.productId
      ? String(req.query.productId)
      : null;
    const reviews = await withUsers(
      await prisma.productReview.findMany({
        where: productId ? { productId } : undefined,
        include: { product: true },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );

    res.json({
      ok: true,
      reviews: reviews.map((r) => ({
        ...serializeAdminReview(r),
        product: {
          id: r.product.id,
          slug: r.product.slug,
          title: r.product.title,
        },
      })),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/questions/:id/answers — admin replies */
router.post("/questions/:id/answers", requireAdmin, requirePermission(PERMISSIONS.QA_ANSWER), async (req, res, next) => {
  try {
    const question = await prisma.productQuestion.findUnique({
      where: { id: req.params.id },
    });
    if (!question) {
      const err = new Error("پرسش پیدا نشد");
      err.status = 404;
      throw err;
    }
    const body = z
      .object({
        body: z.string().trim().min(2).max(2000),
      })
      .parse(req.body);

    const answer = await prisma.productAnswer.create({
      data: {
        questionId: question.id,
        adminId: req.admin.id,
        body: body.body,
      },
    });

    res.status(201).json({
      ok: true,
      answer: {
        id: answer.id,
        body: answer.body,
        createdAt: answer.createdAt,
        admin: {
          id: req.admin.id,
          username: req.admin.username,
        },
      },
    });
  } catch (err) {
    if (err.name === "ZodError") {
      err.status = 400;
      err.message = "متن پاسخ معتبر نیست";
    }
    next(err);
  }
});

export default router;
