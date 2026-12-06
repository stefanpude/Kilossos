import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { neuerCode, codeAusText, schluesselAus, verschluesseln, entschluesseln, hole, sende, Konflikt, abgleichen, verbindungsLink, entferne, Beendet } from "../js/abgleich.js";
import { startVermerke, vermerken } from "../js/zusammenfuehren.js";
import { erstelleServer } from "../abgleich-server/server.js";

async function mitServer(pruefung, optionen = {}) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "kilossos-abgleich-"));
  const server = erstelleServer({ ordner, herkunft: ["https://kilossos.de"], ...optionen });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    await pruefung(`http://127.0.0.1:${server.address().port}`, ordner);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    fs.rmSync(ordner, { recursive: true });
  }
}

test("Code: eindeutig und aus dem QR-Text lesbar, Unsinn wird abgelehnt", () => {
  const code = neuerCode();
  assert.notEqual(code, neuerCode());
  assert.equal(codeAusText(` kilossos:${code}\n`), code);
  assert.equal(codeAusText(code), code);
  assert.equal(codeAusText("4770608260286"), null);
  assert.equal(codeAusText(code + "x"), null);
});

test("verschlüsselt und wieder lesbar, mit falschem Code nicht", async () => {
  const s = await schluesselAus(neuerCode());
  const blob = await verschluesseln(s, { name: "Kito" });
  assert.ok(!Buffer.from(blob).toString("latin1").includes("Kito"));
  assert.deepEqual(await entschluesseln(s, blob), { name: "Kito" });
  await assert.rejects(entschluesseln(await schluesselAus(neuerCode()), blob));
});

test("derselbe Code ergibt auf jedem Gerät denselben Raum, der Code steht nicht darin", async () => {
  const code = neuerCode();
  assert.equal((await schluesselAus(code)).raum, (await schluesselAus(code)).raum);
  assert.notEqual((await schluesselAus(code)).raum, code);
});

test("senden und holen; ein veralteter Stand wird abgelehnt statt überschrieben", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    assert.equal(await hole(url, s), null);
    assert.equal((await sende(url, s, { n: 1 }, 0)).stand, 1);
    const { marke } = await sende(url, s, { n: 2 }, 1);
    await assert.rejects(sende(url, s, { n: 99 }, 1), Konflikt);
    assert.deepEqual(await hole(url, s), { inhalt: { n: 2 }, stand: 2, marke });
  });
});

test("gleichzeitig gesendet: genau einer gewinnt", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    await sende(url, s, { n: 0 }, 0);
    const e = await Promise.allSettled([1, 2, 3, 4].map((n) => sende(url, s, { n }, 1)));
    assert.equal(e.filter((x) => x.status === "fulfilled").length, 1);
  });
});

test("Server: nur so viele Haushalte wie erlaubt", async () => {
  await mitServer(async (url) => {
    await sende(url, await schluesselAus(neuerCode()), {}, 0);
    await assert.rejects(sende(url, await schluesselAus(neuerCode()), {}, 0), /403/);
  }, { maxRaeume: 1 });
});

test("Server: zu große Daten, falsche Pfade und fremde Herkunft abgelehnt", async () => {
  await mitServer(async (url) => {
    const raum = "a".repeat(64);
    const put = (koerper) => fetch(`${url}/v1/${raum}`, { method: "PUT", body: koerper, headers: { "If-Match": "0" } });
    assert.equal((await put(new Uint8Array(2000))).status, 413);
    assert.equal((await fetch(`${url}/v1/..%2f..%2fetc`)).status, 404);
    assert.equal((await fetch(`${url}/`)).status, 404);
    const mit = (origin) => fetch(`${url}/v1/${raum}`, { method: "OPTIONS", headers: { Origin: origin } });
    assert.equal((await mit("https://kilossos.de")).headers.get("access-control-allow-origin"), "https://kilossos.de");
    assert.equal((await mit("https://boese.example")).headers.get("access-control-allow-origin"), null);
  }, { maxBytes: 1000 });
});

test("Server: ältere Stände bleiben als Sicherung, höchstens zehn", async () => {
  await mitServer(async (url, ordner) => {
    const s = await schluesselAus(neuerCode());
    for (let i = 0; i < 14; i++) await sende(url, s, { i }, i);
    assert.equal(fs.readdirSync(path.join(ordner, s.raum)).length, 10);
    assert.deepEqual((await hole(url, s)).inhalt, { i: 13 });
  });
});

