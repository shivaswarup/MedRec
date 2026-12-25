"use client";

import { useEffect, useState } from "react";

export type QuickAction = {
  id: string;
  label: string;
  shortcut?: string;
  run: () => void;
};

export default function CommandPalette({
  open,
  onClose,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  actions: QuickAction[];
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  if (!open) return null;

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-start justify-center pt-24 p-4 z-50 font-mono"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-lg bg-white border-2 border-sky-400 shadow-[8px_8px_0px_0px_#000]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center border-b-2 border-[#E4EAE8] px-4 py-3 gap-2">
          <span className="text-sky-400 font-black text-xs">&gt;_</span>
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command (e.g. Scan QR, Add Record, PAT-1001)..."
            className="flex-1 bg-transparent text-xs text-[#1C201E] outline-none"
          />
          <button onClick={onClose} className="text-[10px] text-[#646E6A] border border-[#E4EAE8] px-1.5 py-0.5">
            ESC
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-zinc-800">
          {filtered.length === 0 ? (
            <p className="p-4 text-xs text-zinc-500">No matching commands.</p>
          ) : (
            filtered.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  onClose();
                  a.run();
                }}
                className="w-full text-left px-4 py-3 text-xs flex justify-between items-center hover:bg-sky-400 hover:text-black font-bold transition-colors"
              >
                <span>{a.label}</span>
                {a.shortcut && (
                  <span className="text-[10px] opacity-70 border border-current px-1.5 py-0.5">
                    {a.shortcut}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}