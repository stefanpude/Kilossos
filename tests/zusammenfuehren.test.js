import { test } from "node:test";
import assert from "node:assert/strict";
import { vermerken, zusammenfuehren, startVermerke, unterschiede, gemeinsamesTier } from "../js/zusammenfuehren.js";

const kopie = (x) => structuredClone(x);
const kito = () => ({
  version: 1,
  tiere: [{ id: "kito", name: "Kito", art: "katze" }],
  futter: [{ id: "f1", name: "Sheba", typ: "nass", kcalPro100g: 77, listeId: "sheba" }],
  mahlzeiten: [{ id: "m1", tierId: "kito", futterId: "f1", gramm: 50, zeitpunkt: "2026-12-01T07:00:00.000Z" }],
  gewichte: [], freigaben: [], besondereTage: [],
});
const mahlzeit = (id, gramm = 25) => ({ id, tierId: "kito", futterId: "f1", gramm, zeitpunkt: "2026-12-02T07:00:00.000Z" });
// Zwei gekoppelte Geräte mit gleichem Stand.
const paar = () => {
  const d = kito();
  return [{ daten: kopie(d), vermerke: startVermerke(d) }, { daten: kopie(d), vermerke: startVermerke(d) }];
};
const ids = (s) => s.daten.mahlzeiten.map((m) => m.id).sort();
const merge = (a, b, jetzt = 9000) => zusammenfuehren(a, b, jetzt);

test("neue Mahlzeiten beider Handys bleiben erhalten", () => {
  const [a, b] = paar();
  a.daten.mahlzeiten.push(mahlzeit("ma"));
  b.daten.mahlzeiten.push(mahlzeit("mb"));
  vermerken(a.daten, a.vermerke, 100);
  vermerken(b.daten, b.vermerke, 200);
  assert.deepEqual(ids(merge(a, b)), ["m1", "ma", "mb"]);
});

test("Gelöschtes bleibt gelöscht, egal in welcher Richtung zusammengeführt wird", () => {
  const [a, b] = paar();
  a.daten.mahlzeiten = [];
  vermerken(a.daten, a.vermerke, 100);
  assert.deepEqual(ids(merge(a, b)), []);
  assert.deepEqual(ids(merge(b, a)), []);
  assert.deepEqual(ids(merge(merge(b, a), b)), [], "auch ein altes Gerät holt es später nicht zurück");
});

test("die jüngere Änderung gilt", () => {
  const [a, b] = paar();
  a.daten.mahlzeiten[0].gramm = 40;
  b.daten.mahlzeiten[0].gramm = 30;
  vermerken(a.daten, a.vermerke, 100);
  vermerken(b.daten, b.vermerke, 200);
  assert.equal(merge(a, b).daten.mahlzeiten[0].gramm, 30);
  assert.equal(merge(b, a).daten.mahlzeiten[0].gramm, 30);
});

test("nach dem Löschen geändert: der Eintrag bleibt", () => {
  const [a, b] = paar();
  a.daten.mahlzeiten = [];
  b.daten.mahlzeiten[0].gramm = 30;
  vermerken(a.daten, a.vermerke, 100);
  vermerken(b.daten, b.vermerke, 200);
  assert.deepEqual(ids(merge(a, b)), ["m1"]);
  assert.deepEqual(ids(merge(b, a)), ["m1"]);
});

test("erstes Verbinden: bei Unterschieden gilt das erste Handy, nichts verschwindet", () => {
  const erstes = kito();
  const zweites = kito();
  erstes.mahlzeiten[0].gramm = 45;
  zweites.mahlzeiten.push(mahlzeit("freundin"));
  const a = { daten: erstes, vermerke: startVermerke(erstes) };
  const b = { daten: zweites, vermerke: startVermerke(zweites) };
  const e = merge(a, b);
  assert.deepEqual(ids(e), ["freundin", "m1"]);
  assert.equal(e.daten.mahlzeiten.find((m) => m.id === "m1").gramm, 45);
});

test("eine nachgehende Uhr verliert die eigene spätere Änderung nicht", () => {
  const [a] = paar();
  a.daten.mahlzeiten[0].gramm = 40;
  vermerken(a.daten, a.vermerke, 1000);
  a.daten.mahlzeiten[0].gramm = 41;
  vermerken(a.daten, a.vermerke, 500);
  assert.ok(a.vermerke.zeiten["mahlzeiten:m1"] > 1000);
});

test("andere Feldreihenfolge ist keine Änderung", () => {
  const [a] = paar();
  const { id, ...rest } = a.daten.mahlzeiten[0];
  a.daten.mahlzeiten[0] = { ...rest, id };
  assert.equal(vermerken(a.daten, a.vermerke, 100), false);
});

test("zusammengeführter Stand gilt nicht als eigene Änderung", () => {
  const [a, b] = paar();
  b.daten.mahlzeiten.push(mahlzeit("mb"));
  vermerken(b.daten, b.vermerke, 200);
  const e = merge(a, b);
  assert.equal(vermerken(e.daten, e.vermerke, 300), false);
});

test("gleiche Sorte aus der Futterliste: eine bleibt, Mahlzeiten werden umgehängt", () => {
  const [a, b] = paar();
  b.daten.futter.push({ id: "f2", name: "Sheba", typ: "nass", kcalPro100g: 77, listeId: "sheba" });
  b.daten.mahlzeiten.push({ ...mahlzeit("mb"), futterId: "f2" });
  vermerken(b.daten, b.vermerke, 200);
  const e = merge(a, b);
  assert.deepEqual(e.daten.futter.map((f) => f.id), ["f1"]);
  assert.equal(e.daten.mahlzeiten.find((m) => m.id === "mb").futterId, "f1");
  assert.deepEqual(merge(e, b).daten.futter.map((f) => f.id), ["f1"], "kommt nicht zurück");
});

test("gleiche Sorte mit anderen kcal bleibt getrennt", () => {
  const [a, b] = paar();
  b.daten.futter.push({ id: "f2", name: "Sheba", typ: "nass", kcalPro100g: 80, listeId: "sheba" });
  vermerken(b.daten, b.vermerke, 200);
  assert.equal(merge(a, b).daten.futter.length, 2);
});

test("fremde Tiere werden erkannt", () => {
  const fremd = kito();
  fremd.tiere[0].id = "andere";
  assert.equal(gemeinsamesTier(kito(), kito()), true);
  assert.equal(gemeinsamesTier(kito(), fremd), false);
});

test("Unterschiede: zählt, was nur hier oder nur dort steht", () => {
  const hier = kito();
  const dort = kito();
  hier.mahlzeiten.push(mahlzeit("x"), mahlzeit("y"));
  dort.gewichte.push({ id: "g", tierId: "kito", kg: 9.32, datum: "2026-12-02" });
  dort.mahlzeiten[0].gramm = 10;
  assert.deepEqual(unterschiede(hier, dort), { nurHier: 2, nurDort: 1, anders: 1 });
});

test("die Eingaben bleiben unverändert", () => {
  const [a, b] = paar();
  b.daten.mahlzeiten.push(mahlzeit("mb"));
  const vorher = JSON.stringify([a, b]);
  merge(a, b);
  assert.equal(JSON.stringify([a, b]), vorher);
});
