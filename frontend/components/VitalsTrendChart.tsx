"use client";

import { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

export type VitalPoint = {
  id: number;
  bp: string;
  pulse_rate: number;
  spo2: number;
  recorded_at: string;
};

type MetricFilter = "all" | "bp" | "pulse" | "spo2";

function parseBp(bp: string): { systolic: number | null; diastolic: number | null } {
  const parts = String(bp || "").split("/").map((s) => Number(s.trim()));
  if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return { systolic: parts[0], diastolic: parts[1] };
  }
  return { systolic: null, diastolic: null };
}

export default function VitalsTrendChart({ vitals }: { vitals: VitalPoint[] }) {
  const [filter, setFilter] = useState<MetricFilter>("all");

  const chartData = useMemo(() => {
    return [...vitals]
      .reverse()
      .map((v, idx) => {
        const { systolic, diastolic } = parseBp(v.bp);
        const shortLabel = v.recorded_at
          ? v.recorded_at.slice(5, 16).replace("T", " ")
          : `#${idx + 1}`;
        return {
          label: shortLabel,
          systolic,
          diastolic,
          pulse_rate: v.pulse_rate,
          spo2: v.spo2,
        };
      });
  }, [vitals]);

  return (
    <section className="glass-panel rounded-3xl p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1C201E]">Vitals Trend Analytics</h2>
          <p className="text-xs text-slate-400">
            Longitudinal Blood Pressure, Pulse Rate (BPM), and Oxygen Level SpO2 (%) over time.
          </p>
        </div>

        <div className="inline-flex gap-1 p-1 rounded-xl bg-[#F2F5F4] border border-[#E4EAE8] text-xs">
          {(
            [
              { key: "all", label: "All" },
              { key: "bp", label: "BP" },
              { key: "pulse", label: "Pulse" },
              { key: "spo2", label: "SpO2" },
            ] as { key: MetricFilter; label: string }[]
          ).map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setFilter(m.key)}
              className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                filter === m.key
                  ? "bg-gradient-to-r from-[#1C201E] to-[#2E3532] text-white"
                  : "text-slate-400 hover:text-[#1C201E]"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="rounded-2xl border border-[#E4EAE8] bg-[#F8FAF9] p-8 text-center text-sm text-[#646E6A]">
          No vitals history available to plot yet.
        </div>
      ) : (
        <div className="w-full rounded-2xl bg-[#F8FAF9] border border-[#E4EAE8] p-4">
          <ResponsiveContainer width="100%" height={270}>
            <AreaChart data={chartData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
              <defs>
                <linearGradient id="gradSystolic" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="gradDiastolic" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="gradPulse" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34d399" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="gradSpo2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#94a3b8"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#cbd5e1" }}
              />
              <YAxis
                stroke="#94a3b8"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  backdropFilter: "blur(12px)",
                  border: "1px solid rgba(6, 182, 212, 0.35)",
                  borderRadius: "14px",
                  color: "#1E293B",
                  fontSize: "12px",
                  boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
                }}
              />

              {(filter === "all" || filter === "bp") && (
                <>
                  <Area
                    type="monotone"
                    dataKey="systolic"
                    name="BP Systolic (mmHg)"
                    stroke="#f43f5e"
                    strokeWidth={2.5}
                    fill="url(#gradSystolic)"
                    connectNulls
                  />
                  <Area
                    type="monotone"
                    dataKey="diastolic"
                    name="BP Diastolic (mmHg)"
                    stroke="#fbbf24"
                    strokeWidth={2.5}
                    fill="url(#gradDiastolic)"
                    connectNulls
                  />
                </>
              )}

              {(filter === "all" || filter === "pulse") && (
                <Area
                  type="monotone"
                  dataKey="pulse_rate"
                  name="Pulse Rate (BPM)"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  fill="url(#gradPulse)"
                />
              )}

              {(filter === "all" || filter === "spo2") && (
                <Area
                  type="monotone"
                  dataKey="spo2"
                  name="Oxygen Level SpO2 (%)"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  fill="url(#gradSpo2)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}