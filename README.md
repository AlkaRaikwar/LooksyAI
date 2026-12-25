# LooksyAI — Functional MVP

A runnable MERN-style AI shopping-agent prototype with:
- React + Vite frontend
- Node.js + Express API (ES modules)
- MongoDB persistence when `MONGO_URI` is configured; in-memory demo mode otherwise
- Conversational shopping brief, mock AI intent extraction, product discovery and comparison
- Complete-look recommendations, budget allocation, cart, wishlist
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

`AI_PROVIDER=mock` uses a deterministic local shopping-intent parser. To connect a real LLM, implement/configure a provider adapter; no API key is included. Product providers are demo catalogue adapters, not live retailer integrations.

## Important limitations
This is a working MVP/demo, not a production commerce or regulated financial product.
- Retailer catalogues are seeded demo products; no retailer inventory, prices, or affiliate feeds are represented as live.
- Image upload is accepted for the brief UI, but advanced garment segmentation / visual embeddings are not implemented.
- Designer RFQs are stored in the app; no real designer network or WhatsApp dispatch is connected.
- Checkout is sandbox/demo only; no money is charged.
- The ledger records demo order events only. It does not hold customer funds or create wallet value from an unspent declared budget.
- Wishlist monitoring is manually triggerable demo logic, not continuous retailer price/stock polling.
- No live investment, stored-value wallet, or financial services are provided.

## Useful API routes
- `GET /api/health`
- `POST /api/agent/chat`
- `GET /api/products`
- `POST /api/products/search`
- `POST /api/styling/looks`
- `POST /api/cart`
- `GET /api/cart`
- `POST /api/wishlist`
- `GET /api/wishlist`
- `POST /api/designers/rfq`
- `GET /api/designers/rfq`
- `POST /api/checkout`
- `GET /api/orders`
- `GET /api/ledger`
- `POST /api/wishlist/monitor`

## Production hardening before launch
Add real authentication/authorization, validated retailer integrations and contracts, image understanding model, designer onboarding and consent, payment gateway integration with verified webhooks, legal/compliance review, rate limiting, observability, and comprehensive automated tests.


## Live product search (Phase 1)

The Discover chat calls `POST /api/products/search`, which uses SerpApi's Google Shopping engine. Add `SERPAPI_KEY` to `server/.env` (never commit this file), restart the backend, and search from the Discover chat. Results are normalised from Google Shopping fields and shown with retailer listing links. When a budget is specified, results without a numeric price are excluded and products above budget are filtered out. If SerpApi is not configured or returns an error, the app displays an error rather than substituting demo products.

This is a Google Shopping aggregator integration, not separate official Amazon/Flipkart/Myntra/AJIO partner API integrations. Ratings, review counts, stock, sizes, delivery and offer data may be missing or stale depending on the source result. Verify price and availability on the retailer page before purchase.
