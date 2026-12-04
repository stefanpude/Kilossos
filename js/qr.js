// QR-Code ohne Zusatzpaket, nur was der Verbindungslink braucht: Version 3 oder 4, Stufe L, Maske 0, höchstens 78 Zeichen.
// Je Version: Datenbytes, Prüfbytes (beide nur ein Block).
const VERSIONEN = { 3: [55, 15], 4: [80, 20] };

const exp = [];
const log = [];
for (let i = 0, x = 1; i < 255; i++) {
  exp[i] = x;
  log[x] = i;
  x = x & 128 ? (x << 1) ^ 285 : x << 1;
}
const mal = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);

export function rsPruefbytes(daten, anzahl) {
  let teiler = [1];
  for (let i = 0; i < anzahl; i++) {
    const neu = [...teiler, 0];
    for (let j = 0; j < teiler.length; j++) neu[j + 1] ^= mal(teiler[j], exp[i]);
    teiler = neu;
  }
  const rest = [...daten, ...Array(anzahl).fill(0)];
  for (let i = 0; i < daten.length; i++) {
    const f = rest[i];
    for (let j = 0; j < teiler.length; j++) rest[i + j] ^= mal(teiler[j], f);
  }
  return rest.slice(daten.length);
}

export function qrMatrix(text) {
  const version = text.length <= 53 ? 3 : text.length <= 78 ? 4 : null;
  if (!version) throw new Error("Text zu lang für den QR-Code.");
  const [anzahlDaten, anzahlPruef] = VERSIONEN[version];
  const BREITE = 17 + 4 * version;
  const n = BREITE - 1;
  const mitte = BREITE - 7;
  const bits = [];
  const schreib = (wert, n) => { for (let i = n - 1; i >= 0; i--) bits.push((wert >> i) & 1); };
  schreib(4, 4);
  schreib(text.length, 8);
  for (const z of text) schreib(z.charCodeAt(0), 8);
  schreib(0, 4);
  const daten = [];
  for (let i = 0; i < bits.length; i += 8) daten.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let i = 0; daten.length < anzahlDaten; i++) daten.push(i % 2 ? 17 : 236);
  const alle = [...daten, ...rsPruefbytes(daten, anzahlPruef)].flatMap((b) => [...b.toString(2).padStart(8, "0")].map(Number));

  const m = Array.from({ length: BREITE }, () => Array(BREITE).fill(null));
  const setze = (z, s, an) => { if (z >= 0 && s >= 0 && z < BREITE && s < BREITE) m[z][s] = an; };
  for (const [z0, s0] of [[3, 3], [3, n - 3], [n - 3, 3]]) {
    for (let z = -4; z <= 4; z++) for (let s = -4; s <= 4; s++) {
      const d = Math.max(Math.abs(z), Math.abs(s));
      setze(z0 + z, s0 + s, d !== 2 && d !== 4);
    }
  }
  for (let z = -2; z <= 2; z++) for (let s = -2; s <= 2; s++) setze(mitte + z, mitte + s, Math.max(Math.abs(z), Math.abs(s)) !== 1);
  for (let i = 8; i < BREITE - 8; i++) m[6][i] = m[i][6] = i % 2 === 0;
  // Formatangabe für Stufe L und Maske 0, zweimal.
  const format = [..."111011111000100"].map((b) => b === "1");
  const ort1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const ort2 = [...[0, 1, 2, 3, 4, 5, 6].map((i) => [n - i, 8]), ...[7, 6, 5, 4, 3, 2, 1, 0].map((i) => [8, n - i])];
  format.forEach((an, i) => { m[ort1[i][0]][ort1[i][1]] = an; m[ort2[i][0]][ort2[i][1]] = an; });
  m[BREITE - 8][8] = true;

  let bit = 0;
  let hoch = true;
  for (let s = n; s > 0; s -= 2) {
    if (s === 6) s--;
    for (let i = 0; i < BREITE; i++) {
      const z = hoch ? n - i : i;
      for (const x of [s, s - 1]) if (m[z][x] === null) m[z][x] = ((alle[bit++] ?? 0) === 1) !== ((z + x) % 2 === 0);
    }
    hoch = !hoch;
  }
  return m;
}

export function qrSvg(text) {
  const m = qrMatrix(text);
  const w = m.length + 8;
  const weg = m.flatMap((zeile, z) => zeile.map((an, s) => (an ? `M${s + 4} ${z + 4}h1v1h-1z` : ""))).join("");
  return `<svg viewBox="0 0 ${w} ${w}" role="img" aria-label="QR-Code zum Verbinden" shape-rendering="crispEdges"><rect width="${w}" height="${w}" fill="#fff"/><path d="${weg}" fill="#000"/></svg>`;
}
