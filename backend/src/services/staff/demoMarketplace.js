/**
 * Demo marketplace seed: multi-shop staff, product attribution, Q&A/reviews.
 * Passwords are intentional for local/dev demos and shown in the staff roster UI.
 */
import { prisma } from "../../db.js";
import { hashPassword } from "../../middleware/adminAuth.js";

/** Canonical demo logins (username → plaintext password). */
export const DEMO_STAFF_ROSTER = [
  {
    username: "superadmin",
    password: "PouyaSuperAdmin1404",
    role: "superadmin",
    displayName: "سوپرادمین",
    shopSlug: null,
  },
  {
    username: "admin",
    password: "PouyaAdmin1404",
    role: "admin",
    displayName: "ادمین پلتفرم",
    shopSlug: null,
  },
  {
    username: "ops",
    password: "PouyaOps1404",
    role: "ops",
    displayName: "اپراتور پلتفرم",
    shopSlug: null,
  },
  {
    username: "ss_apple",
    password: "PouyaAppleSS1404",
    role: "super_seller",
    displayName: "رضا کریمی · سوپرفروشنده اپل",
    shopSlug: "apple-store",
  },
  {
    username: "seller_apple",
    password: "PouyaAppleSeller1404",
    role: "seller",
    displayName: "مینا احمدی · فروشنده اپل",
    shopSlug: "apple-store",
  },
  {
    username: "seller_apple2",
    password: "PouyaAppleSeller21404",
    role: "seller",
    displayName: "پارسا نوری · فروشنده اپل",
    shopSlug: "apple-store",
  },
  {
    username: "support_apple",
    password: "PouyaAppleSupport1404",
    role: "support",
    displayName: "سارا موسوی · پشتیبان اپل",
    shopSlug: "apple-store",
  },
  {
    username: "ss_samsung",
    password: "PouyaSamsungSS1404",
    role: "super_seller",
    displayName: "علی رضایی · سوپرفروشنده سامسونگ",
    shopSlug: "samsung-hub",
  },
  {
    username: "seller_samsung",
    password: "PouyaSamsungSeller1404",
    role: "seller",
    displayName: "نگار حسینی · فروشنده سامسونگ",
    shopSlug: "samsung-hub",
  },
  {
    username: "support_samsung",
    password: "PouyaSamsungSupport1404",
    role: "support",
    displayName: "امیر کاظمی · پشتیبان سامسونگ",
    shopSlug: "samsung-hub",
  },
  {
    username: "ss_xiaomi",
    password: "PouyaXiaomiSS1404",
    role: "super_seller",
    displayName: "حسین مهدوی · سوپرفروشنده شیائومی",
    shopSlug: "xiaomi-center",
  },
  {
    username: "seller_xiaomi",
    password: "PouyaXiaomiSeller1404",
    role: "seller",
    displayName: "فاطمه جعفری · فروشنده شیائومی",
    shopSlug: "xiaomi-center",
  },
  {
    username: "support_xiaomi",
    password: "PouyaXiaomiSupport1404",
    role: "support",
    displayName: "یاسین مرادی · پشتیبان شیائومی",
    shopSlug: "xiaomi-center",
  },
  {
    username: "superseller",
    password: "PouyaSuperSeller1404",
    role: "super_seller",
    displayName: "سوپرفروشنده فروشگاه نمونه",
    shopSlug: "demo-shop",
  },
  {
    username: "seller",
    password: "PouyaSeller1404",
    role: "seller",
    displayName: "فروشنده فروشگاه نمونه",
    shopSlug: "demo-shop",
  },
  {
    username: "support",
    password: "PouyaSupport1404",
    role: "support",
    displayName: "پشتیبان فروشگاه نمونه",
    shopSlug: "demo-shop",
  },
];

const SHOPS = [
  { slug: "apple-store", name: "فروشگاه اپل پویا", brands: ["Apple"] },
  { slug: "samsung-hub", name: "هاب سامسونگ", brands: ["Samsung"] },
  { slug: "xiaomi-center", name: "مرکز شیائومی", brands: ["Xiaomi"] },
  {
    slug: "demo-shop",
    name: "فروشگاه نمونه پویا",
    brands: ["*"],
  },
];

const DEMO_CUSTOMERS = [
  {
    phone: "09121110001",
    firstName: "مریم",
    lastName: "کاظمی",
    email: "maryam.demo@pouya.local",
  },
  {
    phone: "09121110002",
    firstName: "بهرام",
    lastName: "نظری",
    email: "bahram.demo@pouya.local",
  },
  {
    phone: "09121110003",
    firstName: "لیلا",
    lastName: "صالحی",
    email: "leila.demo@pouya.local",
  },
  {
    phone: "09121110004",
    firstName: "کیان",
    lastName: "فرهادی",
    email: "kian.demo@pouya.local",
  },
  {
    phone: "09121110005",
    firstName: "نسترن",
    lastName: "ابراهیمی",
    email: "nastaran.demo@pouya.local",
  },
];

