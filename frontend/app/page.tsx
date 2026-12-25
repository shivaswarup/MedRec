"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useLanguage, LanguageSwitcher } from "@/components/LanguageContext";
import SimplePatientHome from "@/components/SimplePatientHome";
import LivePulseBanner from "@/components/LivePulseBanner";
import SpecialistVisitChart, { VisitSummaryItem } from "@/components/SpecialistVisitChart";
import VitalsTrendChart from "@/components/VitalsTrendChart";
import AddRecordModal from "@/components/AddRecordModal";
import AddVitalsForm from "@/components/AddVitalsForm";
import ProfileAndRemapCard, { CurrentUser } from "@/components/ProfileAndRemapCard";
import ConsentAndIntakePanel from "@/components/ConsentAndIntakePanel";
import QRScannerModal from "@/components/QRScannerModal";
import CommandPalette, { QuickAction } from "@/components/CommandPalette";
import PastTreatmentsPanel from "@/components/PastTreatmentsPanel";
import ConsentManagerPanel from "@/components/ConsentManagerPanel";
import TreatedPatientsDirectory from "@/components/TreatedPatientsDirectory";
import { PatientSummaryCard, PatientPastRecordsPanel } from "@/components/PatientDashboardCards";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type PatientDemo = {
  patient_id: string;
  name: string;
  age: number;
  address: string;
  phone_number: string;
};

type MedicalRecord = {
  id: number;
  pid: string;
  specialist_type: string;
  disease: string;
  visit_count: number;
  prescription: string;
  doctor_id: string | null;
  attribution: string;
  dosage: string;
  scan_image_url: string;
  active_duration: string;
  created_at: string;
};

type VitalRecord = {
  id: number;
  pid: string;
  recorded_by_id: string | null;
  doctor_id: string | null;
  attribution: string;
  bp: string;
  pulse_rate: number;
  spo2: number;
  other_vitals: string;
  recorded_at: string;
};

type PatientPayload = {
  patient: PatientDemo;
  visit_summary: VisitSummaryItem[];
  medical_records: MedicalRecord[];
  patient_vitals: VitalRecord[];
  isolated_to_specialty: string | null;
};

type ExtrasPayload = {
  adherence: { id: string; medicine_name: string; meal_timing: string; taken_at: string }[];
  intake: { id: string; category: string; summary: string; created_at: string }[];
  ocr_items?: {
    id: string;
    extracted_text: string;
    confidence: number;
    trust_grade: number;
    abstained: number;
    image_url: string;
    created_at: string;
  }[];
};

type TabKey = "overview" | "records" | "voice" | "profile";

