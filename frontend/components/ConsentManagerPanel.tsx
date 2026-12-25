"use client";

import { useCallback, useEffect, useState } from "react";
import ConsentCountdown from "./ConsentCountdown";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type GrantItem = {
  patient_id: string;
  doctor_id: string;
  granted_at?: string | null;
  expires_at?: string | null;
  name?: string | null;
  meta_1?: string | number | null;
  meta_2?: string | null;
};

export default function ConsentManagerPanel({
  role,
  activePatientId,
  activeDoctorId,
  onConsentUpdated,
}: {
  role: "patient" | "doctor" | "worker";
  activePatientId?: string | null;
  activeDoctorId?: string | null;
  onConsentUpdated?: () => void;
}) {
  const [grants, setGrants] = useState<GrantItem[]>([]);
  const [targetDoctorId, setTargetDoctorId] = useState(activeDoctorId || "");
  const [customDays, setCustomDays] = useState<number>(7);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (activeDoctorId) setTargetDoctorId(activeDoctorId);
  }, [activeDoctorId]);

  const loadGrants = useCallback(async () => {
    const token = localStorage.getItem("pulsevault_token");
    if (!token) return;
    const params = new URLSearchParams();
    if (activePatientId) params.set("patient_id", activePatientId);
    if (activeDoctorId) params.set("doctor_id", activeDoctorId);
    try {
      const res = await fetch(`${API}/api/consent/status?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setGrants(data.grants ?? []);
      }
    } catch {
      // silent retry on next poll
    }
  }, [activePatientId, activeDoctorId]);

  useEffect(() => {
    loadGrants();
    const t = window.setInterval(loadGrants, 15000);
    return () => window.clearInterval(t);
  }, [loadGrants]);

  const grantForDays = async (doctorId: string, days: number, patientId?: string | null) => {
    const token = localStorage.getItem("pulsevault_token");
    if (!token || !doctorId.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch(`${API}/api/consent/grant-custom`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          doctor_id: doctorId.trim().toUpperCase(),
          patient_id: patientId || activePatientId || undefined,
          days,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.detail || "Could not update consent window.");
      } else {
        setMsg(`Access active for ${data.days} day(s) until ${new Date(data.expires_at).toLocaleString()}.`);
        await loadGrants();
        onConsentUpdated?.();
      }
    } catch {
      setMsg("Network error updating consent window.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="glass-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rule-subtle)] pb-3">
        <div>
          <h3 className="text-base font-bold text-[var(--ink-primary)]">
            {role === "patient" ? "Doctor Access & Custom Duration" : "Patient Consent Countdown"}
          </h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            {role === "patient"
              ? "Choose exact number of days a doctor can view your records and monitor live remaining time."
              : "Live remaining time on patient consent window."}
          </p>
        </div>
      </div>

      {role === "patient" && (
        <div className="flex flex-wrap items-end gap-2.5 rounded-2xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] p-3.5">
          <div className="flex-1 min-w-[160px] space-y-1">
            <label className="text-[11px] font-semibold text-[var(--ink-secondary)] block">
              Doctor ID
            </label>
            <input
              type="text"
              value={targetDoctorId}
              onChange={(e) => setTargetDoctorId(e.target.value)}
              placeholder="e.g., DOC-716B33"
              className="input-glass w-full px-3 py-2 text-xs font-mono uppercase"
            />
          </div>
          <div className="w-28 space-y-1">
            <label className="text-[11px] font-semibold text-[var(--ink-secondary)] block">
              Access Days
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={customDays}
              onChange={(e) => setCustomDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
              className="input-glass w-full px-3 py-2 text-xs font-mono tabular-telemetry"
            />
          </div>
          <button
            type="button"
            disabled={busy || !targetDoctorId.trim()}
            onClick={() => grantForDays(targetDoctorId, customDays)}
            className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
          >
            {busy ? "Granting..." : `Grant ${customDays}d Access`}
          </button>
        </div>
      )}

      {msg && (
        <div className="rounded-xl border border-[var(--rule-strong)] bg-[var(--bg-accent-tint)] px-3 py-2 text-xs text-[var(--accent-primary)] font-medium">
          {msg}
        </div>
      )}

      {grants.length === 0 ? (
        <p className="text-xs text-[var(--ink-secondary)]">
          No active consent timer recorded yet.
        </p>
      ) : (
        <div className="space-y-2.5">
          {grants.map((g, idx) => (
            <div key={`${g.patient_id}-${g.doctor_id}-${idx}`} className="space-y-1">
              <div className="flex flex-wrap justify-between text-[11px] text-[var(--ink-secondary)] px-1">
                <span className="font-semibold text-[var(--ink-primary)]">
                  {role === "patient"
                    ? `${g.name || g.doctor_id} (${g.doctor_id})${g.meta_1 ? ` · ${g.meta_1}` : ""}`
                    : `${g.name || g.patient_id} (${g.patient_id})`}
                </span>
                {g.expires_at && (
                  <span className="font-mono">
                    Ends: {new Date(g.expires_at).toLocaleString()}
                  </span>
                )}
              </div>
              <ConsentCountdown
                doctorId={role === "patient" ? g.doctor_id : g.patient_id}
                expiresAt={g.expires_at}
                onGrantDays={
                  role === "patient"
                    ? (d) => grantForDays(g.doctor_id, d, g.patient_id)
                    : undefined
                }
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}