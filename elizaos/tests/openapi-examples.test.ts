import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  fetchGasMulti,
  fetchSellerVet,
  fetchTokenHistory,
  fetchTradePreflight,
  setEdgeSignalsFetch,
} from "../src/index.js";

const FIXTURES_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../shared/fixtures/openapi-examples.json",
);
const OPENAPI_EXAMPLES = JSON.parse(readFileSync(FIXTURES_PATH, "utf8")) as Record<
  string,
  Record<string, unknown>
>;

describe("OpenAPI example payloads", () => {
  it("trade preflight", async () => {
    const payload = OPENAPI_EXAMPLES.trade_preflight;
    setEdgeSignalsFetch(async () =>
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    const out = await fetchTradePreflight("0x" + "a".repeat(40));
    expect(out.preflight_verdict).toBe("GO");
    expect(out.verdict).toBe("GO");
  });

  it("gas multi", async () => {
    setEdgeSignalsFetch(async () =>
      new Response(JSON.stringify(OPENAPI_EXAMPLES.gas_multi), { status: 200 }),
    );
    const out = await fetchGasMulti();
    expect(out.unit).toBe("gwei");
  });

  it("token history", async () => {
    setEdgeSignalsFetch(async () =>
      new Response(JSON.stringify(OPENAPI_EXAMPLES.token_history), {
        status: 200,
      }),
    );
    const out = await fetchTokenHistory("ethereum", 24);
    expect(out.query).toBe("ethereum");
  });

  it("seller vet", async () => {
    setEdgeSignalsFetch(async () =>
      new Response(JSON.stringify(OPENAPI_EXAMPLES.seller_vet), { status: 200 }),
    );
    const out = await fetchSellerVet("https://signals.edge.report/v1/token-verdict");
    expect(out.vet_verdict).toBe("CAUTION");
    expect(out.verdict).toBe("CAUTION");
  });
});