// Abgleich-Server ohne Zusatzpakete. Speichert nur verschlüsselte Blöcke, die er nicht lesen kann.
// Start: PORT=8081 ORDNER=./daten HERKUNFT=https://kilossos.de node server.js
// Hört nur auf 127.0.0.1; davor gehört ein Webserver mit HTTPS.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";

const BEHALTEN = 10;
const marke = (inhalt) => `"${crypto.createHash("sha256").update(inhalt).digest("hex")}"`;

export function erstelleServer({ ordner, herkunft, maxRaeume = 1, maxBytes = 8 * 1024 * 1024 }) {
  fs.mkdirSync(ordner, { recursive: true });
  const staende = (raum) => {
    try {
      return fs.readdirSync(path.join(ordner, raum)).filter((n) => /^\d+$/.test(n)).map(Number).sort((a, b) => a - b);
    } catch {
      return [];
    }
  };

  function schreiben(raum, erwartet, inhalt) {
    const liste = staende(raum);
    const stand = liste.at(-1) ?? 0;
    if (!stand && fs.readdirSync(ordner).length >= maxRaeume) return [403];
    if (erwartet !== stand) return [412];
    const ziel = path.join(ordner, raum);
    fs.mkdirSync(ziel, { recursive: true });
    // Erst fertig schreiben, dann umbenennen: Ein Absturz hinterlässt keinen halben Stand.
    fs.writeFileSync(path.join(ziel, "neu.tmp"), inhalt, { flush: true });
    fs.renameSync(path.join(ziel, "neu.tmp"), path.join(ziel, String(stand + 1)));
    for (const alt of liste.slice(0, Math.max(0, liste.length + 1 - BEHALTEN))) fs.rmSync(path.join(ziel, String(alt)));
    return [204, stand + 1];
  }

  return http.createServer((anfrage, antwort) => {
    const ende = (status, kopf = {}, inhalt) => antwort.writeHead(status, kopf).end(inhalt);
    if (herkunft.includes(anfrage.headers.origin)) {
      antwort.setHeader("Access-Control-Allow-Origin", anfrage.headers.origin);
      antwort.setHeader("Access-Control-Allow-Methods", "GET, PUT, DELETE");
      antwort.setHeader("Access-Control-Allow-Headers", "If-Match, If-None-Match");
      antwort.setHeader("Access-Control-Expose-Headers", "X-Stand, ETag");
    }
    antwort.setHeader("Vary", "Origin");
    antwort.setHeader("Cache-Control", "no-store");
    const raum = /^\/v1\/([0-9a-f]{64})$/.exec(anfrage.url)?.[1];
    if (!raum) return ende(404);
    if (anfrage.method === "OPTIONS") return ende(204);
    if (anfrage.method === "GET") {
      const stand = staende(raum).at(-1);
      if (!stand) return ende(404);
      const inhalt = fs.readFileSync(path.join(ordner, raum, String(stand)));
      const kopf = { "X-Stand": stand, ETag: marke(inhalt) };
      if (anfrage.headers["if-none-match"] === kopf.ETag) return ende(304, kopf);
      return ende(200, { ...kopf, "Content-Type": "application/octet-stream" }, inhalt);
    }
    // „Trennen“ in der App (seit 0.99.0): Raum samt älteren Ständen weg, der Platz ist frei. Nur wer den Code kennt, kennt den Raum.
    if (anfrage.method === "DELETE") {
      fs.rmSync(path.join(ordner, raum), { recursive: true, force: true });
      return ende(204);
    }
    if (anfrage.method !== "PUT") return ende(405);
    const erwartet = anfrage.headers["if-match"];
    if (!/^\d{1,15}$/.test(erwartet ?? "")) return ende(428);
    const teile = [];
    let groesse = 0;
    anfrage.on("data", (teil) => {
      groesse += teil.length;
      if (groesse <= maxBytes) return teile.push(teil);
      if (!antwort.headersSent) ende(413, { Connection: "close" });
    });
    anfrage.on("end", () => {
      if (antwort.headersSent) return;
      try {
        const inhalt = Buffer.concat(teile);
        const [status, stand] = schreiben(raum, Number(erwartet), inhalt);
        ende(status, stand ? { "X-Stand": stand, ETag: marke(inhalt) } : {});
      } catch (fehler) {
        console.error(fehler.message);
        ende(500);
      }
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8081;
  erstelleServer({
    ordner: process.env.ORDNER ?? path.join(import.meta.dirname, "daten"),
    herkunft: (process.env.HERKUNFT ?? "https://kilossos.de").split(","),
    maxRaeume: Number(process.env.MAX_RAEUME) || 1,
  }).listen(port, "127.0.0.1", () => console.log(`Abgleich-Server auf http://127.0.0.1:${port}`));
}
