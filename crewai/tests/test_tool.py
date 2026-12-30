import json
from pathlib import Path

from edge_signals_tool import (
    EdgeSignalsTokenVerdictBatchTool,
    EdgeSignalsTokenVerdictTool,
    EdgeSignalsTradePreflightTool,
    PathmintLiveSellerCompileTool,
    PathmintMerchantTruthCompileTool,
    PathmintPayClearanceCompileTool,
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


def test_token_verdict_batch_tool_mock():
    t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
    t2 = "0x4200000000000000000000000000000000000006"
    seen: list[str] = []

    def getter(url: str):
        seen.append(url)
        return Resp({})

    tool = EdgeSignalsTokenVerdictBatchTool(http_get=getter)
    tool.run(f"{t1},{t2}")
    assert "token-verdict/batch" in seen[0]
    assert "tokens=" in seen[0]


def test_pathmint_compile_tools_mock():
    posts: list[tuple[str, dict]] = []

    def poster(url: str, json=None, **kwargs):
        posts.append((url, json))
        return type("R", (), {"status_code": 200, "json": lambda self: {"ok": True}})()

    pay = PathmintPayClearanceCompileTool(http_post=poster)
    pay.run(pay_to="0x0000000000000000000000000000000000000001", amount_usd=5.0)
    assert "pay-clearance/compile" in posts[0][0]

    live = PathmintLiveSellerCompileTool(http_post=poster)
    live.run("wallet")
    assert "live-seller/compile" in posts[1][0]

    truth = PathmintMerchantTruthCompileTool(http_post=poster)
    truth.run("0x0000000000000000000000000000000000000001")
    assert "merchant-truth/compile" in posts[2][0]
