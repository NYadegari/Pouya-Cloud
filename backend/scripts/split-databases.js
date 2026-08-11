/**
 * One-time copy from prisma/dev.db (monolith) into the four databases.
 */
import "dotenv/config";
import { existsSync } from "fs";
import { spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.MONOLITH_DATABASE_URL =
  process.env.MONOLITH_DATABASE_URL || "file:../dev.db";
process.env.USERS_DATABASE_URL ||= "file:../data/users.db";
process.env.CATALOG_DATABASE_URL ||= "file:../data/catalog.db";
process.env.EXTERNAL_DATABASE_URL ||= "file:../data/external.db";
process.env.ORDERS_DATABASE_URL ||= "file:../data/orders.db";

const monolithFile = path.join(root, "prisma/dev.db");
if (!existsSync(monolithFile)) {
  console.log("No prisma/dev.db — nothing to split. Run seed on empty DBs instead.");
  process.exit(0);
}

const gen = spawnSync(
  "npx",
  [
    "prisma",
    "generate",
    "--schema",
    path.join(root, "prisma/monolith/schema.prisma"),
  ],
  { cwd: root, stdio: "inherit", env: process.env }
);
if (gen.status !== 0) process.exit(gen.status || 1);

const { PrismaClient: Mono } = await import("../src/generated/monolith/index.js");
const { usersDb, catalogDb, externalDb, ordersDb, disconnectAll } = await import(
  "../src/db.js"
);

async function allOf(fn, label) {
  try {
    return await fn();
  } catch (err) {
    console.warn(`skip ${label}:`, err.message);
    return [];
  }
}

function copyFields(row, keys) {
  const out = {};
  for (const k of keys) {
    if (row[k] !== undefined) out[k] = row[k];
  }
  return out;
}

async function upsertMany(delegate, rows, pick) {
  let n = 0;
  for (const row of rows) {
    const data = pick(row);
    await delegate.upsert({
      where: { id: data.id },
      create: data,
      update: data,
    });
    n += 1;
  }
  return n;
}

const old = new Mono();
try {
  const users = await old.user.findMany();
  console.log("users", await upsertMany(usersDb.user, users, (u) =>
    copyFields(u, [
      "id", "email", "phone", "firstName", "lastName", "address",
      "postalCode", "landline", "createdAt", "updatedAt",
    ])
  ));

  const sessions = await old.authSession.findMany();
  console.log("sessions", await upsertMany(usersDb.authSession, sessions, (s) =>
    copyFields(s, [
      "id", "userId", "jti", "userAgent", "ip", "createdAt",
      "lastSeenAt", "revokedAt", "expiresAt",
    ])
  ));

  const profiles = await old.digitalProfile.findMany();
  console.log("profiles", await upsertMany(usersDb.digitalProfile, profiles, (p) =>
    copyFields(p, [
      "id", "sessionId", "userId", "preferences", "affinityScores",
      "createdAt", "updatedAt",
    ])
  ));

  const events = await old.behaviorEvent.findMany();
  console.log("events", await upsertMany(usersDb.behaviorEvent, events, (e) =>
    copyFields(e, [
      "id", "type", "payload", "occurredAt", "sessionHint",
      "userId", "profileId",
    ])
  ));

  const otps = await old.otpChallenge.findMany();
  console.log("otp", await upsertMany(usersDb.otpChallenge, otps, (o) =>
    copyFields(o, [
      "id", "channel", "destination", "codeHash", "attempts",
      "expiresAt", "consumedAt", "createdAt",
    ])
  ));

  const alerts = await old.alert.findMany();
  console.log("alerts", await upsertMany(usersDb.alert, alerts, (a) =>
    copyFields(a, [
      "id", "userId", "sessionId", "title", "criteria", "status",
      "notifyEmail", "notifySms", "activatedAt", "createdAt", "updatedAt",
    ])
  ));

  const admins = await old.admin.findMany();
  console.log("staff", await upsertMany(usersDb.admin, admins, (a) =>
    copyFields(a, [
      "id", "username", "passwordHash", "role", "displayName",
      "isActive", "createdAt", "updatedAt",
    ])
  ));

  const products = await old.product.findMany();
  const internal = products.filter((p) => p.source !== "external");
  const external = products.filter((p) => p.source === "external");

  console.log("catalog products", await upsertMany(catalogDb.product, internal, (p) =>
    copyFields(p, [
      "id", "slug", "title", "subtitle", "description", "longDescription",
      "price", "currency", "inStock", "imageUrl", "images", "highlights",
      "specs", "warranty", "rating", "reviewCount", "featured", "colorVariants",
      "source", "category", "brand", "embedding", "embeddingModel",
      "embeddingText", "createdAt", "updatedAt",
    ])
  ));

  let extN = 0;
  for (const p of external) {
    await externalDb.externalOffer.upsert({
      where: { id: p.id },
      create: {
        id: p.id,
        source: p.source || "external",
        externalId: p.slug,
        slug: p.slug,
        externalUrl: "",
        title: p.title,
        subtitle: p.subtitle || "",
        description: p.description || "",
        price: p.price,
        currency: p.currency,
        inStock: p.inStock,
        imageUrl: p.imageUrl,
        images: p.images,
        category: p.category,
        brand: p.brand,
        embedding: p.embedding,
        embeddingModel: p.embeddingModel,
        embeddingText: p.embeddingText,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      },
      update: { title: p.title, price: p.price },
    });
    extN += 1;
  }
  console.log("external offers", extN);

  const internalIds = new Set(internal.map((p) => p.id));
  const reviews = (await old.productReview.findMany()).filter((r) =>
    internalIds.has(r.productId)
  );
  console.log("reviews", await upsertMany(catalogDb.productReview, reviews, (r) =>
    copyFields(r, [
      "id", "productId", "userId", "rating", "body", "createdAt", "updatedAt",
    ])
  ));

  const questions = (await old.productQuestion.findMany()).filter((q) =>
    internalIds.has(q.productId)
  );
  console.log("questions", await upsertMany(catalogDb.productQuestion, questions, (q) =>
    copyFields(q, [
      "id", "productId", "userId", "body", "createdAt", "updatedAt",
    ])
  ));

  const questionIds = new Set(questions.map((q) => q.id));
  const answers = (
    await allOf(() => old.productAnswer.findMany(), "answers")
  ).filter((a) => questionIds.has(a.questionId) && a.adminId);
  console.log("answers", await upsertMany(catalogDb.productAnswer, answers, (a) =>
    copyFields(a, [
      "id", "questionId", "adminId", "body", "createdAt", "updatedAt",
    ])
  ));

  const orders = await old.order.findMany();
  console.log("orders", await upsertMany(ordersDb.order, orders, (o) =>
    copyFields(o, [
      "id", "userId", "status", "total", "currency", "items", "note",
      "createdAt", "updatedAt",
    ])
  ));

  const custom = await old.customOrderRequest.findMany();
  console.log("custom orders", await upsertMany(ordersDb.customOrderRequest, custom, (c) =>
    copyFields(c, [
      "id", "userId", "title", "description", "constraints", "status",
      "createdAt", "updatedAt",
    ])
  ));

  console.log("Split migration done.");
} finally {
  await old.$disconnect();
  await disconnectAll();
}
