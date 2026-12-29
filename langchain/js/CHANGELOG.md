# Changelog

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