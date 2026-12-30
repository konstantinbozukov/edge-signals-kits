"""shared/python/safe_fetch.py must match the package canonical copy."""

from pathlib import Path

_PKG_SAFE_FETCH = (
    Path(__file__).resolve().parents[1]
    / "src"
    / "edge_signals_langchain"
    / "safe_fetch.py"
)
_SHARED_SAFE_FETCH = (
    Path(__file__).resolve().parents[3] / "shared" / "python" / "safe_fetch.py"
)


def test_shared_safe_fetch_matches_package() -> None:
    assert _PKG_SAFE_FETCH.is_file(), _PKG_SAFE_FETCH
    assert _SHARED_SAFE_FETCH.is_file(), _SHARED_SAFE_FETCH
    assert _PKG_SAFE_FETCH.read_text() == _SHARED_SAFE_FETCH.read_text(), (
        "shared/python/safe_fetch.py drifted from "
        "langchain/python/src/edge_signals_langchain/safe_fetch.py; "
        "copy the package file or run: "
        "cp langchain/python/src/edge_signals_langchain/safe_fetch.py shared/python/safe_fetch.py"
    )