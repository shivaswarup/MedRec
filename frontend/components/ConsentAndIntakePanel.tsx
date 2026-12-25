"use client";

import { useEffect, useState, useCallback, useRef } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type ConnectedDoc = {
  doctor_id: string;
  name: string;
  specialist_type: string;
  history_period: string;
  days_left: number;
  is_expired: boolean;
};

type AuditLog = {
  id: string;
  doctor_name: string;
  specialist_type: string;
  action: string;
  accessed_at: string;
};

export default function ConsentAndIntakePanel({
  token,
  patientId,
  onUpdated,
}: {
  token: string;
  patientId: string;
  onUpdated: () => void;
}) {
  const [doctors, setDoctors] = useState<ConnectedDoc[]>([]);
  const [selectedDoctorDept, setSelectedDoctorDept] = useState("General Physician");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [docIdInput, setDocIdInput] = useState("");
  const [period, setPeriod] = useState<"30d" | "6m" | "1y" | "all">("6m");
  const [transcript, setTranscript] = useState("");
  const [voiceLang, setVoiceLang] = useState("en-IN");
  const [listening, setListening] = useState(false);
  const [ocrText, setOcrText] = useState("");
  const [ocrConfidence, setOcrConfidence] = useState("0.85");
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  const loadConsentData = useCallback(async () => {
    const [dRes, lRes] = await Promise.all([
      fetch(`${API}/api/patients/${patientId}/doctors`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API}/api/patients/${patientId}/audit-logs`, { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    if (dRes.ok) setDoctors(await dRes.json());
    if (lRes.ok) setLogs(await lRes.json());
  }, [token, patientId]);

  useEffect(() => {
    loadConsentData();
    return () => {
      recognitionRef.current?.stop();
    };
  }, [loadConsentData]);

  const toggleVoiceAssistant = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMsg("Voice Assistant requires Chrome or Edge (Web Speech API not supported in this browser).");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onstart = () => {
      setListening(true);
      setMsg("Voice Assistant listening... Speak your symptoms or updates.");
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        setTranscript((prev) => (prev ? `${prev} ${spoken}` : spoken));
        setMsg(`Captured voice note: "${spoken}"`);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setMsg("Voice recognition stopped or microphone permission denied.");
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docIdInput.trim()) return;
    setMsg("");
    const res = await fetch(`${API}/api/access/grant`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ doctor_id: docIdInput.trim().toUpperCase(), history_period: period }),
    });
    const data = await res.json();
    if (res.ok) {
      setMsg(`Granted 7-day access (${period}) to ${data.doctor_id}.`);
      setDocIdInput("");
      loadConsentData();
    } else {
      setMsg(data.detail || "Failed to grant access.");
    }
  };

  const handleRevoke = async (doctorId: string) => {
    await fetch(`${API}/api/patients/${patientId}/doctors/${doctorId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    setMsg(`Revoked access for ${doctorId}.`);
    loadConsentData();
  };

  const handleIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transcript.trim()) return;
    setMsg("");
    const res = await fetch(`${API}/api/intake/smart`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ transcript: transcript.trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      setTranscript("");
      setMsg(`Pre-visit intake structured under [${data.category}] and saved.`);
      onUpdated();
    }
  };

  const handleOcrUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ocrText.trim()) return;
    const fd = new FormData();
    fd.append("patient_id", patientId);
    fd.append("extracted_text", ocrText.trim());
    fd.append("confidence", ocrConfidence);
    if (ocrFile) fd.append("file", ocrFile);

    const res = await fetch(`${API}/api/ocr/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const data = await res.json();
    if (res.ok) {
      setOcrText("");
      setOcrFile(null);
      setMsg(
        data.status === "abstained"
          ? "OCR confidence < 70% — flagged as ABSTAINED for Doctor 1-click verification."
          : "OCR prescription uploaded for Doctor verification."
      );
      onUpdated();
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-2xl border border-[#C7DCE0] bg-[#EAF3F4] px-4 py-3 text-xs text-[#3A6870] font-semibold">
          ✓ {msg}
        </div>
      )}

      {/* Voice Assistant + AI Smart Pre-Visit Intake */}
      <form onSubmit={handleIntake} className="glass-panel rounded-3xl p-6 space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1C201E]">Voice Assistant &amp; Smart Intake</h2>
            <p className="text-slate-400 mt-0.5">
              Speak or type how you feel, missed medicines, or questions for your doctor.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value)}
              className="input-glass px-3 py-2 rounded-xl text-xs font-semibold"
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hindi</option>
              <option value="te-IN">Telugu</option>
            </select>
            <button
              type="button"
              onClick={toggleVoiceAssistant}
              className={`px-4 py-2 rounded-xl font-bold transition ${
                listening
                  ? "bg-rose-500/20 border border-rose-400 text-rose-600 animate-pulse"
                  : "btn-glass text-[#3A6870]"
              }`}
            >
              {listening ? "● Stop Listening" : "Start Voice"}
            </button>
          </div>
        </div>

                <div className="mb-2">
          <label className="block text-xs font-semibold mb-1">
            Select Doctor / Department for this note
          </label>
          <select
            value={selectedDoctorDept}
            onChange={(e) => setSelectedDoctorDept(e.target.value)}
            className="w-full sm:w-72 px-3 py-2 text-sm"
          >
            <option value="General Physician">General Physician</option>
            <option value="Cardiology">Cardiology</option>
            <option value="Dermatology">Dermatology</option>
            <option value="Pediatrics">Pediatrics</option>
            <option value="Orthopedics">Orthopedics</option>
            <option value="Gynecology">Gynecology</option>
          </select>
        </div>
<textarea
          rows={3}
          required
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="Tap Start Voice or type your symptoms here..."
          className="input-glass w-full px-4 py-3 rounded-2xl text-sm"
        />

        <button type="submit" className="btn-primary px-5 py-2.5 rounded-xl text-xs">
          Save Note for Doctor
        </button>
      </form>

      {/* Upload Old Paper Prescription */}
      <form onSubmit={handleOcrUpload} className="glass-panel rounded-3xl p-6 space-y-4 text-xs">
        <div>
          <h2 className="text-lg font-bold text-[#8A6D3B]">Upload Old Paper Prescription</h2>
          <p className="text-slate-400 mt-0.5">
            Take a photo or upload an old paper prescription slip to keep it saved here.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="Medicine names or notes from the slip (optional)"
            className="input-glass md:col-span-2 px-4 py-2.5 rounded-xl text-sm"
          />
          <input
            type="number"
            step="0.05"
            min="0.1"
            max="1.0"
            value={ocrConfidence}
            onChange={(e) => setOcrConfidence(e.target.value)}
            title="Confidence (< 0.70 triggers abstention)"
            className="input-glass px-4 py-2.5 rounded-xl text-sm font-mono"
          />
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3">
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
            className="text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-[#E4EAE8] file:bg-[#EAF3F4] file:text-slate-700 file:font-semibold hover:file:bg-white/10"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#F9F5EC] border border-[#E8DEC8] text-[#8A6D3B] font-bold hover:bg-amber-400/25 transition"
          >
            Save Paper Prescription
          </button>
        </div>
      </form>

      {/* 7-Day Doctor Consent & Audit Logs */}
      <section className="glass-panel rounded-3xl p-6 space-y-5 text-xs">
        <div>
          <h2 className="text-lg font-bold text-[#3A6870]">7-Day Doctor Consent &amp; Audit Logs</h2>
          <p className="text-slate-400 mt-0.5">
            Doctors cannot view your records without active 7-day consent. Grant or revoke anytime.
          </p>
        </div>

        <form onSubmit={handleGrant} className="flex flex-wrap gap-2.5">
          <input
            type="text"
            required
            value={docIdInput}
            onChange={(e) => setDocIdInput(e.target.value)}
            placeholder="Doctor ID (e.g., DOC-ORTHO-1)"
            className="input-glass flex-1 min-w-[180px] px-4 py-2.5 rounded-xl text-sm font-mono"
          />
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as "30d" | "6m" | "1y" | "all")}
            className="input-glass px-3.5 py-2.5 rounded-xl text-xs font-semibold"
          >
            <option value="30d">Last 30 Days</option>
            <option value="6m">Last 6 Months</option>
            <option value="1y">Last 1 Year</option>
            <option value="all">Full History</option>
          </select>
          <button type="submit" className="btn-primary px-5 py-2.5 rounded-xl text-xs">
            Grant 7-Day Access
          </button>
        </form>

        {doctors.length > 0 && (
          <div className="space-y-2.5">
            {doctors.map((d) => (
              <div
                key={d.doctor_id}
                className="rounded-2xl border border-[#E4EAE8] bg-[#F8FAF9] p-4 flex flex-wrap justify-between items-center gap-3"
              >
                <div>
                  <p className="font-bold text-sm text-[#1C201E]">
                    {d.name}{" "}
                    <span className="font-mono text-slate-400 font-normal">({d.doctor_id})</span> —{" "}
                    <span className="text-[#3A6870]">{d.specialist_type}</span>
                  </p>
                  <p className="text-slate-400 mt-0.5">
                    Window: <span className="text-slate-700 font-semibold">{d.history_period}</span> ·{" "}
                    {d.is_expired ? (
                      <span className="text-rose-400 font-bold">Expired</span>
                    ) : (
                      <span className="text-[#3A6870] font-bold">{d.days_left} days left</span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevoke(d.doctor_id)}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 font-semibold hover:bg-rose-500/20 transition"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}

        {logs.length > 0 && (
          <div className="border-t border-[#E4EAE8] pt-4 space-y-2">
            <p className="font-bold text-[#4A5450] uppercase tracking-wider text-[11px]">
              Recent Access Audit Logs
            </p>
            <div className="space-y-1.5">
              {logs.slice(0, 5).map((l) => (
                <div
                  key={l.id}
                  className="rounded-xl bg-[#F8FAF9] border border-[#E4EAE8] px-3.5 py-2 flex flex-wrap justify-between gap-2 text-[#4A5450]"
                >
                  <span>
                    <strong className="text-[#1C201E]">{l.doctor_name}</strong> ({l.specialist_type}) — {l.action}
                  </span>
                  <span className="font-mono text-[11px] text-[#646E6A]">
                    {new Date(l.accessed_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}