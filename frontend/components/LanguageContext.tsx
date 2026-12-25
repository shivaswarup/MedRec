"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type LangCode = "en" | "hi" | "te";

const TRANSLATIONS: Record<LangCode, Record<string, string>> = {
  en: {
    visitChartTitle: "Doctors You Have Visited",
    visitChartSub: "Tap any bar to see visits for that doctor type.",
    noVisitsYet: "No specialist visits recorded yet.",
    filteredBy: "Filtered:",
    enableNotifications: "Enable Notifications",
    linkShopPlaceholder: "Link PHARM-3001",
    linkShopBtn: "Link Shop",
    markAsTaken: "Mark as Taken",
    takenLabel: "Taken",
    outOfStock: "Out of Stock",
    tagline: "MedRec - Medical Records",
    heroTitle1: "All Your Doctor Visits,",
    heroTitle2: "In One Simple Passbook.",
    heroSub: "Keep your longitudinal records, vitals, voice notes, and prescriptions in one serene workspace—protected by specialty-isolated access and 7-day patient consent.",
    createAccount: "Create Account",
    signInTitle: "Open Your Health Account",
    signInSub: "Pick who you are and sign in with your phone, ID, or email.",
    patient: "Patient",
    doctor: "Doctor",
    worker: "Clinic Helper",
    pharmacy: "Pharmacy",
    password: "Password",
    continueAs: "Continue as",
    signingIn: "Signing in...",
    searchCmd: "⌘K Search",
    scanQr: "Scan Patient QR",
    myLiveQr: "Show My QR Card",
    logout: "Logout",
    tabOverview: "Home",
    tabRecords: "Visits & Vitals",
    tabVoice: "Scan Slip & Sharing",
    tabProfile: "My Details",
    load: "Load",
    yearsOld: "years old",
    activeDossier: "Patient Health Card",
    addRecord: "+ Add Visit / Medicine",
    addRecordShort: "+ Add Visit",
    exportFhir: "Export FHIR JSON",
    bloodPressure: "Blood Pressure",
    spo2Level: "SpO2 Level",
    heartRate: "Heart Rate",
    totalVisits: "Total Visits",
    activeDepartments: "active departments",
    authorizedRecords: "Saved Visits",
    allSpecialties: "All specialties",
    latestVitals: "Last Checkup",
    noVitalsYet: "No vitals yet",
    contactLocation: "Contact & Location",
    medicalRecordsTitle: "Past Visits & Medicines",
    medicalRecordsSub: "All your past doctor visits and prescribed medicines.",
    searchRecordsPlaceholder: "Search medicine, illness, or doctor type...",
    noMatchingRecords: "No matching medical records found.",
    vitalsHistoryTitle: "Clinical Vitals History",
  },
  hi: {
    tagline: "एकीकृत क्लिनिकल रिकॉर्ड",
    heroTitle1: "स्वास्थ्य सेवा को समझना कठिन है,",
    heroTitle2: "पर अब आसान है।",
    heroSub: "अपने मेडिकल रिकॉर्ड, वाइटल्स, वॉइस नोट्स और प्रिस्क्रिप्शन एक सुरक्षित स्थान पर रखें—विशेषज्ञ-आधारित एक्सेस और 7-दिन की सहमति के साथ।",
    createAccount: "खाता बनाएं",
    signInTitle: "अपने खाते में साइन इन करें",
    signInSub: "अपनी भूमिका चुनें और आईडी, ईमेल या फ़ोन नंबर से लॉगिन करें।",
    patient: "मरीज़",
    doctor: "डॉक्टर",
    worker: "कर्मचारी",
    password: "पासवर्ड",
    continueAs: "जारी रखें:",
    signingIn: "साइन इन हो रहा है...",
    searchCmd: "⌘K खोजें",
    scanQr: "QR स्कैन",
    myLiveQr: "मेरा लाइव QR",
    logout: "लॉगआउट",
    tabOverview: "सारांश",
    tabRecords: "रिकॉर्ड और वाइटल्स",
    tabVoice: "वॉइस, OCR और सहमति",
    tabProfile: "प्रोफ़ाइल और सेटिंग्स",
    load: "लोड करें",
    yearsOld: "वर्ष",
    activeDossier: "सक्रिय क्लिनिकल फ़ाइल",
    addRecord: "+ मेडिकल रिकॉर्ड जोड़ें",
    addRecordShort: "+ रिकॉर्ड जोड़ें",
    exportFhir: "FHIR JSON डाउनलोड",
    bloodPressure: "ब्लड प्रेशर",
    spo2Level: "SpO2 स्तर",
    heartRate: "हृदय गति",
    totalVisits: "कुल विज़िट",
    activeDepartments: "सक्रिय विभाग",
    authorizedRecords: "अधिकृत रिकॉर्ड",
    allSpecialties: "सभी विशेषज्ञताएं",
    latestVitals: "नवीनतम वाइटल्स",
    noVitalsYet: "अभी कोई वाइटल्स नहीं",
    contactLocation: "संपर्क और पता",
    medicalRecordsTitle: "मेडिकल रिकॉर्ड और प्रिस्क्रिप्शन",
    medicalRecordsSub: "सभी विशेषज्ञताओं का संपूर्ण मेडिकल इतिहास।",
    searchRecordsPlaceholder: "बीमारी, दवा या विशेषज्ञता खोजें...",
    noMatchingRecords: "कोई मेडिकल रिकॉर्ड नहीं मिला।",
    vitalsHistoryTitle: "क्लिनिकल वाइटल्स इतिहास",
  },
  te: {
    tagline: "సమగ్ర క్లినికల్ రికార్డులు",
    heroTitle1: "ఆరోగ్య సంరక్షణ కష్టమే,",
    heroTitle2: "కానీ సులభంగా నిర్వహించవచ్చు.",
    heroSub: "మీ మెడికల్ రికార్డులు, వైటల్స్, వాయిస్ నోట్స్ మరియు ప్రిస్క్రిప్షన్లను ఒకే సురక్షిత వేదికపై ఉంచండి—స్పెషాలిటీ యాక్సెస్ మరియు 7-రోజుల అనుమతితో.",
    createAccount: "ఖాతా సృష్టించండి",
    signInTitle: "మీ ఖాతాలో సైన్ ఇన్ చేయండి",
    signInSub: "మీ పాత్రను ఎంచుకుని ID, ఇమెయిల్ లేదా ఫోన్ నంబర్‌తో లాగిన్ చేయండి.",
    patient: "రోగి",
    doctor: "డాక్టర్",
    worker: "సిబ్బంది",
    password: "పాస్‌వర్డ్",
    continueAs: "కొనసాగండి:",
    signingIn: "సైన్ ఇన్ అవుతోంది...",
    searchCmd: "⌘K శోధన",
    scanQr: "QR స్కాన్",
    myLiveQr: "నా లైవ్ QR",
    logout: "లాగౌట్",
    tabOverview: "అవలోకనం",
    tabRecords: "రికార్డులు & వైటల్స్",
    tabVoice: "వాయిస్, OCR & అనుమతి",
    tabProfile: "ప్రొఫైల్ & సెట్టింగ్స్",
    load: "లోడ్",
    yearsOld: "సంవత్సరాలు",
    activeDossier: "క్రియాశీల క్లినికల్ ఫైల్",
    addRecord: "+ మెడికల్ రికార్డ్ జోడించండి",
    addRecordShort: "+ రికార్డ్ జోడించండి",
    exportFhir: "FHIR JSON డౌన్‌లోడ్",
    bloodPressure: "రక్తపోటు (BP)",
    spo2Level: "SpO2 స్థాయి",
    heartRate: "హృదయ స్పందన",
    totalVisits: "మొత్తం సందర్శనలు",
    activeDepartments: "విభాగాలు",
    authorizedRecords: "అధీకృత రికార్డులు",
    allSpecialties: "అన్ని స్పెషాలిటీలు",
    latestVitals: "తాజా వైటల్స్",
    noVitalsYet: "ఇంకా వైటల్స్ లేవు",
    contactLocation: "సంప్రదింపు & చిరునామా",
    medicalRecordsTitle: "మెడికల్ రికార్డులు & ప్రిస్క్రిప్షన్లు",
    medicalRecordsSub: "అన్ని స్పెషాలిటీల పూర్తి వైద్య చరిత్ర.",
    searchRecordsPlaceholder: "వ్యాధి, మందులు లేదా స్పెషాలిటీని శోధించండి...",
    noMatchingRecords: "సరిపోయే మెడికల్ రికార్డులు కనుగొనబడలేదు.",
    vitalsHistoryTitle: "క్లినికల్ వైటల్స్ చరిత్ర",
  },
};

