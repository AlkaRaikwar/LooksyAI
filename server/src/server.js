import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import { randomUUID } from "node:crypto";

import {
  initStore,
  addRecord,
  listRecords,
  removeMemoryRecord,
  updateRecord
} from "./store.js";

import { createShoppingRouter } from "./routes/shopping.js";
import { runShoppingConversation } from "./features/shopping/conversation.js";
import { normalizeShoppingProduct } from "./features/shopping/products.js";
import { rankProducts } from "./features/shopping/ranking.js";
import { searchGoogleShopping } from "./providers/serpapi.js";
import { generateLookImage } from "./providers/fal.js";
import { searchApprovedOutfit } from "./features/shopping/outfit-agent.js";
import { searchLocalDesigners } from "./providers/serpapi-designers.js";
import { analyzeDesignerResponse } from "./features/designers/negotiation.js";

const app = express();

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
}));

app.use(express.json({ limit: "10mb" }));
app.use(morgan("dev"));

function safePublicHttpUrl(value) {
  try {
    const parsed = new URL(String(value));
    return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password
      ? parsed.toString().slice(0, 500)
      : null;
  } catch {
    return null;
  }
}

const money = value => Math.max(0, Number(value) || 0);

function buildAgentSearchQuery(intent = {}) {
  return [
    intent.product,
    intent.colour,
    intent.occasion,
    ...(Array.isArray(intent.styleGoals) ? intent.styleGoals : []),
    intent.fit,
    intent.fabric,
    "India"
  ].filter(Boolean).join(" ").slice(0, 300);
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    productSearch: process.env.SERPAPI_KEY
      ? "serpapi-configured"
      : "not-configured",
    conversationalAI: (process.env.GROQ_API_KEY || process.env.AI_API_KEY)
      ? `${process.env.AI_PROVIDER || (process.env.GROQ_API_KEY || String(process.env.AI_API_KEY || "").startsWith("gsk_") ? "groq" : "openai")}-configured`
      : "not-configured",
    imageGeneration: process.env.FAL_KEY ? "fal-configured" : "not-configured",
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

// Context-aware shopping conversation and live product search
app.post("/api/agent/chat", async (req, res, next) => {
  try {
    const requestedImages = Array.isArray(req.body?.imageAttachments) ? req.body.imageAttachments : [];
    if (requestedImages.length > 3) {
      const error = new Error("You can attach up to 3 images.");
      error.status = 400;
      error.code = "TOO_MANY_IMAGES";
      throw error;
    }
    const imageAttachments = requestedImages;
    const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const safeImages = imageAttachments.map((image) => {
      if (!image || !allowedImageTypes.has(image.type) || typeof image.dataUrl !== "string") {
        const error = new Error("Only JPG, PNG and WEBP image attachments are supported.");
        error.status = 400;
        error.code = "INVALID_IMAGE_ATTACHMENT";
        throw error;
      }
      const match = image.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match || match[1] !== image.type || Math.floor(match[2].length * 0.75) > 2 * 1024 * 1024) {
        const error = new Error("Each image must be a valid image up to 2 MB.");
        error.status = 400;
        error.code = "INVALID_IMAGE_ATTACHMENT";
        throw error;
      }
      return { type: image.type, dataUrl: image.dataUrl };
    });
    const requestedUrls = Array.isArray(req.body?.productUrls) ? req.body.productUrls : [];
    if (requestedUrls.length > 5) {
      const error = new Error("You can add up to 5 product URLs.");
      error.status = 400;
      error.code = "TOO_MANY_PRODUCT_URLS";
      throw error;
    }
    const productUrls = requestedUrls.map((value) => {
          try {
            const url = new URL(String(value));
            if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
            return url.toString().slice(0, 2000);
          } catch {
            const error = new Error("Please provide valid http or https product URLs.");
            error.status = 400;
            error.code = "INVALID_PRODUCT_URL";
            throw error;
          }
        });
    const message = String(req.body?.message || "").trim() ||
      "Please review my attached fashion reference and product link.";
    const conversation = await runShoppingConversation({
      message: productUrls.length
        ? `${message}\nProduct reference URLs (links only; do not claim to have opened them):\n${productUrls.join("\n")}`
        : message,
      imageAttachments: safeImages,
      history: req.body?.history,
      previousIntent: req.body?.previousIntent,
      previousProducts: req.body?.previousProducts,
      apiKey: process.env.GROQ_API_KEY || process.env.AI_API_KEY,
      baseUrl: process.env.AI_BASE_URL,
      model: process.env.AI_MODEL
    });

    if (conversation.nextStep !== "search_products") {
      return res.json({
        ...conversation,
        products: [],
        search: null
      });
    }

    if (!process.env.SERPAPI_KEY) {
      return res.json({
        ...conversation,
        reply: `${conversation.reply} Live product search is not configured yet, so I cannot verify current listings.`,
        products: [],
        search: { status: "not-configured" }
      });
    }

    const query = conversation.intent.searchQuery ||
      buildAgentSearchQuery(conversation.intent);

    const providerResult = await searchGoogleShopping({
      query,
      apiKey: process.env.SERPAPI_KEY
    });

    const normalized = providerResult.products
      .map(normalizeShoppingProduct)
      .filter(Boolean)
      .map(product => ({
        ...product,
        category: conversation.intent.product || "apparel"
      }));

    const results = rankProducts(
      normalized,
      conversation.intent,
      Number(req.body?.requestedCount) || 5
    );

    const searchSummary = results.length
      ? ` I found ${results.length} live listings from Google Shopping. Review the retailer links and product details before deciding.`
      : " I could not find listings that meet the current filters. I will not invent products or claim a match. The custom-designer outreach workflow is a future integration and has not contacted any designer.";

    return res.json({
      ...conversation,
      reply: `${conversation.reply}${searchSummary}`,
      products: results,
      search: {
        status: "completed",
        provider: "SerpApi Google Shopping",
        query,
        resultCount: results.length,
        searchId: providerResult.searchId
      }
    });
  } catch (error) {
    next(error);
  }
});

