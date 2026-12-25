import jsQR from "jsqr";

function runJsQrOnCanvas(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  const { width, height } = canvas;
  const img = ctx.getImageData(0, 0, width, height);

  // 1. Standard pass + jsQR internal inversion check
  const normal = jsQR(img.data, width, height, { inversionAttempts: "attemptBoth" });
  if (normal?.data) return normal.data.trim();

  // 2. Thresholded grayscale + inverted pass for tinted/editorial UI screenshots
  const gray = new Uint8ClampedArray(img.data.length);
  const inv = new Uint8ClampedArray(img.data.length);

  for (let i = 0; i < img.data.length; i += 4) {
    const lum = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
    const v = lum > 145 ? 255 : 0;
    const iv = 255 - v;

    gray[i] = gray[i + 1] = gray[i + 2] = v;
    gray[i + 3] = 255;

    inv[i] = inv[i + 1] = inv[i + 2] = iv;
    inv[i + 3] = 255;
  }

  const gHit = jsQR(gray, width, height, { inversionAttempts: "dontInvert" });
  if (gHit?.data) return gHit.data.trim();

  const iHit = jsQR(inv, width, height, { inversionAttempts: "dontInvert" });
  if (iHit?.data) return iHit.data.trim();

  return null;
}

export async function decodeQrFromFile(file: File): Promise<string | null> {
  // Fast path: Chromium BarcodeDetector
  if (typeof window !== "undefined" && "BarcodeDetector" in window) {
    try {
      const Detector = (window as unknown as {
        BarcodeDetector: new (opts: { formats: string[] }) => {
          detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;
      const detector = new Detector({ formats: ["qr_code"] });
      const bitmap = await createImageBitmap(file);
      const codes = await detector.detect(bitmap);
      bitmap.close();
      const hit = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
      if (hit?.rawValue) return hit.rawValue.trim();
    } catch {
      // Fall back to multi-pass jsQR
    }
  }

  const bitmap = await createImageBitmap(file);
  const maxDim = 1200;
  const baseScale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const upScale = Math.max(bitmap.width, bitmap.height) < 500 ? 2 : 1;
  const scale = baseScale * upScale;

  const srcW = Math.max(1, Math.round(bitmap.width * scale));
  const srcH = Math.max(1, Math.round(bitmap.height * scale));
  const pad = Math.round(Math.max(srcW, srcH) * 0.12);

  for (const angle of [0, 90, 180, 270]) {
    const swap = angle === 90 || angle === 270;
    const drawW = swap ? srcH : srcW;
    const drawH = swap ? srcW : srcH;

    const canvas = document.createElement("canvas");
    canvas.width = drawW + pad * 2;
    canvas.height = drawH + pad * 2;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, -srcW / 2, -srcH / 2, srcW, srcH);
    ctx.restore();

    const decoded = runJsQrOnCanvas(canvas);
    if (decoded) {
      bitmap.close();
      return decoded;
    }
  }

  bitmap.close();
  return null;
}