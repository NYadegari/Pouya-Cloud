import "dotenv/config";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import path from "path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemas = ["users", "catalog", "external", "orders"];
const action = process.argv[2] || "generate";

const defaults = {
  USERS_DATABASE_URL: "file:../data/users.db",
  CATALOG_DATABASE_URL: "file:../data/catalog.db",
  EXTERNAL_DATABASE_URL: "file:../data/external.db",
  ORDERS_DATABASE_URL: "file:../data/orders.db",
};
for (const [key, value] of Object.entries(defaults)) {
  if (!process.env[key]) process.env[key] = value;
}

if (!["generate", "push", "setup"].includes(action)) {
  console.error("Usage: node scripts/prisma-all.js generate|push|setup");
  process.exit(1);
}

const cmds =
  action === "setup"
    ? ["generate", "db push"]
    : [action === "push" ? "db push" : "generate"];

for (const name of schemas) {
  for (const cmd of cmds) {
    const parts = cmd.split(" ");
    const schema = path.join(root, "prisma", name, "schema.prisma");
    console.log(`\n▸ prisma ${cmd} — ${name}`);
    const res = spawnSync("npx", ["prisma", ...parts, "--schema", schema], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
    if (res.status !== 0) process.exit(res.status || 1);
  }
}
