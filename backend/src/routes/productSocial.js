import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { withUsers, hydrateQuestions } from "../db/hydrate.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function publicName(user) {
  const full = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  if (full) return full;
  if (user.phone) return `کاربر ${String(user.phone).slice(-4)}`;
  if (user.email) return String(user.email).split("@")[0];
  return "کاربر";
}

async function findProduct(idOrSlug) {
  return (
    (await prisma.product.findUnique({ where: { slug: idOrSlug } })) ||
    (await prisma.product.findUnique({ where: { id: idOrSlug } }))
  );
}

async function refreshProductRating(productId) {
  const agg = await prisma.productReview.aggregate({
    where: { productId },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const reviewCount = agg._count._all || 0;
  const rating =
    reviewCount > 0
      ? Math.round((agg._avg.rating || 0) * 10) / 10
      : 0;
  await prisma.product.update({
    where: { id: productId },
    data: { rating, reviewCount },
  });
  return { rating, reviewCount };
}

function serializeReview(row) {
  return {
    id: row.id,
    rating: row.rating,
    body: row.body,
    createdAt: row.createdAt,
    user: {
      id: row.user.id,
      name: publicName(row.user),
    },
  };
}

function serializeQuestion(row) {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.createdAt,
    user: {
      id: row.user.id,
      name: publicName(row.user),
    },
    answers: (row.answers || []).map((a) => ({
      id: a.id,
      body: a.body,
      createdAt: a.createdAt,
      fromAdmin: true,
      user: {
        id: a.admin?.id || "admin",
        name: a.admin?.username
          ? `پشتیبانی (${a.admin.username})`
          : "پشتیبانی پویا کلود",
      },
    })),
  };
}

/** GET /api/catalog/products/:idOrSlug/reviews */
router.get("/products/:idOrSlug/reviews", async (req, res, next) => {
  try {
    const product = await findProduct(req.params.idOrSlug);
    if (!product) {
      const err = new Error("Product not found");
      err.status = 404;
      throw err;
    }
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const reviews = await withUsers(
      await prisma.productReview.findMany({
        where: { productId: product.id },
        orderBy: { createdAt: "desc" },
        take: limit,
      })
    );
    res.json({
      ok: true,
      productId: product.id,
      rating: product.rating,
      reviewCount: product.reviewCount,
      reviews: reviews.map(serializeReview),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/catalog/products/:idOrSlug/reviews — auth required */
router.post(
  "/products/:idOrSlug/reviews",
  requireAuth,
  async (req, res, next) => {
    try {
      const product = await findProduct(req.params.idOrSlug);
      if (!product) {
        const err = new Error("Product not found");
        err.status = 404;
        throw err;
      }
      const body = z
        .object({
          rating: z.coerce.number().int().min(1).max(5),
          body: z.string().trim().min(3).max(2000),
        })
        .parse(req.body);

      const existing = await prisma.productReview.findFirst({
        where: { productId: product.id, userId: req.user.id },
      });
      let review;
      if (existing) {
        review = {
          ...(await prisma.productReview.update({
            where: { id: existing.id },
            data: { rating: body.rating, body: body.body },
          })),
          user: req.user,
        };
      } else {
        review = {
          ...(await prisma.productReview.create({
            data: {
              productId: product.id,
              userId: req.user.id,
              rating: body.rating,
              body: body.body,
            },
          })),
          user: req.user,
        };
      }

      const stats = await refreshProductRating(product.id);
      res.status(existing ? 200 : 201).json({
        ok: true,
        review: serializeReview(review),
        rating: stats.rating,
        reviewCount: stats.reviewCount,
        updated: Boolean(existing),
      });
    } catch (err) {
      if (err.name === "ZodError") {
        err.status = 400;
        err.message = "امتیاز ۱ تا ۵ و متن دیدگاه لازم است";
      }
      next(err);
    }
  }
);

/** GET /api/catalog/products/:idOrSlug/questions */
router.get("/products/:idOrSlug/questions", async (req, res, next) => {
  try {
    const product = await findProduct(req.params.idOrSlug);
    if (!product) {
      const err = new Error("Product not found");
      err.status = 404;
      throw err;
    }
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const questions = await hydrateQuestions(
      await prisma.productQuestion.findMany({
        where: { productId: product.id },
        include: {
          answers: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      })
    );
    res.json({
      ok: true,
      productId: product.id,
      questions: questions.map(serializeQuestion),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/catalog/products/:idOrSlug/questions — auth required */
router.post(
  "/products/:idOrSlug/questions",
  requireAuth,
  async (req, res, next) => {
    try {
      const product = await findProduct(req.params.idOrSlug);
      if (!product) {
        const err = new Error("Product not found");
        err.status = 404;
        throw err;
      }
      const body = z
        .object({
          body: z.string().trim().min(5).max(1000),
        })
        .parse(req.body);

      const question = {
        ...(await prisma.productQuestion.create({
          data: {
            productId: product.id,
            userId: req.user.id,
            body: body.body,
          },
        })),
        user: req.user,
        answers: [],
      };

      res.status(201).json({
        ok: true,
        question: serializeQuestion(question),
      });
    } catch (err) {
      if (err.name === "ZodError") {
        err.status = 400;
        err.message = "متن پرسش معتبر نیست";
      }
      next(err);
    }
  }
);

export default router;
