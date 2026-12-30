"""OpenAI Agents SDK–style function tool for Token Verdict (mockable HTTP)."""

from __future__ import annotations

import json
from typing import Any, Callable

from dataclasses import dataclass


SIGNALS_BASE = "https://signals.edge.report"
PATHMINT_BASE = "https://pathmint.edge.report"


def _verdict_url(token: str, chain: str = "base") -> str:
    return f"{SIGNALS_BASE}/v1/token-verdict?token={token}&chain={chain}"


@dataclass
class TokenVerdictFunctionTool:
    """Expose `.definition` and `.invoke()` like Agents SDK function tools."""

    http_get: Callable[[str], Any]
    chain: str = "base"

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "edge_signals_token_verdict",
            "description": (
                "Paid Edge Signals Token Verdict (x402 USDC on Base; price from HTTP 402 "
                "PAYMENT-REQUIRED, currently about $0.01) before swap or buy."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "token": {
                        "type": "string",
                        "description": "ERC-20 contract address (0x…)",
                    },
                    "chain": {
                        "type": "string",
                        "description": "EVM chain (default base)",
                    },
                },
                "required": ["token"],
            },
        }

    def invoke(self, token: str, chain: str | None = None) -> str:
        url = _verdict_url(token, chain or self.chain)
        response = self.http_get(url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
        payload = _read_json_limited(response)
        return json.dumps(payload)


@dataclass
class TradePreflightFunctionTool:
    http_get: Callable[[str], Any]
    chain: str = "base"

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "edge_signals_trade_preflight",
            "description": (
                "Paid Edge Signals trade preflight (x402 ~$0.05 USDC on Base): "
                "GO|CAUTION|BLOCK before executing a trade."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "token": {"type": "string"},
                    "chain": {"type": "string"},
                    "wallet": {"type": "string"},
                },
                "required": ["token"],
            },
        }

    def invoke(
        self,
        token: str,
        chain: str | None = None,
        wallet: str | None = None,
    ) -> str:
        from urllib.parse import urlencode

        params: dict[str, str] = {
            "token": token,
            "chain": chain or self.chain,
        }
        if wallet:
            params["wallet"] = wallet
        url = f"{SIGNALS_BASE}/v1/trade/preflight?{urlencode(params)}"
        response = self.http_get(url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
        return json.dumps(_read_json_limited(response))


@dataclass
class GasMultiFunctionTool:
    http_get: Callable[[str], Any]

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "edge_signals_gas_multi_chain",
            "description": "Paid multi-chain gas quotes (x402 ~$0.003 USDC on Base).",
            "parameters": {
                "type": "object",
                "properties": {
                    "chains": {
                        "type": "string",
                        "description": "Comma-separated EVM chains",
                    },
                },
            },
        }

    def invoke(self, chains: str | None = None) -> str:
        from urllib.parse import urlencode

        query = f"?{urlencode({'chains': chains})}" if chains else ""
        url = f"{SIGNALS_BASE}/v1/gas/multi{query}"
        response = self.http_get(url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
        return json.dumps(_read_json_limited(response))


@dataclass
class TokenHistoryFunctionTool:
    http_get: Callable[[str], Any]

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "edge_signals_token_price_history",
            "description": "Paid token USD price history (x402 ~$0.003 USDC on Base).",
            "parameters": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "hours": {"type": "integer", "minimum": 1, "maximum": 168},
                },
            },
        }

    def invoke(self, id: str | None = None, hours: int | None = None) -> str:
        from urllib.parse import urlencode

        params: dict[str, str] = {}
        if id:
            params["id"] = id
        if hours is not None:
            params["hours"] = str(hours)
        query = f"?{urlencode(params)}" if params else ""
        url = f"{SIGNALS_BASE}/v1/token/history{query}"
        response = self.http_get(url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
        return json.dumps(_read_json_limited(response))


@dataclass
class SellerVetFunctionTool:
    http_get: Callable[[str], Any]

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "pathmint_seller_vet",
            "description": (
                "Paid Pathmint seller vet (x402 ~$0.08 USDC on Base) for an x402 URL."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {"type": "string", "description": "https x402 endpoint"},
                },
                "required": ["url"],
            },
        }

    def invoke(self, url: str) -> str:
        from urllib.parse import urlencode

        vet_url = f"{PATHMINT_BASE}/v1/seller/vet?{urlencode({'url': url})}"
        response = self.http_get(vet_url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
        return json.dumps(_read_json_limited(response))


@dataclass
class TokenVerdictBatchFunctionTool:
    http_get: Callable[[str], Any]
    chain: str = "base"

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "edge_signals_token_verdict_batch",
            "description": (
                "Paid Edge Signals batch token verdict (x402 ~$0.16 USDC on Base) "
                "for 2–20 comma-separated ERC-20 contracts."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "tokens": {
                        "type": "string",
                        "description": "Comma-separated ERC-20 contract addresses",
                    },
                    "chain": {"type": "string"},
                },
                "required": ["tokens"],
            },
        }

    def invoke(self, tokens: str, chain: str | None = None) -> str:
        from urllib.parse import urlencode

        url = (
            f"{SIGNALS_BASE}/v1/token-verdict/batch?"
            f"{urlencode({'tokens': tokens, 'chain': chain or self.chain})}"
        )
        response = self.http_get(url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
        return json.dumps(_read_json_limited(response))


def _http_json_post(
    http_post: Callable[..., Any],
    url: str,
    body: dict[str, Any],
) -> Any:
    response = http_post(url, json=body)
    if getattr(response, "status_code", 200) >= 400:
        raise RuntimeError(f"HTTP {getattr(response, 'status_code', '?')}")
    return _read_json_limited(response)


@dataclass
class PayClearanceCompileFunctionTool:
    http_post: Callable[..., Any]

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "pathmint_x402_pay_clearance_compile",
            "description": (
                "Paid Pathmint pay-clearance compile (x402 ~$0.25 USDC on Base)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "payTo": {"type": "string"},
                    "amountUsd": {"type": "number"},
                    "lookbackDays": {"type": "integer"},
                },
            },
        }

    def invoke(
        self,
        payTo: str | None = None,
        amountUsd: float | None = None,
        lookbackDays: int | None = None,
    ) -> str:
        body: dict[str, Any] = {}
        if payTo:
            body["payTo"] = payTo
        if amountUsd is not None:
            body["amountUsd"] = amountUsd
        if lookbackDays is not None:
            body["lookbackDays"] = lookbackDays
        url = f"{PATHMINT_BASE}/v1/paths/x402-pay-clearance/compile"
        return json.dumps(_http_json_post(self.http_post, url, body))


