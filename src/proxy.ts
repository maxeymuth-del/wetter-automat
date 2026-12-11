import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessCode, accessMode, hasAccess } from "@/lib/server/access";

/**
 * Zugangsschutz für alle Seiten und API-Routen außer der Code-Seite selbst.
 * Siehe src/lib/server/access.ts.
 */
export async function proxy(request: NextRequest) {
  const mode = accessMode();
  if (mode === "open") return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (mode === "misconfigured") {
    const message = "Zugangscode nicht konfiguriert. Bitte ACCESS_CODE in den Umgebungsvariablen setzen.";
    return isApi
      ? NextResponse.json({ code: "access_not_configured", message }, { status: 503 })
      : new NextResponse(`<!doctype html><html lang="de-AT"><meta charset="utf-8"><title>Wetter-Automat</title><body style="font-family:system-ui,sans-serif;padding:2rem"><h1>Wetter-Automat</h1><p>${message}</p></body></html>`, {
          status: 503,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
  }

  if (await hasAccess(request.cookies.get(ACCESS_COOKIE)?.value, accessCode()!)) {
    return NextResponse.next();
  }

  if (isApi) {
    return NextResponse.json(
      { code: "unauthorized", message: "Zugangscode fehlt. Bitte die Seite neu laden und den Code eingeben." },
      { status: 401 },
    );
  }
  const url = new URL("/zugang", request.url);
  if (pathname !== "/" || search) url.searchParams.set("weiter", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Alles außer statischen Dateien, Icon, Link-Vorschau-Bild und der Code-Seite samt ihrer API
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|opengraph-image|zugang|api/zugang).*)"],
};
