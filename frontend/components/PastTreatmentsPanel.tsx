"use client";

import { useMemo, useState } from "react";

export type TreatmentRecord = {
  id?: number | string | null;
  pid?: string | null;
  disease?: string | null;
  specialist_type?: string | null;
  visit_count?: number | null;
  prescription?: string | null;
  dosage?: string | null;
  active_duration?: string | null;
  doctor_id?: string | null;
  attribution?: string | null;
  created_at?: string | null;
  scan_image_url?: string | null;
};

function formatDate(raw?: string | null) {
  if (!raw) return "Date not recorded";
  const parsed = new Date(raw.includes("T") ? raw : raw.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function buildProblemSummary(rec: TreatmentRecord) {
  const problem = (rec.disease || "General clinical consultation").trim();
  const specialist = (rec.specialist_type || "General Medicine").trim();
  const rx = (rec.prescription || "").trim();
  const dosage = (rec.dosage || "").trim();
  const duration = (rec.active_duration || "").trim();
  const visits = rec.visit_count ? ` (Visit #${rec.visit_count})` : "";

  const parts: string[] = [
    `Patient evaluated and treated for ${problem} under ${specialist}${visits}.`,
  ];

  if (rx) {
    const medLine = [
      `Prescribed ${rx}`,
      dosage ? `at ${dosage}` : "",
      duration ? `for ${duration}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    parts.push(`${medLine}.`);
  } else {
    parts.push("Clinical observation / non-pharmacological care plan recorded.");
  }

  return parts.join(" ");
}

export default function PastTreatmentsPanel({
  records,
  title = "Past Treatments",
}: {
  records: TreatmentRecord[];
  title?: string;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>("ALL");
  const [popupPos, setPopupPos] = useState<{ top: number; left: number; width: number; placeAbove: boolean } | null>(null);

  const specialties = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.specialist_type) set.add(r.specialist_type);
    });
    return Array.from(set).sort();
  }, [records]);

  const filtered = useMemo(() => {
    if (selectedSpecialty === "ALL") return records;
    return records.filter((r) => r.specialist_type === selectedSpecialty);
  }, [records, selectedSpecialty]);

  const hoveredRecord = useMemo(() => {
    if (!hoveredKey) return null;
    return (
      filtered.find((rec, idx) => String(rec.id ?? `${rec.disease ?? "rec"}-${idx}`) === hoveredKey) ??
      null
    );
  }, [filtered, hoveredKey]);

  const handleEnter = (key: string, el: HTMLElement) => {
    setHoveredKey(key);
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 230 && rect.top > 230;
    const width = Math.min(rect.width, 640);
    const left = Math.max(16, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - 16));
    const top = placeAbove ? rect.top - 10 : rect.bottom + 10;
    setPopupPos({ top, left, width, placeAbove });
  };

  return (
    <section className="glass-panel p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3 pb-3 border-b border-[var(--rule-subtle)]">
        <div>
          <h2 className="text-lg font-bold text-[var(--ink-primary)]">{title}</h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Hover or tap any treatment row below to inspect the full problem summary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {specialties.length > 1 && (
            <select
              value={selectedSpecialty}
              onChange={(e) => setSelectedSpecialty(e.target.value)}
              className="input-glass px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Specialties ({records.length})</option>
              {specialties.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          )}
          <span className="px-3 py-1 rounded-full bg-[var(--bg-accent-tint)] border border-[var(--rule-strong)] text-[11px] text-[var(--accent-primary)] font-semibold">
            {filtered.length} {filtered.length === 1 ? "Treatment" : "Treatments"}
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--rule-subtle)] bg-[var(--bg-subpanel)] p-5 text-xs text-[var(--ink-secondary)]">
          No past treatments recorded yet.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map((rec, idx) => {
            const key = String(rec.id ?? `${rec.disease ?? "rec"}-${idx}`);
            const isHovered = hoveredKey === key;

            return (
              <li
                key={key}
                tabIndex={0}
                onMouseEnter={(e) => handleEnter(key, e.currentTarget)}
                onMouseLeave={() => setHoveredKey((prev) => (prev === key ? null : prev))}
                onFocus={(e) => handleEnter(key, e.currentTarget)}
                onBlur={() => setHoveredKey((prev) => (prev === key ? null : prev))}
                onClick={(e) => {
                  if (isHovered) {
                    setHoveredKey(null);
                  } else {
                    handleEnter(key, e.currentTarget);
                  }
                }}
                className={`rounded-2xl border px-4 py-3.5 transition-all cursor-pointer outline-none ${
                  isHovered
                    ? "border-[var(--accent-primary)] bg-[var(--bg-accent-tint)] shadow-md -translate-y-0.5"
                    : "border-[var(--rule-subtle)] bg-[var(--bg-subpanel)] hover:border-[var(--accent-primary)]"
                }`}
              >
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[var(--ink-primary)]">
                        {rec.disease || "Clinical Consultation"}
                      </span>
                      {rec.specialist_type && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--rule-strong)] text-[11px] font-semibold text-[var(--accent-primary)]">
                          {rec.specialist_type}
                        </span>
                      )}
                      {rec.visit_count ? (
                        <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                          Visit #{rec.visit_count}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 truncate">
                      {rec.prescription ? `Rx: ${rec.prescription}` : "Consultation record"}
                      {rec.active_duration ? ` | ${rec.active_duration}` : ""}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-[var(--ink-primary)] tabular-telemetry">
                      {formatDate(rec.created_at)}
                    </p>
                    <p className="text-[11px] text-[var(--accent-primary)] font-semibold mt-0.5">
                      {isHovered ? "Showing summary" : "Hover for summary"}
                    </p>
                  </div>
                </div>

                {/* Inline fallback summary so even touch/narrow screens show it immediately */}
                {isHovered && (
                  <div className="mt-3 pt-3 border-t border-[var(--rule-strong)] text-xs text-[var(--ink-primary)] space-y-2 md:hidden">
                    <p className="font-semibold text-[var(--accent-primary)] uppercase tracking-wider text-[10px]">
                      Problem Summary
                    </p>
                    <p className="leading-relaxed">{buildProblemSummary(rec)}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Viewport-Fixed Floating Summary Card (Immune to parent overflow/stacking clipping) */}
      {hoveredRecord && popupPos && (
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
              Problem Summary | {hoveredRecord.disease || "Clinical Consultation"}
            </span>
            <span className="text-[11px] font-mono text-[var(--ink-muted)]">
              {formatDate(hoveredRecord.created_at)}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink-primary)]">
            {buildProblemSummary(hoveredRecord)}
          </p>

          <div className="mt-3 grid grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Medication</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {hoveredRecord.prescription || "-"}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Dosage</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {hoveredRecord.dosage || "-"}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Duration</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                {hoveredRecord.active_duration || "-"}
              </span>
            </div>
            <div className="rounded-xl bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] px-2.5 py-1.5">
              <span className="block text-[var(--ink-muted)]">Clinician</span>
              <span className="font-semibold font-mono text-[var(--ink-primary)]">
                {hoveredRecord.attribution || hoveredRecord.doctor_id || "Assigned"}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}