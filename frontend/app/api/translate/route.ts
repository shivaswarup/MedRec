import { NextResponse } from "next/server";

const serverCache = new Map<string, string>();

const TOKEN_RE =
  /\b(?:PAT|DOC|WRK)-[A-Z0-9-]+\b|\b(?:A|B|AB|O)[+-](?=\s|\/|$)|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\+\d[\d\s-]{6,}\d/gi;

function maskTokens(input: string): { masked: string; tokens: string[] } {
  const tokens: string[] = [];
  const masked = input.replace(TOKEN_RE, (match) => {
    const idx = tokens.length;
    tokens.push(match);
    return `[[${idx}]]`;
  });
  return { masked, tokens };
}

function unmaskTokens(input: string, tokens: string[]): string {
  return input.replace(/\[\[\s*(\d+)\s*\]\]/g, (whole, idxStr: string) => {
    const idx = Number(idxStr);
    return Number.isInteger(idx) && tokens[idx] !== undefined ? tokens[idx] : whole;
  });
}

async function translateSingle(text: string, target: "hi" | "te"): Promise<string> {
  const cacheKey = `${target}::${text}`;
  const hit = serverCache.get(cacheKey);
  if (hit !== undefined) return hit;

  const { masked, tokens } = maskTokens(text);
  const url =
    `https://translate.googleapis.com/translate_a/single` +
    `?client=gtx&sl=en&tl=${target}&dt=t&q=${encodeURIComponent(masked)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return text;

    const data: unknown = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return text;

    const joined = (data[0] as unknown[])
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("");

    const restored = unmaskTokens(joined || text, tokens);
    serverCache.set(cacheKey, restored);
    return restored;
  } catch {
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { target?: string; texts?: unknown };
    const target = body?.target;
    if (target !== "hi" && target !== "te") {
      return NextResponse.json({ translations: {} });
    }

    const rawTexts = Array.isArray(body?.texts) ? body.texts : [];
    const unique: string[] = [];
    const seen = new Set<string>();

    for (const item of rawTexts) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > 600 || seen.has(trimmed)) continue;
      seen.add(trimmed);
      unique.push(trimmed);
      if (unique.length >= 80) break;
    }

    const translations: Record<string, string> = {};
    const CHUNK = 8;

    for (let i = 0; i < unique.length; i += CHUNK) {
      const batch = unique.slice(i, i + CHUNK);
      const results = await Promise.all(
        batch.map(async (txt) => {
          const tr = await translateSingle(txt, target);
          return [txt, tr] as const;
        })
      );
      for (const [src, tr] of results) {
        translations[src] = tr;
      }
    }

    return NextResponse.json({ translations });
  } catch {
    return NextResponse.json({ translations: {} });
  }
}