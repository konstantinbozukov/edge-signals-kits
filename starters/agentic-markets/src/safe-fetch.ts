/** Shared x402-safe HTTP fetch wrapper (canonical copy for buyer clients). */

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

function mergeRequestHeaders(
  input: RequestInfo | URL,
  init?: RequestInit,
): Headers {
  const headers = new Headers();
  if (input instanceof Request) {
    input.headers.forEach((value, key) => headers.append(key, value));
  }
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  }
  return headers;
}

function buildSafeFetchInit(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  headers: Headers,
): RequestInit {
  const safeInit: RequestInit = {
    ...init,
    redirect: "manual",
    headers,
  };
  if (input instanceof Request) {
    if (safeInit.method === undefined) safeInit.method = input.method;
    if (safeInit.signal === undefined) safeInit.signal = input.signal;
    if (safeInit.credentials === undefined) {
      safeInit.credentials = input.credentials;
    }
    if (safeInit.cache === undefined) safeInit.cache = input.cache;
    if (safeInit.mode === undefined) safeInit.mode = input.mode;
    if (safeInit.integrity === undefined) safeInit.integrity = input.integrity;
    if (safeInit.keepalive === undefined) safeInit.keepalive = input.keepalive;
    if (safeInit.referrer === undefined) safeInit.referrer = input.referrer;
    if (safeInit.referrerPolicy === undefined) {
      safeInit.referrerPolicy = input.referrerPolicy;
    }
    if (init?.body !== undefined) {
      safeInit.body = init.body;
    } else {
      delete safeInit.body;
    }
  }
  return safeInit;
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