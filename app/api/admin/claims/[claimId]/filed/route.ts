// app/api/admin/claims/[claimId]/filed/route.ts
// Records a hand-filed claim. Requires the operator's real reference, so a
// claim can never be marked submitted without evidence it was actually filed.
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminEmail } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: { claimId: string } }
) {
  const admin = await requireAdminEmail();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: any = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const providerRef = String(body?.provider_ref || "").trim();
  if (!providerRef) {
    return NextResponse.json(
      { ok: false, error: "provider_ref is required" },
      { status: 400 }
    );
  }

  const db = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  const { error } = await db
    .from("claims")
    .update({
      status: "submitted",
      provider_ref: providerRef,
      submitted_at: nowIso,
      error: null,
    })
    .eq("id", params.claimId);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  // Move the queue row on to outcome-checking. Non-fatal: the claim record is
  // the source of truth, and the queue row may not exist for manual claims.
  await db
    .from("claim_queue")
    .update({
      stage: "check",
      last_error: null,
      next_attempt_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      updated_at: nowIso,
    })
    .eq("claim_id", params.claimId);

  return NextResponse.json({ ok: true, claim_id: params.claimId, provider_ref: providerRef });
}
