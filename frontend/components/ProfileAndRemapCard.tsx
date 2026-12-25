"use client";

import { useEffect, useState, useCallback } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export type CurrentUser = {
  id: string;
  role: "patient" | "doctor" | "worker";
  name: string;
  age: number;
  address: string;
  phone_number: string;
  specialist_type: string | null;
  education?: string | null;
  hospital?: string | null;
  mapped_doctor_id: string | null;
  doctor_change_approved: boolean;
};

type MappedWorker = {
  worker_id: string;
  name: string;
  age: number;
  phone_number: string;
  doctor_change_approved: boolean;
};

type DoctorOption = {
  doctor_id: string;
  name: string;
  specialist_type: string;
};

export default function ProfileAndRemapCard({
  token,
  user,
  onUserUpdated,
}: {
  token: string;
  user: CurrentUser;
  onUserUpdated: (newToken?: string) => void;
}) {
  const [name, setName] = useState(user.name);
  const [age, setAge] = useState(String(user.age));
  const [address, setAddress] = useState(user.address);
  const [phone, setPhone] = useState(user.phone_number);
  const [email, setEmail] = useState("");
  const [specialistType, setSpecialistType] = useState(user.specialist_type || "");
  const [education, setEducation] = useState(user.education || "");
  const [hospital, setHospital] = useState(user.hospital || "");
  const [workers, setWorkers] = useState<MappedWorker[]>([]);
  const [assignedDoctors, setAssignedDoctors] = useState<DoctorOption[]>([]);
  const [allDoctors, setAllDoctors] = useState<DoctorOption[]>([]);
  const [activeDoctorId, setActiveDoctorId] = useState(user.mapped_doctor_id || "");
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [manualDoctorId, setManualDoctorId] = useState("");
  const [busyDoctorId, setBusyDoctorId] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    setName(user.name);
    setAge(String(user.age));
    setAddress(user.address);
    setPhone(user.phone_number);
    setSpecialistType(user.specialist_type || "");
    setEducation(user.education || "");
    setHospital(user.hospital || "");
    setActiveDoctorId(user.mapped_doctor_id || "");
  }, [user]);

  const loadWorkers = useCallback(async () => {
    if (user.role !== "doctor") return;
    const res = await fetch(`${API}/api/doctor/workers`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setWorkers(data.workers || []);
    }
  }, [user.role, token]);

  const loadWorkerDoctors = useCallback(async () => {
    if (user.role !== "worker") return;
    const res = await fetch(`${API}/api/worker/doctors`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setAssignedDoctors(data.mapped_doctors || []);
      setAllDoctors(data.all_doctors || []);
      if (data.active_doctor_id) setActiveDoctorId(data.active_doctor_id);
    }
  }, [user.role, token]);

  useEffect(() => {
    loadWorkers();
    loadWorkerDoctors();
    fetch(`${API}/api/profile/email`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.email) setEmail(d.email);
      })
      .catch(() => {});
  }, [loadWorkers, loadWorkerDoctors, token]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("");
    const res = await fetch(`${API}/api/profile`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: name.trim(),
        age: Number(age),
        address: address.trim(),
        phone_number: phone.trim(),
        ...(user.role === "doctor"
          ? {
              specialist_type: specialistType.trim(),
              education: education.trim(),
              hospital: hospital.trim(),
            }
          : {}),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      if (email.trim()) {
        await fetch(`${API}/api/profile/email`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ email: email.trim().toLowerCase() }),
        });
      }
      setStatus("Profile settings updated.");
      onUserUpdated();
    } else {
      setStatus(data.detail || "Update failed.");
    }
  };

  const handleToggleApproval = async (workerId: string, nextApproved: boolean) => {
    setStatus("");
    const res = await fetch(`${API}/api/doctor/workers/${workerId}/approve-transfer`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ approved: nextApproved }),
    });
    if (res.ok) {
      setStatus(
        nextApproved
          ? `Approved doctor change for ${workerId}.`
          : `Revoked doctor change approval for ${workerId}.`
      );
      loadWorkers();
    }
  };

  const handleAddAssignedDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = (selectedDoctorId || manualDoctorId).trim().toUpperCase();
    if (!targetId) return;
    setStatus("");
    setBusyDoctorId("ADD");
    try {
      const res = await fetch(`${API}/api/worker/doctors`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ doctor_id: targetId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSelectedDoctorId("");
        setManualDoctorId("");
        setStatus(
          `Added Dr. ${data.doctor?.name || targetId} (${data.doctor?.specialist_type || "Doctor"}) to your assigned list.`
        );
        await loadWorkerDoctors();
      } else {
        setStatus(data.detail || "Could not add doctor.");
      }
    } finally {
      setBusyDoctorId("");
    }
  };

  const handleSwitchActiveDoctor = async (doctorId: string) => {
    setStatus("");
    setBusyDoctorId(doctorId);
    try {
      const res = await fetch(`${API}/api/worker/active-doctor`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ doctor_id: doctorId }),
      });
      const data = await res.json();
      if (res.ok) {
        setActiveDoctorId(data.active_doctor_id);
        setStatus(
          `Active doctor switched to Dr. ${data.doctor_name} (${data.active_doctor_id} · ${data.specialist_type}).`
        );
        onUserUpdated(data.access_token);
      } else {
        setStatus(data.detail || "Failed to switch active doctor.");
      }
    } finally {
      setBusyDoctorId("");
    }
  };

  const handleRemoveAssignedDoctor = async (doctorId: string) => {
    setStatus("");
    setBusyDoctorId(doctorId);
    try {
      const res = await fetch(`${API}/api/worker/doctors/${encodeURIComponent(doctorId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setStatus(`Removed ${doctorId} from your assigned doctors.`);
        await loadWorkerDoctors();
        if (doctorId.toUpperCase() === activeDoctorId.toUpperCase() && data.active_doctor_id) {
          await handleSwitchActiveDoctor(data.active_doctor_id);
        }
      } else {
        setStatus(data.detail || "Could not remove doctor.");
      }
    } finally {
      setBusyDoctorId("");
    }
  };

  const assignedSet = new Set(assignedDoctors.map((d) => d.doctor_id.toUpperCase()));
  const availableToAdd = allDoctors.filter((d) => !assignedSet.has(d.doctor_id.toUpperCase()));

  return (
    <div className="space-y-6">
      {status && (
        <div className="rounded-2xl border border-[#C7DCE0] bg-[#EAF3F4] px-4 py-3 text-xs text-[#3A6870] font-semibold">
          ✓ {status}
        </div>
      )}

      <form onSubmit={handleProfileSave} className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap justify-between items-center gap-3 pb-4 border-b border-[#E4EAE8]">
          <div>
            <h2 className="text-lg font-bold text-[#1C201E]">Profile &amp; Account Settings</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              ID: <span className="font-mono text-[#3A6870] font-semibold">{user.id}</span> · Role:{" "}
              <span className="capitalize text-slate-700 font-semibold">{user.role}</span>
              {user.specialist_type ? ` · ${user.specialist_type}` : ""}
              {user.hospital ? ` · ${user.hospital}` : ""}
              {activeDoctorId ? ` · Active Doctor: ${activeDoctorId}` : ""}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#EAF3F4] border border-[#E4EAE8] text-[11px] text-[#4A5450] font-medium">
            Editable Anytime
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="text-[#4A5450] font-semibold block">Full Name</label>
            <input
              type="text"
              required
              value={name}
              pattern="[A-Za-z .]{2,60}"
              title="Letters and spaces only"
              maxLength={60}
              onChange={(e) => setName(e.target.value.replace(/[^A-Za-z .]/g, ""))}
              className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[#4A5450] font-semibold block">Age</label>
            <input
              type="number"
              required
              min={0}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
              className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[#4A5450] font-semibold block">Phone Number</label>
            <input
              type="text"
              required
              value={phone}
              inputMode="tel"
              pattern="\+?[0-9]{10,15}"
              title="10 to 15 digits only"
              maxLength={15}
              onChange={(e) =>
                setPhone(e.target.value.replace(/[^0-9+]/g, "").replace(/(?!^)\+/g, ""))
              }
              className="input-glass w-full px-4 py-2.5 rounded-xl text-sm font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[#4A5450] font-semibold block">Address</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-[#4A5450] font-semibold block">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value.trim())}
              placeholder="name@example.com"
              className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
            />
          </div>
        </div>

        {user.role === "doctor" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-4 border-t border-[#E4EAE8]">
            <div className="space-y-1.5">
              <label className="text-[#3A6870] font-semibold block">Specialization (Manual)</label>
              <input
                type="text"
                required
                list="profile-specialty-options"
                value={specialistType}
                onChange={(e) => setSpecialistType(e.target.value.replace(/[^A-Za-z \-/]/g, ""))}
                placeholder="Type any specialization"
                className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
              />
              <datalist id="profile-specialty-options">
                <option value="Orthopedic" />
                <option value="Dermatologist" />
                <option value="Cardiologist" />
                <option value="General Physician" />
                <option value="Neurologist" />
                <option value="Pediatrician" />
                <option value="ENT Specialist" />
                <option value="Gynecologist" />
              </datalist>
            </div>
            <div className="space-y-1.5">
              <label className="text-[#4A5450] font-semibold block">Education Background</label>
              <input
                type="text"
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="e.g., MBBS, MD"
                className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[#4A5450] font-semibold block">Hospital / Clinic</label>
              <input
                type="text"
                value={hospital}
                onChange={(e) => setHospital(e.target.value)}
                placeholder="e.g., Apollo Hospital"
                className="input-glass w-full px-4 py-2.5 rounded-xl text-sm"
              />
            </div>
          </div>
        )}

        <div className="pt-2">
          <button type="submit" className="btn-primary px-6 py-2.5 rounded-xl text-xs">
            Save Profile Settings
          </button>
        </div>
      </form>

      {user.role === "doctor" && (
        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#8A6D3B]">Assisting Workers</h3>
            <p className="text-xs text-slate-400">
              Workers currently assigned to assist {user.id} (workers may assist multiple doctors).
            </p>
          </div>

          {workers.length === 0 ? (
            <p className="text-xs text-[#646E6A] rounded-2xl bg-[#F8FAF9] border border-[#E4EAE8] p-4">
              No workers are currently assigned to {user.id}.
            </p>
          ) : (
            <div className="space-y-2.5">
              {workers.map((w) => (
                <div
                  key={w.worker_id}
                  className="rounded-2xl border border-[#E4EAE8] bg-[#F8FAF9] p-4 flex flex-wrap justify-between items-center gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-sm text-[#1C201E]">
                      {w.name}{" "}
                      <span className="font-mono text-slate-400 font-normal">({w.worker_id})</span>
                    </p>
                    <p className="text-slate-400 mt-0.5">
                      Age {w.age} · Phone: <span className="font-mono">{w.phone_number}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleApproval(w.worker_id, !w.doctor_change_approved)}
                    className={`px-4 py-2 rounded-xl font-semibold transition ${
                      w.doctor_change_approved
                        ? "bg-sky-400/15 border border-[#C7DCE0] text-[#3A6870] hover:bg-sky-400/25"
                        : "bg-[#F9F5EC] border border-[#E8DEC8] text-[#8A6D3B] hover:bg-amber-400/25"
                    }`}
                  >
                    {w.doctor_change_approved ? "Approved (Revoke)" : "Approve Transfer"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {user.role === "worker" && (
        <section className="glass-panel rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 className="text-base font-bold text-[#1C201E]">Assigned Doctors</h3>
              <p className="text-xs text-slate-400">
                Assist multiple doctors and switch your active doctor context anytime. Records and
                QR scans apply to your active doctor.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold border bg-[#EAF3F4] text-[#3A6870] border-[#C7DCE0]">
              {assignedDoctors.length} Assigned
            </span>
          </div>

          <div className="space-y-2.5">
            {assignedDoctors.length === 0 ? (
              <p className="text-xs text-[#646E6A] rounded-2xl bg-[#F8FAF9] border border-[#E4EAE8] p-4">
                No doctors assigned yet. Add a doctor below to start assisting.
              </p>
            ) : (
              assignedDoctors.map((doc) => {
                const isActive = doc.doctor_id.toUpperCase() === activeDoctorId.toUpperCase();
                return (
                  <div
                    key={doc.doctor_id}
                    className={`rounded-2xl border p-4 flex flex-wrap justify-between items-center gap-3 text-xs ${
                      isActive
                        ? "border-[#3A6870] bg-[#EAF3F4]/60"
                        : "border-[#E4EAE8] bg-[#F8FAF9]"
                    }`}
                  >
                    <div>
                      <p className="font-bold text-sm text-[#1C201E]">
                        Dr. {doc.name}{" "}
                        <span className="font-mono text-slate-500 font-normal">
                          ({doc.doctor_id})
                        </span>
                      </p>
                      <p className="text-slate-500 mt-0.5">{doc.specialist_type}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isActive ? (
                        <span className="px-3 py-1.5 rounded-xl bg-[#3A6870] text-white font-semibold">
                          Active Context
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyDoctorId === doc.doctor_id}
                          onClick={() => handleSwitchActiveDoctor(doc.doctor_id)}
                          className="px-3.5 py-1.5 rounded-xl border border-[#C7DCE0] bg-white text-[#3A6870] font-semibold hover:bg-[#EAF3F4] disabled:opacity-50"
                        >
                          {busyDoctorId === doc.doctor_id ? "Switching..." : "Switch Active"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={assignedDoctors.length <= 1 || busyDoctorId === doc.doctor_id}
                        title={
                          assignedDoctors.length <= 1
                            ? "You must keep at least one assigned doctor"
                            : "Remove this doctor"
                        }
                        onClick={() => handleRemoveAssignedDoctor(doc.doctor_id)}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 font-semibold hover:bg-rose-100 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleAddAssignedDoctor}
            className="pt-4 border-t border-[#E4EAE8] flex flex-wrap gap-3 text-xs"
          >
            {availableToAdd.length > 0 && (
              <select
                value={selectedDoctorId}
                onChange={(e) => {
                  setSelectedDoctorId(e.target.value);
                  if (e.target.value) setManualDoctorId("");
                }}
                className="input-glass flex-1 min-w-[220px] px-4 py-2.5 rounded-xl"
              >
                <option value="">Select another doctor to assist...</option>
                {availableToAdd.map((d) => (
                  <option key={d.doctor_id} value={d.doctor_id}>
                    Dr. {d.name} ({d.doctor_id} · {d.specialist_type})
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              value={manualDoctorId}
              onChange={(e) => {
                setManualDoctorId(e.target.value);
                if (e.target.value) setSelectedDoctorId("");
              }}
              placeholder="Or enter Doctor ID (e.g. DOC-154663)"
              className="input-glass flex-1 min-w-[200px] px-4 py-2.5 rounded-xl font-mono"
            />
            <button
              type="submit"
              disabled={busyDoctorId === "ADD" || (!selectedDoctorId && !manualDoctorId.trim())}
              className="btn-primary px-5 py-2.5 rounded-xl disabled:opacity-40"
            >
              {busyDoctorId === "ADD" ? "Adding..." : "Add Doctor"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}