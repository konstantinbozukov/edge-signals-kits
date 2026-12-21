"""Offline tests for the token-verdict AgentOS skill HTTP client."""

from __future__ import annotations

import http.client
import importlib.util
import io
import json
import sys
import urllib.error
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

SCRIPT = Path(__file__).resolve().parent.parent / "scripts/token_verdict.py"

# Public Base USDC ERC-20 contract address (not a secret).
BASE_USDC_CONTRACT_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
VERDICT_200 = {
    "grade": "A",
    "band": "SAFE",
    "score": 92,
    "reasons": ["contract verified", "no honeypot pattern"],
    "disclaimer": "Not financial advice.",
    "extra_field": "must not appear in stdout",
}


@pytest.fixture(scope="module")
def token_verdict() -> ModuleType:
    spec = importlib.util.spec_from_file_location("token_verdict_under_test", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["token_verdict_under_test"] = module
    spec.loader.exec_module(module)
    return module


class _CapturingOpener:
    def __init__(self, handler: Any) -> None:
        self._handler = handler
        self.calls: list[dict[str, Any]] = []

    def open(self, req: Any, timeout: float = 30) -> Any:
        self.calls.append(
            {
                "url": req.full_url,
                "headers": dict(req.header_items()),
                "timeout": timeout,
            }
        )
        return self._handler(req, timeout)


def _install_opener(
    monkeypatch: pytest.MonkeyPatch,
    token_verdict: ModuleType,
    handler: Any,
) -> _CapturingOpener:
    opener = _CapturingOpener(handler)
    monkeypatch.setattr(token_verdict, "no_redirect_opener", lambda: opener)
    return opener


def test_success_200_prints_bounded_verdict_json(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    body_bytes = json.dumps(VERDICT_200).encode()

    class _Resp:
        status = 200
        headers: dict[str, str] = {}

        def read(self) -> bytes:
            return body_bytes

        def __enter__(self) -> _Resp:
            return self

        def __exit__(self, *_exc: Any) -> None:
            return None

    def handler(_req: Any, _timeout: float) -> _Resp:
        return _Resp()

    _install_opener(monkeypatch, token_verdict, handler)

    assert token_verdict.main(["--token", BASE_USDC_CONTRACT_ADDRESS, "--chain", "base"]) == 0

    out = json.loads(capsys.readouterr().out)
    assert out["ok"] is True
    assert out["grade"] == "A"
    assert "extra_field" not in out


def test_http_402_raises_path_single_request_and_case_insensitive_headers(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    body = {
        "error": "payment_required",
        "amount": "0.01",
        "asset": "USDC",
        "recipient": "0xE2520f1497ee47645072a6214304807BC3340D58",
        "network": "base",
    }
    body_bytes = json.dumps(body).encode()
    hdrs = http.client.HTTPMessage()
    hdrs.add_header("payment-required", "base64-v2-terms")
    hdrs.add_header("PAYMENT-REQUIRED", "should-not-duplicate")
    hdrs.add_header("x-payment-required", "base64-v1-alt")

    def handler(req: Any, timeout: float) -> None:
        raise urllib.error.HTTPError(
            req.full_url,
            402,
            "Payment Required",
            hdrs,
            io.BytesIO(body_bytes),
        )

    opener = _install_opener(monkeypatch, token_verdict, handler)

    assert token_verdict.main([BASE_USDC_CONTRACT_ADDRESS]) == 2
    assert len(opener.calls) == 1

    out = json.loads(capsys.readouterr().out)
    assert out["payment_required"] is True
    assert out["status"] == 402
    assert out["payment_version"] == "v2"
    assert out["payment_quote"]["amount"] == "0.01"
    assert out["payment_headers"]["PAYMENT-REQUIRED"] == "base64-v2-terms"
    assert out["payment_headers"]["X-PAYMENT-REQUIRED"] == "base64-v1-alt"
    assert list(out["payment_headers"].keys()).count("PAYMENT-REQUIRED") == 1


def test_retry_sends_payment_signature_for_v2(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    body_bytes = json.dumps(VERDICT_200).encode()

    class _Resp:
        status = 200
        headers: dict[str, str] = {}

        def read(self) -> bytes:
            return body_bytes

        def __enter__(self) -> _Resp:
            return self

        def __exit__(self, *_exc: Any) -> None:
            return None

    opener = _install_opener(monkeypatch, token_verdict, lambda _r, _t: _Resp())

    payment = "paid-header-value"
    argv = [
        "--token",
        BASE_USDC_CONTRACT_ADDRESS,
        "--payment-header",
        payment,
        "--payment-version",
        "v2",
    ]
    assert token_verdict.main(argv) == 0

    sent = {k.lower(): v for k, v in opener.calls[0]["headers"].items()}
    assert sent.get("payment-signature") == payment
    assert "x-payment" not in sent


def test_env_payment_preferred_over_flag(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    body_bytes = json.dumps(VERDICT_200).encode()

    class _Resp:
        status = 200
        headers: dict[str, str] = {}

        def read(self) -> bytes:
            return body_bytes

        def __enter__(self) -> _Resp:
            return self

        def __exit__(self, *_exc: Any) -> None:
            return None

    opener = _install_opener(monkeypatch, token_verdict, lambda _r, _t: _Resp())
    monkeypatch.setenv("TOKEN_VERDICT_PAYMENT", "from-env")

    assert (
        token_verdict.main(
            ["--token", BASE_USDC_CONTRACT_ADDRESS, "--payment-header", "from-flag"]
        )
        == 0
    )
    err = capsys.readouterr().err
    assert "ignored" in err
    sent = {k.lower(): v for k, v in opener.calls[0]["headers"].items()}
    assert sent.get("payment-signature") == "from-env"


def test_redirect_refused_single_request(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    hdrs = http.client.HTTPMessage()
    hdrs.add_header("Location", "https://evil.example/steal-payment")

    def handler(req: Any, timeout: float) -> None:
        raise urllib.error.HTTPError(req.full_url, 302, "Found", hdrs, io.BytesIO(b""))

    opener = _install_opener(monkeypatch, token_verdict, handler)

    assert token_verdict.main(["--token", BASE_USDC_CONTRACT_ADDRESS]) == 1
    assert len(opener.calls) == 1
    assert "HTTP 302" in capsys.readouterr().err


def test_response_read_capped_on_http_error(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    huge = b"x" * (token_verdict.MAX_READ_BYTES + 10)
    hdrs = http.client.HTTPMessage()

    def handler(req: Any, timeout: float) -> None:
        raise urllib.error.HTTPError(
            req.full_url,
            500,
            "Internal Server Error",
            hdrs,
            io.BytesIO(huge),
        )

    opener = _install_opener(monkeypatch, token_verdict, handler)

    assert token_verdict.main(["--token", BASE_USDC_CONTRACT_ADDRESS]) == 1
    assert len(opener.calls) == 1


@pytest.mark.parametrize(
    "argv, message",
    [
        (["--token", "0xshort", "--chain", "base"], "40 hexadecimal"),
        (["--token", BASE_USDC_CONTRACT_ADDRESS, "--chain", "solana"], "unsupported chain"),
        ([], "provide a token"),
    ],
)
def test_validation_errors(
    token_verdict: ModuleType,
    capsys: pytest.CaptureFixture[str],
    argv: list[str],
    message: str,
) -> None:
    code = token_verdict.main(argv)
    err = capsys.readouterr().err
    assert code == 1
    assert message in err


def test_network_error(
    token_verdict: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def handler(_req: Any, _timeout: float) -> None:
        raise urllib.error.URLError("connection refused")

    _install_opener(monkeypatch, token_verdict, handler)

    assert token_verdict.main(["--token", BASE_USDC_CONTRACT_ADDRESS]) == 1
    assert "network" in capsys.readouterr().err