import type { ChecksEngine } from "../contracts";

// Placeholder until Shourya's engine lands. Replace `checks` with the real checkFile and reconcile.
// It refuses to run unless fakes are switched on, so an unchecked file can never show as ready.
function assertFakesAllowed() {
  if (process.env.TRUEUP_FAKE_CHECKS !== "1" || process.env.NODE_ENV === "production") {
    throw new Error("The checks engine is not connected. Set TRUEUP_FAKE_CHECKS=1 for local development.");
  }
}

export const checks: ChecksEngine = {
  checkFile() {
    assertFakesAllowed();
    return [{ check: "fake", status: "pass", message: "Looks good." }];
  },
  reconcile() {
    assertFakesAllowed();
    return [
      { source: "gstr2b", severity: "high", amount: 18000, status: "open", note: "Invoice INV-104 is not in GSTR-2B (sample)" },
    ];
  },
};
