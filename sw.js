// Speichert die App-Dateien auf dem Gerät, damit Kilossos auch ohne Internet startet.
// Bei jeder Änderung an den Dateien CACHE_NAME hochzählen.
const CACHE_NAME = "kilossos-v185";
const DATEIEN = [
  "./",
  "index.html",
  "datenschutz.html",
  "impressum.html",
  "nutzungsbedingungen.html",
  "styles.css",
  "app.js",
  "js/daten.js",
  "js/rechnen.js",
  "js/verlauf.js",
  "js/bericht.js",
  "js/futterliste.js",
  "js/zusammenfassung.js",
  "js/anzeige.js",
  "js/aufklappen.js",
  "js/auswahl.js",
  "js/profil.js",
  "js/tiere.js",
  "js/wischen.js",
  "js/scanner.js",
  "js/symbole.js",
  "js/mehr.js",
  "js/fotos.js",
  "js/speicher.js",
  "js/sicherung.js",
  "js/wissen.js",
  "js/besondere-tage.js",
  "js/freigaben.js",
  "js/heute-grafiken.js",
  "js/rueckfrage.js",
  "js/nachtragen.js",
  "js/wie-gestern.js",
  "js/zurueck.js",
  "js/profilbild.js",
  "js/zusammenfuehren.js",
  "js/abgleich.js",
  "js/qr.js",
  "fonts/literata.woff2",
  "fonts/atkinson-hyperlegible-next.woff2",
  "demo/kito-simulation.json",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-512-maskable.png",
  "bilder/kito.webp",
  "bilder/zuki.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(DATEIEN.map((datei) => new Request(datei, { cache: "no-cache" }))))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((namen) =>
      Promise.all(namen.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)))
    )
  );
  self.clients.claim();
});

// Erst das Netz fragen (damit Updates sofort ankommen), ohne Netz die gespeicherte Fassung nehmen.
// "no-cache" umgeht die bis zu 10 Minuten alte Zwischenkopie des Browsers, sonst passen nach einem
// Update alte und neue Dateien nicht zusammen. Unveränderte Dateien kosten dabei nur eine kurze Rückfrage.
// Fehlerantworten (z. B. 503 kurz nach dem Hochladen) werden nie gespeichert; dann gilt wie ohne Netz
// die gespeicherte Fassung, damit eine gute Offline-Kopie nicht durch eine kaputte ersetzt wird.
self.addEventListener("fetch", (event) => {
  // Nur eigene Dateien: Den Abgleich-Server (andere Adresse) nie zwischenspeichern, sonst käme nach dem Löschen eines
  // Raums der alte Stand zurück und ohne Netz die Startseite statt eines Fehlers (seit 0.99.0).
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((antwort) => {
        if (!antwort.ok) return caches.match(event.request).then((treffer) => treffer || antwort);
        const kopie = antwort.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, kopie));
        return antwort;
      })
      .catch(() => caches.match(event.request).then((treffer) => treffer || caches.match("index.html")))
  );
});
