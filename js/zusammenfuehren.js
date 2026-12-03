// Führt die Daten zweier Geräte zusammen. Reine Funktionen, ohne Browser testbar.
// Die Vermerke liegen neben den Daten (eigener Speicherplatz), das Datenformat bleibt Version 1:
//   pruef:     { "feld:id": Prüfsumme des zuletzt gesehenen Eintrags }
//   zeiten:    { "feld:id": Zeit der letzten Änderung in ms }, fehlt = seit dem Verbinden unverändert
//   geloescht: { "feld:id": Zeit der Löschung in ms }, bleibt dauerhaft
const FELDER = ["tiere", "futter", "mahlzeiten", "gewichte", "freigaben", "besondereTage"];

// Feste Reihenfolge der Schlüssel, damit { a, b } und { b, a } gleich sind.
function text(wert) {
  if (Array.isArray(wert)) return `[${wert.map(text).join(",")}]`;
  if (wert !== null && typeof wert === "object") {
    return `{${Object.keys(wert).filter((k) => wert[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${text(wert[k])}`).join(",")}}`;
  }
  return JSON.stringify(wert ?? null);
}

// Schnelle Prüfsumme mit 53 Bit (cyrb53): nur zum Erkennen von Änderungen, nicht zum Absichern.
function pruefsumme(eintrag) {
  const t = text(eintrag);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) {
    const z = t.charCodeAt(i);
    a = Math.imul(a ^ z, 2654435761);
    b = Math.imul(b ^ z, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

function pruefsummen(daten) {
  const summen = {};
  for (const feld of FELDER) for (const e of daten[feld] ?? []) summen[`${feld}:${e.id}`] = pruefsumme(e);
  return summen;
}

export function startVermerke(daten) {
  return { pruef: pruefsummen(daten), zeiten: {}, geloescht: {} };
}

// Vergleicht mit dem zuletzt gesehenen Stand und vermerkt Änderungen und Löschungen. Gibt zurück, ob es welche gab.
export function vermerken(daten, vermerke, jetzt) {
  const neu = pruefsummen(daten);
  let geaendert = false;
  // Geht die Uhr nach, muss die spätere Änderung trotzdem jünger sein als alles schon Bekannte zu diesem Eintrag.
  const zeit = (k) => Math.max(jetzt, (vermerke.zeiten[k] ?? 0) + 1, (vermerke.geloescht[k] ?? 0) + 1);
  for (const k of Object.keys(neu)) {
    if (neu[k] === vermerke.pruef[k]) continue;
    vermerke.zeiten[k] = zeit(k);
    delete vermerke.geloescht[k];
    geaendert = true;
  }
  for (const k of Object.keys(vermerke.pruef)) {
    if (k in neu) continue;
    vermerke.geloescht[k] = zeit(k);
    delete vermerke.zeiten[k];
    geaendert = true;
  }
  vermerke.pruef = neu;
  return geaendert;
}

const juenger = (a, b) => {
  const e = { ...a };
  for (const [k, z] of Object.entries(b)) e[k] = Math.max(e[k] ?? 0, z);
  return e;
};

// eigene und fremde: { daten, vermerke }. Bei gleicher Zeit gilt die eigene Fassung.
export function zusammenfuehren(eigene, fremde, jetzt) {
  const zeiten = juenger(eigene.vermerke.zeiten, fremde.vermerke.zeiten);
  const geloescht = juenger(eigene.vermerke.geloescht, fremde.vermerke.geloescht);
  const daten = { ...structuredClone(fremde.daten), ...structuredClone(eigene.daten) };
  for (const feld of FELDER) {
    const andere = new Map((fremde.daten[feld] ?? []).map((e) => [e.id, e]));
    const liste = [];
    const nimm = (e, zeit) => {
      const k = `${feld}:${e.id}`;
      if (k in geloescht && geloescht[k] >= zeit) return;
      delete geloescht[k];
      liste.push(structuredClone(e));
    };
    for (const e of eigene.daten[feld] ?? []) {
      const k = `${feld}:${e.id}`;
      const hier = eigene.vermerke.zeiten[k] ?? 0;
      const dort = fremde.vermerke.zeiten[k] ?? 0;
      const anderer = andere.get(e.id);
      andere.delete(e.id);
      if (anderer && dort > hier) nimm(anderer, dort);
      else nimm(e, hier);
    }
    for (const e of andere.values()) nimm(e, fremde.vermerke.zeiten[`${feld}:${e.id}`] ?? 0);
    daten[feld] = liste;
  }
  for (const k of Object.keys(zeiten)) if (k in geloescht) delete zeiten[k];
  doppelteSorten(daten, zeiten, geloescht, jetzt);
  return { daten, vermerke: { pruef: pruefsummen(daten), zeiten, geloescht } };
}

// Beide Handys haben dieselbe Sorte aus der Futterliste hinzugefügt: Die kleinere Kennung bleibt, auf jedem Gerät dieselbe.
// Nur bei gleichen kcal, sonst würden sich frühere Tage ändern.
function doppelteSorten(daten, zeiten, geloescht, jetzt) {
  const bleibt = new Map();
  for (const f of [...daten.futter].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!f.listeId) continue;
    const art = `${f.listeId}|${f.kcalPro100g}`;
    if (!bleibt.has(art)) {
      bleibt.set(art, f.id);
      continue;
    }
    for (const m of daten.mahlzeiten) {
      if (m.futterId !== f.id) continue;
      m.futterId = bleibt.get(art);
      const k = `mahlzeiten:${m.id}`;
      zeiten[k] = Math.max(jetzt, (zeiten[k] ?? 0) + 1);
    }
    const k = `futter:${f.id}`;
    geloescht[k] = Math.max(jetzt, (zeiten[k] ?? 0) + 1);
    delete zeiten[k];
    daten.futter = daten.futter.filter((x) => x !== f);
  }
}

export function gemeinsamesTier(a, b) {
  return a.tiere.some((t) => b.tiere.some((u) => u.id === t.id));
}

export function unterschiede(hier, dort) {
  const a = pruefsummen(hier);
  const b = pruefsummen(dort);
  const e = { nurHier: 0, nurDort: 0, anders: 0 };
  for (const k of Object.keys(a)) {
    if (!(k in b)) e.nurHier += 1;
    else if (a[k] !== b[k]) e.anders += 1;
  }
  for (const k of Object.keys(b)) if (!(k in a)) e.nurDort += 1;
  return e;
}

export function gleicherStand(a, b) {
  return text([startVermerke(a.daten).pruef, a.vermerke.zeiten, a.vermerke.geloescht]) === text([startVermerke(b.daten).pruef, b.vermerke.zeiten, b.vermerke.geloescht]);
}
