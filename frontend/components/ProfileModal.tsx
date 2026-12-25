"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type ProfileData = {
  unique_id: string;
  role: string;
  name: string;
  dob: string;
  sex: string;
  education: string;
  phone: string;
  email: string;
  specialization: string;
  hospital: string;
};

export default function ProfileModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/auth/profile/${userId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setProfile);
  }, [userId]);

  const copyId = () => {
    if (!profile) return;
    navigator.clipboard.writeText(profile.unique_id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
      <div className="bg-zinc-900 border-2 border-zinc-100 p-6 max-w-md w-full space-y-5 font-mono">
        <div className="flex justify-between items-center border-b-2 border-zinc-700 pb-3">
          <h3 className="font-black text-sm">MY PROFILE</h3>
          <button onClick={onClose} className="text-xs text-zinc-400 hover:text-white">[CLOSE]</button>
        </div>

        {!profile ? (
          <p className="text-xs text-zinc-400">Loading profile...</p>
        ) : (
          <div className="space-y-4">
            <div className="border-2 border-sky-400 bg-zinc-950 p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] text-sky-400 font-bold uppercase">
                  UNIQUE {profile.role} ID
                </p>
                <p className="text-lg font-black tracking-wider">{profile.unique_id}</p>
              </div>
              <button
                onClick={copyId}
                className="px-3 py-1.5 bg-sky-400 text-black font-black text-xs border-2 border-blue-200 hover:bg-emerald-300"
              >
                {copied ? "COPIED" : "COPY ID"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                <span className="text-zinc-500 block">NAME</span>
                <span className="font-bold">{profile.name}</span>
              </div>
              <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                <span className="text-zinc-500 block">ROLE</span>
                <span className="font-bold uppercase">{profile.role}</span>
              </div>
              <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                <span className="text-zinc-500 block">DATE OF BIRTH</span>
                <span className="font-bold">{profile.dob}</span>
              </div>
              <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                <span className="text-zinc-500 block">SEX</span>
                <span className="font-bold">{profile.sex}</span>
              </div>
              <div className="border border-zinc-800 bg-zinc-950 p-2.5 col-span-2">
                <span className="text-zinc-500 block">EDUCATION</span>
                <span className="font-bold">{profile.education}</span>
              </div>
              {profile.role === "doctor" && (
                <>
                  <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                    <span className="text-zinc-500 block">SPECIALIZATION</span>
                    <span className="font-bold">{profile.specialization || "N/A"}</span>
                  </div>
                  <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                    <span className="text-zinc-500 block">HOSPITAL</span>
                    <span className="font-bold">{profile.hospital || "N/A"}</span>
                  </div>
                </>
              )}
              <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                <span className="text-zinc-500 block">PHONE</span>
                <span className="font-bold">{profile.phone}</span>
              </div>
              <div className="border border-zinc-800 bg-zinc-950 p-2.5">
                <span className="text-zinc-500 block">EMAIL</span>
                <span className="font-bold break-all">{profile.email}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}