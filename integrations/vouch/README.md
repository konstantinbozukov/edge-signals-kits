# Vouch dependency checker

Screen **changed** npm or PyPI dependencies before install using [Vouch](https://vouch.edge.report?ref=vouch-ci) (`GET /v1/package-check`, **$0.005** per check per [live OpenAPI](https://vouch.edge.report/openapi.json?ref=vouch-ci)).

Vouch is a **screening aid, not a guarantee**.

## Install (local)

From a fresh clone of [edge-signals-kits](https://github.com/konstantinbozukov/edge-signals-kits):

```bash
cd integrations/vouch
npm install
npm run build
```

Stay in `integrations/vouch` for the CLI examples below (they call `node dist/cli.js`).

## Resolve packages (JSON, not raw diffs)

Compare **parsed** `package.json` / `package-lock.json` before and after. Raw unified diffs are **rejected** (unreliable for nested lockfile entries, minified JSON, and non-dependency fields).

### Explicit package names (works in any fresh checkout)

```bash
node dist/cli.js --npm lodash
```

PyPI:

```bash
node dist/cli.js --pypi requests,flask
```

### Before / after file pairs (self-contained fixture)

Creates temporary JSON files, then diffs them (no git history required):

```bash
FIXTURE="$(mktemp -d)"
printf '%s\n' '{"dependencies":{"lodash":"4.17.20"}}' >"$FIXTURE/before.json"
printf '%s\n' '{"dependencies":{"lodash":"4.17.21","left-pad":"1.0.0"}}' >"$FIXTURE/after.json"
node dist/cli.js \
  --before-package-json "$FIXTURE/before.json" \
  --after-package-json "$FIXTURE/after.json" \
  --workspace-root .
rm -rf "$FIXTURE"
```

### Git compare

`--git-base` reads history from the **git repository that contains `--workspace-root`** (via `git -C`). In CI, check out your app with `fetch-depth: 0`.

**Self-contained demo** (temporary git repo — works from any machine after [Install](#install-local)):

```bash
FIXTURE="$(mktemp -d)"
git -C "$FIXTURE" init -q
printf '%s\n' '{"dependencies":{"lodash":"4.17.20"}}' >"$FIXTURE/package.json"
git -C "$FIXTURE" add package.json
git -C "$FIXTURE" commit -qm "before"
printf '%s\n' '{"dependencies":{"lodash":"4.17.21","left-pad":"1.0.0"}}' >"$FIXTURE/package.json"
node dist/cli.js --git-base HEAD --workspace-root "$FIXTURE"
rm -rf "$FIXTURE"
```

**Your application repo:** build this package once, then point at the project root that contains `package.json`:

```bash
node "$(pwd)/dist/cli.js" --git-base origin/main --workspace-root /path/to/your-app
```

(Run the `node` line from `integrations/vouch` after `npm run build`, or substitute the absolute path to `dist/cli.js`.)

## Dry-run (default)

Uses live HTTP **402 quotes** only (no wallet):

```bash
node dist/cli.js --npm left-pad
```

## Paid checks

Requires a Base wallet with USDC. **Do not commit keys.**

```bash
export X402_PAYER_PRIVATE_KEY="0x…"
node dist/cli.js --npm left-pad --pay --max-spend 0.02
```

x402 terms are validated from **PAYMENT-REQUIRED** / body via `@x402/core` (Base USDC only). Spend is recorded when the signed payment request is sent.

## GitHub Actions

### Your application repository

Check out **your** code with full history, then run the published composite action from this repo:

```yaml
jobs:
  vouch:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: konstantinbozukov/edge-signals-kits/integrations/vouch/action@main
        with:
          git-base: origin/main
          # npm-packages: lodash
```

`github.workspace` is your app root; `package.json` at the root is compared to `git-base`. The action installs and builds `integrations/vouch` from the action checkout (not from your repo).

### Developing inside edge-signals-kits

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0
- uses: ./integrations/vouch/action
  with:
    git-base: origin/main
    npm-packages: lodash
```

(The kits repo root has **no** `package.json`; use `npm-packages` or test with the [git compare demo](#git-compare) above.)

## Pre-commit hook

**Note:** [edge-signals-kits](https://github.com/konstantinbozukov/edge-signals-kits) has **no** `package.json` at the repository root (only per-package manifests such as `integrations/vouch/package.json`). The hook below is for **application repos** with a root `package.json` / `package-lock.json`, or forks that add one.

### Inside edge-signals-kits (optional)

You can install the sample hook, but it will no-op until something under the repo root stages `package.json` or `package-lock.json`:

```bash
cp integrations/vouch/hooks/pre-commit.sample .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
```

### External application repo

1. Clone [edge-signals-kits](https://github.com/konstantinbozukov/edge-signals-kits) somewhere stable (e.g. `~/src/edge-signals-kits`).
2. Build once: `cd ~/src/edge-signals-kits/integrations/vouch && npm install && npm run build`.
3. Install the hook in **your** repo and set the kits checkout path:

```bash
cp /path/to/edge-signals-kits/integrations/vouch/hooks/pre-commit.sample .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
```

Edit `.git/hooks/pre-commit` and set:

```bash
export VOUCH_KITS_ROOT="/absolute/path/to/edge-signals-kits"
```

The hook only runs when staged files include `package.json` or `package-lock.json`. It does **not** reinstall npm or rebuild on every commit unless `dist/cli.js` is missing (one-time after clone or `npm run clean`).

## Contact

[hello@edge.report](mailto:hello@edge.report)