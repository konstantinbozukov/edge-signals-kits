# Vouch dependency checker

Screen **new** npm or PyPI dependencies before install using [Vouch](https://vouch.edge.report?ref=vouch-ci) (`GET /v1/package-check`, **$0.005** per check per [live OpenAPI](https://vouch.edge.report/openapi.json?ref=vouch-ci)).

Vouch is a **screening aid, not a guarantee**. It can flag hallucinated names, typosquats, very new packages, deprecations, and known vulnerabilities — but `ok` only means no issue was found in the checked sources.

## Install (local)

```bash
cd integrations/vouch
npm install
npm run build
```

## Dry-run (default) — quotes only

No USDC spent. Each package gets an HTTP **402** quote from the shop.

```bash
node dist/cli.js --npm lodash
```

Example with a lockfile / `package.json` diff:

```bash
git diff HEAD -- package.json package-lock.json > /tmp/pkg.diff
node dist/cli.js --diff /tmp/pkg.diff
```

PyPI:

```bash
node dist/cli.js --pypi requests,flask
```

## Paid checks

Requires an explicit **`--pay`** flag, **`--max-spend`** (USDC session cap), and payer key **only** from **`X402_PAYER_PRIVATE_KEY`** (never pass keys on the CLI).

```bash
export X402_PAYER_PRIVATE_KEY="0x…"   # throwaway Base wallet for agents only
node dist/cli.js --npm left-pad --pay --max-spend 0.02
```

On upstream **503/504** or unknown verdicts, the CLI **stops** and does **not** treat unchecked packages as safe.

Exit codes: `0` success (or caution), `1` any **block** verdict, `2` usage, `3` stopped on error.

## GitHub Actions (composite action in this repo)

```yaml
- uses: ./integrations/vouch/action
  with:
    diff-path: /tmp/pkg.diff
    # pay: "true"
    # max-spend-usd: "0.05"
# secrets.X402_PAYER_PRIVATE_KEY only when pay: true
```

Generate a diff in an earlier step, for example:

```yaml
- run: git diff origin/main...HEAD -- package.json package-lock.json > /tmp/pkg.diff
```

This action is **not** published to the GitHub Marketplace.

## Pre-commit hook

Copy the sample hook and adjust paths if needed:

```bash
cp integrations/vouch/hooks/pre-commit.sample .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
```

The sample runs **dry-run** quotes on staged `package.json` / `package-lock.json` changes.

## Contact

Questions: [hello@edge.report](mailto:hello@edge.report)