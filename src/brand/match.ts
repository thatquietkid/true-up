/**
 * A true-up is the accountant's word for making two sets of records agree. This is that, as motion:
 * the client's books on one side, the GST portal on the other, and each bill finding its other half.
 */
export type Kind = "match" | "missing";
export type LedgerRow = { ref: string; name: string; amount: string; kind: Kind };

const row = (ref: string, name: string, amount: string, kind: Kind = "match"): LedgerRow => ({ ref, name, amount, kind });

/** Made-up bills. */
export const LEDGER: LedgerRow[] = [
  row("INV-2041", "Kaveri Paper", "48,200"),
  row("INV-2042", "Om Packaging", "12,650"),
  row("INV-2043", "Bharat Tools", "7,980"),
  row("INV-2044", "Sai Transport", "18,000", "missing"),
  row("INV-2045", "Meera Textiles", "64,300"),
  row("INV-2046", "Delta Cables", "22,140"),
  row("INV-2047", "Anand Steel", "1,06,500"),
  row("INV-2048", "Nilgiri Foods", "9,420"),
  row("INV-2049", "Royal Print", "15,775"),
  row("INV-2050", "Asha Chemicals", "31,200", "missing"),
  row("INV-2051", "Trident Motors", "83,900"),
  row("INV-2052", "Lotus Glass", "27,350"),
  row("INV-2053", "Surya Electric", "41,060"),
  row("INV-2054", "Ganga Cement", "58,700"),
  row("INV-2055", "Pearl Plastics", "6,890", "missing"),
  row("INV-2056", "Vijay Hardware", "19,540"),
  row("INV-2057", "Coastal Freight", "35,400"),
  row("INV-2058", "Heritage Wood", "72,250"),
];

const STARTS = 0.38;
const MEETS = 0.68;

/** Where a record's two halves are as it travels up the screen, from 0 at the bottom to 1 at the top. `apart` runs from 1 to 0. */
export function place(progress: number, kind: Kind): { apart: number; joined: boolean } {
  if (kind === "missing") return { apart: 1, joined: false };
  const t = Math.min(1, Math.max(0, (progress - STARTS) / (MEETS - STARTS)));
  return { apart: 1 - t * t * (3 - 2 * t), joined: t === 1 };
}
