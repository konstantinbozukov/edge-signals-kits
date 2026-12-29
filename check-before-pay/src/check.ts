import {
  DEFAULT_MAX_SPEND_USDC,
  DEFAULT_TIMEOUT_MS,
  PATHMINT_BASE,
  REF_QUERY,
  SIGNALS_BASE,
  CATALOG_USD,
  PAY_CLEARANCE_MIN_STAKE_USD,
  ENV_MAX_SPEND,
} from "./catalog.js";
import { planChecks, type PlannedCheck } from "./plan.js";
import { createSafeFetch, type FetchLike, type SafeFetchOptions } from "./safe-fetch.js";
import {
  readResponseJsonLimited,
  readResponseTextLimited,
} from "./read-response-json.js";
import {
  extractPayTo,
  readPaymentRequiredFrom402,
} from "./x402-payment-required.js";
import {
  isAbortError,
  mergeTimeoutSignal,
  timeoutErrorMessage,
} from "./fetch-timeout.js";
import { assertSafeSellerUrl, SellerUrlValidationError } from "./validate-seller-url.js";
import { createShopAllowlistFetch, hostnamesForBases } from "./allowlist-fetch.js";
import {
  createBudgetEnforcingFetch,
} from "./budget-fetch.js";
import { SessionBudget, BudgetRefusalError } from "./session-budget.js";
import {
  InputValidationError,
  resolveMaxSpendUsdc,
  validateNonNegativeFinite,
  validatePositiveFinite,
} from "./validate-input.js";
import {
  combineLevels,
  mapCheckBody,
  type OutcomeLevel,
} from "./verdict.js";
import { formatUsdc } from "./format-usdc.js";

const TOKEN_RE = /^0x[a-fA-F0-9]{40}$/;

export interface CheckBeforePayInput {
  sellerUrl?: string;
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
  ran: boolean;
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
  actualSpendUsd: number;
  /** True when USDC spend was recorded on an outbound payment but the paid response failed or timed out. */
  paymentSpendUncertain?: boolean;
  evidence: CheckEvidence[];
  howToPay?: string;
}

export interface CheckBeforePayOptions {
  /**
   * Given a budget-checked plain transport, return paying fetch
   * (e.g. transport => wrapFetchWithPayment(transport, client)).
   */
  createPayingFetch?: (budgetedTransport: FetchLike) => FetchLike;
  signalsBaseUrl?: string;
  pathmintBaseUrl?: string;
  safeFetch?: SafeFetchOptions;
  ref?: string;
  envMaxSpendUsdc?: string;
}

function withRef(url: URL, ref: string): void {
  url.searchParams.set("ref", ref);
}

async function fetchPayClearanceQuote(
  plainFetch: FetchLike,
  stakeUsd: number,
  pathmintBase: string,
  timeoutMs: number,
): Promise<{ recommend?: string } | null> {
  const url = new URL("/v1/paths/x402-pay-clearance/quote", pathmintBase);
  url.searchParams.set("stake_usd", String(stakeUsd));
  const { signal, dispose } = mergeTimeoutSignal(timeoutMs);
  try {
    const res = await plainFetch(url, { method: "GET", signal });
    if (!res.ok) return null;
    return readResponseJsonLimited(res, undefined, signal);
  } catch {
    return null;
  } finally {
    dispose();
  }
}

export interface Seller402Probe {
  body: unknown;
  payTo?: string;
}

async function probeSeller402(
  plainFetch: FetchLike,
  sellerUrl: string,
  timeoutMs: number,
): Promise<Seller402Probe | null> {
  const { signal, dispose } = mergeTimeoutSignal(timeoutMs);
  try {
    const res = await plainFetch(sellerUrl, { method: "GET", signal });
    if (res.status !== 402) return null;

    let payTo: string | undefined;
    try {
      const paymentRequired = await readPaymentRequiredFrom402(res.clone());
      payTo = extractPayTo(paymentRequired);
    } catch {
      /* header-only or invalid — handled below */
    }

    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("json")) {
      const text = await readResponseTextLimited(res, 4096, signal);
      return { body: { raw402: text }, payTo };
    }
    const body = await readResponseJsonLimited(res, undefined, signal);
    return { body, payTo };
  } finally {
    dispose();
  }
}

