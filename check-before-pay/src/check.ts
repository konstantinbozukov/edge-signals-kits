import {
  DEFAULT_MAX_SPEND_USDC,
  DEFAULT_TIMEOUT_MS,
  PATHMINT_BASE,
  REF_QUERY,
  SIGNALS_BASE,
  CATALOG_USD,
  PAY_CLEARANCE_MIN_STAKE_USD,
} from "./catalog.js";
import { planChecks, type PlannedCheck } from "./plan.js";
import { createSafeFetch, type FetchLike, type SafeFetchOptions } from "./safe-fetch.js";
import { readResponseJsonLimited } from "./read-response-json.js";
import { assertSafeSellerUrl, SellerUrlValidationError } from "./validate-seller-url.js";
import { assertWithinSpendCap, SpendCapRefusalError } from "./spend-cap.js";
import { parseX402PriceUsdc } from "./x402-price.js";
import {
  combineLevels,
  mapCheckBody,
  type CheckVerdictSlice,
  type OutcomeLevel,
} from "./verdict.js";
import { formatUsdc } from "./format-usdc.js";

const TOKEN_RE = /^0x[a-fA-F0-9]{40}$/;

export interface CheckBeforePayInput {
  /** https x402 seller resource you are about to pay */
  sellerUrl?: string;
  /** USDC amount you are about to send (drives check tier) */
  amountUsd?: number;
  token?: string;
  chain?: string;
  maxSpendUsdc?: number;
  timeoutMs?: number;
}

export interface CheckEvidence {
  kind: string;
  httpStatus: number;
  priceUsd?: number;
  body: unknown;
  error?: string;
}

export interface CheckBeforePayResult {
  outcome: OutcomeLevel | "payment_required";
  reasons: string[];
  plannedChecks: Array<{
    kind: string;
    priceUsd: number;
    rationale: string;
    endpoint: string;
  }>;
  estimatedSpendUsd: number;
  evidence: CheckEvidence[];
  howToPay?: string;
}

export interface CheckBeforePayOptions {
  /** x402-capable fetch (e.g. wrapFetchWithPayment). Omit for quote-only / payment instructions. */
  fetchFn?: FetchLike;
  signalsBaseUrl?: string;
  pathmintBaseUrl?: string;
  safeFetch?: SafeFetchOptions;
  ref?: string;
}

function withRef(url: URL, ref: string): void {
  url.searchParams.set("ref", ref);
}

async function fetchPayClearanceQuote(
  fetchFn: FetchLike,
  stakeUsd: number,
  pathmintBase: string,
): Promise<{ recommend?: string } | null> {
  const url = new URL("/v1/paths/x402-pay-clearance/quote", pathmintBase);
  url.searchParams.set("stake_usd", String(stakeUsd));
  const res = await fetchFn(url, { method: "GET" });
  if (!res.ok) return null;
  return readResponseJsonLimited(res);
}

async function probeSeller402(
  fetchFn: FetchLike,
  sellerUrl: string,
): Promise<unknown | null> {
  const res = await fetchFn(sellerUrl, { method: "GET" });
  if (res.status !== 402) return null;
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("json")) {
    const text = await res.text();
    return { raw402: text.slice(0, 4096) };
  }
  return readResponseJsonLimited(res);
}

