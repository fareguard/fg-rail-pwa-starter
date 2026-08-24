// lib/cronAuth.ts
// One authorisation rule for every scheduled/admin endpoint.
//
// Two callers, two credentials:
//   - Vercel Cron sends `Authorization: Bearer $CRON_SECRET` and cannot send
//     custom headers, so bearer support is required for scheduled runs.
//   - Manual/ops invocation uses `x-admin-key: $ADMIN_API_KEY`.
//
// Fail-closed in production: if neither secret is configured, nobody gets in.
export function isCronAuthorized(req: Request): boolean {
  if (process.env.NODE_ENV !== "production") return true;

  const cronSecret = process.env.CRON_SECRET || "";
  const adminKey = process.env.ADMIN_API_KEY || "";

  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (cronSecret && bearer === cronSecret) return true;

  const hdr = req.headers.get("x-admin-key") || "";
  if (adminKey && hdr === adminKey) return true;

  return false;
}
