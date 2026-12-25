# Phase 1: SerpApi Google Shopping setup

## 1. Configure the key

In `server/`, create `.env` by copying `.env.example`, then set:

```env
SERPAPI_KEY=your_private_key_here
```

Do not commit `.env`, paste the key into frontend code, or share it in chat.

## 2. Start the backend

```bash
cd server
npm install
npm run dev
```

Check `http://localhost:5000/api/health`. The `productSearch` field should say `serpapi-configured`.

## 3. Start the frontend

In another terminal:

```bash
cd client
npm install
npm run dev
```

Open the Vite URL, enter a request such as `black shirt for business summit under 1000`, and submit it.

## What this integration does

- Uses SerpApi's Google Shopping engine (`engine=google_shopping`).
- Uses India (`gl=in`) and English (`hl=en`) localisation.
- Extracts product title, price (when numeric), rating/review count (when supplied), merchant, thumbnail and retailer listing URL.
- Applies the budget locally to numeric prices. If a budget is supplied, results without a numeric price are excluded rather than being presented as within-budget.
- Does not display seeded demo catalogue items in Discover.
- Returns an explicit error when the key is missing, the provider fails, or the request times out.

## Current limits

This is a Google Shopping aggregator integration. It is not a direct official API integration with Amazon, Flipkart, Myntra or AJIO. Product fields vary by listing; size, stock, fabric, shipping, return policy and review details are not guaranteed. The retailer listing must be checked before purchase. No price history or cross-store variant matching has been implemented yet.
