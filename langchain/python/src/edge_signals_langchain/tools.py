from __future__ import annotations

import json
from typing import Any, Callable

from langchain_core.tools import StructuredTool

from .client import (
    HttpGet,
    fetch_gas_multi,
    fetch_seller_vet,
    fetch_token_history,
    fetch_token_verdict,
    fetch_trade_preflight,
)


def create_token_verdict_tool(
    http_get: HttpGet,
    *,
    chain: str = "base",
    name: str = "edge_signals_token_verdict",
) -> StructuredTool:
    def _run(token: str) -> str:
        verdict = fetch_token_verdict(token, chain=chain, http_get=http_get)
        return json.dumps(verdict.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Edge Signals Token Verdict (x402 USDC on Base; price from HTTP 402 "
            "PAYMENT-REQUIRED, currently about $0.01): grade, SAFE|CAUTION|AVOID band, "
            "score, reasons before buy/swap."
        ),
    )


def create_trade_preflight_tool(
    http_get: HttpGet,
    *,
    name: str = "edge_signals_trade_preflight",
) -> StructuredTool:
    def _run(token: str, chain: str = "base", wallet: str | None = None) -> str:
        out = fetch_trade_preflight(
            token, chain=chain, wallet=wallet, http_get=http_get
        )
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Edge Signals trade preflight (x402 ~$0.05 USDC on Base): "
            "GO|CAUTION|BLOCK with live gas, token verdict, optional wallet readiness."
        ),
    )


def create_gas_multi_tool(
    http_get: HttpGet,
    *,
    name: str = "edge_signals_gas_multi_chain",
) -> StructuredTool:
    def _run(chains: str | None = None) -> str:
        out = fetch_gas_multi(chains=chains, http_get=http_get)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Edge Signals multi-chain gas (x402 ~$0.003 USDC on Base): "
            "base/priority/legacy gasPrice in gwei."
        ),
    )


def create_token_history_tool(
    http_get: HttpGet,
    *,
    name: str = "edge_signals_token_price_history",
) -> StructuredTool:
    def _run(id: str | None = None, hours: int | None = None) -> str:
        out = fetch_token_history(id=id, hours=hours, http_get=http_get)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Edge Signals token USD price history (x402 ~$0.003 USDC on Base)."
        ),
    )


def create_seller_vet_tool(
    http_get: HttpGet,
    *,
    name: str = "pathmint_seller_vet",
) -> StructuredTool:
    def _run(url: str) -> str:
        out = fetch_seller_vet(url, http_get=http_get)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Pathmint seller vet (x402 ~$0.08 USDC on Base): "
            "TRUSTED|CAUTION|FAIL score 0–100 for an x402 endpoint URL."
        ),
    )