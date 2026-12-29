import json
from pathlib import Path

from edge_signals_function_tool import (
    SellerVetFunctionTool,
    TokenVerdictFunctionTool,
    TradePreflightFunctionTool,
)

FIXTURES_PATH = (
    Path(__file__).resolve().parents[2] / "shared/fixtures/openapi-examples.json"
)
OPENAPI_EXAMPLES = json.loads(FIXTURES_PATH.read_text())


class Resp:
    def __init__(self, payload: dict):
        self.payload = payload
        self.status_code = 200

    def json(self):
        return self.payload


def test_token_verdict_function_tool():
    tool = TokenVerdictFunctionTool(
        http_get=lambda _u: Resp(OPENAPI_EXAMPLES["token_verdict"])
    )
    assert tool.definition["name"] == "edge_signals_token_verdict"
    out = tool.invoke("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")
    assert "SAFE" in out


def test_trade_preflight_function_tool():
    tool = TradePreflightFunctionTool(
        http_get=lambda _u: Resp(OPENAPI_EXAMPLES["trade_preflight"])
    )
    out = tool.invoke("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")
    assert json.loads(out)["preflight_verdict"] == "GO"


def test_seller_vet_function_tool():
    tool = SellerVetFunctionTool(
        http_get=lambda _u: Resp(OPENAPI_EXAMPLES["seller_vet"])
    )
    out = tool.invoke("https://example.com/v1/paid")
    payload = json.loads(out)
    assert payload["vet_verdict"] == "CAUTION"