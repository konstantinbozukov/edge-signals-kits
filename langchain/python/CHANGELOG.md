# Changelog

## 0.1.5

- **Bugfix:** `fetch_*`, tools, and LangChain factories accept a payment-enabled httpx client’s `.get` / `.post` directly. Async callables (and `httpx.AsyncClient` bound methods) are auto-wrapped with `create_safe_async_http_get` / `create_safe_async_http_post`; sync clients still use the sync safe wrappers. Callables already wrapped with the `create_safe_*` helpers are not double-wrapped.
- **Bugfix:** Sync `fetch_*` / `tool.invoke` now work under a running event loop (worker thread + dedicated loop) so the README async httpx example runs verbatim. Added `afetch_*` helpers and `tool.ainvoke` coroutines for native async agents.
- **Security:** Safe HTTP wrappers detect `requests` vs `httpx` redirect kwargs; retries no longer drop `allow_redirects=False` when `follow_redirects` is rejected (fixes redirect following and payment-header bleed on sync requests clients). Per-client kwargs and awaitable-at-call-time handling for lambda/async wrappers.
- README examples updated to match the supported setup (direct client methods; optional manual `create_safe_*` unchanged).

## 0.1.4

- **New helpers:** `fetch_token_verdict_batch`, `fetch_pay_clearance_compile`, `fetch_live_seller_compile`, `fetch_merchant_truth_compile` and LangChain tool factories — batch verdict (~**$0.16**), Pathmint pay-clearance / live-seller / merchant-truth compile (~**$0.25** / **$0.35** / **$0.55**). Shared `create_safe_http_post` for POST compiles. Examples use [`ref=edge-signals-kits`](https://github.com/konstantinbozukov/edge-signals-kits).
- **Test:** `langchain/python/scripts/test_pack.sh` — wheel install in a fresh venv + x402 paid round-trip against a mock shop (new routes + trade preflight regression).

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