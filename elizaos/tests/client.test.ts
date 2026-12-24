import { describe, expect, it } from "vitest";
import {
  buildSellerVetUrl,
  buildTradePreflightUrl,
  fetchSellerVet,
  fetchTradePreflight,
  setEdgeSignalsFetch,
} from "../src/client.js";

describe("trade preflight client", () => {
  it("fetches GO verdict", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildTradePreflightUrl(token));
      return new Response(JSON.stringify({ verdict: "GO" }), { status: 200 });
    });
    const out = await fetchTradePreflight(token);
    expect(out.verdict).toBe("GO");
  });
});

describe("seller vet client", () => {
  it("fetches Pathmint vet score", async () => {
    const endpoint = "https://signals.edge.report/v1/token-verdict";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildSellerVetUrl(endpoint));
      return new Response(
        JSON.stringify({ verdict: "CAUTION", score: 55 }),
        { status: 200 },
      );
    });
    const out = await fetchSellerVet(endpoint);
    expect(out.verdict).toBe("CAUTION");
  });
});