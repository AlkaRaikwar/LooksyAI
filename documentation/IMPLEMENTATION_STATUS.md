# Implementation status

## Working in this MVP
- Responsive React shopping dashboard
- Express REST API
- Local demo catalogue and search endpoint
- Deterministic mock conversational intent parser
- Budget-based outfit suggestion
- Cart and demo checkout
- Wishlist and manually triggered demo monitor
- Custom designer RFQ submission and request list
- Demo order and informational ledger records
- Optional MongoDB persistence for products and records

## Simulated / not live
- AI responses (mock parser)
- Retailer catalogue sources
- Designer discovery and dispatch
- Payment processing
- Price/stock monitoring
- Visual outfit/image understanding

## Not included yet
- Production authentication and user-specific data isolation
- Real retailer affiliate/API contracts
- Vision model integration and embeddings
- Real-time designer marketplace / WhatsApp integration
- Payment gateway and verified webhook flow
- Regulated wallet or investment functionality
- Automated end-to-end test suite


## Phase 1 update: SerpApi Google Shopping integration

- Backend route `POST /api/products/search` calls SerpApi `google_shopping` using `SERPAPI_KEY`.
- Results are normalised into product cards with title, price, rating/review count (when supplied), merchant/source, thumbnail and retailer link.
- Budget parsing supports `under 1000`, `below 1000`, `₹1000`, and `Rs 1000`; products with missing numeric prices are excluded when a budget is specified.
- The Discover chat searches live listings and does not load the seeded demo catalogue. Missing key/provider errors are surfaced instead of falling back to demo data.
- This is Google Shopping search, not separate official retailer API integrations. Result attributes depend on what Google Shopping/SerpApi returns.
- User must set `SERPAPI_KEY` in local `server/.env`; the secret is not included in this archive.
