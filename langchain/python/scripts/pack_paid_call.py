#!/usr/bin/env python3
"""Run from a fresh install after `pip install` the built wheel. Env: PACK_TEST_PRIVATE_KEY."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import requests
from eth_account import Account
from requests.adapters import HTTPAdapter
from x402 import x402ClientSync
from x402.http.clients.requests import wrapRequestsWithPayment
from x402.http.utils import encode_payment_required_header
from x402.schemas.payments import PaymentRequired
from x402.mechanisms.evm.exact.register import register_exact_evm_client

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(_REPO_ROOT / "shared" / "python"))
sys.path.insert(0, str(_SCRIPTS_DIR))

from pack_readme_blocks import (  # noqa: E402
    run_readme_async_httpx_example,
    run_readme_sync_requests_example,
)

from edge_signals_langchain import (  # noqa: E402
    EDGE_SIGNALS_KITS_REF,
    fetch_live_seller_compile,
    fetch_merchant_truth_compile,
    fetch_pay_clearance_compile,
    fetch_token_verdict,
    fetch_token_verdict_batch,
    fetch_trade_preflight,
)

FIXTURES_PATH = Path(os.environ.get("PACK_FIXTURES_PATH", ""))
if not FIXTURES_PATH.is_file():
    raise SystemExit("PACK_FIXTURES_PATH must point to openapi-examples.json")

FIXTURES = json.loads(FIXTURES_PATH.read_text())
BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
PAY_TO_SHOP = "0x0000000000000000000000000000000000000001"
FACILITATOR_HOST = "facilitator.pack-test.local"

PRICE_ATOMIC = {
    "token-verdict": "10000",
    "trade-preflight": "50000",
    "token-verdict-batch": "160000",
    "pay-clearance": "250000",
    "live-seller": "350000",
    "merchant-truth": "550000",
}

payments: dict[str, int] = {}
facilitator_hits = 0


def _payment_required(resource_url: str, amount: str) -> dict:
    return {
        "error": "Payment required",
        "x402Version": 2,
        "resource": {"url": resource_url},
        "accepts": [
            {
                "scheme": "exact",
                "network": "eip155:8453",
                "asset": BASE_USDC,
                "amount": amount,
                "payTo": PAY_TO_SHOP,
                "maxTimeoutSeconds": 300,
                "extra": {"name": "USD Coin", "version": "2"},
            }
        ],
    }


def _has_payment(headers: dict) -> bool:
    lowered = {k.lower(): v for k, v in headers.items()}
    for name in ("payment-signature", "x-payment"):
        if lowered.get(name):
            return True
    return False


def _response(status: int, payload: dict, *, headers: dict | None = None) -> requests.Response:
    content = json.dumps(payload).encode()

    class _Raw:
        closed = False

        def stream(self, decode_content: bool = True):  # noqa: ARG002
            yield content

        def close(self) -> None:
            self.closed = True

    resp = requests.Response()
    resp.status_code = status
    resp.headers["Content-Type"] = "application/json"
    if headers:
        resp.headers.update(headers)
    resp._content = content
    resp.raw = _Raw()  # x402 reads capped body via stream=True
    return resp


class PackFakeShopAdapter(HTTPAdapter):
    def send(self, request, **kwargs):  # type: ignore[no-untyped-def]
        global facilitator_hits
        from urllib.parse import urlparse

        parsed = urlparse(request.url)
        host = parsed.hostname or ""
        path = parsed.path
        resource_url = request.url

        if host == FACILITATOR_HOST:
            facilitator_hits += 1
            return _response(200, {"success": True, "status": "ok"})

        def route(key: str, amount: str, body: dict) -> requests.Response:
            if host not in ("signals.edge.report", "pathmint.edge.report"):
                raise RuntimeError(f"unexpected host {host}")
            if _has_payment(dict(request.headers)):
                payments[key] = payments.get(key, 0) + 1
                return _response(200, body)
            pr = PaymentRequired.model_validate(
                _payment_required(resource_url, amount)
            )
            header = encode_payment_required_header(pr)
            return _response(
                402,
                pr.model_dump(mode="json"),
                headers={"PAYMENT-REQUIRED": header},
            )

        if host == "signals.edge.report" and path == "/v1/token-verdict":
            return route("token-verdict", PRICE_ATOMIC["token-verdict"], FIXTURES["token_verdict"])
        if host == "signals.edge.report" and path == "/v1/trade/preflight":
            return route(
                "trade-preflight",
                PRICE_ATOMIC["trade-preflight"],
                FIXTURES["trade_preflight"],
            )
        if host == "signals.edge.report" and path == "/v1/token-verdict/batch":
            return route(
                "token-verdict-batch",
                PRICE_ATOMIC["token-verdict-batch"],
                FIXTURES["token_verdict_batch"],
            )
        if host == "pathmint.edge.report" and path == "/v1/paths/x402-pay-clearance/compile":
            return route(
                "pay-clearance",
                PRICE_ATOMIC["pay-clearance"],
                FIXTURES["pay_clearance_compile"],
            )
        if host == "pathmint.edge.report" and path == "/v1/paths/x402-live-seller/compile":
            return route(
                "live-seller",
                PRICE_ATOMIC["live-seller"],
                FIXTURES["live_seller_compile"],
            )
        if host == "pathmint.edge.report" and path == "/v1/paths/x402-merchant-truth/compile":
            return route(
                "merchant-truth",
                PRICE_ATOMIC["merchant-truth"],
                FIXTURES["merchant_truth_compile"],
            )
        raise RuntimeError(f"unexpected pack test URL {resource_url}")


def main() -> None:
    pk = os.environ.get("PACK_TEST_PRIVATE_KEY")
    if not pk or not pk.startswith("0x") or len(pk) != 66:
        raise SystemExit("PACK_TEST_PRIVATE_KEY must be a 32-byte hex key")

    client = register_exact_evm_client(x402ClientSync(), signer=Account.from_key(pk))
    fake = PackFakeShopAdapter()
    orig_http_send = HTTPAdapter.send

    def _patched_http_send(self, request, **kwargs):  # type: ignore[no-untyped-def]
        if type(self).__name__ == "x402HTTPAdapter":
            return fake.send(request, **kwargs)
        return orig_http_send(self, request, **kwargs)

    HTTPAdapter.send = _patched_http_send  # type: ignore[method-assign]
    try:
        session = wrapRequestsWithPayment(requests.Session(), client)

        def _strip_httpx_kwargs(kwargs: dict) -> dict:
            out = dict(kwargs)
            out.pop("follow_redirects", None)
            return out

        def http_get(url: str, **kwargs):  # type: ignore[no-untyped-def]
            return session.get(url, **_strip_httpx_kwargs(kwargs))

        def http_post(url: str, **kwargs):  # type: ignore[no-untyped-def]
            return session.post(url, **_strip_httpx_kwargs(kwargs))

        token = "0x" + "a" * 40
        t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
        t2 = "0x4200000000000000000000000000000000000006"

        verdict = fetch_token_verdict(token, http_get=http_get)
        assert verdict.band == "SAFE" and verdict.grade == "A"
        assert payments.get("token-verdict", 0) > 0

        preflight = fetch_trade_preflight(
            t1, ref=EDGE_SIGNALS_KITS_REF, http_get=http_get
        )
        assert preflight.preflight_verdict == "GO"
        assert payments.get("trade-preflight", 0) > 0

        batch = fetch_token_verdict_batch(
            f"{t1},{t2}", ref=EDGE_SIGNALS_KITS_REF, http_get=http_get
        )
        assert batch.model_dump().get("count") == 2
        assert payments.get("token-verdict-batch", 0) > 0

        pay_to = "0xE2520f1497ee47645072a6214304807BC3340D58"
        clearance = fetch_pay_clearance_compile(
            {"payTo": pay_to, "amountUsd": 5},
            ref=EDGE_SIGNALS_KITS_REF,
            http_post=http_post,
        )
        assert clearance.model_dump().get("verdict") == "ABORT"
        assert payments.get("pay-clearance", 0) > 0

        live = fetch_live_seller_compile(
            {"job": "wallet balance"},
            ref=EDGE_SIGNALS_KITS_REF,
            http_post=http_post,
        )
        assert live.model_dump().get("scanned") == 6
        assert payments.get("live-seller", 0) > 0

        truth = fetch_merchant_truth_compile(
            {"payTo": pay_to},
            ref=EDGE_SIGNALS_KITS_REF,
            http_post=http_post,
        )
        assert truth.model_dump().get("unique_outside") == 7
        assert payments.get("merchant-truth", 0) > 0

        run_readme_sync_requests_example(pk=pk, fake_adapter=fake)
        run_readme_async_httpx_example(pk=pk, fake_adapter=fake)

        print(
            "langchain python pack paid call ok",
            {"facilitator_hits": facilitator_hits, "payments": payments},
        )
    finally:
        HTTPAdapter.send = orig_http_send  # type: ignore[method-assign]


if __name__ == "__main__":
    main()