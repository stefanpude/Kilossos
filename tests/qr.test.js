import { test } from "node:test";
import assert from "node:assert/strict";
import { qrMatrix, rsPruefbytes } from "../js/qr.js";

test("Fehlerkorrektur: bekanntes Beispiel (HELLO WORLD, 1-M, thonky.com)", () => {
  const daten = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(rsPruefbytes(daten, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

for (const [laenge, breite] of [[53, 29], [78, 33]]) {
  test(`${laenge} Zeichen: ${breite} Felder breit, Suchmuster in drei Ecken`, () => {
    const m = qrMatrix("x".repeat(laenge));
    assert.equal(m.length, breite);
    for (const [z, s] of [[0, 0], [0, breite - 7], [breite - 7, 0]]) {
      assert.deepEqual(m[z].slice(s, s + 7).map(Number), [1, 1, 1, 1, 1, 1, 1]);
      assert.equal(m[z + 3][s + 3], true);
    }
  });
}

test("mehr als 78 Zeichen werden abgelehnt", () => {
  assert.throws(() => qrMatrix("x".repeat(79)));
});

// Liest den Code unabhängig zurück: Maske entfernen, Zickzack lesen, Text herausholen.
function zuruecklesen(m) {
  const n = m.length;
  const a = n - 7; // Mitte des Ausrichtungsmusters
  const fest = (z, s) => (z < 9 && (s < 9 || s > n - 9)) || (z > n - 9 && s < 9) || z === 6 || s === 6 || (Math.abs(z - a) <= 2 && Math.abs(s - a) <= 2);
  const bits = [];
  let hoch = true;
  for (let s = n - 1; s > 0; s -= 2) {
    if (s === 6) s--;
    for (let i = 0; i < n; i++) {
      const z = hoch ? n - 1 - i : i;
      for (const x of [s, s - 1]) if (!fest(z, x)) bits.push(m[z][x] !== ((z + x) % 2 === 0) ? 1 : 0);
    }
    hoch = !hoch;
  }
  const byte = (o) => parseInt(bits.slice(o, o + 8).join(""), 2);
  assert.equal(bits.slice(0, 4).join(""), "0100");
  return String.fromCharCode(...Array.from({ length: byte(4) }, (_, i) => byte(12 + i * 8)));
}

test("kurzer Text lässt sich zurücklesen", () => {
  const t = "kilossos:abcDEF-_0123456789abcDEF-_0123456789abcDEF-";
  assert.equal(zuruecklesen(qrMatrix(t)), t);
});

test("Verbindungslink lässt sich zurücklesen", () => {
  const t = "https://kilossos.de/#abgleich=abcDEF-_0123456789abcDEF-_0123456789abcDEF-";
  assert.equal(zuruecklesen(qrMatrix(t)), t);
});
