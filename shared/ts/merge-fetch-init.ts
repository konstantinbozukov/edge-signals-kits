/** Merge Request + RequestInit the way fetch does (init overrides Request fields). */

export function mergeRequestHeaders(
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

export function buildSafeFetchInit(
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