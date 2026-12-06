// Abgleich mit dem Server: Alles wird auf dem Handy verschlüsselt. Der Server kennt nur eine Zufallskennung (Raum),
// Größe und Zeitpunkt. Wer den Code hat, kann mitlesen und schreiben; er steht nur im QR-Code und auf den Handys.
import { vermerken, zusammenfuehren, startVermerke, gemeinsamesTier, gleicherStand } from "./zusammenfuehren.js";
import { istGueltig } from "./daten.js";
import { sicherungPruefen } from "./sicherung.js";

export class Konflikt extends Error {}
export class Beendet extends Error {}

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function neuerCode() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

// Der Code steht hinter #: Dieser Teil eines Links geht nicht an den Server von kilossos.de.
export function verbindungsLink(code) {
  return `https://kilossos.de/#abgleich=${code}`;
}

// Nimmt den Code allein, den Link, das Stück ab # oder die frühere Form „kilossos:…“.
export function codeAusText(text) {
  return /^(?:kilossos:|https:\/\/kilossos\.de\/(?:\?[^#]*)?#abgleich=|#abgleich=)?([A-Za-z0-9_-]{43})$/.exec(String(text).trim())?.[1] ?? null;
}

export async function schluesselAus(code) {
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "HKDF", false, ["deriveBits", "deriveKey"]);
  const hkdf = (zweck) => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: new TextEncoder().encode(zweck) });
  const raum = new Uint8Array(await crypto.subtle.deriveBits(hkdf("kilossos-raum"), basis, 256));
  return {
    raum: [...raum].map((b) => b.toString(16).padStart(2, "0")).join(""),
    aes: await crypto.subtle.deriveKey(hkdf("kilossos-inhalt"), basis, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  };
}

export async function verschluesseln(s, inhalt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const geheim = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, s.aes, new TextEncoder().encode(JSON.stringify(inhalt)));
  const blob = new Uint8Array(12 + geheim.byteLength);
  blob.set(iv);
  blob.set(new Uint8Array(geheim), 12);
  return blob;
}

export async function entschluesseln(s, blob) {
  const klar = await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.slice(0, 12) }, s.aes, blob.slice(12));
  return JSON.parse(new TextDecoder().decode(klar));
}

const anfrage = (url, s, optionen) =>
  fetch(`${url}/v1/${s.raum}`, { cache: "no-store", signal: AbortSignal.timeout(20000), ...optionen });

// null: noch nichts auf dem Server. "unveraendert": noch der Stand mit dieser Marke, ohne Download.
// Sonst { inhalt, stand, marke }.
export async function hole(url, s, marke) {
  const antwort = await anfrage(url, s, marke ? { headers: { "If-None-Match": marke } } : {});
  if (antwort.status === 304) return "unveraendert";
  if (antwort.status === 404) return null;
  if (!antwort.ok) throw new Error(`Server: ${antwort.status}`);
  const stand = Number(antwort.headers.get("X-Stand"));
  return { inhalt: await entschluesseln(s, new Uint8Array(await antwort.arrayBuffer())), stand, marke: antwort.headers.get("ETag") };
}

// Gibt den Raum auf dem Server frei („Trennen“). Schon weg ist auch recht.
export async function entferne(url, s) {
  const antwort = await anfrage(url, s, { method: "DELETE", keepalive: true }); // kommt auch an, wenn die Seite gleich neu lädt
  if (!antwort.ok && antwort.status !== 404) throw new Error(`Server: ${antwort.status}`);
}

// Nur wenn der Server noch genau diesen Stand hat, sonst Konflikt. Gibt { stand, marke } zurück.
export async function sende(url, s, inhalt, stand) {
  const antwort = await anfrage(url, s, { method: "PUT", headers: { "If-Match": String(stand) }, body: await verschluesseln(s, inhalt) });
  if (antwort.status === 412) throw new Konflikt("Der Server hat einen neueren Stand.");
  if (!antwort.ok) throw new Error(`Server: ${antwort.status}`);
  return { stand: Number(antwort.headers.get("X-Stand")), marke: antwort.headers.get("ETag") };
}

// Ein ganzer Abgleich. eigen: { daten, vermerke, marke? }, bleibt unverändert. Gibt den gemeinsamen Stand zurück.
// marke nur mitgeben, wenn seit dem letzten Abgleich nichts vermerkt wurde. Dann heißt null: nichts Neues.
// Bei gleicher Zeit gilt der Server, beim ersten Verbinden also das erste Handy.
export async function abgleichen(url, s, eigen, jetzt) {
  const hier = structuredClone(eigen);
  const geaendert = vermerken(hier.daten, hier.vermerke, jetzt);
  const marke = geaendert ? undefined : hier.marke;
  delete hier.marke;
  delete hier.verbunden;
  // Schon vor dem ersten Senden prüfen: Was die Prüfung ergänzt, gälte sonst beim nächsten Mal als Unterschied.
  const heute = new Date(jetzt).toISOString().slice(0, 10);
  if (!sicherungPruefen(hier.daten, heute)) throw new Error("Der Stand auf diesem Handy ist ungültig.");
  hier.vermerke.pruef = startVermerke(hier.daten).pruef;
  for (let versuch = 0; versuch < 6; versuch++) {
    const server = await hole(url, s, marke);
    if (server === "unveraendert") return null;
    // Schon einmal abgeglichen und der Raum ist weg: Das andere Handy hat getrennt. Nicht neu anlegen, sonst bliebe
    // der Platz auf dem Server belegt (Haustest 05.12.2026).
    if (!server && eigen.verbunden) throw new Beendet("Das andere Handy hat den Abgleich beendet.");
    let neu = hier;
    if (server) {
      const dort = server.inhalt;
      if (!istGueltig(dort?.daten) || !dort.vermerke?.zeiten || !dort.vermerke?.geloescht) throw new Error("Der Stand auf dem Server hat ein unbekanntes Format.");
      if (!gemeinsamesTier(hier.daten, dort.daten)) throw new Error("Der Code gehört zu anderen Tieren.");
      neu = zusammenfuehren(dort, hier, jetzt);
      if (!sicherungPruefen(neu.daten, heute)) throw new Error("Der gemeinsame Stand ist ungültig.");
      neu.vermerke.pruef = startVermerke(neu.daten).pruef;
      if (gleicherStand(neu, dort)) return { ...neu, marke: server.marke, verbunden: true };
    }
    try {
      const { marke: neueMarke } = await sende(url, s, neu, server?.stand ?? 0);
      return { ...neu, marke: neueMarke, verbunden: true };
    } catch (fehler) {
      if (!(fehler instanceof Konflikt)) throw fehler;
    }
  }
  throw new Konflikt("Der Server ist gerade beschäftigt.");
}
