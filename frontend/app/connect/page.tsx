"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type DoctorInfo = { id: string; name: string; specialization: string; hospital: string };
type PharmacyInfo = { id: string; name: string; shop_name: string };

export default function ConnectPage() {
  const router = useRouter();
  const [doctorId, setDoctorId] = useState("");
  const [pharmacyId, setPharmacyId] = useState("");
  const [doctor, setDoctor] = useState<DoctorInfo | null>(null);
  const [pharmacy, setPharmacy] = useState<PharmacyInfo | null>(null);
  const [user, setUser] = useState<{ role: string; name: string; patient_id?: string } | null>(null);
  const [period, setPeriod] = useState<"30d" | "6m" | "1y" | "all">("6m");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const docId = params.get("doctor") || "";
    const pharmId = params.get("pharmacy") || "";
    setDoctorId(docId);
    setPharmacyId(pharmId);

    const saved = localStorage.getItem("maitri_user");
    if (saved) setUser(JSON.parse(saved));

    if (docId) {
      fetch(`${API}/api/doctors/${docId}`)
        .then((r) => (r.ok ? r.json() : Promise.reject("Doctor not found")))
        .then(setDoctor)
        .catch(() => setError("Invalid or expired doctor QR code."));
    } else if (pharmId) {
      fetch(`${API}/api/pharmacies/${pharmId}`)
        .then((r) => (r.ok ? r.json() : Promise.reject("Pharmacy not found")))
        .then(setPharmacy)
        .catch(() => setError("Invalid or expired pharmacy QR code."));
    } else {
      setError("No doctor or pharmacy ID found in QR link.");
    }
  }, []);

  const handleGrantDoctor = async () => {
    if (!user?.patient_id || !doctorId) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/access/grant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctor_id: doctorId,
          patient_id: user.patient_id,
          history_period: period,
        }),
      });
      if (!res.ok) {
        setError("Failed to grant access.");
        setSubmitting(false);
        return;
      }
      router.push(`/?mode=intake&patient=${user.patient_id}`);
    } catch {
      setError("Could not reach backend server.");
      setSubmitting(false);
    }
  };

  const handleLinkPharmacy = async () => {
    if (!user?.patient_id || !pharmacyId) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/pharmacy/link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacy_id: pharmacyId,
          patient_id: user.patient_id,
        }),
      });
      if (!res.ok) {
        setError("Failed to link medical shop.");
        setSubmitting(false);
        return;
      }
      router.push(`/?mode=intake&patient=${user.patient_id}`);
    } catch {
      setError("Could not reach backend server.");
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6 font-mono">
      <div className="w-full max-w-md border-2 border-zinc-100 bg-zinc-900 p-6 space-y-6">
        <div className="border-b-2 border-zinc-700 pb-4">
          <h1 className="text-xl font-black">
            {pharmacyId ? "MAITRI SYNC — LINK PHARMACY" : "MAITRI SYNC — ACCESS CONSENT"}
          </h1>
          <p className="text-xs text-zinc-400">
            {pharmacyId
              ? "RECEIVE MEDICINE PHOTOS & MEAL-TIMING REMINDERS"
              : "CONTROL WHAT YOUR DOCTOR CAN VIEW"}
          </p>
        </div>

        {error && (
          <div className="border-2 border-red-500 bg-red-950/50 p-3 text-xs text-red-300 font-bold">
            {error}
          </div>
        )}

        {doctor && (
          <div className="border-2 border-sky-400 bg-zinc-950 p-4 space-y-1">
            <p className="text-xs text-sky-400 font-bold">REQUESTING PHYSICIAN</p>
            <p className="text-lg font-black">{doctor.name}</p>
            <p className="text-xs text-zinc-300">
              {doctor.specialization || "General Practice"} | {doctor.hospital || "OPD Clinic"}
            </p>
          </div>
        )}

        {pharmacy && (
          <div className="border-2 border-sky-400 bg-zinc-950 p-4 space-y-1">
            <p className="text-xs text-sky-400 font-bold">MEDICAL SHOP / PHARMACY</p>
            <p className="text-lg font-black">{pharmacy.shop_name}</p>
            <p className="text-xs text-zinc-300">
              Pharmacist: {pharmacy.name} | ID: {pharmacy.id}
            </p>
          </div>
        )}

        {!user || user.role !== "patient" ? (
          <div className="space-y-3">
            <p className="text-xs text-amber-300">
              Please sign in or register as a <strong>PATIENT</strong> to complete this link.
            </p>
            <button
              onClick={() => {
                if (doctorId) localStorage.setItem("pending_connect_doctor", doctorId);
                if (pharmacyId) localStorage.setItem("pending_connect_pharmacy", pharmacyId);
                router.push("/login");
              }}
              className="w-full py-3 bg-amber-400 text-black font-black text-sm border-2 border-amber-200 hover:bg-amber-300"
            >
              LOGIN / REGISTER AS PATIENT
            </button>
          </div>
        ) : pharmacyId ? (
          <div className="space-y-4">
            <p className="text-xs text-zinc-300">
              Signed in as <strong className="text-white">{user.name}</strong> ({user.patient_id}). Linking allows this medical shop to send you medicine photos and Before/After Food reminders.
            </p>
            <button
              onClick={handleLinkPharmacy}
              disabled={submitting || !pharmacy}
              className="w-full py-3 bg-sky-400 text-black font-black text-sm border-2 border-sky-200 hover:bg-sky-300 disabled:opacity-50"
            >
              {submitting ? "LINKING..." : "LINK TO MEDICAL SHOP"}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-zinc-300">
              Signed in as <strong className="text-white">{user.name}</strong> ({user.patient_id}). Choose how much of your clinical history this doctor can view:
            </p>

            <div className="grid grid-cols-2 gap-3">
              {[
                { id: "30d", label: "LAST 30 DAYS" },
                { id: "6m", label: "LAST 6 MONTHS" },
                { id: "1y", label: "LAST 1 YEAR" },
                { id: "all", label: "ALL HISTORY" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id as "30d" | "6m" | "1y" | "all")}
                  className={`py-3 text-xs font-black border-2 ${
                    period === opt.id
                      ? "bg-sky-400 text-black border-blue-200"
                      : "bg-zinc-950 text-zinc-300 border-zinc-600 hover:border-zinc-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              onClick={handleGrantDoctor}
              disabled={submitting || !doctor}
              className="w-full py-3 bg-zinc-100 text-black font-black text-sm border-2 border-zinc-100 hover:bg-sky-400 disabled:opacity-50"
            >
              {submitting ? "GRANTING ACCESS..." : "GRANT ACCESS & START INTAKE"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}