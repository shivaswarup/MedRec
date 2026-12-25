"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts";
import { useLanguage } from "@/components/LanguageContext";

export type VisitSummaryItem = {
  specialist_type: string;
  visits: number;
};

const COLORS = ["#6BA7B0", "#3D737B", "#95C3C9", "#C5B091", "#528B94", "#2C4F54"];

export default function SpecialistVisitChart({
  data,
  selectedSpecialty,
  onSelectSpecialty,
}: {
  data: VisitSummaryItem[];
  selectedSpecialty?: string | null;
  onSelectSpecialty?: (spec: string | null) => void;
}) {
  const { t } = useLanguage();

  return (
    <section className="glass-panel p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-normal text-[#1C201E]">{t("visitChartTitle")}</h2>
          <p className="text-xs text-[#646E6A]">{t("visitChartSub")}</p>
        </div>
        {selectedSpecialty && onSelectSpecialty && (
          <button
            onClick={() => onSelectSpecialty(null)}
            className="px-3.5 py-1 rounded-full bg-[#EAF3F4] text-[#2E5D64] text-xs font-semibold hover:bg-[#DCEBEC]"
          >
            {t("filteredBy")} {selectedSpecialty} ✕
          </button>
        )}
      </div>

      {data.length === 0 ? (
        <div className="rounded-2xl bg-[#F6F8F7] p-8 text-center text-sm text-[#74807C]">
          {t("noVisitsYet")}
        </div>
      ) : (
        <div className="w-full rounded-2xl bg-[#F8FAF9] border border-[#EBF0EE] p-4">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={data} margin={{ top: 10, right: 16, left: -14, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE8" vertical={false} />
              <XAxis
                dataKey="specialist_type"
                stroke="#74807C"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 12, fill: "#4A5450" }}
              />
              <YAxis
                allowDecimals={false}
                stroke="#74807C"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 12, fill: "#74807C" }}
              />
              <Tooltip
                cursor={{ fill: "rgba(107, 167, 176, 0.08)", radius: 10 }}
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #DCE6E5",
                  borderRadius: "14px",
                  color: "#1C201E",
                  fontSize: "12px",
                  boxShadow: "0 10px 25px rgba(28,32,30,0.08)",
                }}
              />
              <Bar
                dataKey="visits"
                name="Visits"
                radius={[8, 8, 3, 3]}
                maxBarSize={46}
                className="cursor-pointer"
                onClick={(entry) => {
                  const rec = entry as unknown as { specialist_type?: string; payload?: { specialist_type?: string } };
                  const rawSpec = rec?.specialist_type ?? rec?.payload?.specialist_type;
                  if (!onSelectSpecialty || !rawSpec) return;
                  const clicked = String(rawSpec);
                  onSelectSpecialty(selectedSpecialty === clicked ? null : clicked);
                }}
              >
                {data.map((entry, idx) => (
                  <Cell
                    key={entry.specialist_type}
                    fill={COLORS[idx % COLORS.length]}
                    fillOpacity={selectedSpecialty && selectedSpecialty !== entry.specialist_type ? 0.3 : 1}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}