async function runOneCheck(
  planned: PlannedCheck,
  ctx: {
    fetchFn: FetchLike;
    signalsBase: string;
    pathmintBase: string;
    ref: string;
    sellerUrl?: string;
    amountUsd?: number;
    token?: string;
    chain: string;
    timeoutMs: number;
    maxSpendUsdc: number;
    pay402Body?: unknown;
  },
): Promise<CheckEvidence> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
  const init = { signal: controller.signal };

  try {
    assertWithinSpendCap(planned.priceUsd, ctx.maxSpendUsdc, planned.kind);

    if (planned.kind === "pathmint-ping") {
      const url = new URL("/v1/ping", ctx.pathmintBase);
      url.searchParams.set("url", ctx.sellerUrl!);
      withRef(url, ctx.ref);
      const res = await ctx.fetchFn(url, { ...init, method: "GET" });
      if (res.status === 402) {
        const price = await parseX402PriceUsdc(res);
        return {
          kind: planned.kind,
          httpStatus: 402,
          priceUsd: price,
          body: await res.clone().json().catch(() => null),
          error: "Payment required — provide an x402-capable fetchFn.",
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(res);
      return { kind: planned.kind, httpStatus: 200, priceUsd: planned.priceUsd, body };
    }

    if (planned.kind === "pathmint-seller-vet") {
      const url = new URL("/v1/seller/vet", ctx.pathmintBase);
      url.searchParams.set("url", ctx.sellerUrl!);
      withRef(url, ctx.ref);
      const res = await ctx.fetchFn(url, { ...init, method: "GET" });
      if (res.status === 402) {
        const price = await parseX402PriceUsdc(res);
        return {
          kind: planned.kind,
          httpStatus: 402,
          priceUsd: price,
          body: await res.clone().json().catch(() => null),
          error: "Payment required — provide an x402-capable fetchFn.",
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(res);
      return { kind: planned.kind, httpStatus: 200, priceUsd: planned.priceUsd, body };
    }

    if (planned.kind === "pathmint-pay-clearance") {
      const url = new URL("/v1/paths/x402-pay-clearance/compile", ctx.pathmintBase);
      withRef(url, ctx.ref);
      const payload: Record<string, unknown> = {
        amountUsd: ctx.amountUsd,
      };
      if (ctx.pay402Body) payload.paymentRequired = ctx.pay402Body;
      const res = await ctx.fetchFn(url, {
        ...init,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 402) {
        const price = await parseX402PriceUsdc(res);
        return {
          kind: planned.kind,
          httpStatus: 402,
          priceUsd: price,
          body: await res.clone().json().catch(() => null),
          error: "Payment required — provide an x402-capable fetchFn.",
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(res);
      return { kind: planned.kind, httpStatus: 200, priceUsd: planned.priceUsd, body };
    }

    if (planned.kind === "edge-token-verdict") {
      const url = new URL("/v1/token-verdict", ctx.signalsBase);
      url.searchParams.set("token", ctx.token!);
      url.searchParams.set("chain", ctx.chain);
      withRef(url, ctx.ref);
      const res = await ctx.fetchFn(url, { ...init, method: "GET" });
      if (res.status === 402) {
        const price = await parseX402PriceUsdc(res);
        return {
          kind: planned.kind,
          httpStatus: 402,
          priceUsd: price,
          body: await res.clone().json().catch(() => null),
          error: "Payment required — provide an x402-capable fetchFn.",
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(res);
      return { kind: planned.kind, httpStatus: 200, priceUsd: planned.priceUsd, body };
    }

    if (planned.kind === "edge-token-risk") {
      const url = new URL("/v1/token-risk", ctx.signalsBase);
      url.searchParams.set("address", ctx.token!);
      url.searchParams.set("chain", ctx.chain);
      withRef(url, ctx.ref);
      const res = await ctx.fetchFn(url, { ...init, method: "GET" });
      if (res.status === 402) {
        const price = await parseX402PriceUsdc(res);
        return {
          kind: planned.kind,
          httpStatus: 402,
          priceUsd: price,
          body: await res.clone().json().catch(() => null),
          error: "Payment required — provide an x402-capable fetchFn.",
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(res);
      return { kind: planned.kind, httpStatus: 200, priceUsd: planned.priceUsd, body };
    }

    return {
      kind: planned.kind,
      httpStatus: 0,
      body: null,
      error: "Unknown check kind",
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "AbortError" || (err as Error).message?.includes("aborted")
          ? `Timed out after ${ctx.timeoutMs}ms`
          : err.message
        : String(err);
    return {
      kind: planned.kind,
      httpStatus: 0,
      body: null,
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBeforePay(
  input: CheckBeforePayInput,
  options: CheckBeforePayOptions = {},
): Promise<CheckBeforePayResult> {
  const maxSpendUsdc = input.maxSpendUsdc ?? DEFAULT_MAX_SPEND_USDC;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const signalsBase = options.signalsBaseUrl ?? SIGNALS_BASE;
  const pathmintBase = options.pathmintBaseUrl ?? PATHMINT_BASE;
  const ref = options.ref ?? REF_QUERY;
  const chain = input.chain ?? "base";

  const reasons: string[] = [];

  if (!input.sellerUrl && !input.token) {
    return {
      outcome: "unknown",
      reasons: ["Provide sellerUrl and/or token to check."],
      plannedChecks: [],
      estimatedSpendUsd: 0,
      evidence: [],
    };
  }

  if (input.token && !TOKEN_RE.test(input.token)) {
    return {
      outcome: "unknown",
      reasons: ["token must be a 0x-prefixed 40-hex ERC-20 address."],
      plannedChecks: [],
      estimatedSpendUsd: 0,
      evidence: [],
    };
  }

  let sellerUrl: string | undefined;
  if (input.sellerUrl) {
    try {
      sellerUrl = assertSafeSellerUrl(input.sellerUrl);
    } catch (err) {
      const msg =
        err instanceof SellerUrlValidationError ? err.message : String(err);
      return {
        outcome: "unknown",
        reasons: [msg],
        plannedChecks: [],
        estimatedSpendUsd: 0,
        evidence: [],
      };
    }
  }

  let payClearanceRecommended: boolean | undefined;
  const stake = input.amountUsd ?? 0;
  if (sellerUrl && stake >= PAY_CLEARANCE_MIN_STAKE_USD) {
    const baseFetch = options.fetchFn ?? globalThis.fetch.bind(globalThis);
    const quoteFetch = createSafeFetch(baseFetch, options.safeFetch);
    const quote = await fetchPayClearanceQuote(quoteFetch, stake, pathmintBase);
    payClearanceRecommended = quote?.recommend === "BUY_COMPILE";
    if (quote?.recommend && quote.recommend !== "BUY_COMPILE") {
      reasons.push(
        `Pay-clearance quote recommends ${quote.recommend} for stake $${formatUsdc(stake)}; using cheaper seller check.`,
      );
    }
  }

  const { checks, unaffordable } = planChecks({
    sellerUrl,
    amountUsd: input.amountUsd,
    token: input.token,
    chain,
    maxSpendUsdc,
    payClearanceRecommended,
  });

  const plannedChecks = checks.map((c) => ({
    kind: c.kind,
    priceUsd: c.priceUsd,
    rationale: c.rationale,
    endpoint: c.endpoint,
  }));
  const estimatedSpendUsd = checks.reduce((s, c) => s + c.priceUsd, 0);

  if (checks.length === 0) {
    return {
      outcome: "unknown",
      reasons: [...unaffordable],
      plannedChecks,
      estimatedSpendUsd: 0,
      evidence: [],
      howToPay:
        "Raise maxSpendUsdc or use a cheaper catalog tier. See README for Pathmint and Edge Signals prices.",
    };
  }

  if (options.fetchFn === undefined) {
    reasons.push(...unaffordable);
    return {
      outcome: "payment_required",
      reasons: [
        ...reasons,
        `Estimated check cost: $${formatUsdc(estimatedSpendUsd)} (maxSpendUsdc $${formatUsdc(maxSpendUsdc)}).`,
        "Pass fetchFn from wrapFetchWithPayment(@x402/fetch, your signer) — this package never holds private keys.",
      ],
      plannedChecks,
      estimatedSpendUsd,
      evidence: [],
      howToPay:
        "Install @x402/fetch and @x402/evm, create a signer with viem, wrap fetch: " +
        "const payingFetch = wrapFetchWithPayment(createSafeFetch(fetch), client); " +
        "then checkBeforePay(input, { fetchFn: payingFetch }).",
    };
  }

  const baseFetch = options.fetchFn;
  const hardened = createSafeFetch(baseFetch, options.safeFetch);

  let pay402Body: unknown;
  if (
    sellerUrl &&
    checks.some((c) => c.kind === "pathmint-pay-clearance")
  ) {
    try {
      pay402Body = await probeSeller402(hardened, sellerUrl);
    } catch (err) {
      reasons.push(
        `Could not probe seller 402 body: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const evidence: CheckEvidence[] = [];
  for (const planned of checks) {
    const ev = await runOneCheck(planned, {
      fetchFn: hardened,
      signalsBase,
      pathmintBase,
      ref,
      sellerUrl,
      amountUsd: input.amountUsd,
      token: input.token,
      chain,
      timeoutMs,
      maxSpendUsdc,
      pay402Body,
    });
    evidence.push(ev);
  }

  const slices: CheckVerdictSlice[] = [];
  const outcomeLevels: OutcomeLevel[] = [];

  for (const ev of evidence) {
    if (ev.error) {
      reasons.push(`${ev.kind}: ${ev.error}`);
      outcomeLevels.push("unknown");
      continue;
    }
    if (ev.httpStatus === 402) {
      reasons.push(`${ev.kind}: payment required (HTTP 402).`);
      outcomeLevels.push("unknown");
      continue;
    }
    if (ev.httpStatus !== 200 || !ev.body || typeof ev.body !== "object") {
      reasons.push(`${ev.kind}: missing or non-JSON evidence.`);
      outcomeLevels.push("unknown");
      continue;
    }
    const slice = mapCheckBody(
      ev.kind as keyof typeof CATALOG_USD,
      ev.body as Record<string, unknown>,
    );
    slices.push(slice);
    outcomeLevels.push(slice.level);
    if (slice.reasons.length) {
      reasons.push(...slice.reasons.map((r) => `${ev.kind}: ${r}`));
    }
    if (slice.level === "unknown") {
      reasons.push(`${ev.kind}: upstream verdict not mapped — treated as unknown.`);
    }
  }

  reasons.push(...unaffordable);

  let outcome = combineLevels(outcomeLevels);
  if (outcome === "pass" && outcomeLevels.some((l) => l === "unknown")) {
    outcome = "unknown";
  }

  return {
    outcome,
    reasons: [...new Set(reasons)],
    plannedChecks,
    estimatedSpendUsd,
    evidence,
  };
}