const bestand = () => ({
  version: 1,
  tiere: [{ id: "kito", name: "Kito", art: "katze" }],
  futter: [{ id: "f", name: "Sheba", typ: "nass", kcalPro100g: 77 }],
  mahlzeiten: [], gewichte: [], freigaben: [], besondereTage: [],
});
const geraet = () => ({ daten: bestand(), vermerke: startVermerke(bestand()) });
const futtern = (g, id) => g.daten.mahlzeiten.push({ id, tierId: "kito", futterId: "f", gramm: 50, zeitpunkt: "2026-12-03T07:00:00.000Z" });

test("abgleichen: zwei Handys haben danach denselben Stand, Löschen eingeschlossen", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    let a = geraet();
    let b = geraet();
    futtern(a, "ma");
    futtern(b, "mb");
    a = await abgleichen(url, s, a, 100);
    b = await abgleichen(url, s, b, 200);
    a = await abgleichen(url, s, a, 300);
    assert.deepEqual(a.daten, b.daten);
    assert.equal(a.daten.mahlzeiten.length, 2);
    a.daten.mahlzeiten = a.daten.mahlzeiten.filter((m) => m.id !== "mb");
    a = await abgleichen(url, s, a, 400);
    b = await abgleichen(url, s, b, 500);
    assert.deepEqual(b.daten.mahlzeiten.map((m) => m.id), ["ma"]);
  });
});

test("abgleichen: ohne Änderung wird nichts gesendet", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    const a = await abgleichen(url, s, geraet(), 100);
    await abgleichen(url, s, a, 200);
    assert.equal((await hole(url, s)).stand, 1);
  });
});

test("abgleichen: ändert die übergebenen Daten nicht", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    const a = geraet();
    futtern(a, "ma");
    const vorher = JSON.stringify(a);
    await abgleichen(url, s, a, 100);
    assert.equal(JSON.stringify(a), vorher);
  });
});

test("abgleichen: gleichzeitig von drei Handys geht nichts verloren", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    await abgleichen(url, s, geraet(), 50);
    await Promise.all(["m1", "m2", "m3"].map((id, i) => {
      const g = geraet();
      futtern(g, id);
      return abgleichen(url, s, g, 100 + i);
    }));
    assert.equal((await hole(url, s)).inhalt.daten.mahlzeiten.length, 3);
  });
});

test("abgleichen: kaputter oder fremder Stand auf dem Server wird nicht übernommen", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    await sende(url, s, { daten: { version: 2 }, vermerke: {} }, 0);
    await assert.rejects(abgleichen(url, s, geraet(), 100), /Format/);
    const fremd = geraet();
    fremd.daten.tiere[0].id = "andere";
    await sende(url, s, fremd, 1);
    await assert.rejects(abgleichen(url, s, geraet(), 100), /anderen Tieren/);
  });
});

test("hole: unverändert wird ohne Inhalt beantwortet, nach einer Änderung kommt der neue Stand", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    const { marke } = await sende(url, s, { n: 1 }, 0);
    assert.equal(await hole(url, s, marke), "unveraendert");
    const antwort = await fetch(`${url}/v1/${s.raum}`, { headers: { "If-None-Match": marke } });
    assert.equal(antwort.status, 304);
    assert.equal((await antwort.arrayBuffer()).byteLength, 0);
    await sende(url, s, { n: 2 }, 1);
    assert.deepEqual((await hole(url, s, marke)).inhalt, { n: 2 });
  });
});

test("abgleichen: nichts Neues ergibt null, eigene Änderungen gehen trotzdem raus", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    const a = await abgleichen(url, s, geraet(), 100);
    assert.equal(await abgleichen(url, s, a, 200), null);
    futtern(a, "neu");
    assert.equal((await abgleichen(url, s, a, 300)).daten.mahlzeiten.length, 1);
    assert.equal((await hole(url, s)).inhalt.daten.mahlzeiten.length, 1);
  });
});

test("abgleichen: schon vermerkte, noch nicht gesendete Änderung geht ohne Marke raus", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    const a = await abgleichen(url, s, geraet(), 100);
    futtern(a, "neu");
    vermerken(a.daten, a.vermerke, 150);
    await abgleichen(url, s, { daten: a.daten, vermerke: a.vermerke }, 200);
    assert.equal((await hole(url, s)).inhalt.daten.mahlzeiten.length, 1);
  });
});

