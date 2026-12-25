"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLanguage, LanguageSwitcher } from "@/components/LanguageContext";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function LoginPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [role, setRole] = useState<"patient" | "doctor" | "worker">("patient");
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const placeholderMap = {
    patient: "PAT-1001, email, or phone",
    doctor: "DOC-ORTHO-1, email, or phone",
    worker: "WRK-2001, email, or phone",
  };

  const roleHintMap = {
    patient: "View longitudinal records, hover treatment summaries, and manage 7-day doctor consent.",
    doctor: "Diagnose, prescribe, verify OCR scans, and export FHIR clinical bundles.",
    worker: "Assist across multiple assigned doctors, capture vitals, and upload OCR intake.",
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, id: id.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || "Invalid credentials.");
        setLoading(false);
        return;
      }
      localStorage.setItem("pulsevault_token", data.access_token);
      router.push("/");
    } catch {
      setError("Could not reach backend on port 8000.");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
      {/* Top Editorial Navbar */}
      <header className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between border-b border-[var(--rule-subtle)]">
        <div className="flex items-center gap-3">
          <img src="/medrec-logo.png" alt="MedRec" className="w-10 h-10 rounded-full object-cover shrink-0" />
          <div>
            <span className="font-serif text-2xl font-semibold tracking-tight block leading-none">
              MedRec
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--ink-muted)]">
              Clinical Dossier · v2.6
            </span>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-xs capitalize tracking-wider text-[var(--ink-secondary)]">
          <span className="hover:text-[var(--accent-primary)] transition-colors cursor-default">Specialty RBAC</span>
          <span className="opacity-30">/</span>
          <span className="hover:text-[var(--accent-primary)] transition-colors cursor-default">7-Day Consent</span>
          <span className="opacity-30">/</span>
          <span className="hover:text-[var(--accent-primary)] transition-colors cursor-default">Rotating QR</span>
        </nav>

        <div className="flex items-center gap-2.5 text-xs">
          <LanguageSwitcher />
          <Link href="/register" className="btn-glass px-4 py-2 font-semibold">
            {t("createAccount")}
          </Link>
        </div>
      </header>

      {/* Main Split Dossier Hero */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12">
        <div className="horizon-hero rounded-[24px] p-6 md:p-11 lg:p-14 relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center relative z-10">
            {/* Left Editorial Headline & Interactive Metric Cards */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--bg-accent-tint)] border border-[var(--rule-strong)] text-[11px] font-mono font-semibold uppercase tracking-widest text-[var(--accent-primary)]">
                <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] animate-pulse" />
                {t("tagline")}
              </div>

              <h1 className="text-4xl md:text-5xl lg:text-[54px] leading-[1.06] font-normal text-[var(--ink-primary)]">
                {t("heroTitle1")}{" "}
                <span className="italic text-[var(--accent-primary)] underline decoration-[1.5px] underline-offset-8">
                  {t("heroTitle2")}
                </span>
              </h1>

              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-md">
                Keep longitudinal records, vitals, voice intake, and prescriptions in one calibrated clinical instrument—protected by specialty-isolated access and 7-day patient consent.
              </p>

              {/* Interactive Hover Metric Strip */}
              <div className="grid grid-cols-3 gap-3.5 pt-2 max-w-md">
                <div className="dossier-stat-card p-4 cursor-default">
                  <p className="font-serif text-2xl font-medium text-[var(--ink-primary)] tabular-telemetry">+98%</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-secondary)] mt-1">OCR Clarity</p>
                </div>
                <div className="dossier-stat-card p-4 cursor-default">
                  <p className="font-serif text-2xl font-medium text-[var(--ink-primary)] tabular-telemetry">5 min</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-secondary)] mt-1">QR Rotation</p>
                </div>
                <div className="dossier-stat-card p-4 cursor-default">
                  <p className="font-serif text-2xl font-medium text-[var(--ink-primary)] tabular-telemetry">7 days</p>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-secondary)] mt-1">Consent TTL</p>
                </div>
              </div>
            </div>

            {/* Right Sign-In Dossier Card */}
            <div className="lg:col-span-6 flex justify-center lg:justify-end">
              <div className="dossier-enter w-full max-w-md glass-panel p-7 md:p-8 space-y-5">
                <div className="border-b border-[var(--rule-subtle)] pb-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent-primary)] font-semibold">
                    Authenticated Session
                  </p>
                  <h2 className="text-2xl font-normal text-[var(--ink-primary)] mt-1">
                    {t("signInTitle")}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1">
                    {t("signInSub")}
                  </p>
                </div>

                {/* High-Contrast 3-Column Role Selector */}
                <div className="space-y-2">
                  <div
                    role="tablist"
                    aria-label="Select Workspace Role"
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
                  <p className="text-[11px] text-[var(--ink-secondary)] bg-[var(--bg-subpanel)] border border-[var(--rule-subtle)] rounded-lg px-3 py-2">
                    {roleHintMap[role]}
                  </p>
                </div>

                {error && (
                  <div className="rounded-xl border-[1.5px] border-rose-600 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300 font-medium">
                    {error}
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[var(--ink-primary)] block">
                      {role} ID, Email, or Phone
                    </label>
                    <input
                      type="text"
                      required
                      value={id}
                      onChange={(e) => setId(e.target.value)}
                      placeholder={placeholderMap[role]}
                      className="input-glass w-full px-4 py-2.5 text-sm font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[var(--ink-primary)] block">
                      {t("password")}
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="input-glass w-full px-4 py-2.5 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-primary w-full py-3 text-sm mt-1 disabled:opacity-50"
                  >
                    {loading ? t("signingIn") : `${t("continueAs")} ${t(role)} →`}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}