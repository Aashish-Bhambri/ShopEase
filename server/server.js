// server.js
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import productRoute from "./src/routes/productRoute.js";
import adminRoute from "./src/routes/adminRoute.js";
import publicRoute from "./src/routes/publicRoute.js";
import { connectRedis } from "./src/service/redis.js";
import { assertSecretsConfigured } from "./src/config/secrets.js";


const serverDirectory = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(serverDirectory, ".env") });

// JWT secrets have no fallback: a guessable default would let anyone mint admin tokens.
// Throwing at import time would crash the whole Vercel function (every request, CORS
// preflights included, becomes an opaque FUNCTION_INVOCATION_FAILED), so record the
// problem here and answer API requests with a clear error instead.
let configError = null;
try {
  assertSecretsConfigured();
} catch (error) {
  configError = error;
  console.error("Server misconfigured:", error.message);
}

const app = express();

// Extra allowed origins can be added without a code change: CORS_ORIGINS=https://a.app,https://b.app
const allowedOrigins = [
  "http://localhost:5173",
  "https://shop-ease-ten-lovat.vercel.app",
  ...(process.env.CORS_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean),
];

app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true,
}));
app.use(express.json());

app.use("/api", (req, res, next) => {
  if (!configError) return next();
  res.status(500).json({ success: false, message: `Server misconfigured: ${configError.message}` });
});

let connectionPromise;

const connectToDatabase = () => {
  const mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri) {
    return Promise.reject(
      new Error("MONGO_URI is not set. Add it to server/.env or the environment before starting the server.")
    );
  }

  if (!connectionPromise) {
    connectionPromise = mongoose.connect(mongoUri).catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }

  return connectionPromise;
};

app.use("/api", async (req, res, next) => {
  try {
    await Promise.all([connectToDatabase(), connectRedis()]);
    next();
  } catch (error) {
    console.error("Connection failed:", error);
    next(error);
  }
});

// Mount product API
app.use("/api/products", productRoute);
app.use("/api", adminRoute);
app.use("/api", publicRoute);

app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: `No API route for ${req.method} ${req.originalUrl}` });
});

// Errors from any route come back as JSON. Mongoose validation/cast errors are client errors.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const isClientError = err.name === "ValidationError" || err.name === "CastError" || err.type === "entity.parse.failed";
  const status = err.status || err.statusCode || (isClientError ? 400 : 500);
  if (status >= 500) console.error(err);

  let message = status >= 500 ? "Something went wrong. Please try again." : err.message;
  if (err.name === "ValidationError") {
    message = Object.values(err.errors).map((e) => e.message).join(". ");
  }
  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: "That value is already in use" });
  }
  res.status(status).json({ success: false, message });
});

// Root health-check endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "ShopEase API Server is running",
    endpoints: {
      products: "/api/products",
      bestsellers: "/api/products/bestsellers"
    }
  });
});

export default app;

if (!process.env.VERCEL) {
  // Locally, fail fast so a missing secret is noticed immediately
  if (configError) {
    console.error("Server startup failed:", configError.message);
    process.exit(1);
  }
  const port = process.env.PORT
  Promise.all([connectToDatabase(), connectRedis()])
    .then(() => {
      console.log("Connected to MongoDB");
      console.log("Connected to Redis");
      app.listen(Number(port) || 5000, () => console.log(`Server running at ${port}`));
    })
    .catch((error) => {
      console.error("Server startup failed:", error);
      process.exitCode = 1;
    });
}