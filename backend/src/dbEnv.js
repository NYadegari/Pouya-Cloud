/** SQLite URLs are resolved relative to each schema file under prisma/<name>/. */
process.env.USERS_DATABASE_URL ||= "file:../data/users.db";
process.env.CATALOG_DATABASE_URL ||= "file:../data/catalog.db";
process.env.EXTERNAL_DATABASE_URL ||= "file:../data/external.db";
process.env.ORDERS_DATABASE_URL ||= "file:../data/orders.db";