async function runOneCheck(
  planned: PlannedCheck,
  ctx: {
    shopFetch: FetchLike;
    signalsBase: string;
    pathmintBase: string;
    ref: string;
    sellerUrl?: string;
    amountUsd?: number;
    token?: string;
    chain: string;
    timeoutMs: number;
    pay402Body?: unknown;
  },
): Promise<CheckEvidence> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
  const init = { signal: controller.signal };

  try {
    if (planned.kind === "pathmint-ping") {
      const url = new URL("/v1/ping", ctx.pathmintBase);
      url.searchParams.set("url", ctx.sellerUrl!);
      withRef(url, ctx.ref);
      const res = await ctx.shopFetch(url, { ...init, method: "GET" });
      if (res.status === 402) {
        return {
          kind: planned.kind,
          httpStatus: 402,
          body: await res.clone().json().catch(() => null),
          error: "Payment not completed (HTTP 402).",
          ran: false,
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
          ran: false,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(
        res,
        undefined,
        controller.signal,
      );
      return {
        kind: planned.kind,
        httpStatus: 200,
        priceUsd: undefined,
        body,
        ran: true,
      };
    }

    if (planned.kind === "pathmint-seller-vet") {
      const url = new URL("/v1/seller/vet", ctx.pathmintBase);
      url.searchParams.set("url", ctx.sellerUrl!);
      withRef(url, ctx.ref);
      const res = await ctx.shopFetch(url, { ...init, method: "GET" });
      if (res.status === 402) {
        return {
          kind: planned.kind,
          httpStatus: 402,
          body: await res.clone().json().catch(() => null),
          error: "Payment not completed (HTTP 402).",
          ran: false,
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
          ran: false,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(
        res,
        undefined,
        controller.signal,
      );
      return {
        kind: planned.kind,
        httpStatus: 200,
        body,
        ran: true,
      };
    }

    if (planned.kind === "pathmint-pay-clearance") {
      const url = new URL("/v1/paths/x402-pay-clearance/compile", ctx.pathmintBase);
      withRef(url, ctx.ref);
      const payload: Record<string, unknown> = {
        amountUsd: ctx.amountUsd,
      };
      if (ctx.pay402Body) payload.paymentRequired = ctx.pay402Body;
      const res = await ctx.shopFetch(url, {
        ...init,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 402) {
        return {
          kind: planned.kind,
          httpStatus: 402,
          body: await res.clone().json().catch(() => null),
          error: "Payment not completed (HTTP 402).",
          ran: false,
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
          ran: false,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(
        res,
        undefined,
        controller.signal,
      );
      return { kind: planned.kind, httpStatus: 200, body, ran: true };
    }

    if (planned.kind === "edge-token-verdict") {
      const url = new URL("/v1/token-verdict", ctx.signalsBase);
      url.searchParams.set("token", ctx.token!);
      url.searchParams.set("chain", ctx.chain);
      withRef(url, ctx.ref);
      const res = await ctx.shopFetch(url, { ...init, method: "GET" });
      if (res.status === 402) {
        return {
          kind: planned.kind,
          httpStatus: 402,
          body: await res.clone().json().catch(() => null),
          error: "Payment not completed (HTTP 402).",
          ran: false,
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
          ran: false,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(
        res,
        undefined,
        controller.signal,
      );
      return { kind: planned.kind, httpStatus: 200, body, ran: true };
    }

    if (planned.kind === "edge-token-risk") {
      const url = new URL("/v1/token-risk", ctx.signalsBase);
      url.searchParams.set("address", ctx.token!);
      url.searchParams.set("chain", ctx.chain);
      withRef(url, ctx.ref);
      const res = await ctx.shopFetch(url, { ...init, method: "GET" });
      if (res.status === 402) {
        return {
          kind: planned.kind,
          httpStatus: 402,
          body: await res.clone().json().catch(() => null),
          error: "Payment not completed (HTTP 402).",
          ran: false,
        };
      }
      if (!res.ok) {
        return {
          kind: planned.kind,
          httpStatus: res.status,
          body: null,
          error: `HTTP ${res.status}`,
          ran: false,
        };
      }
      const body = await readResponseJsonLimited<Record<string, unknown>>(
        res,
        undefined,
        controller.signal,
      );
      return { kind: planned.kind, httpStatus: 200, body, ran: true };
    }

    return {
      kind: planned.kind,
      httpStatus: 0,
      body: null,
      error: "Unknown check kind",
      ran: false,
    };
  } catch (err) {
    const message = isAbortError(err)
      ? timeoutErrorMessage(ctx.timeoutMs, planned.kind)
      : err instanceof Error
        ? err.message
        : String(err);
    return {
      kind: planned.kind,
      httpStatus: 0,
      body: null,
      error: message,
      ran: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBeforePay(
  input: CheckBeforePayInput,
  options: CheckBeforePayOptions = {},
): Promise<CheckBeforePayResult> {
  const reasons: string[] = [];

  try {
    validateNonNegativeFinite(input.amountUsd, "amountUsd");
    const maxSpendUsdc = resolveMaxSpendUsdc(
      input.maxSpendUsdc,
      options.envMaxSpendUsdc ?? process.env[ENV_MAX_SPEND],
      DEFAULT_MAX_SPEND_USDC,
    );
    const timeoutMs = validatePositiveFinite(
      input.timeoutMs,
      "timeoutMs",
      DEFAULT_TIMEOUT_MS,
    );

    const signalsBase = options.signalsBaseUrl ?? SIGNALS_BASE;
    const pathmintBase = options.pathmintBaseUrl ?? PATHMINT_BASE;
    const ref = options.ref ?? REF_QUERY;
    const chain = input.chain ?? "base";
    const plainFetch = createSafeFetch(
      globalThis.fetch.bind(globalThis),
      options.safeFetch,
    );

    if (!input.sellerUrl && !input.token) {
      return {
        outcome: "unknown",
        reasons: ["Provide sellerUrl and/or token to check."],
        plannedChecks: [],
        estimatedSpendUsd: 0,
        actualSpendUsd: 0,
        evidence: [],
      };
    }

    if (input.token && !TOKEN_RE.test(input.token)) {
      return {
        outcome: "unknown",
        reasons: ["token must be a 0x-prefixed 40-hex ERC-20 address."],
        plannedChecks: [],
        estimatedSpendUsd: 0,
        actualSpendUsd: 0,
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
          actualSpendUsd: 0,
          evidence: [],
        };
      }
    }

    let payClearanceRecommended: boolean | undefined;
    const stake = input.amountUsd ?? 0;
    if (sellerUrl && stake >= PAY_CLEARANCE_MIN_STAKE_USD) {
      const quote = await fetchPayClearanceQuote(
        plainFetch,
        stake,
        pathmintBase,
        timeoutMs,
      );
      payClearanceRecommended = quote?.recommend === "BUY_COMPILE";
      if (quote?.recommend && quote.recommend !== "BUY_COMPILE") {
        reasons.push(
          `Pay-clearance quote recommends ${quote.recommend} for stake $${formatUsdc(stake)}; using cheaper seller check.`,
        );
      }
    }

    const { checks, unaffordable, skipped } = planChecks({
      sellerUrl,
      amountUsd: input.amountUsd,
      token: input.token,
      chain,
      maxSpendUsdc,
      payClearanceRecommended,
    });

    reasons.push(...skipped);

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
        actualSpendUsd: 0,
        evidence: [],
        howToPay:
          "Raise maxSpendUsdc or use a cheaper catalog tier. See README for Pathmint and Edge Signals prices.",
      };
    }

    if (options.createPayingFetch === undefined) {
      reasons.push(...unaffordable);
      return {
        outcome: "payment_required",
        reasons: [
          ...reasons,
          `Estimated catalog total: $${formatUsdc(estimatedSpendUsd)} (maxSpendUsdc $${formatUsdc(maxSpendUsdc)}). Live 402 quotes are enforced before any payment.`,
          "Pass createPayingFetch (wrapFetchWithPayment on the budget-checked transport), or set X402_PAYER_PRIVATE_KEY for the MCP server (dedicated low-balance wallet recommended).",
        ],
        plannedChecks,
        estimatedSpendUsd,
        actualSpendUsd: 0,
        evidence: [],
        howToPay:
          "Library: createPayingFetch: (t) => wrapFetchWithPayment(t, client) where client uses your signer. MCP: set X402_PAYER_PRIVATE_KEY (never commit). Optional CHECK_BEFORE_PAY_MAX_SPEND_USDC caps total spend.",
      };
    }

    const budget = new SessionBudget(maxSpendUsdc);
    const allowedHosts = hostnamesForBases(signalsBase, pathmintBase);
    const budgetedPlain = createBudgetEnforcingFetch(
      createSafeFetch(globalThis.fetch.bind(globalThis), options.safeFetch),
      budget,
    );
    const rawPaying = options.createPayingFetch!(budgetedPlain);
    const shopFetch = createShopAllowlistFetch(
      createSafeFetch(rawPaying, options.safeFetch),
      allowedHosts,
    );

    let pay402Body: unknown;
    let activeChecks = checks;
    let activeEstimated = estimatedSpendUsd;
    let activePlannedChecks = plannedChecks;

    if (sellerUrl && activeChecks.some((c) => c.kind === "pathmint-pay-clearance")) {
      try {
        const probe = await probeSeller402(plainFetch, sellerUrl, timeoutMs);
        pay402Body = probe?.body;
        if (!probe?.payTo) {
          reasons.push(
            "Seller 402 probe has no payTo (non-GET seller, header-only 402, or probe failure); using seller vet instead of pay-clearance compile.",
          );
          const replanned = planChecks({
            sellerUrl,
            amountUsd: input.amountUsd,
            token: input.token,
            chain,
            maxSpendUsdc,
            payClearanceRecommended: false,
          });
          activeChecks = replanned.checks;
          reasons.push(...replanned.skipped);
          activePlannedChecks = activeChecks.map((c) => ({
            kind: c.kind,
            priceUsd: c.priceUsd,
            rationale: c.rationale,
            endpoint: c.endpoint,
          }));
          activeEstimated = activeChecks.reduce((s, c) => s + c.priceUsd, 0);
        }
      } catch (err) {
        reasons.push(
          `Could not probe seller 402 body: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const evidence: CheckEvidence[] = [];
    for (const planned of activeChecks) {
      try {
        const ev = await runOneCheck(planned, {
          shopFetch,
          signalsBase,
          pathmintBase,
          ref,
          sellerUrl,
          amountUsd: input.amountUsd,
          token: input.token,
          chain,
          timeoutMs,
          pay402Body,
        });
        evidence.push(ev);
      } catch (err) {
        const msg =
          err instanceof BudgetRefusalError
            ? err.message
            : err instanceof Error
              ? err.message
              : String(err);
        evidence.push({
          kind: planned.kind,
          httpStatus: 0,
          body: null,
          error: msg,
          ran: false,
        });
      }
    }

    const outcomeLevels: OutcomeLevel[] = [];
    let anyFailedToRun = false;

    for (const ev of evidence) {
      if (!ev.ran || ev.error) {
        anyFailedToRun = true;
        if (ev.error) reasons.push(`${ev.kind}: ${ev.error}`);
        outcomeLevels.push("unknown");
        continue;
      }
      if (ev.httpStatus !== 200 || !ev.body || typeof ev.body !== "object") {
        anyFailedToRun = true;
        reasons.push(`${ev.kind}: missing or non-JSON evidence.`);
        outcomeLevels.push("unknown");
        continue;
      }
      const slice = mapCheckBody(
        ev.kind as keyof typeof CATALOG_USD,
        ev.body as Record<string, unknown>,
      );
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
    if (anyFailedToRun || unaffordable.length > 0 || skipped.length > 0) {
      if (outcome === "pass") outcome = "unknown";
    }
    if (
      activeChecks.length === 1 &&
      activeChecks[0].kind === "pathmint-ping" &&
      outcome === "pass"
    ) {
      outcome = "warn";
    }

    if (budget.paymentSpendUncertain) {
      reasons.push(
        "A payment was sent but the paid HTTP response failed or timed out — spend is counted toward maxSpendUsdc; settlement outcome is uncertain.",
      );
    }

    return {
      outcome,
      reasons: [...new Set(reasons)],
      plannedChecks: activePlannedChecks,
      estimatedSpendUsd: activeEstimated,
      actualSpendUsd: budget.actualSpendUsd,
      paymentSpendUncertain: budget.paymentSpendUncertain || undefined,
      evidence,
    };
  } catch (err) {
    if (err instanceof InputValidationError) {
      return {
        outcome: "unknown",
        reasons: [err.message],
        plannedChecks: [],
        estimatedSpendUsd: 0,
        actualSpendUsd: 0,
        evidence: [],
      };
    }
    throw err;
  }
}