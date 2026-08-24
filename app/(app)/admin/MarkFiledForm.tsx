"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Records a claim that was filed by hand. The operator's real reference is
 * required — a claim is only "submitted" once we can prove it exists.
 */
export default function MarkFiledForm({ claimId }: { claimId: string }) {
  const router = useRouter();
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = ref.trim();
    if (!trimmed) {
      setErr("Enter the operator's reference");
      return;
    }

    setBusy(true);
    setErr(null);

    try {
      const res = await fetch(`/api/admin/claims/${claimId}/filed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider_ref: trimmed }),
      });
      const json = await res.json();

      if (!res.ok || !json.ok) {
        setErr(json.error || `Failed (${res.status})`);
        return;
      }

      setRef("");
      router.refresh();
    } catch (e: any) {
      setErr(e?.message || "Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", gap: 6, alignItems: "start" }}>
      <div>
        <input
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          placeholder="Operator ref"
          aria-label="Operator reference"
          disabled={busy}
          style={{
            width: 116,
            padding: "5px 7px",
            border: "1px solid #ccc",
            borderRadius: 3,
            fontSize: 13,
          }}
        />
        {err ? (
          <div style={{ fontSize: 11, color: "#b3261e", marginTop: 3, maxWidth: 150 }}>
            {err}
          </div>
        ) : null}
      </div>
      <button
        type="submit"
        disabled={busy}
        style={{
          padding: "5px 10px",
          borderRadius: 3,
          border: "1px solid #15467e",
          background: busy ? "#8ea9c9" : "#15467e",
          color: "#fff",
          fontSize: 13,
          cursor: busy ? "default" : "pointer",
          whiteSpace: "nowrap",
        }}
      >
        {busy ? "Saving…" : "Filed"}
      </button>
    </form>
  );
}
