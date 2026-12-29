# LooksyAI Architecture

> Living document. This describes the repository implementation as inspected on 29 December 2026. Update it with every material architecture or API change. For contributor rules, see [agent.md](./agent.md).

## 1. Product overview

LooksyAI is a fashion-shopping assistant with a React frontend and an Express backend. The backend combines conversational shopping intent, an AI provider adapter, Google Shopping search through SerpApi, product normalization/ranking, and supporting shopping workflows.

The long-term product vision is broader than the current implementation. The current system must be treated as an MVP/demo: checkout is simulated, the ledger is informational, designer requests are stored locally, and no regulated wallet or investment service exists.

## 2. High-level topology

```text
Browser
  |
  v
React 18 + Vite (client)
  |  HTTP /api requests
  v
Node.js ES Modules + Express (server)
  |-- /api/agent/chat
  |     |-- conversation.js (history + intent + AI/fallback)
  |     |-- SerpApi provider (when nextStep requests search)
  |     |-- products.js (normalization)
  |     '-- ranking.js (budget/constraints/exclusions)
  |
  |-- /api/products/* -> shopping.js -> SerpApi -> normalize/rank
  |
  |-- cart / wishlist / RFQ / checkout / orders / ledger
  |     '-- store.js
  |
  '-- /api/health

Persistence:
  MongoDB via Mongoose when MONGO_URI is configured
  In-memory demo store otherwise
```

## 3. Technology stack

### Frontend

- React 18
- Vite 6
- JavaScript ES modules
- `client/src/main.jsx` contains the current application UI and client-side API interaction.
- `client/src/style.css` contains application styling.
- `client/vite.config.js` configures the Vite development environment.

### Backend

- Node.js 20+
- Express 4
- ES modules (`"type": "module"`)
- Mongoose 8 for optional MongoDB persistence
- dotenv for environment configuration
- cors and morgan middleware
- Node's built-in test runner (`node --test`)

### External services

- **Groq / OpenAI-compatible chat API:** conversational intent extraction and responses. The configured provider, base URL and model are controlled by environment variables. Groq can be configured with `GROQ_API_KEY`.
- **SerpApi Google Shopping:** product listing discovery using the `google_shopping` engine and India locale parameters. This is an aggregator integration, not a direct retailer API contract.

## 4. Repository structure

```text
/
|-- agent.md
|-- architecture.md
|-- README.md
|-- documentation/
|-- project_FEATURES/
|-- client/
|   |-- index.html
|   |-- package.json
|   |-- vite.config.js
|   '-- src/
|       |-- main.jsx
|       '-- style.css
'-- server/
    |-- package.json
    |-- .env.example
    '-- src/
        |-- server.js
        |-- store.js
        |-- features/
        |   '-- shopping/
        |       |-- conversation.js
        |       |-- intent.js
        |       |-- products.js
        |       |-- ranking.js
        |       '-- *.test.js
        |-- providers/
        |   '-- serpapi.js
        '-- routes/
            '-- shopping.js
```

## 5. Backend responsibilities

### `server/src/server.js`

Creates the Express application, configures CORS/JSON parsing/request logging, exposes the health endpoint, mounts the product router, orchestrates conversational shopping and exposes supporting shopping workflow endpoints.

### `server/src/features/shopping/conversation.js`

- Builds a conversational shopping response from the current message, recent history and previous intent.
- Uses the configured OpenAI-compatible chat endpoint when an AI key is available.
- Normalizes the structured intent returned by the model.
- Provides a deterministic fallback when AI is not configured or a usable AI response is unavailable.
- Carries previous product context so broad rejection feedback can exclude already-shown recommendations.
- Keeps the conversation decision separate from external product retrieval.

The model output is untrusted input: normalization and validation must remain in place.

### `server/src/features/shopping/intent.js`

Provides deterministic parsing of common shopping terms and builds a search query. This is a fallback/helper parser, not a substitute for full natural-language understanding.

### `server/src/features/shopping/products.js`

Normalizes provider listing objects into the application's product shape.

### `server/src/features/shopping/ranking.js`

Ranks and filters normalized listings using the structured shopping intent, including budget and excluded product names. Preserve hard user constraints when changing ranking.

### `server/src/providers/serpapi.js`

Encapsulates the SerpApi HTTP request, India locale, timeout handling and provider error mapping. Keep external provider-specific code inside this boundary.

### `server/src/routes/shopping.js`

Creates the `/api/products` router, including intent parsing and Google Shopping search.

### `server/src/store.js`

Defines Mongoose models for products and shopping records. If `MONGO_URI` is configured, records use MongoDB; otherwise the application uses an in-memory demo store. The in-memory data resets when the server restarts. The current store is not a multi-tenant/user-isolated production data layer.

## 6. HTTP API

All routes are mounted by the Express server.

