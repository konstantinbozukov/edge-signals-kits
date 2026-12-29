import { resolveRequestUrl } from "./safe-fetch.js";

export class SellerUrlValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SellerUrlValidationError";
  }
}

function isPrivateIpv4(hostname: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!m) return false;
  const octets = m.slice(1, 5).map((x) => Number(x));
  if (octets.some((o) => o > 255)) return true;
  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "::1" || h === "0:0:0:0:0:0:0:1") return true;
  if (isPrivateIpv4(h)) return true;
  if (h.endsWith(".internal") || h.endsWith(".local")) return true;
  return false;
}

/** Reject SSRF-prone seller URLs before they are sent to Pathmint or probed for 402. */
export function assertSafeSellerUrl(raw: string): string {
  let url: URL;
  try {
    url = resolveRequestUrl(raw);
  } catch {
    throw new SellerUrlValidationError(`Invalid seller URL: ${raw}`);
  }
  if (url.protocol !== "https:") {
    throw new SellerUrlValidationError(
      "Seller URL must use https: (refused cleartext or non-http schemes).",
    );
  }
  if (url.username || url.password) {
    throw new SellerUrlValidationError("Seller URL must not include credentials.");
  }
  if (isBlockedHostname(url.hostname)) {
    throw new SellerUrlValidationError(
      `Seller URL host is not allowed: ${url.hostname}`,
    );
  }
  return url.toString();
}