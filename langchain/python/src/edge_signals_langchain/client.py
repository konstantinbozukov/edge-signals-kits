from __future__ import annotations

from typing import Any, Callable, Literal

from urllib.parse import urlencode

from pydantic import BaseModel, Field, computed_field, model_validator

from .read_response_json import read_response_json_limited
from .response_parse import ResponseParseError, model_from_payload
from .safe_fetch import assert_allowed_base_url, create_safe_http_get

SIGNALS_BASE = "https://signals.edge.report"
PATHMINT_BASE = "https://pathmint.edge.report"
EDGE_SIGNALS_KITS_REF = "edge-signals-kits"

TokenVerdictBand = Literal["SAFE", "CAUTION", "AVOID"]
TokenVerdictGrade = Literal["A", "B", "C", "D", "F"]

HttpGet = Callable[[str], Any]


TradePreflightVerdict = Literal["GO", "CAUTION", "BLOCK"]
SellerVetVerdict = Literal["TRUSTED", "CAUTION", "FAIL"]


class TradePreflightResponse(BaseModel):
    preflight_verdict: TradePreflightVerdict
    model_config = {"extra": "allow"}

    @model_validator(mode="before")
    @classmethod
    def _accept_legacy_verdict_field(cls, data: Any) -> Any:
        if isinstance(data, dict) and data.get("preflight_verdict") is None:
            legacy = data.get("verdict")
            if legacy is not None:
                return {**data, "preflight_verdict": legacy}
        return data

    @computed_field  # type: ignore[prop-decorator]
    @property
    def verdict(self) -> TradePreflightVerdict:
        return self.preflight_verdict


class GasMultiResponse(BaseModel):
    model_config = {"extra": "allow"}


class TokenHistoryResponse(BaseModel):
    model_config = {"extra": "allow"}


class SellerVetResponse(BaseModel):
    vet_verdict: SellerVetVerdict
    score: int = Field(ge=0, le=100)
    flags: list[str] = Field(default_factory=list)
    model_config = {"extra": "allow"}

    @model_validator(mode="before")
    @classmethod
    def _accept_legacy_verdict_field(cls, data: Any) -> Any:
        if isinstance(data, dict) and data.get("vet_verdict") is None:
            legacy = data.get("verdict")
            if legacy is not None:
                return {**data, "vet_verdict": legacy}
        return data

    @computed_field  # type: ignore[prop-decorator]
    @property
    def verdict(self) -> SellerVetVerdict:
        return self.vet_verdict


class TokenVerdictResponse(BaseModel):
    grade: TokenVerdictGrade
    band: TokenVerdictBand
    score: int = Field(ge=0, le=100)
    reasons: list[str]
    disclaimer: str
    product: str | None = None
    summary: str | None = None
    metrics: dict[str, Any] | None = None


def build_token_verdict_url(token: str, chain: str = "base", base_url: str = SIGNALS_BASE) -> str:
    return f"{base_url.rstrip('/')}/v1/token-verdict?token={token}&chain={chain}"


def fetch_token_verdict(
    token: str,
    *,
    chain: str = "base",
    http_get: HttpGet | None = None,
    base_url: str = SIGNALS_BASE,
    harden_http: bool = True,
    allow_http_localhost: bool = False,
) -> TokenVerdictResponse:
    url = build_token_verdict_url(token, chain, base_url)
    if http_get is None:
        raise ValueError("http_get is required (use x402-enabled httpx in production)")

    assert_allowed_base_url(url, allow_http_localhost=allow_http_localhost)
    getter = (
        create_safe_http_get(http_get, allow_http_localhost=allow_http_localhost)
        if harden_http
        else http_get
    )

    response = getter(url)
    status = getattr(response, "status_code", None)
    if status is not None and status >= 400:
        raise RuntimeError(f"Token Verdict failed: HTTP {status}")

    if isinstance(response, dict):
        payload = response
    else:
        payload = read_response_json_limited(response)

    return model_from_payload(TokenVerdictResponse, payload)


def _get_json(
    url: str,
    *,
    http_get: HttpGet | None,
    harden_http: bool = True,
    allow_http_localhost: bool = False,
) -> Any:
    if http_get is None:
        raise ValueError("http_get is required (use x402-enabled httpx in production)")

    assert_allowed_base_url(url, allow_http_localhost=allow_http_localhost)
    getter = (
        create_safe_http_get(http_get, allow_http_localhost=allow_http_localhost)
        if harden_http
        else http_get
    )

    response = getter(url)
    status = getattr(response, "status_code", None)
    if status is not None and status >= 400:
        raise RuntimeError(f"HTTP {status}")

    if isinstance(response, dict):
        return response
    return read_response_json_limited(response)


