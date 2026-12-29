import json
from pathlib import Path

from edge_signals_tool import (
    EdgeSignalsTokenVerdictTool,
    EdgeSignalsTradePreflightTool,
    PathmintSellerVetTool,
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


def test_crew_tool_mock():
    tool = EdgeSignalsTokenVerdictTool(
        http_get=lambda _u: Resp(OPENAPI_EXAMPLES["token_verdict"])
    )
    out = tool.run("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")
    assert "SAFE" in out


def test_trade_preflight_tool_mock():
    tool = EdgeSignalsTradePreflightTool(
        http_get=lambda _u: Resp(OPENAPI_EXAMPLES["trade_preflight"])
    )
    out = tool.run("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")
    payload = json.loads(out)
    assert payload["preflight_verdict"] == "GO"


def test_seller_vet_tool_mock():
    tool = PathmintSellerVetTool(
        http_get=lambda _u: Resp(OPENAPI_EXAMPLES["seller_vet"])
    )
    out = tool.run("https://signals.edge.report/v1/token-verdict")
    payload = json.loads(out)
    assert payload["vet_verdict"] == "CAUTION"
    assert payload["score"] == 55