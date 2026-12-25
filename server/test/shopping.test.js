
import test from "node:test";
import assert from "node:assert/strict";

import {
  parseShoppingIntent,
  buildShoppingQuery
} from "../src/features/shopping/intent.js";

import {
  normalizeShoppingProduct
} from "../src/features/shopping/products.js";

import {
  rankProducts
} from "../src/features/shopping/ranking.js";

test("parses a detailed natural-language fashion request", () => {
  const intent = parseShoppingIntent(
    "I want a black shirt for business summit under 2000, give me just 5 shirts, 5'9 feet tall 27 yrs old, fair skin tone, like Kartik Aryan"
  );

  assert.equal(intent.product, "shirt");
  assert.equal(intent.colour, "black");
  assert.equal(intent.occasion, "business summit");
  assert.equal(intent.budget, 2000);
  assert.equal(intent.requestedCount, 5);
  assert.equal(intent.profile.heightFeet, 5);
  assert.equal(intent.profile.heightInches, 9);
  assert.equal(intent.profile.age, 27);
  assert.equal(intent.profile.skinTone, "fair");

  assert.match(intent.styleReference, /kartik aryan/i);

  assert.equal(
    buildShoppingQuery(intent),
    "men's shirt black formal India"
  );
});

test("normalizes incomplete provider fields without inventing values", () => {
  const product = normalizeShoppingProduct({
    title: "Black Shirt",
    source: "Seller",
    price: "₹1,499"
  });

  assert.equal(product.price, 1499);
  assert.equal(product.rating, null);
  assert.equal(product.image, null);
  assert.equal(product.link, null);
});

test("filters over-budget and unlinked items, then returns at most five ranked items", () => {
  const intent = {
    product: "shirt",
    colour: "black",
    occasion: "business summit",
    budget: 2000,
    requestedCount: 5
  };

  const products = Array.from(
    { length: 8 },
    (_, index) => ({
      id: String(index),
      name: index % 2
        ? "Black formal shirt"
        : "Black casual shirt",
      price: index === 7
        ? 2500
        : 1000 + index * 100,
      rating: 4.5,
      link: index === 6
        ? null
        : "https://seller.example/item"
    })
  );

  const ranked = rankProducts(products, intent, 5);

  assert.equal(ranked.length, 5);

  assert.ok(
    ranked.every(item =>
      item.price <= 2000 && item.link
    )
  );

  assert.ok(
    ranked[0].recommendationScore >=
    ranked.at(-1).recommendationScore
  );
});
