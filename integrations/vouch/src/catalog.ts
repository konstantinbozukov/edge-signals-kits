/** Live Vouch OpenAPI (https://vouch.edge.report/openapi.json). */
export const VOUCH_BASE = "https://vouch.edge.report";
export const REF_QUERY = "vouch-ci";
export const PACKAGE_CHECK_PRICE_USD = 0.005;
export const ENV_PAYER_KEY = "X402_PAYER_PRIVATE_KEY";

export const BASE_CHAIN_EIP155 = "eip155:8453";
export const BASE_USDC_ASSET =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export type Ecosystem = "npm" | "pypi";

export function vouchShopUrl(path = ""): string {
  const url = new URL(path, VOUCH_BASE);
  url.searchParams.set("ref", REF_QUERY);
  return url.toString();
}

export function buildPackageCheckUrl(
  ecosystem: Ecosystem,
  name: string,
  opts?: { version?: string; freshDays?: number },
): string {
  const url = new URL("/v1/package-check", VOUCH_BASE);
  url.searchParams.set("ref", REF_QUERY);
  url.searchParams.set("ecosystem", ecosystem);
  url.searchParams.set("name", name);
  if (opts?.version) url.searchParams.set("version", opts.version);
  if (opts?.freshDays != null) {
    url.searchParams.set("fresh_days", String(opts.freshDays));
  }
  return url.toString();
}