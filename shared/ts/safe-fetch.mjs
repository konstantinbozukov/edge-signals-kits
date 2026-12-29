/** ESM copy of shared/ts/safe-fetch.ts for quickstarts (keep in sync). */

export const PAYMENT_HEADER_NAMES = ["payment-signature", "x-payment"];

export class SafeFetchError extends Error {
  constructor(message) {
    super(message);
    this.name = "SafeFetchError";
  }
}

function isLocalhostHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function resolveRequestUrl(input) {
  if (input instanceof URL) return input;
  if (typeof input === "string") return new URL(input);
  return new URL(input.url);
}

export function assertAllowedBaseUrl(url, allowHttpLocalhost = false) {
  if (url.protocol === "https:") return;
  if (allowHttpLocalhost && url.protocol === "http:" && isLocalhostHost(url.hostname)) {
    return;
  }
  throw new SafeFetchError(
    `Refused non-HTTPS URL for paid Edge Signals calls: ${url.href}`,
  );
}

function hasPaymentHeaders(headers) {
  return PAYMENT_HEADER_NAMES.some((name) => headers.has(name));
}

function stripPaymentHeaders(headers) {
  for (const name of PAYMENT_HEADER_NAMES) headers.delete(name);
}

function mergeRequestHeaders(input, init) {
  const headers = new Headers();
  if (input instanceof Request) {
    input.headers.forEach((value, key) => headers.append(key, value));
  }
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  }
  return headers;
}

function buildSafeFetchInit(input, init, headers) {
  const safeInit = {
    ...init,
    redirect: "manual",
    headers,
  };
  if (input instanceof Request) {
    if (safeInit.method === undefined) safeInit.method = input.method;
    if (safeInit.signal === undefined) safeInit.signal = input.signal;
    if (safeInit.credentials === undefined) safeInit.credentials = input.credentials;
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

export function createSafeFetch(fetchFn, options = {}) {
  let paymentAllowedHost = null;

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