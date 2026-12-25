"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";

export interface TreatedPatientRecord {
  patient_id: string;
  name?: string;
  age?: number | string | null;
  gender?: string | null;
  blood_group?: string | null;
  phone?: string | null;
  status: "active" | "treated";
  is_active: boolean;
  granted_at?: string | null;
  expires_at?: string | null;
  remaining_seconds?: number;
  history_period?: string | null;
  records_count: number;
  last_diagnosis?: string | null;
  last_treated_at?: string | null;
}

export interface TreatedPatientsDirectoryProps {
  token: string | null;
  apiBase?: string;
  api?: string;
  apiUrl?: string;
  doctorId?: string;
  activePid?: string;
  selectedPatientId?: string;
  onSelectPatient?: (patientId: string) => void;
  onOpenPatient?: (patientId: string) => void;
  onOpenDossier?: (patientId: string) => void;
  onSelect?: (patientId: string) => void;
  refreshKey?: number | string;
  refreshTrigger?: number | string;
}

function formatCountdown(expiresAt?: string | null, nowMs?: number): string {
  if (!expiresAt) return "Expired";
  const target = Date.parse(expiresAt);
  if (Number.isNaN(target)) return "Active";
  const diffSec = Math.floor((target - (nowMs ?? Date.now())) / 1000);
  if (diffSec <= 0) return "Expired";
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (d > 0) return `${d}d ${h}h ${m}m left`;
  return `${h}h ${m}m ${s}s left`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "-";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso).slice(0, 16);
  return dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function buildVisitSummary(p: TreatedPatientRecord & { liveActive: boolean }): string {
  const displayName = p.name && p.name !== p.patient_id ? p.name : p.patient_id;
  const diag = (p.last_diagnosis || "").trim();
  const countText = `${p.records_count} saved ${p.records_count === 1 ? "record" : "records"}`;
  const lastDate = formatShortDate(p.last_treated_at || p.granted_at);

  if (diag) {
    return `${displayName} has ${countText} (last activity: ${lastDate}). Latest clinical note: ${diag}.`;
  }
  return `${displayName} has ${countText} (last activity: ${lastDate}). Select to open full medical history and add a visit note.`;
}

