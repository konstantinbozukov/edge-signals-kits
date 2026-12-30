# Changelog

## 0.1.4

- **New helpers:** `fetchTokenVerdictBatch` / `createTokenVerdictBatchTool` — Edge Signals `GET /v1/token-verdict/batch?tokens=…&chain=base&ref=edge-signals-kits`, ~**$0.16** USDC.
- **Pathmint compile helpers:** `fetchPayClearanceCompile`, `fetchLiveSellerCompile`, `fetchMerchantTruthCompile` and matching LangChain tools — `POST /v1/paths/x402-pay-clearance/compile` (~**$0.25**), `POST /v1/paths/x402-live-seller/compile` (~**$0.35**), `POST /v1/paths/x402-merchant-truth/compile` (~**$0.55**). Quickstarts append [`?ref=edge-signals-kits`](https://github.com/konstantinbozukov/edge-signals-kits).
- **Test:** `npm run test:pack` — packed tarball install + full x402 paid round-trip against a local fake shop/facilitator (new routes + trade preflight regression).

## 0.1.3

- **Bugfix:** `createSafeFetch` dropped `PAYMENT-SIGNATURE` on `@x402/fetch` paid retries (signed `Request` with no `init`). The documented double safe-fetch stack could loop on HTTP 402 instead of paying. Merges `Request` headers/method/body/signal with `init` before the inner fetch.
- **Bugfix:** Parse live shop fields `preflight_verdict` (trade preflight) and `vet_verdict` (seller vet). Keep `verdict` as a runtime alias for 0.1.2 callers; LangChain tools JSON still includes both the shop field and the alias.
- Align TS types with OpenAPI for gas multi and token history (`query`, `baseFeePerGasGwei`, etc.).
- `ResponseParseError` carries the raw HTTP 200 body when validation/normalization fails.
- Tests use public OpenAPI example payloads (`shared/fixtures/openapi-examples.json`).
- npm **0.1.2** was never published; install **0.1.3** (or stay on 0.1.1 until you upgrade).

## 0.1.2

Compared to **npm 0.1.1**, this release ships code already on `main` from PR #27 (merged 2026-12-24) that was never published:

- **Trade preflight** (`fetchTradePreflight`, `createTradePreflightTool`) — Edge Signals `GET /v1/trade/preflight`, ~**$0.05** USDC on Base.
- **Multi-chain gas** (`fetchGasMulti`, `createGasMultiTool`) — `GET /v1/gas/multi`, ~**$0.003** USDC.
- **Token price history** (`fetchTokenHistory`, `createTokenHistoryTool`) — `GET /v1/token/history`, ~**$0.003** USDC.
- **Pathmint seller vet** (`fetchSellerVet`, `createSellerVetTool`) — Pathmint `GET /v1/seller/vet`, ~**$0.08** USDC.
- URL builders, response types, and `PATHMINT_BASE` / `EDGE_SIGNALS_KITS_REF` exports for the above.
- npm discovery metadata: keywords and description.

**Token Verdict** (~$0.01, price from HTTP 402) is unchanged from 0.1.1. Additive API only — no breaking changes for 0.1.1 importers.

## 0.1.1

- Add `createSafeFetch` and `readResponseJsonLimited` (64 KiB cap) for x402 buyer hardening: no redirect following, HTTPS enforcement, safe `PAYMENT-SIGNATURE` / `X-PAYMENT` handling, and streaming response limits.
- Token Verdict client applies safe fetch by default; tool copy defers price to HTTP 402 `PAYMENT-REQUIRED`.

## 0.1.0

- Initial release.