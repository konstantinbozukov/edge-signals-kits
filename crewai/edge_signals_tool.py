"""CrewAI-compatible tool for Edge Signals Token Verdict (inject payment-enabled HTTP)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Callable

VERDICT_URL_TEMPLATE = (
    "https://signals.edge.report/v1/token-verdict?token={token}&chain={chain}"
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


def _read_json_limited(response: Any, max_bytes: int = 64 * 1024) -> Any:
    content = getattr(response, "content", None)
    if content is not None and len(content) > max_bytes:
        raise ValueError(f"Response body exceeds {max_bytes} bytes")
    if hasattr(response, "json"):
        return response.json()
    return response