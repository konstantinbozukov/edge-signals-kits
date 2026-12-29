import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  fetchGasMulti,
  fetchSellerVet,
  fetchTokenHistory,
  fetchTokenVerdict,
  fetchTradePreflight,
} from "../src/index.js";

const FIXTURES_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../shared/fixtures/openapi-examples.json",
);
const OPENAPI_EXAMPLES = JSON.parse(readFileSync(FIXTURES_PATH, "utf8")) as Record<
  string,
  Record<string, unknown>
>;

describe("OpenAPI example payloads", () => {
  it("token verdict", async () => {
    const payload = OPENAPI_EXAMPLES.token_verdict;
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const out = await fetchTokenVerdict("0x" + "a".repeat(40), { fetchFn });
    expect(out.band).toBe(payload.band);
  });

  it("trade preflight sets verdict alias at runtime", async () => {
    const payload = OPENAPI_EXAMPLES.trade_preflight;
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const out = await fetchTradePreflight(
      { token: "0x" + "a".repeat(40) },
      { fetchFn },
    );
    expect(out.preflight_verdict).toBe("GO");
    expect(out.verdict).toBe("GO");
    expect(out.blockers).toEqual([]);
  });

  it("gas multi", async () => {
    const payload = OPENAPI_EXAMPLES.gas_multi;
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const out = await fetchGasMulti({}, { fetchFn });
    expect(out.product).toBe("gas-multi");
    expect(out.chains?.base?.gasPriceGwei).toBe("0.011");
  });

  it("token history uses query field", async () => {
    const payload = OPENAPI_EXAMPLES.token_history;
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const out = await fetchTokenHistory({ id: "ethereum" }, { fetchFn });
    expect(out.query).toBe("ethereum");
    expect(out.changePct).toBe(1.2);
  });

  it("seller vet sets verdict alias at runtime", async () => {
    const payload = OPENAPI_EXAMPLES.seller_vet;
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const out = await fetchSellerVet(
      { url: "https://signals.edge.report/v1/token-verdict" },
      { fetchFn },
    );
    expect(out.vet_verdict).toBe("CAUTION");
    expect(out.verdict).toBe("CAUTION");
    expect(out.score).toBe(55);
  });
});