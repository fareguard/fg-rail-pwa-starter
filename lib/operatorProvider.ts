// lib/operatorProvider.ts
// Maps a TOC name to the submitter that handles its Delay Repay portal.
//
// A provider appearing here does NOT mean submission is automated. Automation
// is gated separately by VERIFIED_PROVIDERS in scripts/process-queue.mjs, which
// is empty until a portal has been validated against real, hand-filed claims.
export function providerForOperator(operator?: string | null): string | null {
  const p = String(operator || "").trim().toLowerCase();
  if (!p) return null;

  if (p.includes("west midlands") || p.includes("london northwestern")) return "wmt";
  if (p.includes("avanti")) return "avanti";
  if (p.includes("gwr") || p.includes("great western")) return "gwr";
  if (p.includes("lner")) return "lner";

  // c2c claims are handled through the GTR portal.
  if (p.includes("c2c")) return "gtr";
  if (
    p.includes("gtr") ||
    p.includes("thameslink") ||
    p.includes("southern") ||
    p.includes("great northern")
  ) return "gtr";

  return null;
}
