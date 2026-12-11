import { ImageResponse } from "next/og";

// Link-Vorschau (WhatsApp, LinkedIn, Mail …). Neutral, ohne Zeitungs-Branding.
export const alt = "Wetter-Automat – Wettermeldung für alle neun Bundesländer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#f6f5f1",
          color: "#1b1f23",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              background: "#0f5c73",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ width: 34, height: 34, borderRadius: 17, background: "#f6d77a" }} />
          </div>
          <div style={{ fontSize: 30, color: "#0f5c73", fontWeight: 700 }}>Wetter-Automat</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1 }}>
            Wettermeldung für alle neun Bundesländer
          </div>
          <div style={{ fontSize: 32, color: "#4a5158", lineHeight: 1.35 }}>
            Aus der Prognose von GeoSphere Austria – mit Zahlen-Check. Der Mensch prüft und entscheidet.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#4a5158" }}>
          Entwurf für die Redaktion · Demo mit Zugangscode
        </div>
      </div>
    ),
    size,
  );
}
