# Vouch dependency checker

Screen **changed** npm or PyPI dependencies before install using [Vouch](https://vouch.edge.report?ref=vouch-ci) (`GET /v1/package-check`, **$0.005** per check per [live OpenAPI](https://vouch.edge.report/openapi.json?ref=vouch-ci)).

Vouch is a **screening aid, not a guarantee**.

## Install (local)

```bash
cd integrations/vouch
npm install
npm run build
```

## Resolve packages (JSON, not raw diffs)

Compare **parsed** `package.json` / `package-lock.json` before and after. Raw unified diffs are **rejected** (unreliable for nested lockfile entries, minified JSON, and non-dependency fields).

```bash
node dist/cli.js --git-base origin/main --workspace-root ../..
```

Explicit lists still work:

```bash
node dist/cli.js --npm lodash
```

PyPI:

```bash
node dist/cli.js --pypi requests,flask
```

File pairs:

```bash
node dist/cli.js \
  --before-package-json /tmp/pkg-before.json \
  --after-package-json package.json \
  --after-package-lock package-lock.json
```

## Dry-run (default)

```bash
node dist/cli.js --git-base HEAD~1 --workspace-root .
```

## Paid checks

```bash
export X402_PAYER_PRIVATE_KEY="0x…"
node dist/cli.js --npm left-pad --pay --max-spend 0.02
```

x402 terms are validated from **PAYMENT-REQUIRED** / body via `@x402/core` (Base USDC only). Spend is recorded when the signed payment request is sent.

## GitHub Actions (composite action)

```yaml
- uses: ./integrations/vouch/action
  with:
    git-base: origin/main
    # npm-packages: lodash
```

Inputs are passed through environment variables; paths resolve against `${{ github.workspace }}`.

## Pre-commit hook

```bash
cp integrations/vouch/hooks/pre-commit.sample .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
```

## Contact

[hello@edge.report](mailto:hello@edge.report)