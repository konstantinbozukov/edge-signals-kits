# Changelog

## 0.1.2

- npm metadata: keywords, description (no code changes).

## 0.1.1

- Add `createSafeFetch` and `readResponseJsonLimited` (64 KiB cap) for x402 buyer hardening: no redirect following, HTTPS enforcement, safe `PAYMENT-SIGNATURE` / `X-PAYMENT` handling, and streaming response limits.
- Token Verdict client applies safe fetch by default; tool copy defers price to HTTP 402 `PAYMENT-REQUIRED`.

## 0.1.0

- Initial release.