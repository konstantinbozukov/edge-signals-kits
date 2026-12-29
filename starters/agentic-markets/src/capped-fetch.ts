import { SpendCap, SpendCapRefusalError } from "./spend-cap.js";
import {
  catalogPriceUsdcForUrl,
  parseX402PriceUsdc,
} from "./x402-price.js";
import type { FetchLike } from "./types.js";
import { createSafeFetch, resolveRequestUrl } from "./safe-fetch.js";

export interface CappedFetchResult {
  fetch: FetchLike;
  spendCap: SpendCap;
}

/**
 * Wraps fetch so HTTP 402 quotes are checked against {@link SpendCap} before
 * `@x402/fetch` can sign. Successful paid responses record session spend.
 */
export function createCappedBaseFetch(spendCap: SpendCap): FetchLike {
  let pendingCallUsdc: number | null = null;
  let pendingLabel: string | null = null;

  const transport = createSafeFetch(fetch);

  const baseFetch: FetchLike = async (input, init) => {
    const label = resolveRequestUrl(input).href;
    const res = await transport(input, init);

    if (res.status === 402) {
      let callUsdc: number;
      try {
        callUsdc = await parseX402PriceUsdc(res.clone());
      } catch {
        const fallback = catalogPriceUsdcForUrl(label);
        if (fallback === null) {
          throw new SpendCapRefusalError(
            `Refused x402 payment for ${label}: could not parse 402 price and no catalog fallback.`,
          );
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

  return baseFetch;
}