export default function MedRecDashboard() {
  const router = useRouter();
  const { t } = useLanguage();
  const [token, setToken] = useState("");
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [simplePatientMode, setSimplePatientMode] = useState(true);
  const [searchPid, setSearchPid] = useState("PAT-1001");
  const [activePid, setActivePid] = useState("");
  const [patientData, setPatientData] = useState<PatientPayload | null>(null);
  const [extras, setExtras] = useState<ExtrasPayload>({ adherence: [], intake: [], ocr_items: [] });
  const [error, setError] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showMyQR, setShowMyQR] = useState(false);
  const [qrPayload, setQrPayload] = useState("");
  const [qrSecondsLeft, setQrSecondsLeft] = useState(300);
  const [showScanner, setShowScanner] = useState(false);
  const [showCmd, setShowCmd] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [recordQuery, setRecordQuery] = useState("");
  const [chartSpecialty, setChartSpecialty] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? "" : curr));
    }, 4000);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowCmd((prev) => !prev);
      } else if (e.key === "Escape") {
        setShowCmd(false);
        setLightboxUrl(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadUser = useCallback(
    async (tok: string) => {
      let res: Response;
      try {
        res = await fetch(`${API}/api/auth/me`, {
        headers: { Authorization: `Bearer ${tok}` },
        });
      } catch {
        setError(`Cannot reach backend at ${API}. Make sure FastAPI is running on port 8000.`);
        return;
      }
      if (!res.ok) {
        localStorage.removeItem("pulsevault_token");
        router.replace("/login");
        return;
      }
      const data = await res.json();
      setUser(data.user);
      if (data.user.role === "patient") {
        setActivePid(data.user.id);
      } else {
        if (data.user.role === "patient") setActivePid((prev) => prev || "PAT-1001");
      }
    },
    [router]
  );

  const refreshConnectedDoctors = useCallback(async (tok: string, pid: string) => {
    if (!tok || !pid) return;
    try {
      const res = await fetch(`${API}/api/patients/${encodeURIComponent(pid)}/doctors`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.doctors ?? data.items ?? []);
      setConnectedDoctors(list);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const loadPatient = useCallback(async (tok: string, pidToFetch: string) => {
    if (!tok || !pidToFetch) return;
    setError("");
    let pRes: Response, eRes: Response;
    try {
      [pRes, eRes] = await Promise.all([
      fetch(`${API}/api/patients/${encodeURIComponent(pidToFetch)}`, {
        headers: { Authorization: `Bearer ${tok}` },
      }),
      fetch(`${API}/api/patients/${encodeURIComponent(pidToFetch)}/extras`, {
        headers: { Authorization: `Bearer ${tok}` },
      }),
      ]);
    } catch {
      setError(`Cannot reach backend at ${API}. Make sure FastAPI is running on port 8000.`);
      return;
    }
    const pData = await pRes.json();
    if (!pRes.ok) {
      setPatientData(null);
      setError(pData.detail || "Unable to load patient record.");
      return;
    }
    setPatientData(pData);
    if (eRes.ok) setExtras(await eRes.json());
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("pulsevault_token");
    if (!saved) {
      router.replace("/login");
      return;
    }
    setToken(saved);
    loadUser(saved);
  }, [router, loadUser]);

  const [doctorPatients, setDoctorPatients] = useState<Array<{ patient_id: string; name?: string; history_period?: string; expires_at?: string }>>([]);

  useEffect(() => {
    if (!token || !user || (user.role !== "doctor" && user.role !== "worker")) return;
    const targetDocId = user.role === "doctor" ? user.id : user.mapped_doctor_id;
    if (!targetDocId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API}/api/doctors/${encodeURIComponent(targetDocId)}/patients`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.patients ?? []);
        if (cancelled) return;
        setDoctorPatients(list);
        if (list.length > 0) {
          const firstPid = String(list[0].patient_id || list[0].id || "").toUpperCase();
          if (firstPid) {
            setSearchPid((prev) => (prev && list.some((item: any) => String(item.patient_id || item.id || "").toUpperCase() === String(prev).toUpperCase()) ? prev : firstPid));
            setActivePid((prev) => (prev && list.some((item: any) => String(item.patient_id || item.id || "").toUpperCase() === String(prev).toUpperCase()) ? prev : firstPid));
          }
        }
      } catch {
        // Ignore transient network errors on initial doctor list fetch
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, user, setActivePid]);

  useEffect(() => {
    if (token && user && activePid) {
      loadPatient(token, activePid);
    }
  }, [token, user, activePid, loadPatient]);

  const fetchQrToken = useCallback(async () => {
    if (!token || user?.role !== "patient") return;
    const res = await fetch(`${API}/api/qr/token`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setQrPayload(data.qr_payload);
      setQrSecondsLeft(data.ttl_seconds || 300);
    }
  }, [token, user?.role]);

  useEffect(() => {
    if (!showMyQR) return;
    fetchQrToken();
    const timer = setInterval(() => {
      setQrSecondsLeft((prev) => {
        if (prev <= 1) {
          fetchQrToken();
          return 300;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [showMyQR, fetchQrToken]);

  const handleExportFhir = useCallback(async () => {
    if (!activePid) return;
    const res = await fetch(`${API}/api/patients/${encodeURIComponent(activePid)}/fhir`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MedRec-${activePid}-fhir.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported FHIR JSON bundle for ${activePid}.`);
  }, [activePid, token, notify]);

  const [connectedDoctors, setConnectedDoctors] = useState<Array<{ doctor_id: string; name?: string; specialist_type?: string; expires_at?: string }>>([]);
  const handleQrScan = async (rawText: string) => {
    setShowScanner(false);
    if (!user) return;

    let scannedId = "";
    if (rawText.trim().startsWith("PVQR:")) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);
      let res: Response;
      try {
        res = await fetch(`${API}/api/qr/resolve`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ qr_payload: rawText.trim() }),
          signal: controller.signal,
        });
      } catch {
        notify(`Could not reach backend (${API}). Check FastAPI on port 8000 & CORS.`);
        return;
      } finally {
        window.clearTimeout(timer);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.detail || "QR code expired or invalid.");
        return;
      }
      scannedId = String(data.target_id || "").toUpperCase();
    } else {
      const match = rawText.toUpperCase().match(/(PAT|DOC|PHARM|WRK)-[A-Z0-9-]+/);
      scannedId = match ? match[0] : rawText.trim().toUpperCase();
    }

    if ((user.role === "doctor" || user.role === "worker") && scannedId.startsWith("PAT-")) {
      setActiveTab("overview");
      setSearchPid(scannedId);
      setActivePid(scannedId);
      notify(`Loaded patient ${scannedId} via QR.`);
      return;
    }
    if (user.role === "patient") {
      notify("Only doctors or clinic staff can scan patient QRs. Use Consent settings to manage access.");
      return;
    }
    if (false && scannedId.startsWith("DOC-")) {
      const docId = scannedId.trim().toUpperCase();
      try {
        const res = await fetch(`${API}/api/access/grant`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ doctor_id: docId, history_period: "6m" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(data.detail || "Grant failed.");
          return;
        }
        notify(`Granted 7-day access to ${docId}.`);
        const uid = user?.id ?? "";
        if (!uid) return;
        await loadPatient(token, uid);
        await refreshConnectedDoctors(token, uid);
        const docRes = await fetch(`${API}/api/patients/${encodeURIComponent(uid)}/doctors`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (docRes.ok) {
          const docData = await docRes.json();
          if (typeof setConnectedDoctors === "function") {
            setConnectedDoctors(Array.isArray(docData) ? docData : (docData.doctors ?? []));
          }
        }
      } catch {
        notify(`Could not reach backend at ${API}.`);
      }
      return;
    }
    notify(`Scanned "${scannedId}" — not a valid target ID for ${user.role}.`);
  };

  const handleDownloadQr = async () => {
    if (!qrPayload || !user) return;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(qrPayload)}`;
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `MedRec-${user.id}-qr.png`;
      a.click();
      URL.revokeObjectURL(url);
      notify("Downloaded live 5-minute QR image.");
    } catch {
      window.open(qrUrl, "_blank");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("pulsevault_token");
    router.replace("/login");
  };

  const filteredRecords = useMemo(() => {
    if (!patientData) return [];
    return patientData.medical_records.filter((r) => {
      const matchesSpec = !chartSpecialty || r.specialist_type === chartSpecialty;
      const q = recordQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        r.disease.toLowerCase().includes(q) ||
        r.prescription.toLowerCase().includes(q) ||
        r.specialist_type.toLowerCase().includes(q);
      return matchesSpec && matchesQuery;
    });
  }, [patientData, chartSpecialty, recordQuery]);

  const cmdActions: QuickAction[] = useMemo(() => {
    if (!user) return [];
    const list: QuickAction[] = [
      ...(user.role === "doctor" ? [{ id: "qr-scan", label: "Open Camera QR Scanner", shortcut: "QR", run: () => setShowScanner(true) }] : []),
      { id: "my-qr", label: "Show My Rotating 5-Min QR", run: () => setShowMyQR(true) },
      { id: "tab-overview", label: "Go to Overview & Analytics", run: () => setActiveTab("overview") },
      { id: "tab-records", label: "Go to Records & Vitals", run: () => setActiveTab("records") },
      { id: "tab-profile", label: "Go to Profile & Settings", run: () => setActiveTab("profile") },
    ];
    if (user.role === "patient") {
      list.push({ id: "tab-voice", label: "Open Voice Assistant & Consent", run: () => setActiveTab("voice") });
    }
    if (patientData && user.role !== "worker") {
      list.push({ id: "add-rec", label: "Add New Medical Record", run: () => setShowAddModal(true) });
      list.push({ id: "fhir", label: "Export FHIR JSON Bundle", run: handleExportFhir });
    }
    if (user.role === "doctor" || user.role === "worker") {
      list.push({ id: "p1", label: "Load Patient PAT-1001", run: () => { setSearchPid("PAT-1001"); setActivePid("PAT-1001"); } });
      list.push({ id: "p2", label: "Load Patient PAT-1002", run: () => { setSearchPid("PAT-1002"); setActivePid("PAT-1002"); } });
    }
    return list;
  }, [user, patientData, handleExportFhir]);

  if (!user || !token) {
    return (
      <main className="min-h-screen bg-[#f6f4ee] dark:bg-[#121514] flex items-center justify-center text-base font-medium text-[#525855]">
        Opening MedRec...
      </main>
    );
  }

  const staffDoctorId = user.role === "doctor" ? user.id : user.mapped_doctor_id;
    const totalVisits = patientData?.visit_summary.reduce((acc, v) => acc + v.visits, 0) || 0;
  const latestVital = patientData?.patient_vitals[0];

  const readLatestPrescriptionAloud = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const recs: any[] =
      (patientData as any)?.medical_records ||
      (patientData as any)?.records ||
      [];
    const latest = recs[0];
    const spoken = latest
      ? `Latest visit with ${latest.specialist_type || "doctor"}. Diagnosis: ${
          latest.diagnosis || "not listed"
        }. Medicine: ${latest.prescription || "none recorded"}.`
      : `Hello ${user?.name || "patient"}. You have ${totalVisits} recorded clinic visits. Tap Show My QR Card to share your records with your doctor.`;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(spoken);
    const savedLang = typeof window !== "undefined" ? localStorage.getItem("lang") || localStorage.getItem("maitri_lang") : "en";
    utter.lang = savedLang === "hi" ? "hi-IN" : savedLang === "te" ? "te-IN" : "en-IN";
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  return (
    <main className="min-h-screen bg-[#f6f4ee] dark:bg-[#121514] p-3 sm:p-6 relative overflow-x-hidden">
<div className="relative z-10 max-w-6xl mx-auto space-y-6">
        {/* Clean White Top Navbar */}
        <header className="bg-white dark:bg-[#1a1f1d] rounded-xl border border-[#d6d1c4] dark:border-[#2c3431] px-4 sm:px-6 py-4 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <img src="/medrec-logo.png" alt="MedRec" className="w-11 h-11 rounded-full object-cover shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-[#181a19] dark:text-[#f2f1ec]">
                MedRec
                </h1>
                <span className="px-2.5 py-0.5 rounded bg-[#e8f2ef] dark:bg-[#1f332e] border border-[#bfd8d0] dark:border-[#2d4f46] text-xs font-semibold text-[#0f5c4d] dark:text-[#7ad4be] capitalize">
                  {user.role === "worker" ? "Clinic Helper" : user.role}
                </span>
              </div>
              <p className="text-sm text-[#525855] dark:text-[#a8b0ac] mt-0.5">
                <span className="text-[#181a19] dark:text-[#f2f1ec] font-semibold">{user.name}</span>{" "}
                <span className="font-mono text-xs bg-[#f6f4ee] dark:bg-[#121514] px-1.5 py-0.5 rounded border border-[#d6d1c4] dark:border-[#2c3431]">
                  {user.id}
                </span>
                {user.specialist_type ? ` ? ${user.specialist_type}` : ""}
                {user.hospital ? ` ? ${user.hospital}` : ""}
                {user.mapped_doctor_id ? ` ? Doctor: ${user.mapped_doctor_id}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <LanguageSwitcher />
            {user.role !== "patient" && (
              <button
                type="button"
                onClick={() => setShowCmd(true)}
                className="px-3.5 min-h-[44px] rounded-lg border border-[#d6d1c4] dark:border-[#2c3431] bg-[#f6f4ee] dark:bg-[#121514] text-sm font-semibold text-[#181a19] dark:text-[#f2f1ec] hover:bg-[#e8e3d6]"
              >
                Find Patient
              </button>
            )}
            {user.role === "doctor" && (
              <button type="button" onClick={() => setShowScanner(true)} className="btn-primary px-4 py-2 text-sm">
                {t("scanQr")}
              </button>
            )}
            {user.role === "patient" && (
              <button type="button" onClick={() => setShowMyQR(true)} className="btn-primary px-4 py-2 text-sm">
                {t("myLiveQr")}
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 min-h-[44px] rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100"
            >
              {t("logout")}
            </button>
          </div>
        </header>

        {user.role === "patient" && simplePatientMode ? (
          <SimplePatientHome
            user={user}
            latestVital={latestVital as any}
            latestRecord={((patientData as any)?.medical_records || (patientData as any)?.records || [])[0] || null}
            totalVisits={totalVisits}
            onShowQR={() => setShowMyQR(true)}
            onListen={readLatestPrescriptionAloud}
            onOpenSection={(sec) => {
              setActiveTab(sec as any);
              setSimplePatientMode(false);
            }}
          />
        ) : (
          <>
            {user.role === "patient" && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSimplePatientMode(true)}
                  className="btn-glass px-3.5 py-2 text-sm"
                >
                  ? Back to Simple Home
                </button>
              </div>
            )}
        {/* Pill Navigation + Staff Lookup Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <nav className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-white dark:bg-[#1a1f1d] border border-[#d6d1c4] dark:border-[#2c3431] text-sm">
            {(
              [
                { key: "overview", label: t("tabOverview") },
                { key: "records", label: t("tabRecords") },
                ...(user.role === "patient" ? [{ key: "voice", label: t("tabVoice") }] : []),
                { key: "profile", label: t("tabProfile") },
              ] as { key: TabKey; label: string }[]
            ).map((t) => (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`px-4 py-2 rounded-full font-semibold transition-all ${
                  activeTab === t.key
                    ? "bg-gradient-to-r from-[#1C201E] to-[#2E3532] text-white shadow-md"
                    : "text-slate-500 hover:text-[#2E5D64] hover:bg-[#EAF3F4]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {(user.role === "doctor" || user.role === "worker") && activeTab !== "profile" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setActivePid(searchPid.trim().toUpperCase());
              }}
              className="flex items-center gap-2 bg-white rounded-full p-1.5 pl-4 shadow-sm border border-slate-200/80"
            >
              <input
                type="text"
                value={searchPid}
                onChange={(e) => setSearchPid(e.target.value)}
                placeholder="Patient ID (PAT-1001)"
                className="bg-transparent text-xs font-mono text-slate-800 dark:text-slate-100 outline-none w-36 md:w-44"
              />
              <button type="submit" className="btn-primary px-4 py-1.5 text-xs">
                Load
              </button>
            </form>
          )}
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-600 font-semibold">
            {error}
          </div>
        )}

        {activeTab === "profile" ? (
          <div className="animate-fade-up">
            <ProfileAndRemapCard
              token={token}
              user={user}
              onUserUpdated={async (newToken) => {
                const activeTok = newToken || token;
                if (newToken) {
                  localStorage.setItem("pulsevault_token", newToken);
                  setToken(newToken);
                }
                await loadUser(activeTok);
                if (activePid) await loadPatient(activeTok, activePid);
                notify("Profile settings updated.");
              }}
            />
          </div>
        ) : (
          patientData && (
            <div className="space-y-6 animate-fade-up">
              
              

              {/* Sweeping Wave Hero Telemetry Banner */}
              <LivePulseBanner
                patientName={patientData.patient.name}
                patientId={patientData.patient.patient_id}
                age={patientData.patient.age}
                bp={latestVital?.bp || "120/80"}
                bpm={latestVital?.pulse_rate || 74}
                spo2={latestVital?.spo2 || 99}
                onAddRecord={user?.role !== "worker" ? () => setShowAddModal(true) : undefined}
                onExportFhir={user?.role !== "worker" ? handleExportFhir : undefined}
              />

      {user && (user.role === "doctor" || user.role === "worker") && (
        <div className="mb-4">
          <TreatedPatientsDirectory
            token={token}
            apiBase={API}
            doctorId={(user.role === "doctor" ? user.id : user.mapped_doctor_id) ?? undefined}
            activePid={activePid}
            onSelectPatient={(pid) => {
              setSearchPid(pid);
              setActivePid(pid);
            }}
          />
        </div>
      )}

      {user && user.role === "patient" && (
        <div className="mb-4">
          <PatientSummaryCard token={token} apiBase={API} patientId={user.id} />
        </div>
      )}

              {user?.role === "patient" && (
                <ConsentManagerPanel
                  role="patient"
                  activePatientId={patientData.patient.patient_id}
                />
              )}

              <PastTreatmentsPanel records={patientData.medical_records ?? []} />

              {/* Clean White KPI Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                  onClick={() => setActiveTab("overview")}
                  className="glass-panel glass-panel-hover cursor-pointer p-5 space-y-1"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#3A6870]">{t("totalVisits")}</span>
                  <p className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">{totalVisits}</p>
                  <span className="text-xs text-slate-500">
                    {patientData.visit_summary.length} {t("activeDepartments")}
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab("records")}
                  className="glass-panel glass-panel-hover cursor-pointer p-5 space-y-1"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#4F8D96]">{t("authorizedRecords")}</span>
                  <p className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">{patientData.medical_records.length}</p>
                  <span className="text-xs text-slate-500">
                    {patientData.isolated_to_specialty || t("allSpecialties")}
                  </span>
                </div>

                <div
                  onClick={() => setActiveTab("records")}
                  className="glass-panel glass-panel-hover cursor-pointer p-5 space-y-1"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">{t("latestVitals")}</span>
                  <p className="text-2xl font-extrabold font-mono text-slate-900 dark:text-slate-100">
                    {latestVital ? latestVital.bp : "—"}
                  </p>
                  <span className="text-xs text-slate-500">
                    {latestVital ? `${latestVital.pulse_rate} BPM · ${latestVital.spo2}%` : t("noVitalsYet")}
                  </span>
                </div>

                <div className="glass-panel glass-panel-hover p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">{t("contactLocation")}</span>
                  <p className="text-sm font-mono font-bold text-slate-900 dark:text-slate-100 truncate">
                    {patientData.patient.phone_number}
                  </p>
                  <span className="text-xs text-slate-500 block truncate">
                    {patientData.patient.address}
                  </span>
                </div>
              </div>

              {/* TAB 1: OVERVIEW */}
              {activeTab === "overview" && (
                <div className="space-y-6">

</div>
              )}

              {/* TAB 2: RECORDS & VITALS */}
              {activeTab === "records" && (
                <div className="space-y-6">
                  {user.role !== "patient" && (
                    <AddVitalsForm
                      token={token}
                      pid={patientData.patient.patient_id}
                      onSaved={() => {
                        loadPatient(token, patientData.patient.patient_id);
                        notify("Vitals recorded.");
                      }}
                    />
                  )}

                  {extras.ocr_items && extras.ocr_items.length > 0 && (
                    <section className="glass-panel p-6 space-y-3">
                      <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">OCR Prescription Verification Queue</h3>
                      {extras.ocr_items.map((o) => (
                        <div
                          key={o.id}
                          className={`rounded-2xl border p-4 flex flex-wrap justify-between items-center gap-3 text-xs ${
                            o.abstained
                              ? "border-rose-200 bg-rose-50"
                              : "border-slate-200 bg-[#F8FAFC]"
                          }`}
                        >
                          <div>
                            <p className="font-semibold text-sm text-slate-800 dark:text-slate-100">{o.extracted_text}</p>
                            <p className="text-slate-500 mt-0.5">
                              Confidence: {Math.round(o.confidence * 100)}% · Trust Grade: {o.trust_grade}/6{" "}
                              {o.trust_grade >= 6 && <span className="text-blue-700 font-bold">(Verified)</span>}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            {o.image_url && (
                              <button onClick={() => setLightboxUrl(o.image_url)} className="btn-glass px-3 py-1.5 text-[#2E5D64] font-semibold">
                                Preview Slip
                              </button>
                            )}
                            {user.role === "doctor" && o.trust_grade < 6 && (
                              <button
                                onClick={async () => {
                                  await fetch(`${API}/api/ocr/${o.id}/verify`, {
                                    method: "POST",
                                    headers: { Authorization: `Bearer ${token}` },
                                  });
                                  loadPatient(token, patientData.patient.patient_id);
                                  notify("OCR slip verified (Trust Grade 6/6).");
                                }}
                                className="btn-primary px-3.5 py-1.5"
                              >
                                1-Click Verify
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </section>
                  )}

                  <section className="glass-panel p-6 space-y-4">
                    <div className="flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{t("medicalRecordsTitle")}</h2>
                        {patientData.isolated_to_specialty ? (
                          <p className="text-xs text-amber-600 font-medium">
                            Specialty Isolation Active: <strong>{patientData.isolated_to_specialty}</strong> only (Peer IDs masked).
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500">{t("medicalRecordsSub")}</p>
                        )}
                      </div>
                      {user.role !== "worker" && (<button onClick={() => setShowAddModal(true)} className="btn-primary px-4 py-2 text-xs">{t("addRecordShort")}</button>)}
                    </div>

                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        type="text"
                        value={recordQuery}
                        onChange={(e) => setRecordQuery(e.target.value)}
                        placeholder={t("searchRecordsPlaceholder")}
                        className="input-glass flex-1 min-w-[220px] px-4 py-2.5 text-xs"
                      />
                      {chartSpecialty && (
                        <button
                          onClick={() => setChartSpecialty(null)}
                          className="px-3 py-2 rounded-full bg-[#EAF3F4] text-[#2E5D64] text-xs font-bold"
                        >
                          {chartSpecialty} ✕
                        </button>
                      )}
                    </div>

                    {filteredRecords.length === 0 ? (
                      <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-8 text-center text-sm text-slate-400">{t("noMatchingRecords")}</div>
                    ) : (
                      <div className="space-y-3">
                        {filteredRecords.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-2xl border border-slate-200 border-l-4 border-l-[#6BA7B0] bg-[#F8FAFC] p-5 space-y-3 hover:border-indigo-300 hover:bg-white transition-all"
                          >
                            <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-slate-200/70">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2.5 py-1 rounded-full bg-[#EAF3F4] border border-[#D6E6E8] text-[#2E5D64] text-[11px] font-bold">
                                  {r.specialist_type}
                                </span>
                                <span className="px-2.5 py-1 rounded-full bg-slate-200/70 text-slate-600 text-[11px] font-mono">
                                  Visit #{r.visit_count}
                                </span>
                                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{r.disease}</h3>
                              </div>
                              <span className="text-xs font-mono text-slate-400">{r.created_at}</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                              <div>
                                <span className="text-slate-400 block mb-0.5">Prescription</span>
                                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{r.prescription}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block mb-0.5">Dosage</span>
                                <span className="text-sm text-slate-700">{r.dosage}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 block mb-0.5">Active Duration</span>
                                <span className="text-sm font-semibold text-[#3A6870]">{r.active_duration}</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap justify-between items-center pt-2 text-xs text-slate-500">
                              <span>
                                Attribution:{" "}
                                <strong className={r.doctor_id ? "text-blue-700 font-mono" : "text-amber-600"}>
                                  {r.attribution}
                                </strong>
                              </span>
                              {r.scan_image_url && (
                                <button
                                  onClick={() => setLightboxUrl(r.scan_image_url)}
                                  className="text-[#3A6870] hover:text-indigo-800 font-semibold underline underline-offset-4"
                                >
                                  Preview Scan Image
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <VitalsTrendChart vitals={patientData.patient_vitals} />

                  <section className="glass-panel p-6 space-y-4">
                    <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{t("vitalsHistoryTitle")}</h2>
                    {patientData.patient_vitals.length === 0 ? (
                      <p className="text-xs text-slate-400">No vitals recorded yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {patientData.patient_vitals.map((v) => (
                          <div key={v.id} className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-1.5">
                            <div className="flex justify-between items-center font-mono">
                              <span className="text-sm font-bold text-[#3A6870]">
                                {v.bp} · {v.pulse_rate} BPM · {v.spo2}%
                              </span>
                              <span className="text-[11px] text-slate-400">{v.recorded_at}</span>
                            </div>
                            {v.other_vitals && <p className="text-slate-600">{v.other_vitals}</p>}
                            <p className="text-[11px] text-slate-400">Recorded by: {v.attribution}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 3: VOICE, OCR & CONSENT */}
              {activeTab === "voice" && user.role === "patient" && (
                <ConsentAndIntakePanel
                  token={token}
                  patientId={user.id}
                  onUpdated={() => loadPatient(token, user.id)}
                />
              )}
            </div>
          )
        )}

          </>
        )}

        {/* Modals */}
        {showAddModal && patientData && user.role !== "worker" && (
          <AddRecordModal
            token={token}
            role={user.role}
            pid={patientData.patient.patient_id}
            staffSpecialistType={user.specialist_type}
            staffDoctorId={staffDoctorId}
            onClose={() => setShowAddModal(false)}
            onSaved={() => {
              loadPatient(token, patientData.patient.patient_id);
              notify("Medical record saved.");
            }}
          />
        )}

        {showScanner && user?.role === "doctor" && (
          <QRScannerModal onScan={handleQrScan} onClose={() => setShowScanner(false)} />
        )}

        <CommandPalette open={showCmd} onClose={() => setShowCmd(false)} actions={cmdActions} />

        {user.role === "patient" && showMyQR && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="animate-fade-up glass-panel p-6 max-w-sm w-full space-y-4 text-center">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100">My Live Rotating QR</h3>
                <button onClick={() => setShowMyQR(false)} className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-100">
                  Close
                </button>
              </div>
              <div className="bg-white p-4 rounded-2xl inline-block border border-slate-200 shadow-sm">
                {qrPayload ? (
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrPayload)}`}
                    alt="Expiring MedRec QR"
                    className="w-52 h-52"
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
                    Generating secure QR...
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <p className="text-base font-mono font-bold tracking-wider text-[#3A6870]">{user.id}</p>
                <div className="flex items-center justify-center gap-2 text-xs">
                  <span className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-mono font-semibold">
                    Expires in {String(Math.floor(qrSecondsLeft / 60)).padStart(2, "0")}:
                    {String(qrSecondsLeft % 60).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={fetchQrToken}
                    className="btn-glass px-3 py-1 text-[11px] font-semibold text-[#2E5D64]"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    disabled={!qrPayload}
                    className="btn-primary px-3 py-1 text-[11px] disabled:opacity-50"
                  >
                    Download QR
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {lightboxUrl && (
          <div
            onClick={() => setLightboxUrl(null)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <div className="animate-fade-up glass-panel max-w-3xl w-full p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-[#3A6870]">Scan / Prescription Preview</span>
                <button onClick={() => setLightboxUrl(null)} className="text-slate-500 hover:text-slate-800 dark:text-slate-100">Close</button>
              </div>
              <img src={lightboxUrl} alt="Medical Scan" className="max-h-[75vh] w-full object-contain rounded-2xl bg-slate-100" />
            </div>
          </div>
        )}

        {toast && (
          <div className="animate-fade-up fixed bottom-6 right-6 z-50 bg-white rounded-2xl border border-[#C7DCE0] px-4 py-3 text-xs font-bold text-[#2E5D64] shadow-xl">
            ✓ {toast}
          </div>
        )}
      </div>
    
      {user && user.role === "patient" && (
        <PatientPastRecordsPanel token={token} apiBase={API} patientId={user.id} />
      )}
</main>
  );
}