// Personalised look concept generation. The uploaded reference photo is sent to fal.ai
// only after explicit user consent and is not persisted by LooksyAI.
app.post("/api/styling/looks", async (req, res, next) => {
  try {
    const brief = String(req.body?.brief || "").trim();
    if (!brief || brief.length > 2000) {
      const error = new Error("Describe the look you want in 1–2,000 characters.");
      error.status = 400;
      error.code = "INVALID_STYLING_BRIEF";
      throw error;
    }

    const photo = req.body?.photo || null;
    if (photo && req.body?.photoConsent !== true) {
      const error = new Error("Please confirm consent before sending your reference photo to the image provider.");
      error.status = 400;
      error.code = "PHOTO_CONSENT_REQUIRED";
      throw error;
    }

    const allowedProfileFields = [
      "occasion", "aesthetic", "colour", "budget",
      "desiredImpression", "fitPreference", "size", "height", "fitNotes"
    ];
    const rawProfile = req.body?.profile && typeof req.body.profile === "object"
      ? req.body.profile
      : {};
    const profile = Object.fromEntries(
      allowedProfileFields
        .filter(key => typeof rawProfile[key] === "string")
        .map(key => [key, rawProfile[key].trim().slice(0, 180)])
        .filter(([, value]) => value)
    );
    const refinement = String(req.body?.refinement || "").trim().slice(0, 600);

    const generated = await generateLookImage({
      brief,
      profile,
      refinement,
      photoDataUrl: photo
    });

    return res.json({
      status: "generated",
      ...generated,
      profile,
      brief,
      note: "Concept preview only. It does not guarantee exact fit, measurements, price or product availability."
    });
  } catch (error) {
    next(error);
  }
});

