/** Schlüssel der gespeicherten Theme-Wahl in localStorage. */
export const THEME_KEY = "wetter-automat-theme";

/**
 * Läuft im <head> vor dem ersten Paint: gespeicherte Wahl, sonst Systemeinstellung.
 * Bewusst kein Client-Modul, damit das Layout (Server) den String direkt bekommt.
 * Siehe node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
