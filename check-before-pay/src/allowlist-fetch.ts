import { resolveRequestUrl, type FetchLike } from "./safe-fetch.js";

export class ShopAllowlistError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopAllowlistError";
  }
}

/** Only allows HTTPS requests to known shop hostnames (Pathmint / Edge Signals). */
export function createShopAllowlistFetch(
  inner: FetchLike,
  allowedHostnames: ReadonlySet<string>,
): FetchLike {
  return async (input, init) => {
    const url = resolveRequestUrl(input);
    const host = url.hostname.toLowerCase();
    if (!allowedHostnames.has(host)) {
      throw new ShopAllowlistError(
        `Payment-capable fetch refused non-shop host: ${host}`,
      );
    }
    return inner(input, init);
  };
}

export function hostnamesForBases(signalsBase: string, pathmintBase: string): Set<string> {
  return new Set([
    new URL(signalsBase).hostname.toLowerCase(),
    new URL(pathmintBase).hostname.toLowerCase(),
  ]);
}