| Method | Path | Responsibility |
|---|---|---|
| GET | `/api/health` | Reports API, search, AI and database configuration status |
| POST | `/api/agent/chat` | Conversational shopping; may invoke Google Shopping search |
| POST | `/api/products/intent` | Deterministic structured intent extraction |
| POST | `/api/products/search` | Google Shopping search, normalization and ranking |
| POST | `/api/styling/looks` | Currently returns HTTP 501; look builder is pending |
| GET/POST/DELETE | `/api/cart`, `/api/cart/:id` | Demo cart operations |
| GET/POST | `/api/wishlist` | Wishlist operations |
| POST/GET | `/api/designers/rfq` | Stores and lists demo designer requests; no designer is contacted |
| POST | `/api/checkout` | Sandbox/demo order creation; no payment is charged |
| GET | `/api/orders` | Lists order records |
| GET | `/api/ledger` | Lists informational demo ledger records |
| POST | `/api/wishlist/monitor` | Manually triggered demo response; no live retailer polling |

The client and server must be updated together when API payloads or response contracts change.

### Chat attachments

`POST /api/agent/chat` accepts up to three JPG, PNG or WEBP image attachments (maximum 2 MB each) and up to five HTTP(S) product URLs. The client shows image previews and supports removing selected images and renders sent images inline inside the corresponding user chat bubble. When images are present, the Groq provider uses the vision-capable `qwen/qwen3.8-27b` model; the regular configured chat model remains in use for text-only turns. Product URLs are passed as user-provided references only; the server does not fetch them. Image analysis currently requires the Groq provider.

## 7. Main request flows

### Conversational shopping

1. The browser sends the latest message, conversation history, previous intent and previously displayed product context to `POST /api/agent/chat`.
2. The conversation module calls the configured AI provider or uses its fallback parser.
3. If more information is required, the API returns a question without searching.
4. If enough intent is available, the server builds/uses a search query and calls SerpApi.
5. Provider listings are normalized and ranked against the intent.
6. The response returns the assistant reply, normalized intent, products and search metadata.

If SerpApi is not configured, the endpoint reports that live product search is unavailable; it must not invent live products.

### Direct product search

1. The client sends a message/query and optional structured intent to `POST /api/products/search`.
2. The shopping router builds a query and calls the SerpApi provider.
3. Results are normalized and ranked.
4. The response includes result count, provider/search metadata, and returned listings.

### Cart and demo checkout

Cart, wishlist, RFQ, order and ledger operations are persisted through `store.js`. The checkout endpoint creates a sandbox-confirmed order and informational ledger record. It does not integrate a payment gateway or receive money.

## 8. Configuration

Backend variables are listed in `server/.env.example`. Important names:

| Variable | Purpose |
|---|---|
| `PORT` | Express server port |
| `CLIENT_ORIGIN` | Allowed browser origin for CORS |
| `MONGO_URI` | Optional MongoDB connection |
| `SERPAPI_KEY` | SerpApi Google Shopping access |
| `GROQ_API_KEY` | Groq API credential |
| `AI_API_KEY` | Generic/legacy OpenAI-compatible API credential |
| `AI_PROVIDER` | Provider selection |
| `AI_BASE_URL` | OpenAI-compatible API base URL |
| `AI_MODEL` | Chat model name |

The frontend may use `VITE_API_BASE_URL` to target the deployed backend. Only expose non-secret variables prefixed with `VITE_` to browser code.

Never commit real secrets. Do not copy secret values into logs, issues, documentation or chat.

## 9. Local development and validation

Run the backend:

```bash
cd server
npm install
npm run dev
```

Run the frontend in a separate terminal:

```bash
cd client
npm install
npm run dev
```

Backend tests:

```bash
cd server
npm test
```

Frontend production build:

```bash
cd client
npm run build
```

Use `GET /api/health` to inspect configuration status. A configured status confirms that an environment variable is present; it does not prove that an external API call or full user flow succeeds.

## 10. Deployment model

The repository's current deployment setup uses:

- Vercel for the frontend, with the `client` directory as the project root.
- Render for the backend, with the `server` directory as the service root.
- Environment variables configured in the hosting dashboards rather than committed files.

Confirm the actual hosting settings before changing deployment configuration. A successful build/deploy is not equivalent to end-to-end verification; test the deployed health endpoint and a real chat/search flow.

## 11. Current limitations and architectural gaps

- No production authentication, authorization or user-specific data isolation.
- No direct official retailer integrations or guaranteed live inventory.
- Google Shopping result completeness and attributes depend on the provider response.
- Chat supports basic image understanding through Groq vision and user-supplied product URL references. Garment segmentation and visual embeddings are not implemented.
- `/api/styling/looks` is not implemented and returns 501.
- Designer RFQs are stored as demo requests; there is no live designer network or dispatch.
- Checkout is sandbox-only; no payment gateway, settlement or verified webhook.
- Ledger records are informational; no wallet balance, custody, savings or investment product.
- Wishlist monitoring does not continuously poll retailer prices or stock.
- Automated tests cover selected backend behavior; do not assume comprehensive integration or end-to-end coverage.

These are explicit boundaries. Update this section as capabilities are implemented and verified, not merely planned.
