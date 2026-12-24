"""CrewAI-compatible tool for Edge Signals Token Verdict (inject payment-enabled HTTP)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Callable

SIGNALS_BASE = "https://signals.edge.report"
PATHMINT_BASE = "https://pathmint.edge.report"

VERDICT_URL_TEMPLATE = (
    f"{SIGNALS_BASE}/v1/token-verdict?token={{token}}&chain={{chain}}"
)


@dataclass
class EdgeSignalsTokenVerdictTool:
    """Drop into a Crew `tools=[...]` list (subclass pattern)."""

    http_get: Callable[[str], Any]
    chain: str = "base"
    name: str = "edge_signals_token_verdict"
    description: str = (
        "Paid Token Verdict (x402 on Base; price from HTTP 402 PAYMENT-REQUIRED, "
        "currently about $0.01): grade A–F, band, score, reasons before trading."
    )

    def run(self, token: str) -> str:
        url = VERDICT_URL_TEMPLATE.format(token=token, chain=self.chain)
        response = self.http_get(url)
        if getattr(response, "status_code", 200) >= 400:
            raise RuntimeError(f"HTTP {response.status_code}")
        payload = _read_json_limited(response)
        return json.dumps(payload)


def _http_json(
    http_get: Callable[[str], Any],
    url: str,
    *,
    error_prefix: str = "HTTP",
) -> Any:
    response = http_get(url)
    if getattr(response, "status_code", 200) >= 400:
        raise RuntimeError(f"{error_prefix} {response.status_code}")
    return _read_json_limited(response)


@dataclass
class EdgeSignalsTradePreflightTool:
    http_get: Callable[[str], Any]
    name: str = "edge_signals_trade_preflight"
    description: str = (
        "Paid trade preflight (x402 ~$0.05 USDC on Base): GO|CAUTION|BLOCK "
        "with live gas, token verdict, optional wallet readiness."
    )

    def run(self, token: str, chain: str = "base", wallet: str | None = None) -> str:
        from urllib.parse import urlencode

        params: dict[str, str] = {"token": token, "chain": chain}
        if wallet:
            params["wallet"] = wallet
        url = f"{SIGNALS_BASE}/v1/trade/preflight?{urlencode(params)}"
        return json.dumps(_http_json(self.http_get, url, error_prefix="Trade preflight"))


@dataclass
class EdgeSignalsGasMultiTool:
    http_get: Callable[[str], Any]
    name: str = "edge_signals_gas_multi_chain"
    description: str = (
        "Paid multi-chain gas (x402 ~$0.003 USDC on Base): gwei fees across chains."
    )

    def run(self, chains: str | None = None) -> str:
        from urllib.parse import urlencode

        query = f"?{urlencode({'chains': chains})}" if chains else ""
        url = f"{SIGNALS_BASE}/v1/gas/multi{query}"
        return json.dumps(_http_json(self.http_get, url, error_prefix="Gas multi"))


@dataclass
class EdgeSignalsTokenHistoryTool:
    http_get: Callable[[str], Any]
    name: str = "edge_signals_token_price_history"
    description: str = (
        "Paid token USD price history (x402 ~$0.003 USDC on Base)."
    )

    def run(self, id: str | None = None, hours: int | None = None) -> str:
        from urllib.parse import urlencode

        params: dict[str, str] = {}
        if id:
            params["id"] = id
        if hours is not None:
            params["hours"] = str(hours)
        query = f"?{urlencode(params)}" if params else ""
        url = f"{SIGNALS_BASE}/v1/token/history{query}"
        return json.dumps(_http_json(self.http_get, url, error_prefix="Token history"))


@dataclass
class PathmintSellerVetTool:
    http_get: Callable[[str], Any]
    name: str = "pathmint_seller_vet"
    description: str = (
        "Paid Pathmint seller vet (x402 ~$0.08 USDC on Base): "
        "TRUSTED|CAUTION|FAIL score 0–100 for an x402 endpoint URL."
    )

    def run(self, url: str) -> str:
        from urllib.parse import urlencode

        vet_url = f"{PATHMINT_BASE}/v1/seller/vet?{urlencode({'url': url})}"
        return json.dumps(_http_json(self.http_get, vet_url, error_prefix="Seller vet"))


def _read_json_limited(response: Any, max_bytes: int = 64 * 1024) -> Any:
    content = getattr(response, "content", None)
    if content is not None and len(content) > max_bytes:
        raise ValueError(f"Response body exceeds {max_bytes} bytes")
    if hasattr(response, "json"):
        return response.json()
    return response