async function ensureShop({ slug, name }) {
  let shop = await prisma.seller.findUnique({ where: { slug } });
  if (!shop) {
    shop = await prisma.seller.create({
      data: { slug, name, isActive: true },
    });
  } else if (shop.name !== name || shop.isActive === false) {
    shop = await prisma.seller.update({
      where: { id: shop.id },
      data: { name, isActive: true },
    });
  }
  return shop;
}

async function upsertStaff({
  username,
  password,
  role,
  displayName,
  sellerId,
}) {
  const existing = await prisma.admin.findUnique({ where: { username } });
  if (existing) {
    const data = {
      role,
      displayName,
      isActive: true,
      sellerId: sellerId || null,
    };
    await prisma.admin.update({ where: { id: existing.id }, data });
    return { username, role, created: false, id: existing.id };
  }
  const row = await prisma.admin.create({
    data: {
      username,
      passwordHash: hashPassword(password),
      role,
      displayName,
      isActive: true,
      sellerId: sellerId || null,
    },
  });
  return { username, role, created: true, id: row.id };
}

async function ensureCustomers() {
  const out = [];
  for (const c of DEMO_CUSTOMERS) {
    let user = await prisma.user.findUnique({ where: { phone: c.phone } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          phone: c.phone,
          email: c.email,
          firstName: c.firstName,
          lastName: c.lastName,
          address: "تهران، خیابان ولیعصر، پلاک ۱۲",
          postalCode: "1590000000",
        },
      });
    }
    out.push(user);
  }
  return out;
}

function shopIdForBrand(brand, shopsBySlug) {
  const b = String(brand || "").trim();
  if (b === "Apple") return shopsBySlug["apple-store"]?.id;
  if (b === "Samsung") return shopsBySlug["samsung-hub"]?.id;
  if (b === "Xiaomi") return shopsBySlug["xiaomi-center"]?.id;
  return shopsBySlug["demo-shop"]?.id;
}

async function attributeProducts(shopsBySlug) {
  const products = await prisma.product.findMany({
    select: { id: true, brand: true, sellerId: true },
  });
  let updated = 0;
  for (const p of products) {
    const sellerId = shopIdForBrand(p.brand, shopsBySlug);
    if (!sellerId || p.sellerId === sellerId) continue;
    await prisma.product.update({
      where: { id: p.id },
      data: { sellerId },
    });
    updated += 1;
  }
  return { total: products.length, updated };
}

