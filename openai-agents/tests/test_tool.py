import json
from pathlib import Path

from edge_signals_function_tool import (
    LiveSellerCompileFunctionTool,
    MerchantTruthCompileFunctionTool,
    PayClearanceCompileFunctionTool,
    SellerVetFunctionTool,
    TokenVerdictBatchFunctionTool,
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


def test_token_verdict_batch_function_tool():
    seen: list[str] = []

    def getter(url: str):
        seen.append(url)
        return Resp({})

    tool = TokenVerdictBatchFunctionTool(http_get=getter)
    assert tool.definition["name"] == "edge_signals_token_verdict_batch"
    tool.invoke("0x1,0x2")
    assert "token-verdict/batch" in seen[0]


def test_pathmint_compile_function_tools():
    posts: list[tuple[str, dict]] = []

    def poster(url: str, json=None, **kwargs):
        posts.append((url, json))
        return type("R", (), {"status_code": 200, "json": lambda self: {"ok": True}})()

    PayClearanceCompileFunctionTool(http_post=poster).invoke(
        payTo="0x0000000000000000000000000000000000000001",
        amountUsd=1.0,
    )
    LiveSellerCompileFunctionTool(http_post=poster).invoke(job="wallet")
    MerchantTruthCompileFunctionTool(http_post=poster).invoke(
        payTo="0x0000000000000000000000000000000000000001",
    )
    assert len(posts) == 3
