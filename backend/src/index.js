import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { guestSession } from "./middleware/guestSession.js";
import { optionalAuth } from "./middleware/auth.js";
import authRoutes from "./routes/auth.js";
import meRoutes from "./routes/me.js";
import eventsRoutes from "./routes/events.js";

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
  res.json({ ok: true, service: "pouya-cloud-api" });
});

app.use(guestSession);
app.use(optionalAuth);

app.use("/api/auth", authRoutes);
app.use("/api/me", meRoutes);
app.use("/api/events", eventsRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || "Internal server error",
    details: err.details || undefined,
  });
});

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
