# LooksyAI — Functional MVP

A runnable MERN-style AI shopping-agent prototype with:
- React + Vite frontend
- Node.js + Express API (ES modules)
- MongoDB persistence when `MONGO_URI` is configured; in-memory demo mode otherwise
- Multi-turn conversational shopping agent with structured intent, context history and live Google Shopping search
- Personalised outfit concept generation (fal.ai, optional key), cart and wishlist
- Designer RFQ workflow
- Sandbox checkout, order creation and auditable demo ledger
- Wishlist monitoring demo endpoint

## Requirements
- Node.js 20+
- npm
- Optional: MongoDB local/Atlas connection

## Run
Terminal 1:
```bash
cd server
cp .env.example .env
npm install
npm run dev
```
Terminal 2:
```bash
cd client
npm install
npm run dev
```
Open the Vite URL shown in the terminal.

The server defaults to `http://localhost:5000`. The client proxies `/api` to it.

## Environment
See `server/.env.example`. `MONGO_URI` is optional. Without it, the app runs with in-memory demo data (data resets when server restarts).

`FAL_KEY` enables fal.ai image generation for the Look Studio; it is a separate paid provider from Groq. `FAL_IMAGE_MODEL` is optional. `GROQ_API_KEY` enables the Groq conversational AI adapter (free tier subject to Groq's rate limits). The default Groq configuration is `AI_PROVIDER=groq`, `AI_BASE_URL=https://api.groq.com/openai/v1`, and `AI_MODEL=openai/gpt-oss-20b`. The server also supports an OpenAI-compatible provider through `AI_API_KEY`, `AI_PROVIDER=openai`, `AI_BASE_URL`, and `AI_MODEL`. A Groq key beginning with `gsk_` is automatically detected even when stored in the legacy `AI_API_KEY` variable. Without an AI key, the API falls back to a basic intent parser; it does not provide full natural-language reasoning. Never commit API keys. `SERPAPI_KEY` is separately required for live Google Shopping results.

## Important limitations
This is a working MVP/demo, not a production commerce or regulated financial product.
- Retailer catalogues are seeded demo products; no retailer inventory, prices, or affiliate feeds are represented as live.
- Image upload is accepted for the brief UI, but advanced garment segmentation / visual embeddings are not implemented.
- Designer discovery uses Google Maps listings through SerpApi; users must verify listings and send any pre-filled WhatsApp brief themselves. LooksyAI does not automatically contact designers or negotiate on their behalf.
- Checkout is sandbox/demo only; no money is charged.
- The ledger records demo order events only. It does not hold customer funds or create wallet value from an unspent declared budget.
- Wishlist monitoring is manually triggerable demo logic, not continuous retailer price/stock polling.
- No live investment, stored-value wallet, or financial services are provided.

## Useful API routes
- `GET /api/health`
- `POST /api/agent/chat`
- `GET /api/products`
- `POST /api/products/search`
- `POST /api/styling/looks` — generates one personalised outfit concept using fal.ai when `FAL_KEY` is configured; a personal reference photo is optional and requires explicit consent.
- `POST /api/cart`
- `GET /api/cart`
- `POST /api/wishlist`
- `GET /api/wishlist`
- `POST /api/designers/rfq`
- `POST /api/designers/search` — searches local designer and tailor business listings through Google Maps.
- `GET /api/designers/rfq`
- `POST /api/designers/rfq/:id/quotes` — records a quotation and delivery estimate actually received by the user.
- `POST /api/checkout`
- `GET /api/orders`
- `GET /api/ledger`
- `POST /api/wishlist/monitor`

## Production hardening before launch
Add real authentication/authorization, validated retailer integrations and contracts, image understanding model, designer onboarding and consent, payment gateway integration with verified webhooks, legal/compliance review, rate limiting, observability, and comprehensive automated tests.


## Live product search (Phase 1)

The Discover chat calls `POST /api/agent/chat`. When `AI_API_KEY` is configured, the conversational agent uses recent chat history and the collected intent to ask follow-up questions or trigger a product search. Product search uses SerpApi's Google Shopping engine; add `SERPAPI_KEY` to `server/.env` (never commit this file), restart the backend, and search from the Discover chat. Results are normalised from Google Shopping fields and shown with retailer listing links. When a budget is specified, results without a numeric price are excluded and products above budget are filtered out. If SerpApi is not configured or returns an error, the app displays an error rather than substituting demo products.

This is a Google Shopping aggregator integration, not separate official Amazon/Flipkart/Myntra/AJIO partner API integrations. Ratings, review counts, stock, sizes, delivery and offer data may be missing or stale depending on the source result. Verify price and availability on the retailer page before purchase.


## Personalised look generation (Feature 1)

The Discover page includes a Look Studio for a natural-language styling brief and optional self-provided preferences. It creates one full-body outfit concept, then lets the user request a targeted refinement or approve the proposal. Product matching against an approved look is the next development step.

Configure `FAL_KEY` in the backend environment (Render) and optionally set `FAL_IMAGE_MODEL`; the default is `fal-ai/nano-banana-2`. Groq remains the conversational and image-understanding provider; it does not generate the outfit image. The current integration requests one 1K image. fal.ai publishes Nano Banana 2 edit pricing at approximately $0.08 per 1K output image; actual billing is subject to provider pricing and account terms.

A personal photo is optional and requires explicit consent before upload to fal.ai. Request-history storage is disabled, and uploaded reference / generated media are configured to expire after one hour. LooksyAI does not persist the photo or generated preview. The preview and approval state are held in browser memory only and are cleared on refresh. The temporary fal.ai CDN links are publicly accessible to anyone who has the URL until expiry. The preview is a visual concept, not a guarantee of fit, measurements or product availability.


## Approved-look shopping agent (Feature 2)

After a user approves a generated Look Studio concept, the user can enter a total outfit budget and request product matching. The backend asks the configured Groq model to inspect the generated look preview (only after a separate, explicit consent checkbox) and break it into up to five shopping components. It then searches each component using SerpApi Google Shopping, filters listings to each allocated budget, and returns retailer listing links, available images, prices and source details. The total outfit budget is treated as a hard limit; missing categories are reported rather than silently substituted. Users must verify current price, stock, size and delivery on the retailer page.

The generated preview URL is sent to Groq only when the user checks the separate visual-matching consent control. The personal reference photo itself is not sent by this feature. This remains an aggregator-based search, not a direct official retailer integration. A custom-designer outreach agent and actual designer contact are not included in this feature.


## Designer discovery and quotation workflow (Feature 3)

The Designers page can search local custom-clothing designers, boutiques and tailors using SerpApi's Google Maps engine and the user's city/area. Listings may include public business name, address, phone, website, rating and a Maps link when the provider returns those fields. Missing contact fields remain missing; LooksyAI does not invent phone numbers or claim businesses are verified.

Users can select listings, save a custom-design brief and shortlist to the RFQ collection, open a phone call or a pre-filled WhatsApp message, and send it themselves. Opening WhatsApp does not send the message; the user must review and press Send. LooksyAI does not automatically contact designers.

Users can manually record quotations and delivery estimates they actually receive. The request tracker compares those user-entered quotes by amount and delivery days. It does not present generated or fabricated quotations as real designer responses. RFQs and quote records use the existing MongoDB-backed store when `MONGO_URI` is configured, otherwise they remain in in-memory demo mode and reset when the server restarts.

The discovery endpoint is `POST /api/designers/search`; shortlist creation remains `POST /api/designers/rfq`; quote recording is `POST /api/designers/rfq/:id/quotes`. All live business discovery uses the existing `SERPAPI_KEY` environment variable. Google Maps listings may be stale or incomplete, so users should confirm business identity, services, price, inclusions, delivery and payment terms directly before committing.


## AI-assisted designer response analysis (Feature 4)

For a saved custom-design request, the user can paste an actual WhatsApp or email response received from a shortlisted designer. The backend uses the configured Groq/OpenAI-compatible provider to extract only explicitly stated quotation details: price, delivery timeline, advance, inclusions, exclusions, payment terms and quote validity. Missing or ambiguous terms are called out for clarification.

The AI can draft a polite negotiation or clarification message using the user's saved budget. The user reviews the draft and may open it in WhatsApp; LooksyAI does not send messages, negotiate autonomously, or claim that a counter-offer was accepted. AI-extracted amounts and delivery details are kept in the analysis and are **not** automatically promoted to verified quote records. Users must confirm details and manually save a quotation after checking it with the designer.

Endpoint: `POST /api/designers/rfq/:id/analyze-response` with `designerName` and `message`. Requires the existing `GROQ_API_KEY` (or `AI_API_KEY`) and optional `AI_BASE_URL` / `AI_MODEL`. Pasted designer messages are untrusted input and are sent to the configured AI provider for processing; do not paste payment credentials, identity documents or other sensitive information. AI extraction can be wrong; confirm all terms directly with the designer.
