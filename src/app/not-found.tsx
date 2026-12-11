import Link from "next/link";

export default function NotFound() {
  return (
    <main id="entwurf" className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 text-center shadow-sm">
        <p className="text-sm font-semibold text-muted">Fehler 404</p>
        <h1 className="mt-1 font-serif text-2xl font-bold tracking-tight">Diese Seite gibt es nicht</h1>
        <p className="mt-2 text-sm text-muted">Vielleicht ist die Adresse falsch geschrieben.</p>
        <Link
          href="/"
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-hover"
        >
          Zum Wetter-Automat
        </Link>
      </div>
    </main>
  );
}
