# Agent Guide — LooksyAI

This file is the working agreement for AI coding agents and human contributors. Read it before changing code.

## Product intent

LooksyAI is an AI-assisted fashion shopping platform for users in India. The intended experience is a personal fashion stylist that understands natural-language shopping requests, searches product listings, compares options against the user's constraints, and helps the user make an informed decision.

Build toward the larger product vision incrementally. Do not present planned capabilities as implemented.

## Repository map

- `client/`: React 18 + Vite browser application. The current UI is primarily in `client/src/main.jsx`; styles are in `client/src/style.css`.
- `server/`: Node.js ES-module application using Express.
- `server/src/server.js`: Express app, API routes, health endpoint, shopping conversation orchestration, product search, cart, wishlist, RFQ, demo checkout, orders and ledger.
- `server/src/features/shopping/`: intent parsing, conversation/AI handling, product normalization and ranking.
- `server/src/providers/serpapi.js`: Google Shopping provider adapter.
- `server/src/routes/shopping.js`: product intent and search routes.
- `server/src/store.js`: MongoDB models plus in-memory fallback store.
- `documentation/`: implementation notes and setup guides.
- `project_FEATURES/`: original project feature/reference material.

See [architecture.md](./architecture.md) for the current system design and request flows.

## Working rules

1. **Inspect before editing.** Read the relevant implementation, tests, package scripts and this architecture document. Follow existing patterns unless there is a clear reason to change them.
2. **Keep documentation truthful.** Update `architecture.md` whenever modules, routes, data flow, providers, persistence or deployment configuration change. Update implementation-status documentation when a capability changes from planned to implemented, or vice versa.
3. **No fabricated capabilities.** Google Shopping via SerpApi is an aggregator search integration, not an official direct Amazon/Flipkart/Myntra/AJIO partnership. Do not claim retailer inventory, price, stock, delivery, reviews or availability are guaranteed. Users must verify details on the retailer page.
4. **Protect money and user trust.** Cart/order/ledger flows currently include demo behavior. Checkout is not a real payment. The ledger is informational and does not hold funds. Never imply a wallet, savings account, investment, payment settlement or financial service exists until a compliant, tested integration is implemented.
5. **Protect secrets and personal data.** Never read secrets into chat output, log API keys, commit `.env` values, or place credentials in source/docs/tests. Use environment-variable names and `.env.example` placeholders only. Do not add unnecessary personal/body-profile data collection.
6. **Validate inputs.** Treat client input and provider responses as untrusted. Validate and bound request fields, handle provider failures and timeouts, and avoid leaking internal errors or secrets to clients.
7. **Handle chat attachments safely.** Accept only JPG, PNG and WEBP image attachments within the documented count and size limits. Validate data URLs and HTTP(S) product links on the server. Do not fetch user-supplied URLs unless a separately reviewed SSRF-safe feature is implemented.\n8. **Preserve constraints.** Shopping recommendations must respect the user's explicit budget and other constraints. Do not silently relax a hard limit. Rejected products should not reappear when exclusion context is available.
9. **Keep provider boundaries clean.** Put external service calls behind provider modules. Do not couple UI components directly to SerpApi or AI-provider details.
10. **Tests are part of the change.** Add/update tests for changed behavior. Run `cd server && npm test` for backend tests and `cd client && npm run build` for frontend production-build validation when relevant. Report exactly what was run and whether it passed; never say tests passed if they were not executed.
11. **Avoid unrelated churn.** Do not reformat or rewrite unrelated files. Do not add generated output, local environment files, dependency folders, or build artifacts as part of a feature.
12. **Keep API compatibility deliberate.** If changing request/response shapes, update both client and server, tests, and documentation together.
13. **Use safe Git workflow.** Create a focused feature/docs branch from `main`, make small descriptive commits, and open a pull request to `main`. Do not merge a PR unless the repository owner explicitly asks. Do not force-push or rewrite shared history.

## Environment variables

Backend configuration is documented in `server/.env.example`. Common variables include:

- `PORT`
- `CLIENT_ORIGIN`
- `MONGO_URI`
- `SERPAPI_KEY`
- `GROQ_API_KEY` or `AI_API_KEY`
- `AI_PROVIDER`
- `AI_BASE_URL`
- `AI_MODEL`

Frontend API configuration uses `VITE_API_BASE_URL` where configured by the client.

Never copy real values into documentation or commit local `.env` files.

## Definition of done

A change is ready for review when its scope is focused, relevant tests/build checks have been run (or explicitly marked not run), error and empty states are handled, docs are updated, secrets are absent, and the PR explains behavior and limitations.
