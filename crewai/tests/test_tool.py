from edge_signals_tool import (
    EdgeSignalsTokenVerdictBatchTool,
    EdgeSignalsTokenVerdictTool,
    EdgeSignalsTradePreflightTool,
    PathmintLiveSellerCompileTool,
    PathmintMerchantTruthCompileTool,
    PathmintPayClearanceCompileTool,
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


def test_token_verdict_batch_tool_mock():
    t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
    t2 = "0x4200000000000000000000000000000000000006"
    seen: list[str] = []

    def getter(url: str):
        seen.append(url)
        return Resp()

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