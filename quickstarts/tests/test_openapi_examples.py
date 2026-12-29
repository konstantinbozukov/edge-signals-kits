"""Document live shop response field names (from public OpenAPI examples)."""

import json
from pathlib import Path

FIXTURES_PATH = (
    Path(__file__).resolve().parents[2] / "shared/fixtures/openapi-examples.json"
)
OPENAPI_EXAMPLES = json.loads(FIXTURES_PATH.read_text())


def test_trade_preflight_uses_preflight_verdict_not_verdict():
    payload = OPENAPI_EXAMPLES["trade_preflight"]
    assert "preflight_verdict" in payload
    assert payload["preflight_verdict"] in ("GO", "CAUTION", "BLOCK")
    assert "verdict" not in payload


def test_seller_vet_uses_vet_verdict_not_verdict():
    payload = OPENAPI_EXAMPLES["seller_vet"]
    assert "vet_verdict" in payload
    assert payload["vet_verdict"] in ("TRUSTED", "CAUTION", "FAIL")
    assert "verdict" not in payload


def test_token_history_echoes_query_field():
    payload = OPENAPI_EXAMPLES["token_history"]
    assert payload.get("query") == "ethereum"