import type { Metadata } from "next";
import { AccessForm } from "./AccessForm";

export const metadata: Metadata = {
  title: "Zugang – Wetter-Automat",
  robots: { index: false, follow: false },
};

export default function ZugangPage() {
  return (
    <main id="entwurf" className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6 shadow-sm">
        <h1 className="font-serif text-2xl font-bold tracking-tight">Wetter-Automat</h1>
        <p className="mt-2 text-sm text-muted">
          Schreibt aus der Prognose von GeoSphere Austria eine Wettermeldung für alle neun Bundesländer, als
          Entwurf für die Redaktion.
        </p>
        <p className="mt-2 text-sm text-muted">
          Die Demo ist geschützt. Den Zugangscode hast du zusammen mit dem Link bekommen.
        </p>
        <AccessForm />
      </div>
    </main>
  );
}
