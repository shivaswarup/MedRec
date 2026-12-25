"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Lang = "en" | "hi" | "te";

const STORAGE_KEY = "medrec_lang";
const CACHE_PREFIX = "medrec_tr_cache_v2_";

// Instant zero-latency dictionary for key UI terms
const DICT: Record<string, { hi: string; te: string }> = {
  "clinical dossier · v2.6": { hi: "क्लिनिकल डॉसियर · v2.6", te: "క్లినికల్ డాసియర్ · v2.6" },
  "clinical dossier • v2.6": { hi: "क्लिनिकल डॉसियर • v2.6", te: "క్లినికల్ డాసియర్ • v2.6" },
  "specialty rbac": { hi: "विशेषज्ञता RBAC", te: "స్పెషాలిటీ RBAC" },
  "7-day consent": { hi: "7-दिवसीय सहमति", te: "7-రోజుల సమ్మతి" },
  "rotating qr": { hi: "रोटेटिंग QR", te: "రొటేటింగ్ QR" },
  "patient": { hi: "रोगी", te: "రోగి" },
  "doctor": { hi: "डॉक्टर", te: "డాక్టర్" },
  "worker": { hi: "स्वास्थ्य कर्मी", te: "ఆరోగ్య కార్యకర్త" },
  "age": { hi: "आयु", te: "వయస్సు" },
  "blood group": { hi: "रक्त समूह", te: "రక్త వర్గం" },
  "blood / sex": { hi: "रक्त / लिंग", te: "రక్త వర్గం / లింగం" },
  "sex": { hi: "लिंग", te: "లింగం" },
  "gender": { hi: "लिंग", te: "లింగం" },
  "male": { hi: "पुरुष", te: "పురుషుడు" },
  "female": { hi: "महिला", te: "స్త్రీ" },
  "other": { hi: "अन्य", te: "ఇతరులు" },
  "not set": { hi: "सेट नहीं", te: "సెట్ చేయలేదు" },
  "phone": { hi: "फ़ोन", te: "ఫోన్" },
  "address": { hi: "पता", te: "చిరునామా" },
  "total visits": { hi: "कुल विज़िट", te: "మొత్తం విజిట్లు" },
  "latest vitals": { hi: "नवीनतम वाइटल्स", te: "తాజా వైటల్స్" },
  "blood pressure": { hi: "रक्तचाप", te: "రక్తపోటు" },
  "spo2 level": { hi: "SpO2 स्तर", te: "SpO2 స్థాయి" },
  "heart rate": { hi: "हृदय गति", te: "హృదయ స్పందన" },
  "patient health card": { hi: "रोगी स्वास्थ्य कार्ड", te: "రోగి ఆరోగ్య కార్డ్" },
  "patient quick card": { hi: "रोगी त्वरित कार्ड", te: "రోగి క్విక్ కార్డ్" },
  "+ add visit / medicine": { hi: "+ विज़िट / दवा जोड़ें", te: "+ విజిట్ / మందు జోడించండి" },
  "export fhir json": { hi: "FHIR JSON निर्यात करें", te: "FHIR JSON ఎగుమతి చేయండి" },
  "sign in": { hi: "साइन इन करें", te: "సైన్ ఇన్" },
  "sign out": { hi: "साइन आउट", te: "సైన్ అవుట్" },
  "logout": { hi: "लॉगआउट", te: "లాగ్ అవుట్" },
  "register": { hi: "पंजीकरण करें", te: "నమోదు చేసుకోండి" },
  "loading...": { hi: "लोड हो रहा है...", te: "లోడ్ అవుతోంది..." },
};

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
  "INPUT",
  "SVG",
]);

const PROTECTED_RE =
  /^(?:medrec|english|हिन्दी|हिंदी|తెలుగు|(?:PAT|DOC|WRK)-[A-Z0-9-]+|(?:A|B|AB|O)[+-]|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+?\d[\d\s\-()/]{4,}|\d+(?:[./]\d+)?\s*(?:%|bpm|mmhg|mg|ml|kg|cm|°c|°f)?|v\d+(?:\.\d+)*)$/i;

