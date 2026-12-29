import json
from pathlib import Path

import pytest

from edge_signals_langchain import (
    ResponseParseError,
    TradePreflightResponse,
    fetch_gas_multi,
    fetch_seller_vet,
    fetch_token_history,
    fetch_token_verdict,
    fetch_trade_preflight,
)

FIXTURES_PATH = (
    Path(__file__).resolve().parents[3] / "shared/fixtures/openapi-examples.json"
)
OPENAPI_EXAMPLES = json.loads(FIXTURES_PATH.read_text())


def _resp(payload: dict):
    return type(
        "R",
        (),
        {"status_code": 200, "json": lambda self: payload},
    )()


def test_token_verdict_openapi_example():
    payload = OPENAPI_EXAMPLES["token_verdict"]
    out = fetch_token_verdict("0x1", http_get=lambda _u: _resp(payload))
    assert out.band == payload["band"]
    assert out.score == payload["score"]


def test_trade_preflight_openapi_example():
    payload = OPENAPI_EXAMPLES["trade_preflight"]
    out = fetch_trade_preflight("0x1", http_get=lambda _u: _resp(payload))
    assert out.preflight_verdict == "GO"
    assert out.verdict == "GO"
    dumped = out.model_dump()
    assert dumped["preflight_verdict"] == "GO"
    assert dumped["verdict"] == "GO"
    assert "blockers" in dumped


def test_trade_preflight_legacy_verdict_alias_still_parses():
    legacy = {"verdict": "BLOCK", "token": "0x1"}
    out = TradePreflightResponse.model_validate(legacy)
    assert out.preflight_verdict == "BLOCK"
    assert out.verdict == "BLOCK"


def test_gas_multi_openapi_example():
    payload = OPENAPI_EXAMPLES["gas_multi"]
    out = fetch_gas_multi(http_get=lambda _u: _resp(payload))
    assert out.model_dump()["product"] == "gas-multi"
    assert "base" in out.model_dump()["chains"]


def test_token_history_openapi_example():
    payload = OPENAPI_EXAMPLES["token_history"]
    out = fetch_token_history(http_get=lambda _u: _resp(payload))
    assert out.model_dump()["query"] == "ethereum"
    assert out.model_dump()["changePct"] == 1.2


def test_seller_vet_openapi_example():
    payload = OPENAPI_EXAMPLES["seller_vet"]
    out = fetch_seller_vet("https://example.com", http_get=lambda _u: _resp(payload))
    assert out.vet_verdict == "CAUTION"
    assert out.verdict == "CAUTION"
    assert out.score == 55
    assert out.flags == ["no_outside_settlements"]


def test_response_parse_error_includes_raw_payload():
    bad = {"unexpected": True}
    with pytest.raises(ResponseParseError) as exc:
        fetch_trade_preflight("0x1", http_get=lambda _u: _resp(bad))
    assert exc.value.raw == bad