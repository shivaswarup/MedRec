"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/LanguageContext";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<"patient" | "doctor" | "worker">("patient");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [sex, setSex] = useState("Male");
  const [address, setAddress] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [specialistType, setSpecialistType] = useState("");
  const [education, setEducation] = useState("");
  const [hospital, setHospital] = useState("");
  const [mappedDoctorId, setMappedDoctorId] = useState("");
  const [password, setPassword] = useState("");
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          age: Number(age),
          blood_group: bloodGroup,
          sex,
          address: address.trim(),
          phone_number: phoneNumber.trim(),
          specialist_type: role === "doctor" ? specialistType.trim() : null,
          education: role === "doctor" ? education.trim() : "",
          hospital: role === "doctor" ? hospital.trim() : "",
          mapped_doctor_id: role === "worker" ? mappedDoctorId.trim().toUpperCase() : null,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "Registration failed.");
        setLoading(false);
        return;
      }
      localStorage.setItem("pulsevault_token", data.access_token);
      if (email.trim()) {
        await fetch(`${API}/api/profile/email`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.access_token}`,
          },
          body: JSON.stringify({ email: email.trim().toLowerCase() }),
        });
      }
      setCreatedId(data.id);
    } catch {
      setError("Could not reach backend on port 8000.");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
      {/* Top Editorial Navbar */}
      <header className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between border-b border-[var(--rule-subtle)]">
        <Link href="/login" className="flex items-center gap-3 group">
          <img src="/medrec-logo.png" alt="MedRec" className="w-10 h-10 rounded-full object-cover shrink-0" />
          <div>
            <span className="font-serif text-2xl font-semibold tracking-tight block leading-none">
              MedRec
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--ink-muted)]">
              Credential Enrollment
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-3 text-xs">
          <LanguageSwitcher />
          <Link href="/login" className="btn-glass px-4 py-2 font-semibold">
            Sign In
          </Link>
        </div>
      </header>

      {/* Register Dossier Container */}
      <section className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-12">
        <div className="horizon-hero rounded-[24px] p-5 md:p-10">
          <div className="dossier-enter glass-panel p-7 md:p-9 space-y-6">
            <div className="text-center space-y-2 border-b border-[var(--rule-subtle)] pb-5">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-accent-tint)] border border-[var(--rule-strong)] text-[var(--accent-primary)] text-[11px] font-mono font-semibold uppercase tracking-widest">
                <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)]" />
                Create Account
              </span>
              <h1 className="text-3xl md:text-4xl font-normal text-[var(--ink-primary)]">
                <span className="inline-flex items-center gap-2.5"><img src="/medrec-logo.png" alt="MedRec" className="w-9 h-9 rounded-full object-cover" /><span>Join MedRec</span></span>
              </h1>
              <p className="text-xs text-[var(--ink-secondary)]">
                Generate your unique clinical ID and role-scoped credentials
              </p>
            </div>

            {createdId ? (
              <div className="space-y-5 text-center py-4">
                <div className="rounded-2xl border-[1.5px] border-[var(--rule-strong)] bg-[var(--bg-accent-tint)] p-6 space-y-2 shadow-md">
                  <p className="text-[11px] font-mono font-semibold text-[var(--accent-primary)] uppercase tracking-wider">
                    Account Created — Save Your Unique ID
                  </p>
                  <p className="text-3xl font-mono font-bold tracking-wider text-[var(--ink-primary)]">
                    {createdId}
                  </p>
                </div>
                <button
                  onClick={() => router.push("/")}
                  className="btn-primary w-full py-3.5 text-sm"
                >
                  Continue to Dashboard →
                </button>
              </div>
            ) : (
              <>
                {/* High-Contrast 3-Column Role Selector */}
                <div
                  role="tablist"
                  aria-label="Select Registration Role"
                  className="grid grid-cols-3 gap-1.5 p-1.5 rounded-xl bg-[var(--bg-subpanel)] border-[1.5px] border-[var(--rule-strong)]"
                >
                  {(["patient", "doctor", "worker"] as const).map((r) => {
                    const active = role === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRole(r)}
                        className={`py-2 px-3 rounded-lg text-xs capitalize tracking-wider transition-all duration-150 cursor-pointer ${
                          active
                            ? "bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] font-bold border border-[var(--rule-strong)] shadow-sm"
                            : "text-[var(--ink-primary)] opacity-75 hover:opacity-100 hover:bg-[var(--bg-surface)] hover:shadow-sm hover:-translate-y-0.5"
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>

                {error && (
                  <div className="rounded-xl border-[1.5px] border-rose-600 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300 font-medium">
                    {error}
                  </div>
                )}

                <form onSubmit={handleRegister} className="space-y-4 text-xs">
                  <div className="space-y-1">
                    <label className=" font-semibold text-[var(--ink-primary)] block">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      pattern="[A-Za-z .]{2,60}"
                      title="Letters and spaces only"
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value.replace(/[^A-Za-z .]/g, ""))}
                      placeholder="Enter full name"
                      className="input-glass w-full px-4 py-2.5 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className=" font-semibold text-[var(--ink-primary)] block">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value.trim())}
                      placeholder="name@example.com"
                      className="input-glass w-full px-4 py-2.5 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className=" font-semibold text-[var(--ink-primary)] block">
                        Age *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={120}
                        value={age}
                        onChange={(e) => setAge(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
                        placeholder="28"
                        className="input-glass w-full px-4 py-2.5 text-sm font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className=" font-semibold text-[var(--ink-primary)] block">
                        Phone Number *
                      </label>
                      <input
                        type="text"
                        required
                        inputMode="tel"
                        pattern="\+?[0-9]{10,15}"
                        title="10 to 15 digits only"
                        maxLength={15}
                        value={phoneNumber}
                        onChange={(e) =>
                          setPhoneNumber(e.target.value.replace(/[^0-9+]/g, "").replace(/(?!^)\+/g, ""))
                        }
                        placeholder="+919876543210"
                        className="input-glass w-full px-4 py-2.5 text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className=" font-semibold text-[var(--ink-primary)] block">
                      Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="City, Area"
                      className="input-glass w-full px-4 py-2.5 text-sm"
                    />
                  </div>

                  {role === "doctor" && (
                    <div className="space-y-3.5 pt-3 border-t border-[var(--rule-subtle)]">
                      <div className="space-y-1">
                        <label className=" font-semibold text-[var(--accent-primary)] block">
                          Specialization (Type or Pick) *
                        </label>
                        <input
                          type="text"
                          required
                          list="specialty-options"
                          value={specialistType}
                          onChange={(e) => setSpecialistType(e.target.value.replace(/[^A-Za-z \-/]/g, ""))}
                          placeholder="e.g., Orthopedic, Cardiologist, ENT..."
                          className="input-glass w-full px-4 py-2.5 text-sm"
                        />
                        <datalist id="specialty-options">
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

                      <div className="space-y-1">
                        <label className=" font-semibold text-[var(--ink-primary)] block">
                          Education Background *
                        </label>
                        <input
                          type="text"
                          required
                          value={education}
                          onChange={(e) => setEducation(e.target.value)}
                          placeholder="e.g., MBBS, MS (Orthopedics)"
                          className="input-glass w-full px-4 py-2.5 text-sm"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className=" font-semibold text-[var(--ink-primary)] block">
                          Hospital / Clinic *
                        </label>
                        <input
                          type="text"
                          required
                          value={hospital}
                          onChange={(e) => setHospital(e.target.value)}
                          placeholder="e.g., Apollo Hospital, Bengaluru"
                          className="input-glass w-full px-4 py-2.5 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {role === "worker" && (
                    <div className="space-y-1 pt-3 border-t border-[var(--rule-subtle)]">
                      <label className=" font-semibold text-[var(--accent-primary)] block">
                        Primary Mapped Doctor ID * (You can add more doctors in Profile)
                      </label>
                      <input
                        type="text"
                        required
                        value={mappedDoctorId}
                        onChange={(e) => setMappedDoctorId(e.target.value)}
                        placeholder="e.g., DOC-ORTHO-1"
                        className="input-glass w-full px-4 py-2.5 text-sm font-mono"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className=" font-semibold text-[var(--ink-primary)] block">
                      Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="input-glass w-full px-4 py-2.5 text-sm"
                    />
                  </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Blood Group</label>
              <select
                value={bloodGroup}
                onChange={(e) => {
                  setBloodGroup(e.target.value);
                  if (typeof window !== "undefined") {
                    localStorage.setItem("medrec_blood_group", e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border"
              >
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Sex</label>
              <select
                value={sex}
                onChange={(e) => {
                  setSex(e.target.value);
                  if (typeof window !== "undefined") {
                    localStorage.setItem("medrec_sex", e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-primary w-full py-3.5 text-sm mt-2 disabled:opacity-50"
                  >
                    {loading
                      ? "Creating Account..."
                      : `Register as ${role.charAt(0).toUpperCase() + role.slice(1)} →`}
                  </button>
                </form>

                <p className="text-xs text-[var(--ink-secondary)] text-center">
                  Already have an account?{" "}
                  <Link href="/login" className="text-[var(--accent-primary)] hover:underline font-semibold">
                    Sign In
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}