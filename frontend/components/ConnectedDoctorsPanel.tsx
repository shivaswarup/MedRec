"use client";

import { useEffect, useState, useCallback } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type ConnectedDoctor = {
  doctor_id: string;
  name: string;
  specialization: string;
  hospital: string;
  history_period: "30d" | "6m" | "1y" | "all";
  granted_at: string;
  expires_at: string;
  is_expired: boolean;
  days_left: number;
};

type AuditLog = {
  id: string;
  doctor_name: string;
  hospital: string;
  action: string;
  accessed_at: string;
};

type Props = {
  patientId: string;
  onStatus?: (msg: string) => void;
};

export default function ConnectedDoctorsPanel({ patientId, onStatus }: Props) {
  const [doctors, setDoctors] = useState<ConnectedDoctor[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDoctors = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const [docRes, logRes] = await Promise.all([
        fetch(`${API}/api/patients/${patientId}/doctors`),
        fetch(`${API}/api/patients/${patientId}/audit-logs`),
      ]);
      if (docRes.ok) setDoctors(await docRes.json());
      if (logRes.ok) setLogs(await logRes.json());
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  const handleGrantOrRenew = async (doctorId: string, period: string, msg: string) => {
    const res = await fetch(`${API}/api/access/grant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doctor_id: doctorId,
        patient_id: patientId,
        history_period: period,
      }),
    });
    if (res.ok) {
      onStatus?.(msg);
      loadDoctors();
    }
  };

  const handleRevoke = async (doctorId: string, doctorName: string) => {
    const res = await fetch(`${API}/api/patients/${patientId}/doctors/${doctorId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onStatus?.(`Revoked access for ${doctorName}.`);
      loadDoctors();
    }
  };

  return (
    <section className="border-2 border-zinc-100 p-6 bg-zinc-900 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black">3. MY CONNECTED DOCTORS</h2>
          <p className="text-xs text-zinc-400">
            Doctor access automatically expires after 7 days unless renewed.
          </p>
        </div>
        <button
          onClick={loadDoctors}
          className="px-3 py-1.5 border-2 border-zinc-600 text-xs font-bold text-zinc-300 hover:border-zinc-100"
        >
          REFRESH
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500">Loading connected doctors...</p>
      ) : doctors.length === 0 ? (
        <p className="text-xs text-zinc-400 border-2 border-zinc-800 bg-zinc-950 p-4">
          No doctors currently have access. Click <strong>SCAN DOCTOR QR</strong> above to connect with a physician.
        </p>
      ) : (
        <div className="space-y-3">
          {doctors.map((doc) => (
            <div
              key={doc.doctor_id}
              className={`border-2 bg-zinc-950 p-4 flex flex-wrap items-center justify-between gap-4 ${
                doc.is_expired ? "border-red-500/70 opacity-80" : "border-zinc-700"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="font-black text-sm text-emerald-300">{doc.name}</p>
                  {doc.is_expired ? (
                    <span className="text-[10px] font-black px-2 py-0.5 bg-red-600 text-white border border-red-400">
                      EXPIRED
                    </span>
                  ) : (
                    <span className="text-[10px] font-black px-2 py-0.5 bg-amber-400 text-black border border-amber-200">
                      {doc.days_left} {doc.days_left === 1 ? "DAY" : "DAYS"} LEFT
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-300">
                  {doc.specialization} | {doc.hospital}
                </p>
                <p className="text-[11px] text-zinc-500">
                  ID: {doc.doctor_id} | Expires: {doc.expires_at ? doc.expires_at.split("T")[0] : "N/A"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={doc.history_period}
                  onChange={(e) =>
                    handleGrantOrRenew(
                      doc.doctor_id,
                      e.target.value,
                      `Updated history window and renewed access for ${doc.name} (+7 days).`
                    )
                  }
                  className="bg-zinc-900 border-2 border-sky-400 px-3 py-2 text-xs font-bold text-emerald-300 outline-none"
                >
                  <option value="30d">LAST 30 DAYS</option>
                  <option value="6m">LAST 6 MONTHS</option>
                  <option value="1y">LAST 1 YEAR</option>
                  <option value="all">ALL HISTORY</option>
                </select>

                <button
                  onClick={() =>
                    handleGrantOrRenew(
                      doc.doctor_id,
                      doc.history_period,
                      `Renewed access for ${doc.name} for another 7 days.`
                    )
                  }
                  className="px-3 py-2 bg-sky-400 text-black font-black text-xs border-2 border-blue-200 hover:bg-emerald-300"
                >
                  RENEW +7D
                </button>

                <button
                  onClick={() => handleRevoke(doc.doctor_id, doc.name)}
                  className="px-3 py-2 bg-red-600 text-white font-black text-xs border-2 border-red-400 hover:bg-red-500"
                >
                  REVOKE
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-4 border-t-2 border-zinc-800 space-y-2">
        <h3 className="text-xs font-black text-zinc-300">RECENT ACCESS AUDIT LOG</h3>
        {logs.length === 0 ? (
          <p className="text-xs text-zinc-500">No doctor views recorded yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {logs.map((log) => (
              <div
                key={log.id}
                className="text-xs bg-zinc-950 border border-zinc-800 px-3 py-2 flex flex-wrap justify-between gap-2"
              >
                <span>
                  <strong className="text-emerald-300">{log.doctor_name}</strong> ({log.hospital}) viewed your chart
                </span>
                <span className="text-zinc-500">
                  {new Date(log.accessed_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}