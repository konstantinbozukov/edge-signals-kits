from edge_signals_function_tool import (
    SellerVetFunctionTool,
    TokenVerdictFunctionTool,
    TradePreflightFunctionTool,
)


class Resp:
    status_code = 200

    def json(self):
        return {
            "grade": "F",
            "band": "AVOID",
            "score": 12,
            "reasons": ["Honeypot flag"],
            "disclaimer": "NFA",
        }


def test_openai_agents_tool():
    tool = TokenVerdictFunctionTool(http_get=lambda _u: Resp())
    assert tool.definition["name"] == "edge_signals_token_verdict"
    out = tool.invoke("0x0000000000000000000000000000000000000001")
    assert "AVOID" in out


def test_trade_preflight_function_tool():
    tool = TradePreflightFunctionTool(
        http_get=lambda _u: type(
            "R",
            (),
            {
                "status_code": 200,
                "json": lambda self: {"verdict": "GO"},
            },
        )(),
    )
    assert tool.definition["name"] == "edge_signals_trade_preflight"
    assert "GO" in tool.invoke("0x0000000000000000000000000000000000000001")


def test_seller_vet_function_tool():
    tool = SellerVetFunctionTool(
        http_get=lambda _u: type(
            "R",
            (),
            {
                "status_code": 200,
                "json": lambda self: {"verdict": "TRUSTED", "score": 99},
            },
        )(),
    )
    out = tool.invoke("https://example.com/v1/paid")
    assert "TRUSTED" in out