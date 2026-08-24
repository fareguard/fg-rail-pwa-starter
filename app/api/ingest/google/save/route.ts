// app/api/ingest/google/save/route.ts
// Interactive refresh: ingests the signed-in user's mailbox on demand.
// The actual work lives in lib/ingestGmail.ts so the scheduled worker
// (app/api/cron/ingest) can run the same path with no session.
import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/session";
import { ingestGmailForUser } from "@/lib/ingestGmail";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function noStoreJson(body: any, status = 200) {
  const res = NextResponse.json(body, { status });
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  return res;
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const user_email = session?.email;

  if (!user_email) {
    return noStoreJson({ ok: false, error: "Not authenticated" }, 401);
  }

  const result = await ingestGmailForUser(user_email);
  return noStoreJson(result, result.ok ? 200 : 500);
}

export async function POST(req: NextRequest) {
  return GET(req);
}
