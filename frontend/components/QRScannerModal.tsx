"use client";

import { decodeQrFromFile } from "@/lib/qrDecode";
import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

export default function QRScannerModal({
  onScan,
  onClose,
}: {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [manualId, setManualId] = useState("");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const html5Qr = new Html5Qrcode("pv-qr-reader");
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 150, height: 150 } },
        (decodedText) => {
          html5Qr.stop().catch(() => {});
          onScan(decodedText);
        },
        () => {}
      )
      .catch(() => {
        setError("Camera unavailable or permission denied. You can upload a QR image below.");
      });

    return () => {
      if (html5Qr.isScanning) {
        html5Qr.stop().catch(() => {});
      }
    };
  }, [onScan]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploading(true);

    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop().catch(() => {});
      }
      let decodedText = await decodeQrFromFile(file);
      if (!decodedText) {
        const fileScanner = new Html5Qrcode("pv-qr-file-reader");
        decodedText = await fileScanner.scanFile(file, false);
        try {
          fileScanner.clear();
        } catch {}
      }
      if (!decodedText || !decodedText.trim()) {
        throw new Error("Empty QR payload");
      }
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop().catch(() => {});
      }
      onScan(decodedText.trim());
    } catch {
      setError("Could not detect a valid QR code in that image. Try a clearer screenshot.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="animate-fade-up glass-panel p-6 max-w-md w-full space-y-4 max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center pb-3 border-b border-[#E4EAE8]">
          <div>
            <h3 className="font-bold text-base text-[#1C201E]">Scan or Upload QR</h3>
            <p className="text-xs text-[#646E6A]">
              Use your camera or upload a MedRec QR image
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-glass px-3 py-1 text-xs font-semibold"
          >
            Close
          </button>
        </div>

        <div
          id="pv-qr-reader"
          className="w-full overflow-hidden rounded-2xl border border-[#E4EAE8] bg-[#F8FAF9] h-[200px] max-h-[200px] [&>video]:h-[200px] [&>video]:w-full [&>video]:object-cover"
        />
        <div id="pv-qr-file-reader" className="hidden" />

        {error && (
          <div className="rounded-xl border border-[#E8DEC8] bg-[#F9F5EC] px-3.5 py-2.5 text-xs text-amber-700 font-medium">
            {error}
          </div>
        )}

        <div className="pt-1 flex flex-col gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = manualId.trim().toUpperCase();
              if (!clean) return;
              if (scannerRef.current?.isScanning) {
                scannerRef.current.stop().catch(() => {});
              }
              onScan(clean);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder="Or enter Patient ID (e.g. PAT-48A44F)"
              className="flex-1 rounded-xl border border-[#DCE4E1] bg-white px-3 py-2 text-xs text-slate-800"
            />
            <button
              type="submit"
              className="rounded-xl border border-[#DCE4E1] bg-[#F8FAF9] px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Load
            </button>
          </form>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="btn-primary w-full py-2.5 text-xs disabled:opacity-50"
          >
            {uploading ? "Decoding QR Image..." : "Upload QR Image"}
          </button>
        </div>
      </div>
    </div>
  );
}