// app/api/cron/ingest/route.ts
// Scheduled ingest: walks every connected Google account and pulls new mail.
// This is what makes the product work without the user opening the site.
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ingestGmailForUser } from "@/lib/ingestGmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Background sweeps look at a narrow window: the deep backfill already ran
// when the user first connected, via the interactive path.
const CRON_SEARCH_QUERY =
  'in:anywhere ("ticket" OR "eticket" OR "e-ticket" OR "booking" OR "journey" OR "rail" OR "train") newer_than:7d';

const ACCOUNT_PAGE_SIZE = 100;
const MAX_ACCOUNTS_PER_RUN = Number(process.env.INGEST_MAX_ACCOUNTS || "50");
const PER_ACCOUNT_MAX_RESULTS = Number(process.env.INGEST_MAX_RESULTS || "25");

const ADMIN_KEY = process.env.ADMIN_API_KEY || "";
const CRON_SECRET = process.env.CRON_SECRET || "";

function isAuthorized(req: Request) {
  if (process.env.NODE_ENV !== "production") return true;

  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (CRON_SECRET && bearer === CRON_SECRET) return true;

  const adminHeader = req.headers.get("x-admin-key") || "";
  if (ADMIN_KEY && adminHeader === ADMIN_KEY) return true;

  return false;
}

/** Tokens that can't be refreshed are dead until the user reconnects. */
function isUnrecoverableTokenError(message: string) {
  const m = message.toLowerCase();
  return (
    m.includes("invalid_grant") ||
    m.includes("missing refresh_token") ||
    m.includes("no google oauth tokens") ||
    m.includes("token has been expired or revoked")
  );
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const db = getSupabaseAdmin();

  const { data: accounts, error } = await db
    .from("oauth_staging")
    .select("user_email")
    .eq("provider", "google")
    .eq("revoked", false)
    .order("updated_at", { ascending: true, nullsFirst: true })
    .limit(Math.min(ACCOUNT_PAGE_SIZE, MAX_ACCOUNTS_PER_RUN));

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const emails = Array.from(
    new Set((accounts || []).map((a: any) => a.user_email).filter(Boolean))
  );

  if (!emails.length) {
    return NextResponse.json({ ok: true, accounts: 0, results: [] });
  }

  const results: any[] = [];
  let savedTrips = 0;
  let revokedCount = 0;

  // Sequential on purpose: keeps us inside Gmail per-project rate limits and
  // stops one heavy mailbox from starving the rest.
  for (const user_email of emails) {
    try {
      const r = await ingestGmailForUser(user_email, {
        searchQuery: CRON_SEARCH_QUERY,
        maxResults: PER_ACCOUNT_MAX_RESULTS,
      });

      savedTrips += r.saved_trips || 0;
      results.push({
        user_email,
        ok: r.ok,
        scanned: r.scanned ?? 0,
        saved_trips: r.saved_trips ?? 0,
        step: r.step,
        error: r.error,
      });
    } catch (e: any) {
      const message = e?.message || String(e);

      // One broken account must never stop the sweep.
      if (isUnrecoverableTokenError(message)) {
        await db
          .from("oauth_staging")
          .update({ revoked: true, updated_at: new Date().toISOString() })
          .eq("provider", "google")
          .eq("user_email", user_email);
        revokedCount++;
      }

      results.push({ user_email, ok: false, error: message });
    } finally {
      await db
        .from("oauth_staging")
        .update({ last_ingest_at: new Date().toISOString() })
        .eq("provider", "google")
        .eq("user_email", user_email);
    }
  }

  return NextResponse.json({
    ok: true,
    accounts: emails.length,
    saved_trips: savedTrips,
    revoked: revokedCount,
    results,
  });
}

export async function POST(req: Request) {
  return GET(req);
}
