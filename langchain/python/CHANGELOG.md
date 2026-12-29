# Changelog

## 0.1.3

- **Bugfix:** **PyPI 0.1.2 raised `ValidationError` after payment** because models required `verdict` while shops return `preflight_verdict` and `vet_verdict`. Upgrade from 0.1.2 is strongly recommended.
- Pydantic models use shop field names; `verdict` is a computed alias. Tool output includes both via `model_dump()`.
- `ResponseParseError` attaches the raw body when parsing fails after HTTP 200.
- OpenAPI example fixture tests.

## 0.1.2

Compared to **PyPI 0.1.1**, this release ships code already on `main` from PR #27 (merged 2026-12-24) that was never published:

- **Trade preflight** (`fetch_trade_preflight`, `create_trade_preflight_tool`) — Edge Signals `GET /v1/trade/preflight`, ~**$0.05** USDC on Base.
- **Multi-chain gas** (`fetch_gas_multi`, `create_gas_multi_tool`) — `GET /v1/gas/multi`, ~**$0.003** USDC.
- **Token price history** (`fetch_token_history`, `create_token_history_tool`) — `GET /v1/token/history`, ~**$0.003** USDC.
- **Pathmint seller vet** (`fetch_seller_vet`, `create_seller_vet_tool`) — Pathmint `GET /v1/seller/vet`, ~**$0.08** USDC.
- URL builders, Pydantic response models, and `PATHMINT_BASE` / `EDGE_SIGNALS_KITS_REF` exports for the above.
- PyPI metadata: keywords, trove classifiers, and project URLs.

**Token Verdict** (~$0.01, price from HTTP 402) is unchanged from 0.1.1. Additive API only — no breaking changes for 0.1.1 importers.

## 0.1.1

- Add `create_safe_http_get`, `create_safe_async_http_get`, `read_response_json_limited` / `read_response_json_limited_async` (64 KiB cap), and default hardening in `fetch_token_verdict`.
- Tool description defers price to HTTP 402 `PAYMENT-REQUIRED`.

## 0.1.0

- Initial release.