export function formatUsdc(amount: number): string {
  return amount.toFixed(4).replace(/\.?0+$/, "") || "0";
}