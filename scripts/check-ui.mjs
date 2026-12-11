// Barrierefreiheits-Check (axe) und README-Screenshots gegen einen laufenden Server.
//
//   npm run build && npm start            # in einem Terminal
//   node scripts/check-ui.mjs             # axe-Prüfung, hell und dunkel, Desktop und Handy
//   node scripts/check-ui.mjs --shots     # zusätzlich Screenshots nach docs/
//
// Nutzt das installierte Google Chrome (playwright-core lädt keinen eigenen Browser).
// Andere Adresse/Browser: BASE_URL=… CHROME_PATH=… node scripts/check-ui.mjs
// Mit Zugangsschutz: ACCESS_CODE=… wie beim Server setzen.
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SHOTS = process.argv.includes("--shots");

const VIEWS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "handy", width: 390, height: 844, isMobile: true, hasTouch: true },
];
const THEMES = ["hell", "dunkel"];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let violations = 0;

for (const view of VIEWS) {
  for (const theme of THEMES) {
    const ctx = await browser.newContext({
      viewport: { width: view.width, height: view.height },
      deviceScaleFactor: 2,
      isMobile: view.isMobile ?? false,
      hasTouch: view.hasTouch ?? false,
      colorScheme: theme === "dunkel" ? "dark" : "light",
      locale: "de-AT",
      timezoneId: "Europe/Vienna",
    });
    // Code-Seite (ohne Anmeldung) prüfen
    {
      const p = await ctx.newPage();
      await p.goto(`${BASE}/zugang`, { waitUntil: "networkidle" });
      const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      console.log(`\n${view.name} / ${theme} / zugang: ${r.violations.length} Befund(e)`);
      for (const v of r.violations) {
        violations++;
        console.log(`  [${v.impact}] ${v.id}: ${v.help}`);
      }
      await p.close();
    }

    // Mit Zugangsschutz: erst anmelden (Cookie landet im Kontext)
    if (process.env.ACCESS_CODE) {
      const login = await ctx.request.post(`${BASE}/api/zugang`, { data: { code: process.env.ACCESS_CODE } });
      if (!login.ok()) throw new Error(`Anmeldung fehlgeschlagen: ${login.status()}`);
    }
    const page = await ctx.newPage();
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Regel-Entwurf" }).click();
    await page.getByText("Alle", { exact: false }).first().waitFor();

    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    console.log(`\n${view.name} / ${theme}: ${result.violations.length} Befund(e), ${result.passes.length} Regeln bestanden`);
    for (const v of result.violations) {
      violations++;
      console.log(`  [${v.impact}] ${v.id}: ${v.help}`);
      for (const n of v.nodes.slice(0, 5)) console.log(`     ${n.target.join(" ")} – ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`);
    }

    if (SHOTS) {
      const file = `docs/${view.name}-${theme}.png`;
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: file });
      console.log(`  Screenshot: ${file}`);
    }
    await ctx.close();
  }
}

await browser.close();
console.log(violations ? `\n${violations} Befund(e) insgesamt.` : "\nKeine axe-Befunde.");
process.exit(violations ? 1 : 0);
