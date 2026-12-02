# Changelog

## [1.0.0] - 2026-12-02

### Added

- AgentOS-installable `token-verdict` skill for Edge Signals Token Verdict
  (`GET https://signals.edge.report/v1/token-verdict`).
- `scripts/token_verdict.py` — stdlib client that refuses redirects, caps reads at
  64 KiB, bounds 200 output to grade/band/score/reasons/disclaimer, and surfaces
  HTTP 402 payment terms without implementing x402 (forwards `X-PAYMENT` or
  `PAYMENT-SIGNATURE` only when the user supplies a header).
- Offline tests in `tests/test_skill_token_verdict.py`.