@dataclass
class LiveSellerCompileFunctionTool:
    http_post: Callable[..., Any]

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "pathmint_x402_live_seller_compile",
            "description": (
                "Paid Pathmint live-seller compile (x402 ~$0.35 USDC on Base)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "job": {"type": "string"},
                    "amountUsd": {"type": "number"},
                    "lookbackDays": {"type": "integer"},
                },
                "required": ["job"],
            },
        }

    def invoke(
        self,
        job: str,
        amountUsd: float | None = None,
        lookbackDays: int | None = None,
    ) -> str:
        body: dict[str, Any] = {"job": job}
        if amountUsd is not None:
            body["amountUsd"] = amountUsd
        if lookbackDays is not None:
            body["lookbackDays"] = lookbackDays
        url = f"{PATHMINT_BASE}/v1/paths/x402-live-seller/compile"
        return json.dumps(_http_json_post(self.http_post, url, body))


@dataclass
class MerchantTruthCompileFunctionTool:
    http_post: Callable[..., Any]

    @property
    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "name": "pathmint_x402_merchant_truth_compile",
            "description": (
                "Paid Pathmint merchant-truth compile (x402 ~$0.55 USDC on Base)."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "payTo": {"type": "string"},
                    "lookbackDays": {"type": "integer"},
                },
                "required": ["payTo"],
            },
        }

    def invoke(self, payTo: str, lookbackDays: int | None = None) -> str:
        body: dict[str, Any] = {"payTo": payTo}
        if lookbackDays is not None:
            body["lookbackDays"] = lookbackDays
        url = f"{PATHMINT_BASE}/v1/paths/x402-merchant-truth/compile"
        return json.dumps(_http_json_post(self.http_post, url, body))


def _read_json_limited(response: Any, max_bytes: int = 64 * 1024) -> Any:
    content = getattr(response, "content", None)
    if content is not None and len(content) > max_bytes:
        raise ValueError(f"Response body exceeds {max_bytes} bytes")
    if hasattr(response, "json"):
        return response.json()
    return response