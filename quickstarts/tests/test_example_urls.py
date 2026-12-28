"""Quickstart examples include ref=edge-signals-kits on new endpoints only."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_token_verdict_quickstarts_unchanged():
    node = (ROOT / "node.mjs").read_text()
    assert "ref=edge-signals-kits" not in node
    py = (ROOT / "python.py").read_text()
    assert "ref=edge-signals-kits" not in py


def test_new_quickstarts_include_ref():
    for name in (
        "trade_preflight.mjs",
        "seller_vet.mjs",
        "trade_preflight.py",
        "seller_vet.py",
        "token_verdict_batch.mjs",
        "token_verdict_batch.py",
        "pay_clearance.mjs",
        "pay_clearance.py",
        "live_seller.mjs",
        "live_seller.py",
        "merchant_truth.mjs",
        "merchant_truth.py",
    ):
        text = (ROOT / name).read_text()
        assert "ref=edge-signals-kits" in text