async function seedSocial({ customers, staffByUsername, shopsBySlug }) {
  const existingReviews = await prisma.productReview.count();
  if (existingReviews >= 12) {
    return { skipped: true, reviews: existingReviews };
  }

  const products = await prisma.product.findMany({
    where: { source: "owned" },
    orderBy: { featured: "desc" },
    take: 24,
    select: { id: true, title: true, brand: true, sellerId: true },
  });
  if (!products.length) return { skipped: true, reviews: 0 };

  const reviewBodies = [
    "کیفیت ساخت عالی بود و بسته‌بندی سالم رسید.",
    "نسبت به قیمت ارزش خرید دارد؛ پیشنهاد می‌کنم.",
    "ارسال سریع بود؛ فقط رنگ کمی با عکس فرق داشت.",
    "برای کار روزمره عالی است و باتری خوب دوام می‌آورد.",
    "پشتیبانی فروشگاه پاسخگو بود و سوالاتم را جواب دادند.",
  ];
  const questionBodies = [
    "آیا گارانتی ۱۸ ماهه شامل آسیب فیزیکی هم می‌شود؟",
    "موجودی رنگ مشکی کی دوباره شارژ می‌شود؟",
    "همراه محصول شارژر اصلی داخل جعبه هست؟",
    "برای استفاده دانشجویی مناسب است؟",
  ];
  const answerBodies = [
    "بله، شرایط گارانتی مطابق کارت گارانتی داخل جعبه است؛ آسیب فیزیکی معمولاً پوشش داده نمی‌شود.",
    "به‌زودی موجود می‌شود؛ اگر آلارم موجودی بگذارید خبرتان می‌کنیم.",
    "بسته به مدل متفاوت است؛ جزئیات جعبه در مشخصات کالا آمده است.",
    "برای استفاده روزمره و دانشجویی گزینه‌ای مناسب است.",
  ];

  let reviews = 0;
  let questions = 0;
  let answers = 0;

  for (let i = 0; i < products.length; i++) {
    const product = products[i];
    const customer = customers[i % customers.length];
    const rating = 3 + ((i * 7) % 3); // 3–5
    const body = reviewBodies[i % reviewBodies.length];

    const already = await prisma.productReview.findFirst({
      where: { productId: product.id, userId: customer.id },
    });
    if (!already) {
      await prisma.productReview.create({
        data: {
          productId: product.id,
          userId: customer.id,
          rating,
          body,
        },
      });
      reviews += 1;
    }

    if (i % 2 === 0) {
      const qBody = questionBodies[i % questionBodies.length];
      let question = await prisma.productQuestion.findFirst({
        where: { productId: product.id, userId: customer.id, body: qBody },
        include: { answers: true },
      });
      if (!question) {
        question = await prisma.productQuestion.create({
          data: {
            productId: product.id,
            userId: customer.id,
            body: qBody,
          },
          include: { answers: true },
        });
        questions += 1;
      }

      if (!(question.answers || []).length) {
        const shopSlug =
          Object.entries(shopsBySlug).find(
            ([, s]) => s.id === product.sellerId
          )?.[0] || "demo-shop";
        const adminId =
          (shopSlug === "apple-store" && staffByUsername.support_apple?.id) ||
          (shopSlug === "samsung-hub" && staffByUsername.support_samsung?.id) ||
          (shopSlug === "xiaomi-center" &&
            staffByUsername.support_xiaomi?.id) ||
          staffByUsername.support?.id ||
          staffByUsername.seller?.id;

        if (adminId) {
          await prisma.productAnswer.create({
            data: {
              questionId: question.id,
              adminId,
              body: answerBodies[i % answerBodies.length],
            },
          });
          answers += 1;
        }
      }
    }
  }

  // Refresh denormalized rating/reviewCount on touched products
  for (const product of products) {
    const rows = await prisma.productReview.findMany({
      where: { productId: product.id },
      select: { rating: true },
    });
    if (!rows.length) continue;
    const avg =
      rows.reduce((s, r) => s + Number(r.rating || 0), 0) / rows.length;
    await prisma.product.update({
      where: { id: product.id },
      data: {
        rating: Math.round(avg * 10) / 10,
        reviewCount: rows.length,
      },
    });
  }

  return { skipped: false, reviews, questions, answers };
}

/**
 * Ensure multi-shop staff, attribute catalog products, seed social demo data.
 */
export async function ensureDemoMarketplace() {
  const shopsBySlug = {};
  for (const shop of SHOPS) {
    shopsBySlug[shop.slug] = await ensureShop(shop);
  }

  const staffByUsername = {};
  const createdStaff = [];
  for (const row of DEMO_STAFF_ROSTER) {
    const sellerId = row.shopSlug ? shopsBySlug[row.shopSlug]?.id : null;
    const result = await upsertStaff({
      username: row.username,
      password: row.password,
      role: row.role,
      displayName: row.displayName,
      sellerId,
    });
    staffByUsername[row.username] = result;
    if (result.created) createdStaff.push(`${row.username} (${row.role})`);
  }

  const attribution = await attributeProducts(shopsBySlug);
  const customers = await ensureCustomers();
  const social = await seedSocial({
    customers,
    staffByUsername,
    shopsBySlug,
  });

  return {
    seeded: createdStaff.length > 0 || attribution.updated > 0 || !social.skipped,
    createdStaff,
    attribution,
    social,
    shops: Object.values(shopsBySlug).map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
    })),
  };
}

/** Roster for admin/superadmin UI (includes plaintext demo passwords). */
export async function listDemoStaffRoster() {
  const passwordByUser = Object.fromEntries(
    DEMO_STAFF_ROSTER.map((r) => [r.username, r.password])
  );
  const rows = await prisma.admin.findMany({
    orderBy: [{ role: "asc" }, { username: "asc" }],
    include: { seller: true },
  });
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.username,
    role: row.role,
    isActive: row.isActive !== false,
    shopId: row.sellerId,
    shopName: row.seller?.name || null,
    shopSlug: row.seller?.slug || null,
    password: passwordByUser[row.username] || null,
    isDemoAccount: Boolean(passwordByUser[row.username]),
  }));
}

export async function sellersByIds(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await prisma.seller.findMany({
    where: { id: { in: uniq } },
    select: { id: true, name: true, slug: true },
  });
  return new Map(rows.map((r) => [r.id, r]));
}
