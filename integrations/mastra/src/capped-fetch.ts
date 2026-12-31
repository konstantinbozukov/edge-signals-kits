import { SpendCap } from "./spend-cap.js";
import {
  catalogPriceUsdcForUrl,
  parseX402PriceUsdc,
} from "./x402-price.js";
import type { FetchLike } from "./safe-fetch.js";
import { createSafeFetch, resolveRequestUrl } from "./safe-fetch.js";

export function createCappedBaseFetch(
  spendCap: SpendCap,
  innerFetch: FetchLike = fetch,
): FetchLike {
  let pendingCallUsdc: number | null = null;
  let pendingLabel: string | null = null;
  const transport = createSafeFetch(innerFetch);

  return async (input, init) => {
    const label = resolveRequestUrl(input).href;
    const res = await transport(input, init);

    if (res.status === 402) {
      let callUsdc: number;
      try {
        callUsdc = await parseX402PriceUsdc(res.clone());
      } catch {
        const fallback = catalogPriceUsdcForUrl(label);
        if (fallback === null) {
          throw new Error(`Could not parse 402 price for ${label}`);
        }
        callUsdc = fallback;
      }
      spendCap.assertBeforeSign(callUsdc, label);
      pendingCallUsdc = callUsdc;
      pendingLabel = label;
    } else if (res.ok && pendingCallUsdc !== null) {
      spendCap.recordSpend(pendingCallUsdc);
      pendingCallUsdc = null;
      pendingLabel = null;
    } else if (!res.ok && pendingLabel === label) {
      pendingCallUsdc = null;
      pendingLabel = null;
    }

    return res;
  };
}