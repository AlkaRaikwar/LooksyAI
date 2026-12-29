import test from "node:test";
import assert from "node:assert/strict";
import { rankProducts } from "./ranking.js";

test("rankProducts excludes products rejected by the user", () => {
  const products = [
    { name: "Black Satin Evening Dress", link: "https://shop.example/1", price: 2500 },
    { name: "Black Formal Midi Dress", link: "https://shop.example/2", price: 2800 },
    { name: "Black Tailored Jumpsuit", link: "https://shop.example/3", price: 2900 }
  ];

  const results = rankProducts(products, {
    product: "dress",
    colour: "black",
    budget: 3000,
    excludedProductNames: ["Black Satin Evening Dress", "Black Formal Midi Dress"]
  });

  assert.deepEqual(results.map(product => product.name), ["Black Tailored Jumpsuit"]);
});
