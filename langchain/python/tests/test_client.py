from edge_signals_langchain import (
    build_trade_preflight_url,
    create_token_verdict_tool,
    create_trade_preflight_tool,
    fetch_seller_vet,
    fetch_token_verdict,
    fetch_trade_preflight,
)

SAMPLE = {
    "product": "edge-signals-token-verdict",
    "grade": "A",
    "band": "SAFE",
    "score": 92,
    "reasons": ["Listed on DEX"],
    "disclaimer": "Not financial advice.",
}


class MockResponse:
    status_code = 200

    def json(self):
        return SAMPLE


def test_fetch_token_verdict_mock():
    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=lambda _url: MockResponse(),
    )
    assert verdict.band == "SAFE"
    assert verdict.score == 92


def test_langchain_tool_mock():
    tool = create_token_verdict_tool(lambda _url: MockResponse())
    out = tool.invoke({"token": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"})
    assert '"grade": "A"' in out or '"grade":"A"' in out.replace(" ", "")


def test_fetch_trade_preflight_mock():
    token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
    seen: list[str] = []

    def getter(url: str):
        seen.append(url)
        return type(
            "R",
            (),
            {"status_code": 200, "json": lambda self: {"verdict": "GO"}},
        )()

    out = fetch_trade_preflight(token, http_get=getter)
    assert out.verdict == "GO"
    assert seen[0] == build_trade_preflight_url(token)


def test_trade_preflight_tool_mock():
    tool = create_trade_preflight_tool(
        lambda _url: type(
            "R",
            (),
            {"status_code": 200, "json": lambda self: {"verdict": "BLOCK"}},
        )(),
    )
    out = tool.invoke({"token": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"})
    assert "BLOCK" in out


def test_fetch_seller_vet_mock():
    def getter(_url: str):
        return type(
            "R",
            (),
            {
                "status_code": 200,
                "json": lambda self: {"verdict": "TRUSTED", "score": 90},
            },
        )()

    out = fetch_seller_vet(
        "https://signals.edge.report/v1/token-verdict", http_get=getter
    )
    assert out.score == 90