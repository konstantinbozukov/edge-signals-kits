import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { SessionBudget } from "../src/session-budget.js";
import { validateOutgoingSignedPayment } from "../src/x402-payment-required.js";
import { buildPaymentRequiredV2 } from "./x402-helpers.js";
import { X402PaymentRejectedError } from "../src/x402-price.js";

const SHOP = "http://127.0.0.1/pay";

describe("validateOutgoingSignedPayment EVM authorization", () => {
  it("refuses when authorization.value does not match accepted amount", async () => {
    const account = privateKeyToAccount(generatePrivateKey());
    const client = registerExactEvmScheme(new x402Client(), { signer: account });
    const http = new x402HTTPClient(client);
    const pr = buildPaymentRequiredV2(0.08, SHOP);
    const payload = await client.createPaymentPayload(pr);
  if (payload.payload && typeof payload.payload === "object") {
      const auth = (payload.payload as { authorization: { value: string } })
        .authorization;
      auth.value = "99999999";
    }
    const headers = new Headers(
      http.encodePaymentSignatureHeader(payload) as Record<string, string>,
    );
    const budget = new SessionBudget(1);
    expect(() =>
      validateOutgoingSignedPayment(headers, pr, budget, SHOP),
    ).toThrow(X402PaymentRejectedError);
    expect(budget.actualSpendUsd).toBe(0);
  });
});