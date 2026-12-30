# Changelog

## 0.1.5

- **Exported clients:** `fetchTokenVerdictBatch`, `fetchPayClearanceCompile`, `fetchLiveSellerCompile`, `fetchMerchantTruthCompile` and URL builders for batch token verdict (~**$0.16**) and Pathmint compile routes (~**$0.25** / **$0.35** / **$0.55**). Use [`?ref=edge-signals-kits`](https://github.com/konstantinbozukov/edge-signals-kits) in quickstarts.
- **Test:** `npm run test:pack` now covers batch + pay-clearance paid calls (fake shop) in addition to Token Verdict and trade preflight regression.

## 0.1.4

- **Bugfix:** `viem`, `@x402/fetch`, and `@x402/evm` are regular dependencies again so `npm install --omit=optional` still includes the libraries `loadX402Fetch` needs for paid calls.
- **Test:** Packed tarball install smoke test (normal install and `--omit=optional`) with a local fake shop and facilitator and a full x402 paid Token Verdict round-trip.

## 0.1.3

- **Bugfix:** `loadX402Fetch` imported `registerExactEvmScheme` from `@x402/evm/exact/client/register`, which is not an exported path in `@x402/evm` 2.x (use `@x402/evm/exact/client`).
- **Bugfix:** `createSafeFetch` dropped payment headers on x402 paid retries when only a signed `Request` was passed; align with LangChain JS safe-fetch merge behavior.
- **Bugfix:** `fetchTradePreflight` / `fetchSellerVet` parse `preflight_verdict` and `vet_verdict` from live shops; `verdict` remains a runtime alias.
- OpenAPI-aligned response types; `ResponseParseError` includes raw payload on parse failure.
- OpenAPI example fixture tests.
- npm **0.1.2** was never published.

## 0.1.2

Compared to **npm 0.1.1**, this release ships PR #27 client helpers (merged 2026-12-24) that were never published:

- **HTTP clients** (use the plugin’s x402 fetch via `setEdgeSignalsFetch` / `X402_PAYER_PRIVATE_KEY`): `fetchTradePreflight` (~**$0.05** USDC), `fetchGasMulti` (~**$0.003**), `fetchTokenHistory` (~**$0.003**), `fetchSellerVet` (~**$0.08**), plus matching `build*Url` helpers and `PATHMINT_BASE`.
- **Plugin surface unchanged**: still only `TOKEN_VERDICT_BEFORE_SWAP` action and `EDGE_SIGNALS_TOKEN_VERDICT` provider (~$0.01 Token Verdict).
- npm discovery metadata: keywords and description.

Additive exports only — no breaking changes for 0.1.1 importers.

## 0.1.1

- Wrap x402 payment fetch with shared safe-fetch (no redirects, HTTPS-only, payment header host binding).
- Cap Token Verdict JSON bodies at 64 KiB when reading responses.
- Action description defers price to HTTP 402.

## 0.1.0

- Initial release.