import "./dbEnv.js";
import { PrismaClient as UsersClient } from "./generated/users/index.js";
import { PrismaClient as CatalogClient } from "./generated/catalog/index.js";
import { PrismaClient as ExternalClient } from "./generated/external/index.js";
import { PrismaClient as OrdersClient } from "./generated/orders/index.js";

export const usersDb = new UsersClient();
export const catalogDb = new CatalogClient();
export const externalDb = new ExternalClient();
export const ordersDb = new OrdersClient();

/**
 * Compatibility facade so existing `prisma.user` / `prisma.product` calls
 * hit the correct physical database.
 */
export const prisma = {
  user: usersDb.user,
  authSession: usersDb.authSession,
  digitalProfile: usersDb.digitalProfile,
  behaviorEvent: usersDb.behaviorEvent,
  otpChallenge: usersDb.otpChallenge,
  alert: usersDb.alert,
  admin: usersDb.admin,
  seller: usersDb.seller,
  sellerApplication: usersDb.sellerApplication,

  product: catalogDb.product,
  productReview: catalogDb.productReview,
  productQuestion: catalogDb.productQuestion,
  productAnswer: catalogDb.productAnswer,

  externalOffer: externalDb.externalOffer,

  order: ordersDb.order,
  customOrderRequest: ordersDb.customOrderRequest,

  $transaction: (...args) => usersDb.$transaction(...args),
  $disconnect: () => disconnectAll(),
};

export async function disconnectAll() {
  await Promise.all([
    usersDb.$disconnect(),
    catalogDb.$disconnect(),
    externalDb.$disconnect(),
    ordersDb.$disconnect(),
  ]);
}
