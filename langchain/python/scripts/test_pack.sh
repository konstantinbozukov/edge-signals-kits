#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FIXTURES="$ROOT/../../shared/fixtures/openapi-examples.json"
PRIVATE_KEY="0x$(openssl rand -hex 32)"
WORK="$(mktemp -d)"
SITE="$WORK/site-packages"

cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

cd "$ROOT"
python3 -m pip install -q build
rm -rf dist
python3 -m build -q
WHEEL="$(ls -1 dist/*.whl | head -1)"

python3 -m pip install -q --target "$SITE" "$WHEEL" "x402[evm,requests,httpx]" "pytest" "langchain-core" "pydantic"

export PACK_TEST_PRIVATE_KEY="$PRIVATE_KEY"
export PACK_FIXTURES_PATH="$FIXTURES"
export PYTHONPATH="$SITE${PYTHONPATH:+:$PYTHONPATH}"
python3 "$ROOT/scripts/pack_paid_call.py"
export PYTHONPATH="$SITE${PYTHONPATH:+:$PYTHONPATH}"
python3 -m pytest "$ROOT/tests/test_readme_examples.py" -q
echo "langchain python pack test: ok"