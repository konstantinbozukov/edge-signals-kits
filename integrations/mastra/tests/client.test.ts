import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG_USD } from "../src/catalog.js";
import {
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTradePreflightUrl,
  createShopClient,
} from "../src/client.js";
import { createEdgeSignalsMastraTools } from "../src/index.js";
import { defaultPerCallCap, SessionSpendCap } from "../src/session-spend-cap.js";

const OPENAPI_EXAMPLES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
) as Record<string, Record<string, unknown>>;

describe("catalog prices", () => {
  it("matches live OpenAPI amounts", () => {
    expect(CATALOG_USD["edge-token-verdict-batch"]).toBe(0.16);
    expect(CATALOG_USD["edge-trade-preflight"]).toBe(0.05);
    expect(CATALOG_USD["pathmint-seller-vet"]).toBe(0.08);
    expect(CATALOG_USD["pathmint-pay-clearance"]).toBe(0.25);
  });
});

describe("defaultPerCallCap", () => {
  it("uses min(session, catalog max)", () => {
    expect(defaultPerCallCap(0.1, 0.25)).toBe(0.1);
    expect(defaultPerCallCap(1, 0.25)).toBe(0.25);
  });

  it("allows createEdgeSignalsMastraTools when session below catalog max", async () => {
    await expect(
      createEdgeSignalsMastraTools({
        maxSessionUsdc: 0.1,
        fetch: async () => new Response("{}", { status: 404 }),
      }),
    ).resolves.toBeDefined();
  });
});

describe("shop URLs", () => {
  it("includes ref=mastra", () => {
    expect(buildTokenVerdictBatchUrl("0x1,0x2")).toContain("ref=mastra");
    expect(buildTradePreflightUrl("0xabc")).toContain("ref=mastra");
    expect(buildSellerVetUrl("https://signals.edge.report/v1/gas")).toContain(
      "ref=mastra",
    );
    expect(buildPayClearanceCompileUrl()).toContain("ref=mastra");
  });
});

describe("fixtures via createShopClient", () => {
  it("trade preflight", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const client = createShopClient(async (input) => {
      expect(String(input)).toBe(buildTradePreflightUrl(token));
      return new Response(JSON.stringify(OPENAPI_EXAMPLES.trade_preflight), {
        status: 200,
      });
    });
    const out = await client.fetchTradePreflight(token);
    expect(out.preflight_verdict).toBe("GO");
  });

  it("pay clearance sends explicit JSON body", async () => {
    let body = "";
    const client = createShopClient(async (_url, init) => {
      body = String(init?.body);
      return new Response(
        JSON.stringify(OPENAPI_EXAMPLES.pay_clearance_compile),
        { status: 200 },
      );
    });
    await client.fetchPayClearanceCompile({
      payTo: "0xabc",
      amountUsd: 5,
    });
    const parsed = JSON.parse(body) as Record<string, unknown>;
    expect(parsed.payTo).toBe("0xabc");
    expect(parsed.amountUsd).toBe(5);
    expect(parsed).not.toHaveProperty("execute");
  });
});

describe("isolated tool sets", () => {
  it("two instances do not share fetch", async () => {
    const calls: string[] = [];
    const mkFetch =
      (label: string): typeof fetch =>
      async (input) => {
        calls.push(`${label}:${String(input)}`);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      };

    const a = await createEdgeSignalsMastraTools({
      maxSessionUsdc: 1,
      fetch: mkFetch("a"),
    });
    const b = await createEdgeSignalsMastraTools({
      maxSessionUsdc: 1,
      fetch: mkFetch("b"),
    });

    await a.tools[0]!.execute!({ tokens: "0x1", chain: "base" }, {} as never);
    await b.tools[0]!.execute!({ tokens: "0x2", chain: "base" }, {} as never);

    expect(calls.filter((c) => c.startsWith("a:"))).toHaveLength(1);
    expect(calls.filter((c) => c.startsWith("b:"))).toHaveLength(1);
    expect(a.spendCap).not.toBe(b.spendCap);
  });
});