
import { Router } from "express";

import {
  parseShoppingIntent,
  buildShoppingQuery
} from "../features/shopping/intent.js";

import {
  normalizeShoppingProduct
} from "../features/shopping/products.js";

import {
  rankProducts
} from "../features/shopping/ranking.js";

import {
  searchGoogleShopping
} from "../providers/serpapi.js";

export function createShoppingRouter({ apiKey }) {
  const router = Router();

  // Extract structured intent
  router.post("/intent", (req, res) => {
    const message = String(req.body?.message || "").trim();

    if (!message) {
      return res.status(400).json({
        error: "Please describe what you want to shop for."
      });
    }

    const brief = parseShoppingIntent(message);

    res.json({
      brief,
      searchQuery: buildShoppingQuery(brief)
    });
  });

  // Search real Google Shopping listings
  router.post("/search", async (req, res, next) => {
    const message = String(
      req.body?.message || req.body?.query || ""
    ).trim();

    if (!message) {
      return res.status(400).json({
        error: "Enter a product and its requirements to search."
      });
    }

    const brief = req.body?.intent ||
      parseShoppingIntent(message);

    const query = buildShoppingQuery(brief);

    try {
      const providerResult = await searchGoogleShopping({
        query,
        apiKey
      });

      const normalized = providerResult.products
        .map(normalizeShoppingProduct)
        .filter(Boolean)
        .map(product => ({
          ...product,
          category: brief.product || "apparel"
        }));

      const requestedCount = brief.requestedCount || 5;

      const results = rankProducts(
        normalized,
        brief,
        requestedCount
      );

      res.json({
        query: message,
        searchQuery: query,
        provider: "SerpApi Google Shopping",
        resultCount: results.length,
        requestedCount,
        searchId: providerResult.searchId,
        results,
        notice: results.length < requestedCount
          ? `Only ${results.length} matching listings were found. No products were fabricated.`
          : null
      });

    } catch (error) {
      next(error);
    }
  });

  return router;
}
