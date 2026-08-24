// lib/admin.ts
// Admin access is an explicit email allowlist checked against the normal
// app session. No shared secret in a URL, no separate login to maintain.
//
// Set ADMIN_EMAILS to a comma-separated list, e.g.
//   ADMIN_EMAILS="hello@fareguard.co.uk,ops@fareguard.co.uk"
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { requireSessionEmailFromCookies } from "@/lib/session";

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const allow = adminEmails();
  // Fail closed: an unset allowlist grants nobody access.
  if (!allow.length) return false;
  return allow.includes(email.trim().toLowerCase());
}

/** Returns the admin's email, or null if the caller isn't one. */
export async function requireAdminEmail(): Promise<string | null> {
  const db = getSupabaseAdmin();
  const email = await requireSessionEmailFromCookies(db);
  return isAdminEmail(email) ? email : null;
}
