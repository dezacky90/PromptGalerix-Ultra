/* RM29, RM14.90 — whole ringgit without decimals, otherwise two decimals. */
export function formatRM(value: number | string | null | undefined): string {
  const n = Number(value) || 0;
  return `RM${Number.isInteger(n) ? n.toFixed(0) : n.toFixed(2)}`;
}
