import type { Metadata } from "next";
import { Newsreader, DM_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/components/LanguageContext";
import ThemeToggle from "@/components/ThemeToggle";
import FullScreenTranslator from "../components/FullScreenTranslator";

const serif = Newsreader({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "MedRec - Medical Records",
  icons: { icon: "/medrec-logo.png" },
  description: "Longitudinal medical records, live vitals, voice intake, and specialty RBAC.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem("pv-theme");
    var mode = saved === "dark" ? "dark" : "light";
    var root = document.documentElement;
    root.classList.toggle("dark", mode === "dark");
    root.dataset.theme = mode;
    root.style.colorScheme = mode;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased overflow-x-hidden transition-colors duration-200">
        <LanguageProvider>
          {children}
          <ThemeToggle />
        </LanguageProvider>
              <FullScreenTranslator />
      </body>
    </html>
  );
}