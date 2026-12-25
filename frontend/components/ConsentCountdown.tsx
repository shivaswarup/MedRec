"use client";

import { useEffect, useState } from "react";

function formatRemaining(ms: number) {
  if (ms <= 0) return "Expired";
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

export default function ConsentCountdown({
  expiresAt,
  doctorId,
  onGrantDays,
}: {
  expiresAt?: string | null;
  doctorId?: string | null;
  onGrantDays?: (days: number) => Promise<void> | void;
}) {
  const [days, setDays] = useState<number>(7);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = expiresAt ? Date.parse(expiresAt) : NaN;
  const remainingMs = Number.isNaN(targetMs) ? null : targetMs - nowMs;
  const expired = remainingMs !== null && remainingMs <= 0;

  const handleApply = async () => {
    if (!onGrantDays) return;
    setSaving(true);
    try {
      await onGrantDays(days);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--rule-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs">
      <span
        className={`inline-flex items-center gap-1.5 font-mono font-semibold ${
          expired ? "text-rose-600" : "text-[var(--accent-primary)]"
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            expired ? "bg-rose-500" : "bg-[var(--accent-primary)] animate-pulse"
          }`}
        />
        {doctorId ? `${doctorId}: ` : ""}
        {remainingMs === null ? "Consent status pending" : `Expires in ${formatRemaining(remainingMs)}`}
      </span>

      {onGrantDays && (
        <div className="flex items-center gap-1.5 ml-auto">
          <label className="text-[11px] text-[var(--ink-secondary)]">Days:</label>
          <input
            type="number"
            min={1}
            max={365}
            value={days}
            onChange={(e) => setDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
            className="input-glass w-16 px-2 py-1 text-xs font-mono tabular-telemetry"
          />
          <button
            type="button"
            disabled={saving}
            onClick={handleApply}
            className="btn-primary px-3 py-1 text-xs disabled:opacity-50"
          >
            {saving ? "Saving..." : "Set Access"}
          </button>
        </div>
      )}
    </div>
  );
}