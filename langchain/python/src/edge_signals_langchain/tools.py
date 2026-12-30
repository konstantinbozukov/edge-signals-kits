from __future__ import annotations

import json
from typing import Any, Callable

from langchain_core.tools import StructuredTool

from .client import (
    HttpGet,
    HttpPost,
    afetch_gas_multi,
    afetch_live_seller_compile,
    afetch_merchant_truth_compile,
    afetch_pay_clearance_compile,
    afetch_seller_vet,
    afetch_token_history,
    afetch_token_verdict,
    afetch_token_verdict_batch,
    afetch_trade_preflight,
    fetch_gas_multi,
    fetch_live_seller_compile,
    fetch_merchant_truth_compile,
    fetch_pay_clearance_compile,
    fetch_seller_vet,
    fetch_token_history,
    fetch_token_verdict,
    fetch_token_verdict_batch,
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

    async def _arun(token: str) -> str:
        verdict = await afetch_token_verdict(token, chain=chain, http_get=http_get)
        return json.dumps(verdict.model_dump())

    return StructuredTool.from_function(
        func=_run,
        coroutine=_arun,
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

    async def _arun(token: str, chain: str = "base", wallet: str | None = None) -> str:
        out = await afetch_trade_preflight(
            token, chain=chain, wallet=wallet, http_get=http_get
        )
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        coroutine=_arun,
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


def create_token_verdict_batch_tool(
    http_get: HttpGet,
    *,
    name: str = "edge_signals_token_verdict_batch",
) -> StructuredTool:
    def _run(tokens: str, chain: str = "base") -> str:
        out = fetch_token_verdict_batch(tokens, chain=chain, http_get=http_get)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Edge Signals batch token verdict (x402 ~$0.16 USDC on Base): "
            "graded due-diligence for 2–20 ERC-20 contracts in one call."
        ),
    )


def create_pay_clearance_compile_tool(
    http_post: HttpPost,
    *,
    name: str = "pathmint_x402_pay_clearance_compile",
) -> StructuredTool:
    def _run(
        pay_to: str | None = None,
        amount_usd: float | None = None,
        lookback_days: int | None = None,
    ) -> str:
        body: dict[str, Any] = {}
        if pay_to:
            body["payTo"] = pay_to
        if amount_usd is not None:
            body["amountUsd"] = amount_usd
        if lookback_days is not None:
            body["lookbackDays"] = lookback_days
        out = fetch_pay_clearance_compile(body, http_post=http_post)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Pathmint pay-clearance compile (x402 ~$0.25 USDC on Base): "
            "CLEAR|CAUTION|ABORT before sending USDC to an x402 payTo."
        ),
    )


def create_live_seller_compile_tool(
    http_post: HttpPost,
    *,
    name: str = "pathmint_x402_live_seller_compile",
) -> StructuredTool:
    def _run(
        job: str,
        amount_usd: float | None = None,
        lookback_days: int | None = None,
    ) -> str:
        body: dict[str, Any] = {"job": job}
        if amount_usd is not None:
            body["amountUsd"] = amount_usd
        if lookback_days is not None:
            body["lookbackDays"] = lookback_days
        out = fetch_live_seller_compile(body, http_post=http_post)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Pathmint live-seller compile (x402 ~$0.35 USDC on Base): "
            "up to 3 live x402 sellers for a job query."
        ),
    )


def create_merchant_truth_compile_tool(
    http_post: HttpPost,
    *,
    name: str = "pathmint_x402_merchant_truth_compile",
) -> StructuredTool:
    def _run(pay_to: str, lookback_days: int | None = None) -> str:
        body: dict[str, Any] = {"payTo": pay_to}
        if lookback_days is not None:
            body["lookbackDays"] = lookback_days
        out = fetch_merchant_truth_compile(body, http_post=http_post)
        return json.dumps(out.model_dump())

    return StructuredTool.from_function(
        func=_run,
        name=name,
        description=(
            "Paid Pathmint merchant-truth compile (x402 ~$0.55 USDC on Base): "
            "outside USDC payers vs self-seed for one payTo wallet."
        ),
    )