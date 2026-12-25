"use client";

import { useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Props = {
  token: string;
  role: "patient" | "doctor" | "worker";
  pid: string;
  staffSpecialistType: string | null;
  staffDoctorId: string | null;
  onClose: () => void;
  onSaved: () => void;
};

export default function AddRecordModal({
  token,
  role,
  pid,
  staffSpecialistType,
  staffDoctorId,
  onClose,
  onSaved,
}: Props) {
  const [doctorId, setDoctorId] = useState(staffDoctorId || "");
  const [specialistType, setSpecialistType] = useState(staffSpecialistType || "");
  const [disease, setDisease] = useState("");
  const [prescription, setPrescription] = useState("");
  const [dosage, setDosage] = useState("");
  const [activeDuration, setActiveDuration] = useState("");
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const fd = new FormData();
      fd.append("pid", pid);
      if (role === "patient") {
        fd.append("doctor_id", doctorId.trim().toUpperCase());
        if (specialistType.trim()) fd.append("specialist_type", specialistType.trim());
      }
      fd.append("disease", disease.trim());
      fd.append("prescription", prescription.trim());
      fd.append("dosage", dosage.trim());
      fd.append("active_duration", activeDuration.trim());
      if (scanFile) fd.append("scan_image", scanFile);

      const res = await fetch(`${API}/api/medical-records`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "Failed to save medical record.");
        setSubmitting(false);
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Could not reach backend server.");
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up glass-panel rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4 text-xs"
      >
        <div className="flex justify-between items-center pb-3 border-b border-[#E4EAE8]">
          <div>
            <h3 className="font-bold text-base text-[#1C201E]">Add Medical Record</h3>
            <p className="text-[11px] text-slate-400">All 9 clinical fields + optional scan upload</p>
          </div>
          <button type="button" onClick={onClose} className="btn-glass px-3 py-1 rounded-xl text-xs">
            Close
          </button>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-600 font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-slate-400 font-semibold block">Patient ID (PID)</label>
            <input
              type="text"
              value={pid}
              disabled
              className="input-glass w-full px-3.5 py-2.5 rounded-xl font-mono text-slate-400 opacity-75"
            />
          </div>
          <div className="space-y-1">
            <label className="text-slate-400 font-semibold block">Visit Count</label>
            <input
              type="text"
              value="Auto-incremented"
              disabled
              className="input-glass w-full px-3.5 py-2.5 rounded-xl text-slate-400 opacity-75"
            />
          </div>
        </div>

        {role === "patient" ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[#4A5450] font-semibold block">Doctor ID *</label>
              <input
                type="text"
                required
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                placeholder="e.g., DOC-ORTHO-1"
                className="input-glass w-full px-3.5 py-2.5 rounded-xl font-mono text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[#4A5450] font-semibold block">Specialist Type</label>
              <input
                type="text"
                value={specialistType}
                onChange={(e) => setSpecialistType(e.target.value)}
                placeholder="Defaults to Doctor specialty"
                className="input-glass w-full px-3.5 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[#3A6870] font-semibold block">
                {role === "worker" ? "Mapped Doctor ID (Auto)" : "Doctor ID (Auto)"}
              </label>
              <input
                type="text"
                value={staffDoctorId || ""}
                disabled
                className="input-glass w-full px-3.5 py-2.5 rounded-xl font-mono text-[#3A6870] font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[#3A6870] font-semibold block">Specialist Type (Auto)</label>
              <input
                type="text"
                value={staffSpecialistType || ""}
                disabled
                className="input-glass w-full px-3.5 py-2.5 rounded-xl text-[#3A6870] font-semibold"
              />
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label className="text-[#4A5450] font-semibold block">Disease / Diagnosis *</label>
          <input
            type="text"
            required
            value={disease}
            onChange={(e) => setDisease(e.target.value)}
            placeholder="e.g., Lumbar Strain"
            className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[#4A5450] font-semibold block">Prescription *</label>
          <textarea
            required
            rows={2}
            value={prescription}
            onChange={(e) => setPrescription(e.target.value)}
            placeholder="Medication name and clinical instructions"
            className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[#4A5450] font-semibold block">Dosage *</label>
            <input
              type="text"
              required
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="e.g., 1 tab twice daily"
              className="input-glass w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[#4A5450] font-semibold block">Active Duration *</label>
            <input
              type="text"
              required
              value={activeDuration}
              onChange={(e) => setActiveDuration(e.target.value)}
              placeholder="e.g., 14 days"
              className="input-glass w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[#4A5450] font-semibold block">Scan / Report Image Upload</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setScanFile(e.target.files?.[0] || null)}
            className="block w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-[#E4EAE8] file:bg-[#EAF3F4] file:text-slate-700 file:font-semibold hover:file:bg-white/10"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full py-3 rounded-xl text-sm disabled:opacity-50"
        >
          {submitting ? "Saving Record..." : "Save Medical Record"}
        </button>
      </form>
    </div>
  );
}