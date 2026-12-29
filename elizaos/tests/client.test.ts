import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildSellerVetUrl,
  buildTradePreflightUrl,
  fetchSellerVet,
  fetchTradePreflight,
  setEdgeSignalsFetch,
} from "../src/client.js";

const OPENAPI_EXAMPLES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
) as Record<string, Record<string, unknown>>;

describe("trade preflight client", () => {
  it("fetches GO verdict", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildTradePreflightUrl(token));
      return new Response(
        JSON.stringify(OPENAPI_EXAMPLES.trade_preflight),
        { status: 200 },
      );
    });
    const out = await fetchTradePreflight(token);
    expect(out.preflight_verdict).toBe("GO");
    expect(out.verdict).toBe("GO");
  });
});

describe("seller vet client", () => {
  it("fetches Pathmint vet score", async () => {
    const endpoint = "https://signals.edge.report/v1/token-verdict";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildSellerVetUrl(endpoint));
      return new Response(JSON.stringify(OPENAPI_EXAMPLES.seller_vet), {
        status: 200,
      });
    });
    const out = await fetchSellerVet(endpoint);
    expect(out.vet_verdict).toBe("CAUTION");
    expect(out.verdict).toBe("CAUTION");
    expect(out.score).toBe(55);
  });
});