
import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import { randomUUID } from "node:crypto";

import {
  initStore,
  addRecord,
  listRecords,
  removeMemoryRecord
} from "./store.js";

import { createShoppingRouter } from "./routes/shopping.js";

const app = express();

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
}));

app.use(express.json({ limit: "8mb" }));
app.use(morgan("dev"));

const money = value => Math.max(0, Number(value) || 0);

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    productSearch: process.env.SERPAPI_KEY
      ? "serpapi-configured"
      : "not-configured",
    database: process.env.MONGO_URI
      ? "mongo-configured"
      : "memory-demo"
  });
});

// Product intent and live shopping search
app.use(
  "/api/products",
  createShoppingRouter({
    apiKey: process.env.SERPAPI_KEY
  })
);

// Shopping chat
app.post("/api/agent/chat", (req, res) => {
  const message = String(req.body?.message || "").trim();

  if (!message) {
    return res.status(400).json({
      error: "Please describe what you want to shop for."
    });
  }

  res.json({
    reply: "I understood your shopping brief and prepared a focused product search.",
    brief: null,
    mode: "shopping-intent"
  });
});

// Look builder - pending integration
app.post("/api/styling/looks", (req, res) => {
  res.status(501).json({
    error: "Complete-look recommendations are not connected to live product discovery yet.",
    code: "LOOK_BUILDER_PENDING"
  });
});

// Cart
app.get("/api/cart", async (req, res) => {
  res.json(await listRecords("cart"));
});

app.post("/api/cart", async (req, res) => {
  const product = req.body?.product;

  if (!product) {
    return res.status(400).json({
      error: "Product information is required."
    });
  }

  const item = await addRecord("cart", {
    productId: product.id,
    quantity: Math.max(
      1,
      Math.min(10, Number(req.body?.quantity) || 1)
    ),
    product,
    unitPrice: money(product.price)
  });

  res.status(201).json(item);
});

app.delete("/api/cart/:id", async (req, res) => {
  await removeMemoryRecord("cart", req.params.id);
  res.json({ ok: true });
});

// Wishlist
app.get("/api/wishlist", async (req, res) => {
  res.json(await listRecords("wishlist"));
});

app.post("/api/wishlist", async (req, res) => {
  const product = req.body?.product;

  if (!product) {
    return res.status(400).json({
      error: "Product information is required."
    });
  }

  const existing = (await listRecords("wishlist"))
    .find(item => item.productId === product.id);

  if (existing) {
    return res.json(existing);
  }

  const saved = await addRecord("wishlist", {
    productId: product.id,
    product,
    lastSeenPrice: product.price,
    status: "saved"
  });

  res.status(201).json(saved);
});

// Designer RFQ
app.post("/api/designers/rfq", async (req, res) => {
  const { description, occasion, budget, location } = req.body || {};

  if (!description) {
    return res.status(400).json({
      error: "Describe the custom design you need."
    });
  }

  const record = await addRecord("rfq", {
    description,
    occasion,
    budget: money(budget),
    location: location || "Not provided",
    status: "submitted-demo"
  });

  res.status(201).json(record);
});

app.get("/api/designers/rfq", async (req, res) => {
  res.json(await listRecords("rfq"));
});

// Demo checkout only
app.post("/api/checkout", async (req, res) => {
  const cart = await listRecords("cart");

  if (!cart.length) {
    return res.status(400).json({
      error: "Your cart is empty"
    });
  }

  const total = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const order = await addRecord("order", {
    items: cart,
    total,
    status: "sandbox-confirmed",
    paymentMode: "DEMO — no money charged",
    reference: "LSY-" +
      randomUUID().slice(0, 8).toUpperCase()
  });

  await addRecord("ledger", {
    type: "DEMO_ORDER_CREATED",
    amount: total,
    orderId: order.id,
    status: "informational-only",
    note: "No funds were received."
  });

  res.json({
    order,
    total,
    message: "Demo checkout completed. No real payment was taken."
  });
});

// Orders and ledger
app.get("/api/orders", async (req, res) => {
  res.json(await listRecords("order"));
});

app.get("/api/ledger", async (req, res) => {
  res.json(await listRecords("ledger"));
});

// Wishlist monitor - demo
app.post("/api/wishlist/monitor", async (req, res) => {
  res.json({
    checked: (await listRecords("wishlist")).length,
    alerts: [],
    message: "Live retailer price and stock monitoring is not connected yet."
  });
});

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);

  res.status(err.status || 500).json({
    error: err.status
      ? err.message
      : "Internal server error",
    code: err.code || "INTERNAL_SERVER_ERROR"
  });
});

const PORT = process.env.PORT || 5000;

initStore()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`LooksyAI API running at http://localhost:${PORT}`);
    });
  })
  .catch(error => {
    console.error("Server startup failed:", error);
    process.exit(1);
  });
