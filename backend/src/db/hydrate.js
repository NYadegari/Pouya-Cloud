import { usersDb, catalogDb } from "../db.js";

function asMap(rows) {
  return new Map((rows || []).map((r) => [r.id, r]));
}

const missingUser = (id) => ({
  id,
  firstName: null,
  lastName: null,
  phone: null,
  email: null,
});

export async function usersByIds(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await usersDb.user.findMany({ where: { id: { in: uniq } } });
  return asMap(rows);
}

export async function staffByIds(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await usersDb.admin.findMany({ where: { id: { in: uniq } } });
  return asMap(rows);
}

export async function productsByIds(ids) {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await catalogDb.product.findMany({
    where: { id: { in: uniq } },
  });
  return asMap(rows);
}

export async function withUsers(rows, field = "userId") {
  const map = await usersByIds((rows || []).map((r) => r[field]));
  return (rows || []).map((r) => ({
    ...r,
    user: map.get(r[field]) || missingUser(r[field]),
  }));
}

export async function withStaff(rows, field = "adminId") {
  const map = await staffByIds((rows || []).map((r) => r[field]));
  return (rows || []).map((r) => ({
    ...r,
    admin: map.get(r[field]) || null,
  }));
}

export async function withProducts(rows, field = "productId") {
  const map = await productsByIds((rows || []).map((r) => r[field]));
  return (rows || []).map((r) => ({
    ...r,
    product: map.get(r[field]) || null,
  }));
}

/** Attach User + Admin onto catalog Q&A rows (product may already be included). */
export async function hydrateQuestions(questions) {
  const withUser = await withUsers(questions, "userId");
  const needProduct = withUser.some((q) => !q.product);
  const productMap = needProduct
    ? await productsByIds(withUser.map((q) => q.productId))
    : null;
  const adminIds = withUser.flatMap((q) =>
    (q.answers || []).map((a) => a.adminId)
  );
  const staffMap = await staffByIds(adminIds);
  return withUser.map((q) => ({
    ...q,
    product: q.product || productMap?.get(q.productId) || null,
    answers: (q.answers || []).map((a) => ({
      ...a,
      admin: staffMap.get(a.adminId) || null,
    })),
  }));
}

export const withQuestionGraph = hydrateQuestions;