const memCache: Record<"hi" | "te", Record<string, string>> = { hi: {}, te: {} };
const cacheLoaded: Record<"hi" | "te", boolean> = { hi: false, te: false };
const inFlight = new Set<string>();
const failedKeys = new Set<string>();

function ensureCache(lang: "hi" | "te"): Record<string, string> {
  if (!cacheLoaded[lang] && typeof window !== "undefined") {
    cacheLoaded[lang] = true;
    try {
      const raw = localStorage.getItem(`${CACHE_PREFIX}${lang}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === "object") {
          memCache[lang] = parsed;
        }
      }
    } catch {
      // ignore
    }
  }
  return memCache[lang];
}

function persistCache(lang: "hi" | "te"): void {
  try {
    const entries = Object.entries(memCache[lang]);
    const trimmed = entries.length > 1500 ? Object.fromEntries(entries.slice(-1500)) : memCache[lang];
    localStorage.setItem(`${CACHE_PREFIX}${lang}`, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function shouldTranslate(trimmed: string): boolean {
  if (!trimmed || trimmed.length > 600) return false;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;
  if (PROTECTED_RE.test(trimmed)) return false;
  return true;
}

function lookupTranslation(
  raw: string,
  lang: Lang,
  missing: Set<string>
): string {
  if (lang === "en") return raw;
  const trimmed = raw.trim();
  if (!shouldTranslate(trimmed)) return raw;

  const startIdx = raw.indexOf(trimmed);
  const leading = raw.slice(0, startIdx);
  const trailing = raw.slice(startIdx + trimmed.length);
  const lower = trimmed.toLowerCase().replace(/\s+/g, " ");

  // 1. Instant local dictionary
  if (DICT[lower]) {
    return `${leading}${DICT[lower][lang]}${trailing}`;
  }

  // 2. Instant cached dynamic translation
  const cache = ensureCache(lang);
  if (cache[trimmed]) {
    return `${leading}${cache[trimmed]}${trailing}`;
  }

  // 3. Queue for /api/translate
  const flightKey = `${lang}::${trimmed}`;
  if (!inFlight.has(flightKey) && !failedKeys.has(flightKey)) {
    missing.add(trimmed);
  }

  return raw;
}

const origTextMap = new WeakMap<Text, string>();
const appliedTextMap = new WeakMap<Text, string>();
const origPlaceholderMap = new WeakMap<HTMLElement, string>();
const appliedPlaceholderMap = new WeakMap<HTMLElement, string>();

function isIgnored(el: HTMLElement | null): boolean {
  let cur: HTMLElement | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute("data-no-translate") === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

function scanAndApply(lang: Lang): string[] {
  if (typeof document === "undefined" || !document.body) return [];
  const missing = new Set<string>();

  // 1. All visible text nodes (including buttons, headings, table cells, <option>s)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  while (node) {
    const textNode = node as Text;
    const parent = textNode.parentElement;
    if (parent && !isIgnored(parent)) {
      const current = textNode.nodeValue ?? "";
      if (current.trim().length > 0) {
        const lastApplied = appliedTextMap.get(textNode);
        if (lastApplied === undefined || current !== lastApplied) {
          origTextMap.set(textNode, current);
        }
        const base = origTextMap.get(textNode) ?? current;
        const target = lang === "en" ? base : lookupTranslation(base, lang, missing);

        if (target !== current) {
          textNode.nodeValue = target;
        }
        if (lang === "en") {
          appliedTextMap.delete(textNode);
        } else if (target !== base) {
          appliedTextMap.set(textNode, target);
        }
      }
    }
    node = walker.nextNode();
  }

  // 2. Input & textarea placeholders
  const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    "input[placeholder], textarea[placeholder]"
  );
  inputs.forEach((el) => {
    if (el.closest('[data-no-translate="true"]')) return;
    const current = el.placeholder;
    const lastApplied = appliedPlaceholderMap.get(el);
    if (lastApplied === undefined || current !== lastApplied) {
      origPlaceholderMap.set(el, current);
    }
    const base = origPlaceholderMap.get(el) ?? current;
    const target = lang === "en" ? base : lookupTranslation(base, lang, missing);

    if (el.placeholder !== target) {
      el.placeholder = target;
    }
    if (lang === "en") {
      appliedPlaceholderMap.delete(el);
    } else if (target !== base) {
      appliedPlaceholderMap.set(el, target);
    }
  });

  return Array.from(missing);
}

export default function FullScreenTranslator() {
  const pathname = usePathname();
  const [lang, setLang] = useState<Lang>("en");
  const [mounted, setMounted] = useState(false);
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
      if (saved === "en" || saved === "hi" || saved === "te") {
        setLang(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  // Sync clicks on the existing header English / हिन्दी / తెలుగు buttons
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest("button, a, [role='button']") as HTMLElement | null;
      if (!btn) return;
      const txt = (btn.textContent ?? "").trim();
      let next: Lang | null = null;
      if (txt === "English") next = "en";
      else if (txt === "हिन्दी" || txt === "हिंदी") next = "hi";
      else if (txt === "తెలుగు") next = "te";
      if (next) {
        setLang(next);
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    let isApplying = false;
    let rafId = 0;
    let fetchTimer = 0;
    const pendingQueue = new Set<string>();

    const flushRemote = async () => {
      if (!active || lang === "en" || pendingQueue.size === 0) return;
      const batch = Array.from(pendingQueue).slice(0, 80);
      batch.forEach((s) => {
        pendingQueue.delete(s);
        inFlight.add(`${lang}::${s}`);
      });

      setTranslating(true);
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: lang, texts: batch }),
        });
        if (res.ok) {
          const data = (await res.json()) as { translations?: Record<string, string> };
          const map = data?.translations ?? {};
          const cache = ensureCache(lang);
          let updated = false;

          for (const src of batch) {
            const tr = map[src];
            if (tr && tr.trim().length > 0) {
              cache[src] = tr;
              updated = true;
            } else {
              failedKeys.add(`${lang}::${src}`);
            }
          }

          if (updated) {
            persistCache(lang);
            if (active) run();
          }
        } else {
          batch.forEach((s) => failedKeys.add(`${lang}::${s}`));
        }
      } catch {
        batch.forEach((s) => failedKeys.add(`${lang}::${s}`));
      } finally {
        batch.forEach((s) => inFlight.delete(`${lang}::${s}`));
        if (active) setTranslating(false);
        if (active && pendingQueue.size > 0) {
          fetchTimer = window.setTimeout(flushRemote, 120);
        }
      }
    };

    const run = () => {
      if (!active || isApplying) return;
      isApplying = true;
      try {
        const missing = scanAndApply(lang);
        if (lang !== "en" && missing.length > 0) {
          missing.forEach((s) => pendingQueue.add(s));
          if (fetchTimer) window.clearTimeout(fetchTimer);
          fetchTimer = window.setTimeout(flushRemote, 80);
        }
      } finally {
        isApplying = false;
      }
    };

    run();
    const t1 = window.setTimeout(run, 200);
    const t2 = window.setTimeout(run, 800);

    const observer = new MutationObserver(() => {
      if (isApplying) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(run);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      active = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (fetchTimer) window.clearTimeout(fetchTimer);
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [lang, pathname, mounted]);

  const choose = (next: Lang) => {
    setLang(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  if (!mounted) return null;

  return (
    <div
      data-no-translate="true"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-950/95 p-1 shadow-lg backdrop-blur"
      aria-label="Screen language switcher"
    >
      {(
        [
          ["en", "English"],
          ["hi", "हिन्दी"],
          ["te", "తెలుగు"],
        ] as [Lang, string][]
      ).map(([code, label]) => (
        <button
          key={code}
          type="button"
          onClick={() => choose(code)}
          className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
            lang === code
              ? "bg-emerald-700 text-white"
              : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
          }`}
        >
          {label}
        </button>
      ))}
      {translating && (
        <span className="px-2 text-[11px] text-emerald-400">...</span>
      )}
    </div>
  );
}