def build_trade_preflight_url(
    token: str,
    *,
    chain: str = "base",
    wallet: str | None = None,
    ref: str | None = None,
    base_url: str = SIGNALS_BASE,
) -> str:
    params: dict[str, str] = {"token": token, "chain": chain}
    if wallet:
        params["wallet"] = wallet
    if ref:
        params["ref"] = ref
    return f"{base_url.rstrip('/')}/v1/trade/preflight?{urlencode(params)}"


def fetch_trade_preflight(
    token: str,
    *,
    chain: str = "base",
    wallet: str | None = None,
    ref: str | None = None,
    http_get: HttpGet | None = None,
    base_url: str = SIGNALS_BASE,
    harden_http: bool = True,
    allow_http_localhost: bool = False,
) -> TradePreflightResponse:
    url = build_trade_preflight_url(
        token, chain=chain, wallet=wallet, ref=ref, base_url=base_url
    )
    payload = _get_json(
        url,
        http_get=http_get,
        harden_http=harden_http,
        allow_http_localhost=allow_http_localhost,
    )
    return model_from_payload(TradePreflightResponse, payload)


def build_gas_multi_url(
    *,
    chains: str | None = None,
    ref: str | None = None,
    base_url: str = SIGNALS_BASE,
) -> str:
    params: dict[str, str] = {}
    if chains:
        params["chains"] = chains
    if ref:
        params["ref"] = ref
    query = f"?{urlencode(params)}" if params else ""
    return f"{base_url.rstrip('/')}/v1/gas/multi{query}"


def fetch_gas_multi(
    *,
    chains: str | None = None,
    ref: str | None = None,
    http_get: HttpGet | None = None,
    base_url: str = SIGNALS_BASE,
    harden_http: bool = True,
    allow_http_localhost: bool = False,
) -> GasMultiResponse:
    url = build_gas_multi_url(chains=chains, ref=ref, base_url=base_url)
    payload = _get_json(
        url,
        http_get=http_get,
        harden_http=harden_http,
        allow_http_localhost=allow_http_localhost,
    )
    return model_from_payload(GasMultiResponse, payload)


def build_token_history_url(
    *,
    id: str | None = None,
    hours: int | None = None,
    ref: str | None = None,
    base_url: str = SIGNALS_BASE,
) -> str:
    params: dict[str, str] = {}
    if id:
        params["id"] = id
    if hours is not None:
        params["hours"] = str(hours)
    if ref:
        params["ref"] = ref
    query = f"?{urlencode(params)}" if params else ""
    return f"{base_url.rstrip('/')}/v1/token/history{query}"


def fetch_token_history(
    *,
    id: str | None = None,
    hours: int | None = None,
    ref: str | None = None,
    http_get: HttpGet | None = None,
    base_url: str = SIGNALS_BASE,
    harden_http: bool = True,
    allow_http_localhost: bool = False,
) -> TokenHistoryResponse:
    url = build_token_history_url(id=id, hours=hours, ref=ref, base_url=base_url)
    payload = _get_json(
        url,
        http_get=http_get,
        harden_http=harden_http,
        allow_http_localhost=allow_http_localhost,
    )
    return model_from_payload(TokenHistoryResponse, payload)


def build_seller_vet_url(
    endpoint_url: str,
    *,
    ref: str | None = None,
    base_url: str = PATHMINT_BASE,
) -> str:
    params: dict[str, str] = {"url": endpoint_url}
    if ref:
        params["ref"] = ref
    return f"{base_url.rstrip('/')}/v1/seller/vet?{urlencode(params)}"


def fetch_seller_vet(
    endpoint_url: str,
    *,
    ref: str | None = None,
    http_get: HttpGet | None = None,
    pathmint_base_url: str = PATHMINT_BASE,
    harden_http: bool = True,
    allow_http_localhost: bool = False,
) -> SellerVetResponse:
    url = build_seller_vet_url(
        endpoint_url, ref=ref, base_url=pathmint_base_url
    )
    payload = _get_json(
        url,
        http_get=http_get,
        harden_http=harden_http,
        allow_http_localhost=allow_http_localhost,
    )
    return model_from_payload(SellerVetResponse, payload)