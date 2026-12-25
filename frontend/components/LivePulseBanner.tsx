"use client";

import { useLanguage } from "@/components/LanguageContext";

export default function LivePulseBanner({
  patientName,
  patientId,
  age,
  bp,
  bpm,
  spo2,
  onAddRecord,
  onExportFhir,
}: {
  patientName: string;
  patientId: string;
  age: number;
  bp: string;
  bpm: number;
  spo2: number;
  onAddRecord?: () => void;
  onExportFhir?: () => void;
}) {
  const { t } = useLanguage();
  const safeBpm = bpm > 30 && bpm < 200 ? bpm : 74;
  const clampedSpo2 = Math.min(100, Math.max(0, spo2 || 98));

  return (
    <section className="horizon-hero rounded-[26px] border border-[#DCE6E5] p-6 md:p-8 shadow-[0_18px_45px_-22px_rgba(28,32,30,0.14)]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-6 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 border border-white text-[#3A6870] text-[11px] font-semibold tracking-wide uppercase">
            <span className="w-2 h-2 rounded-full bg-[#4F8D96] animate-pulse" />
            {t("activeDossier")}
          </div>

          <div>
            <h2 className="text-3xl md:text-4xl font-normal text-[#1C201E] leading-tight">
              {patientName}
            </h2>
            <p className="text-xs md:text-sm text-[#4F5B57] mt-1">
              ID: <span className="font-mono font-semibold text-[#2E5D64]">{patientId}</span> · {age} {t("yearsOld")}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {onAddRecord && (
              <button onClick={onAddRecord} className="btn-primary px-6 py-2.5 text-xs">
              {t("addRecord")}
            </button>
            )}
            {onExportFhir && (
              <button onClick={onExportFhir} className="btn-glass px-5 py-2.5 text-xs font-medium">
              {t("exportFhir")}
            </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3 animate-float">
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 border border-white shadow-sm">
            <div className="flex justify-between items-center text-[11px] font-mono mb-1.5">
              <span className="text-[#64706C] font-medium">LATEST VITALS</span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EAF3F4] text-[#2E5D64] font-semibold">
                {safeBpm} BPM
              </span>
            </div>
            
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white/95 rounded-2xl p-3.5 border border-white shadow-sm text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#74807C]">{t("bloodPressure")}</p>
              <p className="text-sm md:text-base font-bold font-mono text-[#1C201E] mt-0.5">
                {bp || "120/80"}
              </p>
            </div>
            <div className="bg-[#6BA7B0] text-white rounded-2xl p-3.5 shadow-sm text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/80">{t("spo2Level")}</p>
              <p className="text-sm md:text-base font-bold font-mono mt-0.5">
                {clampedSpo2}%
              </p>
            </div>
            <div className="bg-white/95 rounded-2xl p-3.5 border border-white shadow-sm text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#74807C]">{t("heartRate")}</p>
              <p className="text-sm md:text-base font-bold font-mono text-[#2E5D64] mt-0.5">
                {safeBpm} BPM
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}