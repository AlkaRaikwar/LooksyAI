import test from "node:test";
import assert from "node:assert/strict";
import { runShoppingConversation } from "./conversation.js";

test("fallback conversation extracts basic shopping details without claiming AI is enabled", async () => {
  const result = await runShoppingConversation({
    message: "I want a black dress for office under 3000"
  });

  assert.equal(result.aiEnabled, false);
  assert.equal(result.nextStep, "search_products");
  assert.equal(result.intent.product, "dress");
  assert.equal(result.intent.colour, "black");
  assert.equal(result.intent.budget, 3000);
});

test("AI conversation preserves history and returns structured intent", async () => {
  let requestBody;
  const fetchImpl = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              reply: "A tailored black look fits the brief. I will search for options under ₹3,000.",
              nextStep: "search_products",
              question: null,
              intent: {
                product: "dress",
                colour: "black",
                occasion: "business award",
                styleGoals: ["classy", "bold", "structured"],
                budget: 3000,
                currency: "INR",
                searchQuery: "black tailored business award dress India"
              }
            })
          }
        }]
      })
    };
  };

  const result = await runShoppingConversation({
    message: "Make it more structured",
    history: [{ role: "user", content: "I need a black award outfit" }],
    previousIntent: { product: "dress", colour: "black", budget: 3000 },
    apiKey: "test-key",
    fetchImpl
  });

  assert.equal(result.aiEnabled, true);
  assert.equal(result.intent.budget, 3000);
  assert.deepEqual(result.intent.styleGoals, ["classy", "bold", "structured"]);
  assert.equal(requestBody.messages.some(item => item.content.includes("I need a black award outfit")), true);
});

test("empty messages are rejected", async () => {
  await assert.rejects(
    () => runShoppingConversation({ message: "   " }),
    error => error.status === 400 && error.code === "EMPTY_MESSAGE"
  );
});


test("Groq key automatically selects the Groq endpoint and free-tier model", async () => {
  let requestedUrl;
  let requestBody;
  const result = await runShoppingConversation({
    message: "Help me choose a black outfit",
    apiKey: "gsk_test_key",
    fetchImpl: async (url, options) => {
      requestedUrl = url;
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: "I can help you find a black outfit.",
                nextStep: "search_products",
                question: null,
                intent: { product: "outfit", colour: "black", budget: null }
              })
            }
          }]
        })
      };
    }
  });

  assert.equal(requestedUrl, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(requestBody.model, "openai/gpt-oss-20b");
  assert.equal(result.aiEnabled, true);
});