export default function TreatedPatientsDirectory(props: TreatedPatientsDirectoryProps) {
  const {
    token,
    apiBase,
    api,
    apiUrl,
    activePid,
    selectedPatientId,
    onSelectPatient,
    onOpenPatient,
    onOpenDossier,
    onSelect,
    refreshKey,
    refreshTrigger,
  } = props;

  const base =
    apiBase ||
    api ||
    apiUrl ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000";

  const [patients, setPatients] = useState<TreatedPatientRecord[]>([]);
  const [doctorLabel, setDoctorLabel] = useState<string>(props.doctorId || "");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [filter, setFilter] = useState<"all" | "active" | "treated">("all");
  const [search, setSearch] = useState<string>("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Hover punch-card state
  const [hoveredPid, setHoveredPid] = useState<string | null>(null);
  const [popupPos, setPopupPos] = useState<{
    top: number;
    left: number;
    width: number;
    placeAbove: boolean;
  } | null>(null);

  const handleOpen = onSelectPatient || onOpenPatient || onOpenDossier || onSelect;
  const currentPid = (activePid || selectedPatientId || "").toUpperCase();

  const fetchDirectory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${base}/api/doctor/treated-patients`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Failed to load patient directory.");
        return;
      }
      const list: TreatedPatientRecord[] = Array.isArray(data.patients)
        ? data.patients
        : Array.isArray(data)
        ? data
        : [];
      setPatients(list);
      if (data.doctor_id) setDoctorLabel(String(data.doctor_id));
    } catch {
      setError(`Could not reach backend (${base}).`);
    } finally {
      setLoading(false);
    }
  }, [base, token]);

  useEffect(() => {
    fetchDirectory();
  }, [fetchDirectory, refreshKey, refreshTrigger]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const enriched = useMemo(() => {
    return patients.map((p) => {
      const expMs = p.expires_at ? Date.parse(p.expires_at) : NaN;
      const liveActive = !Number.isNaN(expMs) ? expMs > nowMs : Boolean(p.is_active);
      return {
        ...p,
        liveActive,
        liveStatus: liveActive ? ("active" as const) : ("treated" as const),
      };
    });
  }, [patients, nowMs]);

  const counts = useMemo(() => {
    const active = enriched.filter((p) => p.liveActive).length;
    return {
      total: enriched.length,
      active,
      treated: enriched.length - active,
    };
  }, [enriched]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((p) => {
      if (filter === "active" && !p.liveActive) return false;
      if (filter === "treated" && p.liveActive) return false;
      if (!q) return true;
      return (
        p.patient_id.toLowerCase().includes(q) ||
        (p.name || "").toLowerCase().includes(q) ||
        (p.last_diagnosis || "").toLowerCase().includes(q)
      );
    });
  }, [enriched, filter, search]);

  const hoveredPatient = useMemo(() => {
    if (!hoveredPid) return null;
    return visible.find((p) => p.patient_id === hoveredPid) ?? null;
  }, [visible, hoveredPid]);

  const handleEnter = (pid: string, el: HTMLElement) => {
    setHoveredPid(pid);
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 240 && rect.top > 240;
    const width = Math.min(rect.width, 640);
    const left = Math.max(
      16,
      Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - 16)
    );
    const top = placeAbove ? rect.top - 10 : rect.bottom + 10;
    setPopupPos({ top, left, width, placeAbove });
  };

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-white">
            Doctor Patient Directory
          </h3>
          <p className="text-xs text-zinc-400">
            Hover any patient for a quick visit summary card
            {doctorLabel ? ` | ${doctorLabel}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={fetchDirectory}
          disabled={loading}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Summary Stats */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Total</div>
          <div className="mt-0.5 text-lg font-bold text-white">{counts.total}</div>
        </div>
        <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-emerald-400">Active</div>
          <div className="mt-0.5 text-lg font-bold text-emerald-300">{counts.active}</div>
        </div>
        <div className="rounded-lg border border-amber-900/60 bg-amber-950/30 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-amber-400">Already Treated</div>
          <div className="mt-0.5 text-lg font-bold text-amber-300">{counts.treated}</div>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(
            [
              ["all", `All (${counts.total})`],
              ["active", `Active (${counts.active})`],
              ["treated", `Already Treated (${counts.treated})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                filter === key
                  ? "border-white bg-white text-black"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ID, name, diagnosis..."
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-zinc-500 focus:outline-none sm:w-56"
        />
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Patient Rows */}
      <div className="mt-3 space-y-2">
        {!loading && visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
            No patients match this view yet. Scan a patient QR code to start an active consultation.
          </div>
        ) : (
          visible.map((p) => {
            const isSelected = currentPid && currentPid === p.patient_id.toUpperCase();
            const isHovered = hoveredPid === p.patient_id;
            return (
              <div
                key={p.patient_id}
                tabIndex={0}
                onMouseEnter={(e) => handleEnter(p.patient_id, e.currentTarget)}
                onMouseLeave={() => setHoveredPid((prev) => (prev === p.patient_id ? null : prev))}
                onFocus={(e) => handleEnter(p.patient_id, e.currentTarget)}
                onBlur={() => setHoveredPid((prev) => (prev === p.patient_id ? null : prev))}
                className={`rounded-lg border p-3 transition outline-none ${
                  isSelected || isHovered
                    ? "border-emerald-500/70 bg-zinc-900 shadow-md"
                    : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {p.name && p.name !== p.patient_id ? p.name : p.patient_id}
                      </span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                        {p.patient_id}
                      </span>
                      {p.liveActive ? (
                        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          Active | {formatCountdown(p.expires_at, nowMs)}
                        </span>
                      ) : (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                          Already Treated
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-zinc-400">
                      {p.age ? <span>Age: {p.age}</span> : null}
                      {p.gender ? <span>Sex: {p.gender}</span> : null}
                      {p.blood_group ? <span>Blood: {p.blood_group}</span> : null}
                      <span>Records: {p.records_count}</span>
                      <span>Last visit: {formatShortDate(p.last_treated_at || p.granted_at)}</span>
                    </div>

                    {p.last_diagnosis && (
                      <p className="truncate text-xs text-zinc-300">
                        Last note: {p.last_diagnosis}
                      </p>
                    )}
                  </div>

                  {handleOpen && (
                    <button
                      type="button"
                      onClick={() => handleOpen(p.patient_id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        p.liveActive
                          ? "bg-emerald-500 text-black hover:bg-emerald-400"
                          : "border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      }`}
                    >
                      {p.liveActive ? "Select" : "View / Rescan"}
                    </button>
                  )}
                </div>

                {/* Inline fallback summary for mobile / narrow screens */}
                {isHovered && (
                  <div className="mt-3 pt-2.5 border-t border-zinc-800 text-xs text-zinc-200 space-y-1 md:hidden">
                    <p className="font-semibold text-emerald-400 uppercase tracking-wider text-[10px]">
                      Visit Summary
                    </p>
                    <p className="leading-relaxed">{buildVisitSummary(p)}</p>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Viewport-Fixed Floating Visit Punch Card */}
      {hoveredPatient && popupPos && (
        <div
          role="tooltip"
          style={{
            position: "fixed",
            top: popupPos.top,
            left: popupPos.left,
            width: popupPos.width,
            transform: popupPos.placeAbove ? "translateY(-100%)" : "translateY(0)",
            zIndex: 9999,
          }}
          className="hidden md:block pointer-events-none rounded-2xl border-2 border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--ink-primary)] p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--rule-subtle)]">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Visit Punch Card |{" "}
              {hoveredPatient.name && hoveredPatient.name !== hoveredPatient.patient_id
                ? hoveredPatient.name
                : hoveredPatient.patient_id}
            </span>
            <span className="text-[11px] font-mono text-[var(--ink-muted)]">
              {hoveredPatient.patient_id}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
            {buildVisitSummary(hoveredPatient)}
          </p>

          <div className="mt-3 grid grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Age / Sex</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {hoveredPatient.age ? `${hoveredPatient.age}y` : "-"}
                {hoveredPatient.gender ? ` / ${hoveredPatient.gender}` : ""}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Blood Group</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {hoveredPatient.blood_group || "-"}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Total Visits</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {hoveredPatient.records_count}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Access</span>
              <span className="font-semibold font-mono text-[var(--ink-primary)]">
                {hoveredPatient.liveActive
                  ? formatCountdown(hoveredPatient.expires_at, nowMs)
                  : "Expired"}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
