import { resolveRequestUrl } from "./safe-fetch.js";

export class SellerUrlValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SellerUrlValidationError";
  }
}

function normalizeHostname(hostname: string): string {
  let h = hostname.toLowerCase();
  if (h.endsWith(".")) h = h.slice(0, -1);
  return h.replace(/^\[|\]$/g, "");
}

function parseIpv4FromMapped(hostname: string): number[] | null {
  const lower = hostname.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    const tail = lower.slice(7);
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(tail);
    if (m) return m.slice(1, 5).map((x) => Number(x));
  }
  return null;
}

function isPrivateIpv4Octets(octets: number[]): boolean {
  if (octets.some((o) => o > 255)) return true;
  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv4(hostname: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!m) return false;
  return isPrivateIpv4Octets(m.slice(1, 5).map((x) => Number(x)));
}

function expandIpv6Hextets(hostname: string): number[] | null {
  if (!hostname.includes(":")) return null;
  if (hostname.includes(".")) return null;
  const parts = hostname.split("::");
  if (parts.length > 2) return null;
  const parseGroup = (s: string): number[] => {
    if (!s) return [];
    return s.split(":").map((h) => parseInt(h || "0", 16));
  };
  const left = parts[0] ? parseGroup(parts[0]) : [];
  const right = parts[1] ? parseGroup(parts[1]) : [];
  if (left.some((n) => Number.isNaN(n)) || right.some((n) => Number.isNaN(n))) {
    return null;
  }
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  return [...left, ...new Array(missing).fill(0), ...right];
}

function isPrivateIpv6(hostname: string): boolean {
  const hextets = expandIpv6Hextets(hostname);
  if (!hextets || hextets.length !== 8) return false;
  if (hextets[0] === 0 && hextets[1] === 0) return true;
  const fc = hextets[0] & 0xff00;
  if (fc === 0xfc00 || fc === 0xfd00) return true;
  if (hextets[0] === 0xfe80) return true;
  if (
    hextets[0] === 0x2001 &&
    hextets[1] === 0x0db8 &&
    hextets.every((h, i) => (i < 2 ? true : h === 0))
  ) {
    return true;
  }
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const h = normalizeHostname(hostname);
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "::1" || h === "0:0:0:0:0:0:0:1") return true;
  const mapped = parseIpv4FromMapped(h);
  if (mapped && isPrivateIpv4Octets(mapped)) return true;
  if (isPrivateIpv4(h)) return true;
  if (isPrivateIpv6(h)) return true;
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