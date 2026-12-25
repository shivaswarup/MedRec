"use client";

interface PatientOption {
  patient_id?: string;
  id?: string;
  name?: string;
}


import React, { useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function AddVitalsForm({
  token,
  pid,
  onSaved,
}: {
  token: string;
  pid: string;
  onSaved: () => void;
}) {
  const __props = arguments[0] as {
    token?: string | null;
    api?: string;
    apiBase?: string;
    patientId?: string;
    activePid?: string;
    patients?: PatientOption[];
    onSelectPatient?: (pid: string) => void;
    onAdded?: () => void;
  } | undefined;
  const __apiBase: string =
    __props?.apiBase || __props?.api || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000" || "http://127.0.0.1:8000";
  const __token: string | null = __props?.token ?? token;
  const __incomingPid: string = String(
    __props?.patientId || __props?.activePid || "" || ""
  ).toUpperCase();
  const [__fetchedPatients, setFetchedPatients] = React.useState<PatientOption[]>([]);
  const [selectedPatientId, setSelectedPatientId] = React.useState<string>(__incomingPid);

  React.useEffect(() => {
    if (__incomingPid) {
      setSelectedPatientId((prev) => prev || __incomingPid);
    }
  }, [__incomingPid]);

  React.useEffect(() => {
    const fallbackTok =
      typeof window !== "undefined"
        ? localStorage.getItem("token") ||
          localStorage.getItem("pulsevault_token") ||
          localStorage.getItem("maitri_token")
        : null;
    const tok = __token || fallbackTok;
    if (!tok) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${__apiBase}/api/doctor/treated-patients`, {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const activeList: PatientOption[] = Array.isArray(data.active_patients)
          ? data.active_patients
          : Array.isArray(data.patients)
          ? data.patients.filter((p: any) => p?.is_active)
          : [];
        if (!cancelled) setFetchedPatients(activeList);
      } catch {
        // Ignore transient fetch failures
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [__apiBase, __token]);

  const patientOptions: PatientOption[] = React.useMemo(() => {
    const seen = new Map<string, PatientOption>();
    const addItems = (list: unknown) => {
      if (!Array.isArray(list)) return;
      for (const item of list as PatientOption[]) {
        const pid = String(item?.patient_id || item?.id || "").trim().toUpperCase();
        if (!pid) continue;
        const existing = seen.get(pid);
        const name = item?.name && item.name !== pid ? item.name : existing?.name;
        seen.set(pid, { ...existing, ...item, patient_id: pid, name });
      }
    };
    addItems(__fetchedPatients);
    addItems(__props?.patients);
    if (__incomingPid && !seen.has(__incomingPid)) {
      seen.set(__incomingPid, { patient_id: __incomingPid });
    }
    return Array.from(seen.values());
  }, [__props?.patients, __fetchedPatients, __incomingPid]);

  const [bp, setBp] = useState("");
  const [pulseRate, setPulseRate] = useState("");
  const [spo2, setSpo2] = useState("");
  const [otherVitals, setOtherVitals] = useState("");
  const [msg, setMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMsg("");
    try {
      const res = await fetch(`${API}/api/vitals`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ patient_id: (selectedPatientId || __incomingPid || "").trim().toUpperCase() || undefined, 
          pid,
          bp: bp.trim(),
          pulse_rate: Number(pulseRate),
          spo2: Number(spo2),
          other_vitals: otherVitals.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.detail || "Failed to record vitals.");
      } else {
        setBp("");
        setPulseRate("");
        setSpo2("");
        setOtherVitals("");
        setMsg("Vitals logged successfully.");
        onSaved();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="glass-panel rounded-3xl p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h3 className="text-base font-bold text-[#3A6870]">Checkup Vitals (BP, Pulse, Oxygen)</h3>
          <p className="text-xs text-slate-400">For Doctor & Clinic Helper</p>
        </div>
        {msg && (
          <span className="px-3 py-1 rounded-full bg-[#EAF3F4] border border-[#C7DCE0] text-xs text-[#3A6870] font-semibold">
            ✓ {msg}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
        <input
          type="text"
          required
          value={bp}
          pattern="[0-9]{2,3}/[0-9]{2,3}" title="Format: 120/80" maxLength={7} onChange={(e) => setBp(e.target.value.replace(/[^0-9/]/g, ""))}
          placeholder="Blood Pressure (e.g. 120/80)"
          className="input-glass px-4 py-2.5 rounded-xl text-sm font-mono"
        />
        <input
          type="number"
          required
          value={pulseRate}
          min={30} max={220} onChange={(e) => setPulseRate(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
          placeholder="Heart Rate / Pulse (BPM)"
          className="input-glass px-4 py-2.5 rounded-xl text-sm font-mono"
        />
        <input
          type="number"
          required
          value={spo2}
          min={50} max={100} onChange={(e) => setSpo2(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
          placeholder="Oxygen Level SpO2 (%)"
          className="input-glass px-4 py-2.5 rounded-xl text-sm font-mono"
        />
        <input
          type="text"
          value={otherVitals}
          onChange={(e) => setOtherVitals(e.target.value)}
          placeholder="Fever / Weight / Notes"
          className="input-glass px-4 py-2.5 rounded-xl text-sm"
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          Patient ID
        </label>
        <select
          aria-label="Select Patient ID for vitals"
          value={selectedPatientId || __incomingPid || ""}
          onChange={(e) => {
            const next = e.target.value.trim().toUpperCase();
            setSelectedPatientId(next);
            if (next && typeof __props?.onSelectPatient === "function") {
              __props.onSelectPatient(next);
            }
          }}
          className="min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="">Choose patient ID...</option>
          {patientOptions.map((pt: PatientOption) => {
            const pid = String(pt.patient_id || pt.id || "").toUpperCase();
            return (
              <option key={pid} value={pid}>
                {pt.name && pt.name !== pid ? `${pt.name} (${pid})` : pid}
              </option>
            );
          })}
        </select>
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="btn-primary px-5 py-2.5 rounded-xl text-xs disabled:opacity-50"
      >
        {submitting ? "Recording..." : "Save Checkup Vitals"}
      </button>
    </form>
  );
}
