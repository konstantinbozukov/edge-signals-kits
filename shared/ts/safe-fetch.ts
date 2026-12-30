/** Shared x402-safe HTTP fetch wrapper (canonical copy for buyer clients). */

import {
  buildSafeFetchInit,
  mergeRequestHeaders,
} from "./merge-fetch-init.js";

export const PAYMENT_HEADER_NAMES = ["payment-signature", "x-payment"] as const;

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export class SafeFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeFetchError";
  }
}

function isLocalhostHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]"
  );
}

export function resolveRequestUrl(input: RequestInfo | URL): URL {
  if (input instanceof URL) return input;
  if (typeof input === "string") return new URL(input);
  return new URL(input.url);
}

export function assertAllowedBaseUrl(
  url: URL,
  allowHttpLocalhost = false,
): void {
  if (url.protocol === "https:") return;
  if (allowHttpLocalhost && url.protocol === "http:" && isLocalhostHost(url.hostname)) {
    return;
  }
  throw new SafeFetchError(
    `Refused non-HTTPS URL for paid Edge Signals calls: ${url.href}`,
  );
}

function hasPaymentHeaders(headers: Headers): boolean {
  return PAYMENT_HEADER_NAMES.some((name) => headers.has(name));
}

function stripPaymentHeaders(headers: Headers): void {
  for (const name of PAYMENT_HEADER_NAMES) headers.delete(name);
}

export interface SafeFetchOptions {
  /** Allow http://127.0.0.1 and localhost only (tests). */
  allowHttpLocalhost?: boolean;
}

/**
 * Wraps fetch with redirect: manual, HTTPS enforcement, 3xx as errors, and
 * never sends PAYMENT-SIGNATURE / X-PAYMENT to a host other than the one
 * that returned HTTP 402 for this payment flow.
 */
export function createSafeFetch(
  fetchFn: FetchLike,
  options: SafeFetchOptions = {},
): FetchLike {
  let paymentAllowedHost: string | null = null;

  return async (input, init) => {
    const url = resolveRequestUrl(input);
    assertAllowedBaseUrl(url, options.allowHttpLocalhost);

    const headers = mergeRequestHeaders(input, init);
    const host = url.hostname;

    if (hasPaymentHeaders(headers)) {
      if (paymentAllowedHost === null) {
        paymentAllowedHost = host;
      } else if (host !== paymentAllowedHost) {
        stripPaymentHeaders(headers);
      }
    }

    const res = await fetchFn(input, buildSafeFetchInit(input, init, headers));

    if (res.status >= 300 && res.status < 400) {
      throw new SafeFetchError(
        `HTTP ${res.status} redirect refused (x402 paid calls must not follow redirects)`,
      );
    }

    if (res.status === 402) {
      paymentAllowedHost = host;
    }

    return res;
  };
}