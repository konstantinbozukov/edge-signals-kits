from edge_signals_tool import (
    EdgeSignalsTokenVerdictTool,
    EdgeSignalsTradePreflightTool,
    PathmintSellerVetTool,
)


class Resp:
    status_code = 200

    def json(self):
        return {"grade": "B", "band": "CAUTION", "score": 70, "reasons": [], "disclaimer": "NFA"}


def test_crew_tool_mock():
    tool = EdgeSignalsTokenVerdictTool(http_get=lambda _u: Resp())
    out = tool.run("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")
    assert "CAUTION" in out


def test_trade_preflight_tool_mock():
    tool = EdgeSignalsTradePreflightTool(
        http_get=lambda _u: type(
            "R",
            (),
            {
                "status_code": 200,
                "json": lambda self: {"verdict": "GO"},
            },
        )(),
    )
    out = tool.run("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")
    assert "GO" in out


def test_seller_vet_tool_mock():
    tool = PathmintSellerVetTool(
        http_get=lambda _u: type(
            "R",
            (),
            {
                "status_code": 200,
                "json": lambda self: {"verdict": "FAIL", "score": 10},
            },
        )(),
    )
    out = tool.run("https://signals.edge.report/v1/token-verdict")
    assert "FAIL" in out