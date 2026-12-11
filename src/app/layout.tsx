import type { Metadata, Viewport } from "next";
import { THEME_SCRIPT } from "@/lib/ui/theme";
import "./globals.css";

const DESCRIPTION =
  "Wettermeldung für alle neun Bundesländer aus der Prognose von GeoSphere Austria – als Entwurf für die Redaktion, mit Zahlen-Check.";

export const metadata: Metadata = {
  // Für absolute Links in der Vorschau (og:image). Auf Vercel die Produktionsadresse.
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000",
  ),
  title: "Wetter-Automat",
  description: DESCRIPTION,
  openGraph: {
    title: "Wetter-Automat – Wettermeldung für alle neun Bundesländer",
    description: DESCRIPTION,
    siteName: "Wetter-Automat",
    locale: "de_AT",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  robots: { index: false, follow: false },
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
