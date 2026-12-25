"use client";

import React from "react";

interface SimplePatientHomeProps {
  user: {
    id: string;
    name: string;
    role: string;
  };
  latestVital?: {
    bp?: string;
    blood_pressure?: string;
    pulse?: string | number;
    heart_rate?: string | number;
    spo2?: string | number;
    oxygen?: string | number;
    recorded_at?: string;
    created_at?: string;
  } | null;
  latestRecord?: {
    diagnosis?: string;
    prescription?: string;
    specialist_type?: string;
    doctor_name?: string;
    created_at?: string;
    visit_date?: string;
  } | null;
  totalVisits: number;
  onShowQR: () => void;
  onListen: () => void;
  onOpenSection: (tab: "records" | "voice" | "profile" | "overview") => void;
}

export default function SimplePatientHome({
  user,
  latestVital,
  latestRecord,
  totalVisits,
  onShowQR,
  onListen,
  onOpenSection,
}: SimplePatientHomeProps) {
  const bp =
    latestVital?.bp ||
    latestVital?.blood_pressure ||
    (latestVital as any)?.bp_reading ||
    "120/80";
  const pulse =
    latestVital?.pulse ??
    latestVital?.heart_rate ??
    (latestVital as any)?.bpm ??
    74;
  const spo2 =
    latestVital?.spo2 ??
    (latestVital as any)?.spo2_level ??
    latestVital?.oxygen ??
    99;

  return (
    <div className="space-y-4">
      {/* 1. Primary Action Card: Health Passbook & QR */}
      <section className="card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--ink-muted)]">
            My Health Passbook
          </p>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)] mt-0.5">
            {user.name}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            Patient ID:{" "}
            <span className="font-mono font-semibold text-[var(--ink-primary)]">
              {user.id}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onShowQR}
          className="btn-primary px-6 py-3.5 text-base w-full sm:w-auto"
        >
          Show My QR to Doctor
        </button>
      </section>

      {/* 2. Latest Medicine + Offline Voice Reader */}
      <section className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--ink-primary)]">
            Latest Medicine & Advice
          </h3>
          <button
            type="button"
            onClick={onListen}
            className="btn-glass px-4 py-2 text-sm"
          >
            Listen Aloud
          </button>
        </div>

        {latestRecord ? (
          <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--rule-strong)] p-4 space-y-1.5">
            <p className="text-sm font-semibold text-[var(--ink-primary)]">
              {latestRecord.diagnosis || "Recent Clinic Visit"}
              {latestRecord.specialist_type ? ` - ${latestRecord.specialist_type}` : ""}
            </p>
            <p className="text-base text-[var(--ink-primary)]">
              {latestRecord.prescription || "No medicine written for this visit."}
            </p>
            {(latestRecord.visit_date || latestRecord.created_at) && (
              <p className="text-xs text-[var(--ink-muted)] pt-1">
                Date: {String(latestRecord.visit_date || latestRecord.created_at).slice(0, 10)}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-muted)]">
            No prescriptions saved yet. Show your QR card at your next clinic visit.
          </p>
        )}
      </section>

      {/* 3. Last Checkup Numbers (Simple 3-Box Strip) */}
      <section className="card p-5 space-y-3">
        <h3 className="text-base font-bold text-[var(--ink-primary)]">
          Last Checkup
        </h3>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--rule-strong)] p-3.5">
            <p className="text-xs text-[var(--ink-muted)]">Blood Pressure</p>
            <p className="text-lg font-bold text-[var(--ink-primary)] mt-1">{bp}</p>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--rule-strong)] p-3.5">
            <p className="text-xs text-[var(--ink-muted)]">Pulse</p>
            <p className="text-lg font-bold text-[var(--ink-primary)] mt-1">
              {pulse !== "-" ? `${pulse} bpm` : "?"}
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--rule-strong)] p-3.5">
            <p className="text-xs text-[var(--ink-muted)]">Oxygen</p>
            <p className="text-lg font-bold text-[var(--ink-primary)] mt-1">
              {spo2 !== "-" ? `${spo2}%` : "?"}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Three Big Navigation Tiles */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onOpenSection("records")}
          className="card p-4 text-left hover:border-[var(--accent-primary)] transition-colors"
        >
          <p className="text-base font-bold text-[var(--ink-primary)]">
            Past Visits & Medicines
          </p>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            {totalVisits} saved visit{totalVisits === 1 ? "" : "s"}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenSection("voice")}
          className="card p-4 text-left hover:border-[var(--accent-primary)] transition-colors"
        >
          <p className="text-base font-bold text-[var(--ink-primary)]">
            Scan Slip & Doctor Access
          </p>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            Upload paper slip or manage sharing
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenSection("profile")}
          className="card p-4 text-left hover:border-[var(--accent-primary)] transition-colors"
        >
          <p className="text-base font-bold text-[var(--ink-primary)]">
            My Details
          </p>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            Phone, address & account info
          </p>
        </button>
      </section>

      {/* 5. Quiet Escape Hatch to Full Dashboard */}
      <div className="pt-1 text-center">
        <button
          type="button"
          onClick={() => onOpenSection("overview")}
          className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ms-accent-ink)] underline underline-offset-4"
        >
          Open Full Dashboard (Charts & Advanced Options)
        </button>
      </div>
    </div>
  );
}
