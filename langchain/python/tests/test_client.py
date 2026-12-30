import json
from pathlib import Path

from edge_signals_langchain import (
    build_live_seller_compile_url,
    build_merchant_truth_compile_url,
    build_pay_clearance_compile_url,
    build_token_verdict_batch_url,
    build_trade_preflight_url,
    create_token_verdict_tool,
    create_trade_preflight_tool,
    fetch_live_seller_compile,
    fetch_merchant_truth_compile,
    fetch_pay_clearance_compile,
    fetch_seller_vet,
    fetch_token_verdict,
    fetch_token_verdict_batch,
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


def test_fetch_seller_vet_mock():
    def getter(_url: str):
        return MockResponse(OPENAPI_EXAMPLES["seller_vet"])

    out = fetch_seller_vet(
        "https://signals.edge.report/v1/token-verdict", http_get=getter
    )
    assert out.vet_verdict == "CAUTION"
    assert out.score == 55


def test_fetch_token_verdict_batch_mock():
    t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
    t2 = "0x4200000000000000000000000000000000000006"
    seen: list[str] = []

    def getter(url: str):
        seen.append(url)
        return type(
            "R",
            (),
            {"status_code": 200, "json": lambda self: {"count": 2}},
        )()

    fetch_token_verdict_batch(f"{t1},{t2}", http_get=getter)
    assert seen[0] == build_token_verdict_batch_url(f"{t1},{t2}")


def test_pathmint_compile_mocks():
    pay_to = "0xE2520f1497ee47645072a6214304807BC3340D58"
    posts: list[tuple[str, dict]] = []

    def poster(url: str, json=None, **kwargs):
        posts.append((url, json or {}))
        return type(
            "R",
            (),
            {"status_code": 200, "json": lambda self: {"ok": True}},
        )()

    fetch_pay_clearance_compile(
        {"payTo": pay_to, "amountUsd": 5}, http_post=poster
    )
    assert posts[0][0] == build_pay_clearance_compile_url()
    assert posts[0][1]["amountUsd"] == 5

    fetch_live_seller_compile({"job": "wallet"}, http_post=poster)
    assert posts[1][0] == build_live_seller_compile_url()
    assert posts[1][1]["job"] == "wallet"

    fetch_merchant_truth_compile({"payTo": pay_to}, http_post=poster)
    assert posts[2][0] == build_merchant_truth_compile_url()
    assert posts[2][1]["payTo"] == pay_to
