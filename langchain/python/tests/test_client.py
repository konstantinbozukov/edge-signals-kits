import json
from pathlib import Path

from edge_signals_langchain import (
    build_trade_preflight_url,
    create_token_verdict_tool,
    create_trade_preflight_tool,
    fetch_token_verdict,
)

FIXTURES_PATH = (
    Path(__file__).resolve().parents[3] / "shared/fixtures/openapi-examples.json"
)
OPENAPI_EXAMPLES = json.loads(FIXTURES_PATH.read_text())


class MockResponse:
    def __init__(self, payload: dict):
        self.payload = payload
        self.status_code = 200

    def json(self):
        return self.payload


def test_fetch_token_verdict_mock():
    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=lambda _url: MockResponse(OPENAPI_EXAMPLES["token_verdict"]),
    )
    assert verdict.band == "SAFE"
    assert verdict.score == 92


def test_langchain_tool_mock():
    tool = create_token_verdict_tool(
        lambda _url: MockResponse(OPENAPI_EXAMPLES["token_verdict"])
    )
    out = tool.invoke({"token": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"})
    assert '"grade": "A"' in out or '"grade":"A"' in out.replace(" ", "")


def test_fetch_trade_preflight_builds_url():
    token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
    seen: list[str] = []

    def getter(url: str):
        seen.append(url)
        return MockResponse(OPENAPI_EXAMPLES["trade_preflight"])

    from edge_signals_langchain import fetch_trade_preflight

    out = fetch_trade_preflight(token, http_get=getter)
    assert out.preflight_verdict == "GO"
    assert seen[0] == build_trade_preflight_url(token)


def test_trade_preflight_tool_serializes_shop_fields():
    tool = create_trade_preflight_tool(
        lambda _url: MockResponse(OPENAPI_EXAMPLES["trade_preflight"])
    )
    out = tool.invoke({"token": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"})
    assert "preflight_verdict" in out
    assert '"verdict": "GO"' in out or '"verdict":"GO"' in out.replace(" ", "")