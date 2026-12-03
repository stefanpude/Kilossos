import { test } from "node:test";
import assert from "node:assert/strict";
import { qrMatrix, rsPruefbytes } from "../js/qr.js";

test("Fehlerkorrektur: bekanntes Beispiel (HELLO WORLD, 1-M, thonky.com)", () => {
  const daten = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(rsPruefbytes(daten, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test("Version 3: 29 Felder breit, Suchmuster in drei Ecken, Text über 53 Zeichen abgelehnt", () => {
  const m = qrMatrix("kilossos:" + "A".repeat(43));
  assert.equal(m.length, 29);
  for (const [z, s] of [[0, 0], [0, 22], [22, 0]]) {
    assert.deepEqual(m[z].slice(s, s + 7).map(Number), [1, 1, 1, 1, 1, 1, 1]);
    assert.equal(m[z + 3][s + 3], true);
  }
  assert.throws(() => qrMatrix("x".repeat(54)));
});

// Liest den Code unabhängig zurück: Maske entfernen, Zickzack lesen, Text herausholen.
test("der Text lässt sich zurücklesen", () => {
  const t = "kilossos:abcDEF-_0123456789abcDEF-_0123456789abcDEF-";
  const m = qrMatrix(t);
  const fest = (z, s) => (z < 9 && (s < 9 || s > 20)) || (z > 20 && s < 9) || z === 6 || s === 6 || (z > 19 && z < 25 && s > 19 && s < 25);
  const bits = [];
  let hoch = true;
  for (let s = 28; s > 0; s -= 2) {
    if (s === 6) s--;
    for (let i = 0; i < 29; i++) {
      const z = hoch ? 28 - i : i;
      for (const x of [s, s - 1]) if (!fest(z, x)) bits.push(m[z][x] !== ((z + x) % 2 === 0) ? 1 : 0);
    }
    hoch = !hoch;
  }
  const byte = (o) => parseInt(bits.slice(o, o + 8).join(""), 2);
  assert.equal(bits.slice(0, 4).join(""), "0100");
  assert.equal(byte(4), t.length);
  assert.equal(String.fromCharCode(...Array.from(t, (_, i) => byte(12 + i * 8))), t);
});
