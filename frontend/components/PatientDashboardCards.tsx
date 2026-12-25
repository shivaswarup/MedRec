"use client";

import React, { useEffect, useMemo, useState } from "react";

interface PatientCardProps {
  token: string | null;
  apiBase?: string;
  patientId: string;
}

interface PatientProfile {
  patient_id?: string;
  name?: string;
  age?: number | string | null;
  gender?: string | null;
  sex?: string | null;
  blood_group?: string | null;
  blood_type?: string | null;
  phone_number?: string | null;
  phone?: string | null;
  address?: string | null;
}

interface HistoryEntry {
  id?: string | number;
  visit_date?: string;
  created_at?: string;
  date?: string;
  doctor_name?: string;
  doctor_id?: string;
  specialist_type?: string;
  specialty?: string;
  diagnosis?: string;
  chief_complaint?: string;
  prescription?: string;
  medications?: string;
  notes?: string;
  summary?: string;
}

function formatDate(raw?: string): string {
  if (!raw) return "?";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16);
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function PatientSummaryCard({ token, apiBase, patientId }: PatientCardProps) {
  const base = apiBase || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [totalVisits, setTotalVisits] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!token || !patientId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`${base}/api/patients/${encodeURIComponent(patientId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setProfile(data.patient || data);
        if (Array.isArray(data.visit_summary)) {
          const sum = data.visit_summary.reduce(
            (acc: number, item: { visits?: number; count?: number }) =>
              acc + Number(item.visits ?? item.count ?? 0),
            0
          );
          setTotalVisits(sum);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [base, token, patientId]);

  const phone = profile?.phone_number || profile?.phone || "?";
  const blood = profile?.blood_group || profile?.blood_type || "?";

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-400">
            Patient Quick Card
          </p>
          <h2 className="text-lg font-bold tracking-tight text-white">
            {profile?.name || (loading ? "Loading..." : patientId)}
          </h2>
        </div>
        <span className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-xs text-zinc-200">
          {profile?.patient_id || patientId}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Age</div>
          <div className="mt-0.5 text-sm font-semibold text-white">
            {profile?.age ? `${profile.age} yrs` : "?"}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Blood / Sex</div>
          <div className="mt-0.5 text-sm font-semibold text-white">
            {(() => {
              const bg =
                (profile?.blood_group && profile.blood_group.trim()) ||
                (blood && blood !== "?" ? blood : "") ||
                (typeof window !== "undefined" ? localStorage.getItem("medrec_blood_group") || "" : "");
              const sx =
                (profile?.gender && profile.gender.trim()) ||
                (profile?.sex && profile.sex.trim()) ||
                (typeof window !== "undefined" ? localStorage.getItem("medrec_sex") || "" : "");
              if (bg && sx) return `${bg} / ${sx}`;
              return bg || sx || "Not set";
            })()}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Phone</div>
          <div className="mt-0.5 truncate text-sm font-semibold text-white">{phone}</div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Total Visits</div>
          <div className="mt-0.5 text-sm font-semibold text-emerald-300">{totalVisits}</div>
        </div>
        <div className="col-span-2 rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 sm:col-span-2 lg:col-span-1">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400">Address</div>
          <div className="mt-0.5 truncate text-sm font-semibold text-white" title={profile?.address || ""}>
            {profile?.address || "?"}
          </div>
        </div>
      </div>
    </section>
  );
}

export function PatientPastRecordsPanel({ token, apiBase, patientId }: PatientCardProps) {
  const base = apiBase || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [specialty, setSpecialty] = useState<string>("all");
  const [period, setPeriod] = useState<"all" | "30d" | "6m" | "1y">("all");

  useEffect(() => {
    if (!token || !patientId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`${base}/api/patients/${encodeURIComponent(patientId)}/history`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data.entries)
          ? data.entries
          : Array.isArray(data.records)
          ? data.records
          : [];
        setEntries(list);
      })
      .catch(() => {
        if (!cancelled) setEntries([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [base, token, patientId]);

  const specialties = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => {
      const sp = (e.specialist_type || e.specialty || "").trim();
      if (sp) set.add(sp);
    });
    return Array.from(set).sort();
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const cutoffMs =
      period === "30d"
        ? now - 30 * 86400 * 1000
        : period === "6m"
        ? now - 183 * 86400 * 1000
        : period === "1y"
        ? now - 365 * 86400 * 1000
        : 0;

    return entries.filter((e) => {
      const sp = (e.specialist_type || e.specialty || "").trim();
      if (specialty !== "all" && sp !== specialty) return false;

      if (cutoffMs > 0) {
        const ts = Date.parse(e.visit_date || e.created_at || e.date || "");
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }

      if (!q) return true;
      const haystack = [
        e.diagnosis,
        e.chief_complaint,
        e.prescription,
        e.medications,
        e.notes,
        e.summary,
        e.doctor_name,
        e.doctor_id,
        sp,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, search, specialty, period]);

  return (
    <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-white">
            My Past Medical Records
          </h3>
          <p className="text-xs text-zinc-400">
            Showing {filtered.length} of {entries.length} recorded visits
          </p>
        </div>

        {/* Time range pills */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "All Time"],
              ["30d", "30 Days"],
              ["6m", "6 Months"],
              ["1y", "1 Year"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                period === key
                  ? "border-white bg-white text-black"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Search + Specialty filter */}
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by diagnosis, doctor, medication, notes..."
          className="min-w-[220px] flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-zinc-500 focus:outline-none"
        />

        <select
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
          className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
        >
          <option value="all">All Specialties</option>
          {specialties.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
            </option>
          ))}
        </select>
      </div>

      {/* Records List */}
      <div className="mt-3 space-y-2">
        {loading ? (
          <div className="rounded-lg border border-zinc-800 p-4 text-center text-xs text-zinc-400">
            Loading your past records...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
            No past records match the current filters.
          </div>
        ) : (
          filtered.map((rec, idx) => (
            <div
              key={rec.id ?? idx}
              className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 transition hover:border-zinc-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">
                    {rec.diagnosis || rec.chief_complaint || "Clinical Visit"}
                  </span>
                  {(rec.specialist_type || rec.specialty) && (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      {rec.specialist_type || rec.specialty}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-zinc-400">
                  {formatDate(rec.visit_date || rec.created_at || rec.date)}
                </span>
              </div>

              {(rec.doctor_name || rec.doctor_id) && (
                <div className="mt-1 text-xs text-zinc-400">
                  Doctor: {rec.doctor_name || rec.doctor_id}
                  {rec.doctor_name && rec.doctor_id ? ` (${rec.doctor_id})` : ""}
                </div>
              )}

              {(rec.prescription || rec.medications) && (
                <div className="mt-1.5 text-xs text-zinc-200">
                  <span className="font-medium text-zinc-400">Rx: </span>
                  {rec.prescription || rec.medications}
                </div>
              )}

              {(rec.notes || rec.summary) && (
                <p className="mt-1 text-xs text-zinc-300">{rec.notes || rec.summary}</p>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
