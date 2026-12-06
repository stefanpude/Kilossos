import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const lies = (datei) => fs.readFileSync(new URL(`../${datei}`, import.meta.url), "utf8");
const schritt = (html, n) => html.match(new RegExp(`<div class="willkommen-inhalt willkommen-schritt" id="willkommen-${n}"[\\s\\S]*?(?=<div class="willkommen-inhalt willkommen-schritt"|</section>)`))[0];

// Seit 0.99.1: Der Weg zur Sicherung stand nur klein unter „Los geht's“ auf Seite 3 und wurde beim Umzug aufs
// zweite Handy übersehen (Haustest 06.12.2026). Jetzt als Knopf auf Seite 1, der Hinweis auf Seite 2 bleibt Pflicht.
test("Seite 1: Knopf „Ich habe schon eine Sicherung“ führt zuerst zum tierärztlichen Hinweis", () => {
  const eins = schritt(lies("index.html"), 1);
  assert.match(eins, /<button type="button" class="knopf-zweit" data-aktion="einrichtung-weiter" data-schritt="2" data-sicherung>Ich habe schon eine Sicherung<\/button>/);
});

test("Seite 3: kein zweiter Weg zur Sicherung mehr", () => {
  const html = lies("index.html");
  assert.doesNotMatch(schritt(html, 3), /Sicherung einlesen/);
  assert.doesNotMatch(html, /einrichtung-sicherung/);
});

test("Seite 2: mit Sicherung heißt der Knopf „Sicherung wählen“ und öffnet die Dateiauswahl statt Seite 3", () => {
  const app = lies("app.js");
  assert.match(app, /"Sicherung wählen"/);
  const fall = app.match(/case "einrichtung-weiter":([\s\S]*?)case "/)[1];
  assert.match(fall, /einrichtungMitSicherung/);
  assert.match(fall, /\$\("import-datei"\)\.click\(\)/);
});