// Search real products for an explicitly approved generated outfit.
app.post("/api/styling/shop-approved-look", async (req, res, next) => {
  try {
    if (req.body?.approved !== true) {
      const error = new Error("Approve the proposed look before starting product matching.");
      error.status = 400;
      error.code = "LOOK_APPROVAL_REQUIRED";
      throw error;
    }
    const brief = String(req.body?.brief || "").trim();
    if (!brief || brief.length > 2000) {
      const error = new Error("The original styling brief is required.");
      error.status = 400;
      error.code = "INVALID_STYLING_BRIEF";
      throw error;
    }
    if (req.body?.imageUrl && req.body?.imageConsent !== true) {
      const error = new Error("Please consent before sharing the generated look image with the AI shopping provider.");
      error.status = 400;
      error.code = "LOOK_IMAGE_CONSENT_REQUIRED";
      throw error;
    }
    const rawProfile = req.body?.profile && typeof req.body.profile === "object" ? req.body.profile : {};
    const profile = Object.fromEntries(
      ["occasion", "aesthetic", "colour", "budget", "desiredImpression", "fitPreference", "size", "height", "fitNotes"]
        .filter(key => typeof rawProfile[key] === "string")
        .map(key => [key, rawProfile[key].trim().slice(0, 180)])
    );
    const result = await searchApprovedOutfit({
      brief,
      profile,
      description: String(req.body?.description || "").slice(0, 600),
      imageUrl: req.body?.imageConsent === true ? String(req.body?.imageUrl || "") : null,
      budget: req.body?.budget,
      apiKey: process.env.GROQ_API_KEY || process.env.AI_API_KEY,
      baseUrl: process.env.AI_BASE_URL,
      model: process.env.AI_MODEL,
      shoppingApiKey: process.env.SERPAPI_KEY
    });
    return res.json(result);
  } catch (error) {
    next(error);
  }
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

// Live local designer discovery via SerpApi Google Maps.
app.post("/api/designers/search", async (req, res, next) => {
  try {
    const location = String(req.body?.location || "").trim();
    const description = String(req.body?.description || "").trim();
    const occasion = String(req.body?.occasion || "").trim();
    if (location.length < 2 || location.length > 120) {
      const error = new Error("Enter a city or area to find nearby designers.");
      error.status = 400;
      error.code = "INVALID_DESIGNER_LOCATION";
      throw error;
    }
    if (description.length < 10 || description.length > 2000) {
      const error = new Error("Describe the custom outfit in 10–2,000 characters.");
      error.status = 400;
      error.code = "INVALID_DESIGN_BRIEF";
      throw error;
    }
    const query = [occasion, "custom clothing designer boutique tailor", description.slice(0, 140)].filter(Boolean).join(" ");
    const result = await searchLocalDesigners({ query, location, apiKey: process.env.SERPAPI_KEY });
    res.json({ ...result, location, query, disclaimer: "Business details are sourced from Google Maps listings via SerpApi. They are not independently verified by LooksyAI. Confirm the business, phone number, services and availability before sharing personal information or paying." });
  } catch (error) {
    next(error);
  }
});

// Save the approved custom-design brief and the discovered business shortlist.
// This records a request; it does not send messages or contact designers.
app.post("/api/designers/rfq", async (req, res, next) => {
  try {
    const description = String(req.body?.description || "").trim();
    const location = String(req.body?.location || "").trim();
    const occasion = String(req.body?.occasion || "").trim();
    const budget = Number(req.body?.budget);
    const designers = Array.isArray(req.body?.designers) ? req.body.designers.slice(0, 12) : [];
    if (description.length < 10 || description.length > 2000 || location.length < 2 || location.length > 120) {
      const error = new Error("A valid design brief and city/area are required to save this request.");
      error.status = 400;
      error.code = "INVALID_RFQ";
      throw error;
    }
    if (!Number.isFinite(budget) || budget <= 0 || budget > 10000000) {
      const error = new Error("Enter a valid custom-design budget in INR.");
      error.status = 400;
      error.code = "INVALID_RFQ_BUDGET";
      throw error;
    }
    const safeDesigners = designers.map(item => ({
      id: String(item?.id || "").slice(0, 180),
      name: String(item?.name || "").slice(0, 140),
      address: String(item?.address || "").slice(0, 240),
      phone: item?.phone ? String(item.phone).slice(0, 50) : null,
      website: safePublicHttpUrl(item?.website),
      rating: item?.rating != null && Number.isFinite(Number(item.rating)) ? Number(item.rating) : null,
      mapsUrl: safePublicHttpUrl(item?.mapsUrl),
    })).filter(item => item.id && item.name && item.address);
    const referenceImageUrl = safePublicHttpUrl(req.body?.referenceImageUrl);
    const record = await addRecord("rfq", {
      description,
      occasion: occasion.slice(0, 100),
      budget,
      location,
      designers: safeDesigners,
      referenceImageUrl,
      quotes: [],
      status: "shortlisted-awaiting-user-contact",
      contactStatus: "not-contacted-by-looksyai"
    });
    res.status(201).json(record);
  } catch (error) {
    next(error);
  }
});

app.get("/api/designers/rfq", async (req, res) => {
  res.json(await listRecords("rfq"));
});

// Record a quotation the user actually received from a designer.
app.post("/api/designers/rfq/:id/quotes", async (req, res, next) => {
  try {
    const designerName = String(req.body?.designerName || "").trim();
    const amount = Number(req.body?.amount);
    const deliveryDays = Number(req.body?.deliveryDays);
    const notes = String(req.body?.notes || "").trim().slice(0, 1000);
    if (!designerName || designerName.length > 140 || !Number.isFinite(amount) || amount <= 0 || amount > 10000000 || !Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 365) {
      const error = new Error("Provide the designer name, a valid quotation amount and delivery days.");
      error.status = 400;
      error.code = "INVALID_DESIGNER_QUOTE";
      throw error;
    }
    const records = await listRecords("rfq");
    const existing = records.find(item => item.id === req.params.id);
    if (!existing) {
      const error = new Error("Custom design request not found.");
      error.status = 404;
      error.code = "RFQ_NOT_FOUND";
      throw error;
    }
    const recordedAt = new Date();
    const estimatedDeliveryDate = new Date(recordedAt.getTime() + deliveryDays * 24 * 60 * 60 * 1000).toISOString();
    const quote = { id: randomUUID(), designerName, amount, deliveryDays, estimatedDeliveryDate, notes, recordedAt: recordedAt.toISOString(), source: "user-entered-designer-quotation", status: "pending-user-approval" };
    const updated = await updateRecord("rfq", req.params.id, { quotes: [...(existing.quotes || []), quote], status: "quotes-collected" });
    res.status(201).json(updated);
  } catch (error) {
    next(error);
  }
});

// Explicitly approve one received quote. An over-budget quote requires a second acknowledgement.
app.post("/api/designers/rfq/:id/quotes/:quoteId/approve", async (req, res, next) => {
  try {
    if (req.body?.approved !== true) {
      const error = new Error("Explicit user approval is required.");
      error.status = 400;
      error.code = "QUOTE_APPROVAL_REQUIRED";
      throw error;
    }
    const records = await listRecords("rfq");
    const existing = records.find(item => item.id === req.params.id);
    if (!existing) {
      const error = new Error("Custom design request not found.");
      error.status = 404;
      error.code = "RFQ_NOT_FOUND";
      throw error;
    }
    const quote = (existing.quotes || []).find(item => item.id === req.params.quoteId);
    if (!quote) {
      const error = new Error("Quotation not found.");
      error.status = 404;
      error.code = "QUOTE_NOT_FOUND";
      throw error;
    }
    const overBudget = Number(quote.amount) > Number(existing.budget);
    if (overBudget && req.body?.overBudgetAcknowledged !== true) {
      const error = new Error("This quotation exceeds the saved budget. Explicitly acknowledge the over-budget amount before approval.");
      error.status = 400;
      error.code = "OVER_BUDGET_APPROVAL_REQUIRED";
      throw error;
    }
    const approvedAt = new Date().toISOString();
    const quotes = (existing.quotes || []).map(item => ({
      ...item,
      status: item.id === quote.id ? "approved" : item.status === "approved" ? "not-selected" : item.status,
      ...(item.id === quote.id ? { approvedAt, overBudgetApproved: overBudget } : {})
    }));
    const updated = await updateRecord("rfq", req.params.id, { quotes, approvedQuoteId: quote.id, status: "quote-approved" });
    res.json({ request: updated, approvedQuote: quotes.find(item => item.id === quote.id) });
  } catch (error) {
    next(error);
  }
});

// Analyse a designer reply supplied by the user; no message is sent to the designer.
app.post("/api/designers/rfq/:id/analyze-response", async (req, res, next) => {
  try {
    const records = await listRecords("rfq");
    const existing = records.find(item => item.id === req.params.id);
    if (!existing) {
      const error = new Error("Custom design request not found.");
      error.status = 404;
      error.code = "RFQ_NOT_FOUND";
      throw error;
    }
    const designerName = String(req.body?.designerName || "").trim();
    const designer = (existing.designers || []).find(item => item.name.toLowerCase() === designerName.toLowerCase());
    if (!designer) {
      const error = new Error("Choose a designer saved in this custom-design request.");
      error.status = 400;
      error.code = "DESIGNER_NOT_IN_SHORTLIST";
      throw error;
    }
    const message = String(req.body?.message || "").trim();
    const analysis = await analyzeDesignerResponse({
      message,
      brief: existing.description,
      budget: existing.budget,
      occasion: existing.occasion
    });
    const responseRecord = {
      id: randomUUID(),
      designerName: designer.name,
      originalMessage: message,
      analysis,
      receivedAt: new Date().toISOString(),
      source: "user-pasted-designer-response"
    };
    const updated = await updateRecord("rfq", req.params.id, {
      responses: [...(existing.responses || []), responseRecord],
      status: "designer-response-analysed"
    });
    res.status(201).json({ request: updated, response: responseRecord, analysis });
  } catch (error) {
    next(error);
  }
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
