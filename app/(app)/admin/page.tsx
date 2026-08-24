// app/(app)/admin/page.tsx
// Ops queue for concierge filing: every claim across every user that a human
// still needs to file, with the details needed to fill the operator's form.
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { requireAdminEmail } from "@/lib/admin";
import { providerForOperator } from "@/lib/operatorProvider";
import MarkFiledForm from "./MarkFiledForm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

type ClaimRow = {
  id: string;
  trip_id: string | null;
  user_email: string | null;
  status: string | null;
  operator: string | null;
  booking_ref: string | null;
  provider_ref: string | null;
  submitted_at: string | null;
  error: string | null;
  fee_pct: number | null;
  meta: Record<string, any> | null;
};

// Claims a human still has to act on.
const OPEN_STATUSES = ["pending", "ready", "failed"];

function fmt(ts: string | null | undefined) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    timeZone: "Europe/London",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function delayMinutes(c: ClaimRow): number | null {
  const m = c.meta || {};
  const v = m.delay_minutes ?? m.delay ?? null;
  return typeof v === "number" ? v : null;
}

export default async function AdminPage() {
  const admin = await requireAdminEmail();

  if (!admin) {
    return (
      <main style={{ padding: "48px 24px", maxWidth: 720, margin: "0 auto" }}>
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>Not authorised</h1>
        <p style={{ color: "#555" }}>
          This page is restricted. Sign in with an account listed in{" "}
          <code>ADMIN_EMAILS</code>.
        </p>
      </main>
    );
  }

  const db = getSupabaseAdmin();

  const { data, error } = await db
    .from("claims")
    .select(
      "id, trip_id, user_email, status, operator, booking_ref, provider_ref, submitted_at, error, fee_pct, meta"
    )
    .in("status", OPEN_STATUSES)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) {
    return (
      <main style={{ padding: "48px 24px" }}>
        <h1 style={{ fontSize: 22 }}>Ops queue</h1>
        <p style={{ color: "#b3261e" }}>Could not load claims: {error.message}</p>
      </main>
    );
  }

  const claims = (data || []) as ClaimRow[];

  return (
    <main style={{ padding: "32px 24px 80px", maxWidth: 1180, margin: "0 auto" }}>
      <header style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 26, margin: 0 }}>Ops queue</h1>
        <p style={{ color: "#555", margin: "6px 0 0" }}>
          {claims.length} claim{claims.length === 1 ? "" : "s"} awaiting filing ·
          signed in as {admin}
        </p>
      </header>

      {!claims.length ? (
        <p style={{ color: "#555" }}>Nothing to file. Queue is clear.</p>
      ) : (
        <div style={{ overflowX: "auto", border: "1px solid #ddd", borderRadius: 6 }}>
          <table
            style={{
              borderCollapse: "collapse",
              width: "100%",
              minWidth: 1040,
              fontSize: 14,
              background: "#fff",
            }}
          >
            <thead>
              <tr style={{ background: "#f5f6f7", textAlign: "left" }}>
                <th style={th}>User</th>
                <th style={th}>Journey</th>
                <th style={th}>Departs</th>
                <th style={th}>Operator</th>
                <th style={th}>Portal</th>
                <th style={th}>Booking ref</th>
                <th style={th}>Delay</th>
                <th style={th}>State</th>
                <th style={th}>Record filing</th>
              </tr>
            </thead>
            <tbody>
              {claims.map((c) => {
                const m = c.meta || {};
                const provider = providerForOperator(c.operator || m.operator);
                const mins = delayMinutes(c);
                return (
                  <tr key={c.id} style={{ borderTop: "1px solid #eee" }}>
                    <td style={td}>{c.user_email || "—"}</td>
                    <td style={td}>
                      {m.origin || "—"} → {m.destination || "—"}
                    </td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>
                      {fmt(m.depart_planned)}
                    </td>
                    <td style={td}>{c.operator || m.operator || "—"}</td>
                    <td style={td}>
                      {provider ? (
                        <code>{provider}</code>
                      ) : (
                        <span style={{ color: "#b3261e" }}>unmapped</span>
                      )}
                    </td>
                    <td style={td}>
                      <code>{c.booking_ref || m.booking_ref || "—"}</code>
                    </td>
                    <td style={td}>{mins == null ? "—" : `${mins} min`}</td>
                    <td style={td}>
                      <span
                        style={{
                          fontSize: 12,
                          padding: "2px 7px",
                          borderRadius: 3,
                          background:
                            c.status === "failed" ? "#fce8e6" : "#eef1f4",
                          color: c.status === "failed" ? "#b3261e" : "#3d4854",
                        }}
                      >
                        {c.status || "—"}
                      </span>
                      {c.error ? (
                        <div style={{ fontSize: 11, color: "#888", marginTop: 3 }}>
                          {c.error}
                        </div>
                      ) : null}
                    </td>
                    <td style={td}>
                      <MarkFiledForm claimId={c.id} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

const th: React.CSSProperties = {
  padding: "9px 11px",
  fontSize: 11,
  letterSpacing: ".06em",
  textTransform: "uppercase",
  color: "#68737f",
  fontWeight: 600,
  whiteSpace: "nowrap",
};

const td: React.CSSProperties = {
  padding: "10px 11px",
  verticalAlign: "top",
};