type LanguageContextValue = {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  setLang: () => {},
  t: (key) => TRANSLATIONS.en[key] || key,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("en");

  useEffect(() => {
    const saved = localStorage.getItem("pulsevault_lang") as LangCode | null;
    if (saved && (saved === "en" || saved === "hi" || saved === "te")) {
      setLangState(saved);
    }
  }, []);

  const setLang = (next: LangCode) => {
    setLangState(next);
    localStorage.setItem("pulsevault_lang", next);
  };

  const t = (key: string) => TRANSLATIONS[lang][key] || TRANSLATIONS.en[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function LanguageSwitcher() {
  const { lang, setLang } = useLanguage();
  const options: { code: LangCode; label: string }[] = [
    { code: "en", label: "English" },
    { code: "hi", label: "\u0939\u093f\u0928\u094d\u0926\u0940" },
    { code: "te", label: "\u0c24\u0c46\u0c32\u0c41\u0c17\u0c41" },
  ];

  return (
    <div
      role="group"
      aria-label="Choose language"
      className="inline-flex items-center rounded-lg border border-[#d6d1c4] dark:border-[#2c3431] bg-[#f3f2ed] dark:bg-[#171a18] p-0.5"
    >
      {options.map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLang(opt.code)}
            className={`px-3 min-h-[38px] text-sm font-semibold rounded-md transition-colors ${
              active
                ? "bg-[#0f5c4d] text-white"
                : "text-[#181a19] dark:text-[#e5e7eb] hover:bg-[#e8e3d6] dark:hover:bg-[#232927]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}