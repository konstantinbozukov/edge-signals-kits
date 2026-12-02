#!/usr/bin/env python3
"""Query Edge Signals Token Verdict for an EVM token contract grade.

GET https://signals.edge.report/v1/token-verdict?token=0x...&chain=base

On HTTP 200, prints a bounded verdict JSON to stdout and exits 0.
On HTTP 402, prints payment-required details (body + headers) to stdout and
exits 2. The script does not implement x402 payment — it only forwards a
payment header the user supplies via TOKEN_VERDICT_PAYMENT or
--payment-header.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

_HERE = Path(__file__).resolve()
_SRC_ROOT = _HERE.parents[5] if len(_HERE.parents) > 5 else None
if (
    _SRC_ROOT is not None
    and (_SRC_ROOT / "agentos" / "skill_stdio.py").is_file()
    and str(_SRC_ROOT) not in sys.path
):
    sys.path.insert(0, str(_SRC_ROOT))

try:
    from agentos.skill_stdio import configure_utf8_stdio, write_stdout
except ImportError:  # pragma: no cover - exercised when AgentOS is not installed

    def configure_utf8_stdio(*, stdin: bool = False) -> None:
        del stdin

    def write_stdout(text: str) -> None:
        sys.stdout.write(text)
        sys.stdout.flush()


BASE_URL = "https://signals.edge.report/v1/token-verdict"
USER_AGENT = (
    "edge-signals-token-verdict-skill/1.0 "
    "(+https://github.com/konstantinbozukov/edge-signals-kits)"
)

SUPPORTED_CHAINS = frozenset({"base", "ethereum", "bsc", "arbitrum", "optimism", "polygon"})
TOKEN_RE = re.compile(r"^0x[0-9a-fA-F]{40}$")

MAX_READ_BYTES = 64 * 1024
REASONS_MAX_ITEMS = 40
REASON_MAX_CHARS = 400

EXIT_OK = 0
EXIT_ERROR = 1
EXIT_PAYMENT_REQUIRED = 2

_PAYMENT_REQUIRED_CANONICAL = {
    "payment-required": "PAYMENT-REQUIRED",
    "x-payment-required": "X-PAYMENT-REQUIRED",
}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        return None


def no_redirect_opener() -> urllib.request.OpenerDirector:
    return urllib.request.build_opener(NoRedirect())


def read_bounded(stream: Any, limit: int = MAX_READ_BYTES) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        nbytes = min(8192, limit - total)
        try:
            piece = stream.read(nbytes)
        except TypeError:
            piece = stream.read()
            if not isinstance(piece, bytes):
                piece = b""
            if len(piece) > nbytes:
                piece = piece[:nbytes]
            if piece:
                chunks.append(piece)
            break
        if not piece:
            break
        total += len(piece)
        if total > limit:
            chunks.append(piece[: max(0, len(piece) - (total - limit))])
            break
        chunks.append(piece)
    return b"".join(chunks)


def normalize_token(raw: str) -> str | None:
    value = raw.strip()
    if not TOKEN_RE.fullmatch(value):
        print(
            "token must be an EVM address: 0x followed by exactly 40 hexadecimal digits",
            file=sys.stderr,
        )
        return None
    return value


def normalize_chain(raw: str) -> str | None:
    chain = raw.strip().lower()
    if chain not in SUPPORTED_CHAINS:
        supported = ", ".join(sorted(SUPPORTED_CHAINS))
        print(f"unsupported chain {raw!r}; supported: {supported}", file=sys.stderr)
        return None
    return chain


def normalize_payment_version(raw: str | None) -> str | None:
    if not raw:
        return None
    version = raw.strip().lower()
    if version in {"v1", "1", "x-payment"}:
        return "v1"
    if version in {"v2", "2", "payment-signature"}:
        return "v2"
    print(f"unsupported payment version {raw!r}; use v1 or v2", file=sys.stderr)
    return None


def resolve_payment_header(
    args: argparse.Namespace,
) -> tuple[str | None, str | None]:
    from_env = os.environ.get("TOKEN_VERDICT_PAYMENT", "").strip()
    from_flag = (getattr(args, "payment_header", None) or "").strip()
    version = normalize_payment_version(
        os.environ.get("TOKEN_VERDICT_PAYMENT_VERSION", "").strip()
        or getattr(args, "payment_version", None)
    )

    if from_env:
        if from_flag:
            print(
                "warning: --payment-header ignored because TOKEN_VERDICT_PAYMENT is set",
                file=sys.stderr,
            )
        return from_env, version
    if from_flag:
        print(
            "warning: --payment-header is visible in the process list; "
            "prefer TOKEN_VERDICT_PAYMENT",
            file=sys.stderr,
        )
        return from_flag, version
    return None, version


def build_url(token: str, chain: str) -> str:
    query = urllib.parse.urlencode({"token": token, "chain": chain})
    return f"{BASE_URL}?{query}"


def extract_payment_headers(resp: Any) -> dict[str, str]:
    found: dict[str, str] = {}
    headers = getattr(resp, "headers", None) or getattr(resp, "hdrs", None)
    if headers is None:
        return found
    for key, value in headers.items():
        if not value:
            continue
        canon = _PAYMENT_REQUIRED_CANONICAL.get(str(key).lower())
        if canon and canon not in found:
            found[canon] = value
    return found


def infer_payment_version(payment_headers: dict[str, str]) -> str:
    if payment_headers.get("PAYMENT-REQUIRED"):
        return "v2"
    if payment_headers.get("X-PAYMENT-REQUIRED"):
        return "v1"
    return "v2"


def payment_request_header_name(version: str) -> str:
    return "PAYMENT-SIGNATURE" if version == "v2" else "X-PAYMENT"


def truncate_reasons(reasons: Any) -> list[str]:
    if not isinstance(reasons, list):
        return []
    out: list[str] = []
    for item in reasons[:REASONS_MAX_ITEMS]:
        text = str(item)
        if len(text) > REASON_MAX_CHARS:
            text = text[: REASON_MAX_CHARS - 1] + "…"
        out.append(text)
    if len(reasons) > REASONS_MAX_ITEMS:
        out.append(f"… ({len(reasons) - REASONS_MAX_ITEMS} more reasons omitted)")
    return out


def slim_verdict(body: dict[str, Any]) -> dict[str, Any]:
    return {
        "grade": body.get("grade"),
        "band": body.get("band"),
        "score": body.get("score"),
        "reasons": truncate_reasons(body.get("reasons")),
        "disclaimer": str(body.get("disclaimer", ""))[:2000],
    }


def payment_quote_from_body(body: Any) -> dict[str, Any]:
    if not isinstance(body, dict):
        return {}
    quote: dict[str, Any] = {}
    for key in ("amount", "price", "asset", "currency", "network", "recipient", "payTo", "pay_to"):
        if key in body and body[key] is not None:
            quote[key] = body[key]
    accepts = body.get("accepts")
    if isinstance(accepts, list) and accepts:
        first = accepts[0]
        if isinstance(first, dict):
            for key in ("amount", "asset", "network", "payTo", "maxTimeoutSeconds", "scheme"):
                if key in first and first[key] is not None:
                    quote[key] = first[key]
            extra = first.get("extra")
            if isinstance(extra, dict):
                for key in ("name", "version"):
                    if key in extra and extra[key] is not None:
                        quote[f"asset_{key}"] = extra[key]
    return quote


def fetch_verdict(
    token: str,
    chain: str,
    *,
    payment_header: str | None,
    payment_version: str | None,
    timeout: float,
) -> tuple[int, dict[str, Any]]:
    headers = {
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
    }
    if payment_header:
        version = payment_version or "v2"
        headers[payment_request_header_name(version)] = payment_header

    req = urllib.request.Request(build_url(token, chain), headers=headers, method="GET")
    opener = no_redirect_opener()
    try:
        with opener.open(req, timeout=timeout) as resp:
            raw = read_bounded(resp).decode("utf-8", "replace")
            status = resp.status
            payment_headers = extract_payment_headers(resp)
    except urllib.error.HTTPError as exc:
        raw = read_bounded(exc).decode("utf-8", "replace")
        status = exc.code
        payment_headers = extract_payment_headers(exc)
    except urllib.error.URLError as exc:
        print(f"network error: {exc.reason}", file=sys.stderr)
        return EXIT_ERROR, {"ok": False, "error": f"network: {exc.reason}"}

    try:
        body: Any = json.loads(raw)
    except json.JSONDecodeError:
        body = {"raw": raw[:4000]}

    if status == 200:
        if isinstance(body, dict):
            payload = slim_verdict(body)
        else:
            payload = {"verdict": body}
        payload["ok"] = True
        payload["status"] = status
        return EXIT_OK, payload

    if status == 402:
        version = infer_payment_version(payment_headers)
        unpaid: dict[str, Any] = {
            "ok": False,
            "status": status,
            "payment_required": True,
            "payment_version": version,
            "payment_header_for_retry": payment_request_header_name(version),
            "body": body if isinstance(body, dict) else {"raw": body},
            "payment_headers": payment_headers,
            "payment_quote": payment_quote_from_body(body),
            "note": (
                "HTTP 402 — payment required. Quote amount, asset, and recipient from "
                "payment_quote and payment_headers, show them to the human, and only "
                "retry with TOKEN_VERDICT_PAYMENT (preferred) or --payment-header if they "
                "explicitly agree. This script does not implement x402 payment."
            ),
        }
        return EXIT_PAYMENT_REQUIRED, unpaid

    message = raw.strip()[:500] if isinstance(raw, str) else str(body)
    print(f"HTTP {status}: {message}", file=sys.stderr)
    return EXIT_ERROR, {"ok": False, "status": status, "body": body}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="token_verdict.py",
        description="Query Edge Signals token verdict (contract / honeypot grade).",
    )
    parser.add_argument(
        "token_pos",
        nargs="?",
        help="EVM token contract address (0x + 40 hex)",
    )
    parser.add_argument(
        "--token",
        dest="token_flag",
        help="EVM token contract address (alternative to positional)",
    )
    parser.add_argument(
        "--chain",
        default="base",
        help="chain id (default: base)",
    )
    parser.add_argument(
        "--payment-header",
        dest="payment_header",
        help="value for the X-PAYMENT or PAYMENT-SIGNATURE header (prefer TOKEN_VERDICT_PAYMENT)",
    )
    parser.add_argument(
        "--payment-version",
        dest="payment_version",
        choices=["v1", "v2"],
        help="must match the 402 response (v2 when PAYMENT-REQUIRED was present)",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=30.0,
        help="HTTP timeout in seconds (default: 30)",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    configure_utf8_stdio()
    args = build_parser().parse_args(argv)

    raw_token = args.token_flag or args.token_pos
    if not raw_token:
        print("provide a token address via --token or as a positional argument", file=sys.stderr)
        return EXIT_ERROR

    token = normalize_token(raw_token)
    if token is None:
        return EXIT_ERROR
    chain = normalize_chain(args.chain)
    if chain is None:
        return EXIT_ERROR
    payment_header, payment_version = resolve_payment_header(args)

    code, payload = fetch_verdict(
        token,
        chain,
        payment_header=payment_header,
        payment_version=payment_version,
        timeout=args.timeout,
    )
    write_stdout(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    return code


if __name__ == "__main__":
    raise SystemExit(main())