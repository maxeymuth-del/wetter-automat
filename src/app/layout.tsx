import type { Metadata, Viewport } from "next";
import { THEME_SCRIPT } from "@/lib/ui/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wetter-Automat",
  description:
    "Wettermeldung für alle neun Bundesländer aus der Prognose von GeoSphere Austria – Entwurf für die Redaktion.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5f1" },
    { media: "(prefers-color-scheme: dark)", color: "#121416" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme setzt das Inline-Skript vor dem ersten Paint (gespeicherte Wahl oder System).
    <html lang="de-AT" data-theme="light" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#entwurf"
          className="sr-only z-50 rounded-md bg-accent px-4 py-3 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Zum Entwurf springen
        </a>
        {children}
      </body>
    </html>
  );
}
