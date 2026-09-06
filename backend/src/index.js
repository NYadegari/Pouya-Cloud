import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { guestSession } from "./middleware/guestSession.js";
import { optionalAuth } from "./middleware/auth.js";
import { optionalAdmin, ensureAdminSeed } from "./middleware/adminAuth.js";
import { ensureCatalogSeed } from "./services/catalog/seed.js";
import { ensureDemoMarketplace } from "./services/staff/demoMarketplace.js";
import { ensureProductEmbeddings, warmVectorStore } from "./services/rag/embeddingService.js";
import authRoutes from "./routes/auth.js";
import meRoutes from "./routes/me.js";
import eventsRoutes from "./routes/events.js";
import ordersRoutes from "./routes/orders.js";
import customOrdersRoutes from "./routes/customOrders.js";
import alertsRoutes from "./routes/alerts.js";
import catalogRoutes from "./routes/catalog.js";
import productSocialRoutes from "./routes/productSocial.js";
import feedRoutes from "./routes/feed.js";
import homeRoutes from "./routes/home.js";
import adminRoutes from "./routes/admin.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const allowedOrigins = (
  process.env.FRONTEND_ORIGIN ||
  "http://localhost:3000,http://127.0.0.1:3000"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(requestOrigin, callback) {
      if (!requestOrigin || allowedOrigins.includes(requestOrigin)) {
        callback(null, requestOrigin || allowedOrigins[0]);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "pouya-cloud-api",
    databases: ["users", "catalog", "external", "orders"],
  });
});

app.use(guestSession);
app.use(optionalAuth);
app.use(optionalAdmin);

// Phase 3 — auth & identity
app.use("/api/auth", authRoutes);
app.use("/api/me", meRoutes);
app.use("/api/events", eventsRoutes);

// Phase 4 — public surfaces
app.use("/api/catalog", catalogRoutes);
app.use("/api/catalog", productSocialRoutes);
app.use("/api/feed", feedRoutes);
app.use("/api/home", homeRoutes);

// Phase 4 — protected / soft-gated
app.use("/api/orders", ordersRoutes);
app.use("/api/custom-orders", customOrdersRoutes);
app.use("/api/alerts", alertsRoutes);

// Admin panel API
app.use("/api/admin", adminRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || "Internal server error",
    details: err.details || undefined,
  });
});

async function boot() {
  try {
    const seed = await ensureCatalogSeed();
    if (seed.seeded) {
      console.log(`Catalog seed: inserted ${seed.count} sample products`);
    }
  } catch (err) {
    console.error("Catalog seed failed:", err.message);
  }

  try {
    const admin = await ensureAdminSeed();
    if (admin.seeded) {
      console.log(
        `Staff seed: created ${admin.created?.join(", ") || admin.username}`
      );
    }
  } catch (err) {
    console.error("Admin seed failed:", err.message);
  }

  try {
    const demo = await ensureDemoMarketplace();
    if (demo.seeded) {
      console.log(
        `Demo marketplace: shops=${demo.shops?.length || 0}, staff+=${demo.createdStaff?.length || 0}, products linked=${demo.attribution?.updated || 0}, social=${JSON.stringify(demo.social)}`
      );
    }
  } catch (err) {
    console.error("Demo marketplace seed failed:", err.message);
  }

  try {
    await warmVectorStore();
  } catch (err) {
    console.error("Vector store warm-up failed:", err.message);
  }

  try {
    const emb = await ensureProductEmbeddings();
    console.log(
      `Embeddings: ${emb.updated} updated / ${emb.total} total (${emb.model}) [${emb.vectorStore || "sqlite"}]`
    );
  } catch (err) {
    console.error("Embedding sync failed:", err.message);
  }

  app.listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}

boot();
