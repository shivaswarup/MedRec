"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type DoctorHistoryItem = {
  patient_id: string;
  patient_name: string;
  age: number;
  history_period: string;
  granted_at: string;
  expires_at: string;
  is_active: boolean;
  last_viewed: string | null;
};

type PatientHistoryItem = {
  id: string;
  category: string;
  label: string;
  value: string;
  trust_grade: number;
  status: string;
  updated_at: string;
};

type Props = {
  role: "doctor" | "patient";
  userId: string;
  patientId?: string;
  onClose: () => void;
};

export default function HistoryModal({ role, userId, patientId, onClose }: Props) {
  const [docHistory, setDocHistory] = useState<DoctorHistoryItem[]>([]);
  const [patHistory, setPatHistory] = useState<PatientHistoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    if (role === "doctor") {
      fetch(`${API}/api/doctors/${userId}/history`)
        .then((r) => (r.ok ? r.json() : []))
        .then(setDocHistory)
        .finally(() => setLoading(false));
    } else if (patientId) {
      fetch(`${API}/api/patients/${patientId}/history`)
        .then((r) => (r.ok ? r.json() : { entries: [] }))
        .then((d) => setPatHistory(d.entries || []))
        .finally(() => setLoading(false));
    }
  }, [role, userId, patientId]);

  const filteredDocHistory = docHistory.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.patient_name.toLowerCase().includes(q) ||
      item.patient_id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
      <div className="bg-zinc-900 border-2 border-zinc-100 p-6 max-w-2xl w-full max-h-[80vh] flex flex-col space-y-4 font-mono">
        <div className="flex justify-between items-center border-b-2 border-zinc-700 pb-3">
          <h3 className="font-black text-sm">
            {role === "doctor" ? "DOCTOR PATIENT HISTORY" : "MY CLINICAL HISTORY"}
          </h3>
          <button onClick={onClose} className="text-xs text-zinc-400 hover:text-white">[CLOSE]</button>
        </div>

        {role === "doctor" && (
          <div className="flex gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by patient name or PAT-ID..."
              className="flex-1 p-2.5 bg-zinc-950 border-2 border-zinc-600 focus:border-zinc-100 outline-none text-xs"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="px-3 py-2 border-2 border-zinc-600 text-xs font-bold text-zinc-300 hover:border-zinc-100"
              >
                CLEAR
              </button>
            )}
          </div>
        )}

        <div className="overflow-y-auto space-y-3 pr-1">
          {loading ? (
            <p className="text-xs text-zinc-400">Loading history...</p>
          ) : role === "doctor" ? (
            filteredDocHistory.length === 0 ? (
              <p className="text-xs text-zinc-500">
                {search ? `No patients matching "${search}".` : "No patient consultations recorded yet."}
              </p>
            ) : (
              filteredDocHistory.map((item) => (
                <div
                  key={item.patient_id}
                  className="border-2 border-zinc-700 bg-zinc-950 p-4 flex flex-wrap justify-between items-center gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm">{item.patient_name}</span>
                      <span className="text-xs text-zinc-400">({item.patient_id} | Age {item.age})</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Connected: {item.granted_at.split("T")[0]} | Window: {item.history_period.toUpperCase()}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Last Viewed: {item.last_viewed ? new Date(item.last_viewed).toLocaleString() : "Not opened yet"}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-black px-2 py-1 border ${
                      item.is_active
                        ? "bg-blue-600 text-black border-emerald-300"
                        : "bg-red-600 text-white border-red-400"
                    }`}
                  >
                    {item.is_active ? "ACTIVE ACCESS" : "EXPIRED"}
                  </span>
                </div>
              ))
            )
          ) : patHistory.length === 0 ? (
            <p className="text-xs text-zinc-500">No clinical entries recorded yet.</p>
          ) : (
            patHistory.map((entry) => (
              <div key={entry.id} className="border-2 border-zinc-700 bg-zinc-950 p-4 space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-black text-emerald-300 uppercase">
                    [{entry.category}] {entry.label}
                  </span>
                  <span className="text-zinc-500">{entry.updated_at}</span>
                </div>
                <p className="text-sm text-zinc-200">{entry.value}</p>
                <p className="text-[11px] text-zinc-400">
                  Trust Grade: {entry.trust_grade}/6 | Status: {entry.status}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}