test("Server: erlaubt die Nachfrage nach Neuem auch von der App-Adresse aus", async () => {
  await mitServer(async (url) => {
    const a = await fetch(`${url}/v1/${"a".repeat(64)}`, { method: "OPTIONS", headers: { Origin: "https://kilossos.de" } });
    assert.match(a.headers.get("access-control-allow-headers"), /If-None-Match/);
    assert.match(a.headers.get("access-control-expose-headers"), /ETag/);
  });
});

test("App: Abgleich-Server ist auf kilossos.de die eigene HTTPS-Adresse, lokal der Testserver, sonst keiner", async () => {
  const quelle = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const rumpf = quelle.match(/function abgleichServer\(\) \{([\s\S]*?)\n\}/)[1];
  const fuer = (hostname) => new Function("location", rumpf)({ hostname });
  assert.equal(fuer("kilossos.de"), "https://abgleich.kilossos.de");
  assert.equal(fuer("localhost"), "http://127.0.0.1:8081");
  assert.equal(fuer("stefanpude.github.io"), "");
});

test("Verbindungslink: führt zu kilossos.de, der Code steht nur hinter # und kommt wieder heraus", () => {
  const code = neuerCode();
  const link = verbindungsLink(code);
  assert.equal(link, `https://kilossos.de/#abgleich=${code}`);
  assert.equal(new URL(link).search, "");
  assert.equal(codeAusText(link), code);
  assert.equal(codeAusText(`#abgleich=${code}`), code);
  assert.equal(codeAusText(`https://boese.example/#abgleich=${code}`), null);
});

// Seit 0.99.0: „Trennen“ gibt den Raum frei. Vorher blieb er liegen, und der einzige Platz war belegt.
test("Server: Raum löschen gibt den Platz frei, zweimal löschen schadet nicht", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    await sende(url, s, {}, 0);
    await entferne(url, s);
    await entferne(url, s);
    assert.equal(await hole(url, s), null);
    await sende(url, await schluesselAus(neuerCode()), {}, 0); // neuer Haushalt passt wieder hinein
  }, { maxRaeume: 1 });
});

test("Server: erlaubt das Löschen auch von der App-Adresse aus", async () => {
  await mitServer(async (url) => {
    const a = await fetch(`${url}/v1/${"a".repeat(64)}`, { method: "OPTIONS", headers: { Origin: "https://kilossos.de" } });
    assert.match(a.headers.get("access-control-allow-methods"), /DELETE/);
  });
});

test("abgleichen: Raum vom anderen Handy gelöscht, dann trennt sich dieses Handy, statt ihn neu anzulegen", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    let a = await abgleichen(url, s, geraet(), 100);
    let b = await abgleichen(url, s, geraet(), 200);
    assert.equal(a.verbunden, true);
    await entferne(url, s); // a trennt
    futtern(b, "mb");
    await assert.rejects(abgleichen(url, s, b, 300), Beendet);
    assert.equal(await hole(url, s), null);
  });
});

test("abgleichen: beim ersten Mal wird ein leerer Raum ganz normal angelegt", async () => {
  await mitServer(async (url) => {
    const s = await schluesselAus(neuerCode());
    await abgleichen(url, s, geraet(), 100);
    assert.equal((await hole(url, s)).stand, 1);
  });
});

// Seit 0.99.0: Der Service Worker fing auch die Anfragen an abgleich.kilossos.de ab, legte jeden Stand in den Cache und
// lieferte nach dem Löschen des Raums den alten Stand, ohne Netz sogar die Startseite.
test("Service Worker: kümmert sich nur um eigene Dateien, nicht um den Abgleich-Server", async () => {
  const quelle = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  let behandler;
  const self = { location: { origin: "https://kilossos.de" }, addEventListener: (art, f) => { if (art === "fetch") behandler = f; } };
  const caches = { match: async () => undefined, open: async () => ({ put() {}, addAll: async () => {} }), keys: async () => [] };
  new Function("self", "caches", "fetch", quelle)(self, caches, async () => ({ ok: true, clone: () => ({}) }));
  const anfrage = (url) => {
    let uebernommen = false;
    behandler({ request: { method: "GET", url }, respondWith: () => { uebernommen = true; } });
    return uebernommen;
  };
  assert.equal(anfrage("https://abgleich.kilossos.de/v1/" + "a".repeat(64)), false);
  assert.equal(anfrage("https://kilossos.de/app.js"), true);
});
