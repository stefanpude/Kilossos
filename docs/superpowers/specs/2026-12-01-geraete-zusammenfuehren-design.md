# Daten mehrerer Geräte zusammenführen (Stufe 1: per Datei)

Stand: 01.12.2026, Entwurf nach Brainstorming mit Stefan. Noch nicht freigegeben.

## Warum

In vielen Haushalten füttern mehrere Personen dieselbe Katze, zum Beispiel eine morgens, die andere den Rest des Tages.
Kilossos speichert alles nur auf einem Gerät. Trägt jede Person auf ihrem eigenen Handy ein, sieht keiner den ganzen Tag.
Dann rechnet die App falsch: Tageskalorien, Warnung „zu wenig“, Leckerli-Grenze (10 %), Futter pro Tag im Verlauf und
in der Übersicht für die Praxis.

Ziel: Wer die Abnahme im Blick hat, ist **jeden Abend auf dem Stand** des ganzen Tages, egal auf welchem Gerät
eingetragen wurde.

Für Stefans eigenen Haushalt ist das kaum nötig (eine Mahlzeit morgens, die er auch nachtragen kann). Die Funktion ist
für spätere Nutzer gedacht. Ausprobiert wird sie gezielt mit 1 bis 2 Haushalten aus der Testphase.

## Ziele

- Zwei (oder mehr) Geräte im selben Haushalt können ihre Daten so zusammenführen, dass danach **beide denselben Stand**
  haben: neue Einträge, geänderte Einträge und gelöschte Einträge kommen richtig an.
- **Gelöschtes bleibt gelöscht.** Eine gelöschte Mahlzeit darf beim nächsten Zusammenführen nicht zurückkommen
  (sonst stimmen die kcal nicht). Das ist die wichtigste Eigenschaft.
- Zusammenführen ist **mindestens einmal am Tag** bequem genug: Datei teilen (z. B. WhatsApp), auf dem anderen Gerät
  öffnen, bestätigen. Ziel: unter einer Minute.
- Alte Sicherungen aller früheren Versionen bleiben einlesbar (wie heute, Beispiele in `tests/sicherungen/`).
- Die Datenstruktur taugt ohne Umbau als Grundlage für Stufe 2 (automatischer Abgleich über einen Server).

## Keine Ziele

- Kein Server, kein Konto, keine Cloud in Stufe 1. Die Datei geht direkt von Gerät zu Gerät.
- Kein Abgleich in Echtzeit, kein automatisches Verschicken.
- Keine Fotoerkennung von Zetteln (verworfen am 01.12.2026).
- Keine Rechte oder Rollen (wer darf was). Alle Geräte sind gleichberechtigt.
- Keine Anzeige, wer welchen Eintrag gemacht hat (kann später kommen, wenn Tester es wünschen).

## Darf nicht passieren (dann ist es gescheitert, auch wenn es technisch läuft)

- Einträge verschwinden still oder tauchen doppelt auf.
- Gelöschtes kommt zurück.
- Eine Datei aus einem **fremden** Haushalt mischt fremde Katzen in die eigenen Daten.
- Nach dem Zusammenführen ist der alte Stand unwiederbringlich weg, obwohl etwas schiefging.
- Alte Sicherungen lassen sich nicht mehr einlesen.

## Rahmen

- Installierbare Web-App (PWA), reines JavaScript ohne Zusatzpakete, Daten im localStorage unter `kilossos-daten`
  (Format in `js/daten.js`, heute `version: 1`). Tests mit `npm test` (Node), Browserprüfung mit `npm run pruefung`.
- Handy der Nutzer: Android, oft nicht Chrome (Stefan nutzt Opera).
- Alle Einträge haben schon weltweit eindeutige Kennungen (`crypto.randomUUID()`). Ältere Einträge können andere
  Kennungen haben, sie sind aber innerhalb eines Datenbestands eindeutig.
- Einstellungen, die nur das Gerät betreffen, bleiben auf dem Gerät und werden **nicht** zusammengeführt:
  Darstellung (`kilossos-anzeige`), ausgeblendete „Wie gestern“-Zeilen (`kilossos-wie-gestern-aus`), Datum der letzten
  Sicherung, Demo-Daten.
- Datenformat-Änderung: mit dem Skill `migration`, alte Daten werden beim Laden einmal umgestellt.
- Fotos stecken als Text im Datenbestand (Profilbild, Monatsfotos, je bis 300 KB). Die Datei kann dadurch einige MB groß
  werden. Das ist für WhatsApp und Co. in Ordnung.

## Ansätze (betrachtet)

| Weg | Kurz | Warum (nicht) |
|---|---|---|
| A) Nur Neues übernehmen | Unbekannte Kennungen aus der Datei hinzufügen, sonst nichts | Kein neues Format, aber Änderungen gehen verloren und Gelöschtes kommt zurück. Verworfen. |
| **B) Vollständig zusammenführen** | Jeder Eintrag mit Änderungszeit, Löschungen als Vermerk, neueste Änderung gewinnt | **Gewählt (Stefan, 01.12.2026).** Einziger Weg, bei dem die kcal sicher stimmen; gleiche Grundlage wie Stufe 2. |
| C) Hauptgerät und Helfer | Helfer schickt nur seine neuen Einträge an ein Hauptgerät | Passt zu Stefans Fall, aber das Helfer-Gerät sieht nicht alles, und für Stufe 2 müsste man umbauen. Verworfen. |

## Wie es funktioniert (entschieden)

### 1. Einmalig: zweites Gerät koppeln

Das zweite Gerät startet mit einer **Kopie** vom ersten. Dafür gibt es heute schon „Sicherung einlesen“, auch in der
Einrichtung beim ersten Start. Erst dadurch haben beide Geräte dieselben Tiere mit denselben Kennungen.
Legt jemand die Katze auf dem zweiten Gerät selbst neu an, ist das für die App eine andere Katze.
Die Anleitung in der App muss das erklären.

### 2. Datenformat (Version 2)

- Jeder Eintrag in `tiere`, `futter`, `mahlzeiten`, `gewichte`, `freigaben`, `besondereTage` bekommt das Feld
  `geaendert` (ISO-Zeitpunkt der letzten Änderung).
- Neue Liste `geloescht`: Vermerke `{ feld, id, zeitpunkt }` für gelöschte Einträge. Der Vermerk bleibt dauerhaft
  (er ist klein), damit ein Gerät, das lange nicht zusammengeführt hat, die Löschung trotzdem mitbekommt.
- Optional `haushalt`: eine Kennung, die beim Koppeln mitkopiert wird (siehe 4.). Vorschlag Claude: entfällt, wenn die
  Prüfung über gemeinsame Tier-Kennungen reicht. Entscheidet der Builder.
- Umstellung alter Daten (Version 1 → 2) beim Laden und beim Einlesen alter Sicherungen: alle Einträge bekommen
  `geaendert` = Zeitpunkt der Umstellung, `geloescht` = leer. Das ist richtig, solange zwei Geräte erst nach der
  Umstellung zusammengeführt werden; vorher gab es kein Zusammenführen.

**Vorschlag Claude zur Umsetzung:** `geaendert` und `geloescht` **zentral beim Speichern** setzen, nicht an den rund
hundert Stellen in `app.js`, die Einträge anlegen, ändern oder löschen. `speichern()` vergleicht jeden Eintrag mit dem
zuletzt gespeicherten Stand: neu oder anders → `geaendert` = jetzt; Kennung verschwunden → Vermerk in `geloescht`.
So kann keine Stelle vergessen werden. Der Builder prüft, ob das in der Praxis trägt (Leistung bei einem Jahr Daten,
Demo-Modus).

**„Sicherung einlesen“ (Ersetzen) erzeugt keine Vermerke (Entscheidung Claude nach Builder-Check):** Beim Ersetzen
werden Daten, `geaendert` und `geloescht` aus der Datei übernommen (Version 1 vorher umgestellt), und der
Vergleichsstand für `speichern()` wird auf die eingelesenen Daten gesetzt. Was vorher auf dem Gerät war, bekommt
**keinen** Löschvermerk. Sonst würde ein Ersetzen beim nächsten Zusammenführen auf dem anderen Gerät still alles Neue
löschen. Dasselbe beim Koppeln (zweites Gerät liest die Kopie ein). Die Rückfrage beim Ersetzen bleibt rot und sagt wie
heute, dass alles auf diesem Handy ersetzt wird.

### 3. Zusammenführen-Regeln

Für jede Liste, je Kennung:
- Nur in einer der beiden Seiten vorhanden und nicht als gelöscht vermerkt → übernehmen.
- Auf beiden Seiten vorhanden → die Fassung mit dem **jüngeren `geaendert`** gilt, ganz (kein Mischen einzelner Felder).
  Bei Gleichstand die eigene.
- Als gelöscht vermerkt (auf irgendeiner Seite) → gelöscht, **außer** der Eintrag wurde nach der Löschung noch geändert
  (dann wurde er wiederhergestellt oder bearbeitet, und er bleibt). Vorschlag Claude; der Builder darf vereinfachen auf
  „gelöscht gewinnt immer“, wenn das sicherer zu testen ist.
- Die Löschvermerke beider Seiten werden vereinigt.
- Nach dem Zusammenführen laufen die üblichen Prüfungen aus `sicherungPruefen` (kaputte Einträge, Fotos, Profil,
  Freigaben, EAN, Analyse) über das Ergebnis.
- Abhängige Einträge: Eine Mahlzeit, deren Futtersorte gelöscht ist, bleibt erhalten (heute schon so: „Gelöschte
  Sorte“). Einträge zu einem gelöschten Tier verhalten sich wie heute beim Löschen eines Tiers.

**Doppelte Futtersorten (Entscheidung Claude nach Builder-Check):** Fügen beide Geräte dieselbe Sorte aus der
Futterliste hinzu (gleiche `listeId`, verschiedene `id`), werden sie zu **einer** Sorte zusammengelegt: Es bleibt die
ältere Kennung, Mahlzeiten der anderen werden auf sie umgehängt, die andere bekommt einen Löschvermerk. Eigene Sorten
ohne `listeId` werden nie automatisch zusammengelegt (gleiche Namen können verschiedene Packungen sein).

**Nur Version 2 wird zusammengeführt (Entscheidung Claude):** Eine Datei der Version 1 (oder von einem Gerät mit alter
App) wird beim Zusammenführen abgelehnt: „Das andere Handy hat eine ältere Kilossos-Fassung. Öffne Kilossos dort einmal
mit Internet, dann aktualisiert es sich.“ Einlesen/Ersetzen bleibt für alle Versionen möglich. Grund: Version-1-Daten
haben keine Zeitstempel und keine Löschvermerke, sie würden eigene Änderungen überschreiben und Gelöschtes zurückholen.

Uhrzeiten der Handys können ein paar Minuten auseinanderliegen. Das wird hingenommen, weil Konflikte (beide ändern
denselben Eintrag kurz hintereinander) im Alltag selten sind.

### 4. Schutz vor der falschen Datei

Hat die Datei **kein einziges Tier mit gleicher Kennung** wie das Gerät, wird nicht zusammengeführt. Die App erklärt:
„Diese Datei gehört zu anderen Tieren. Zusammenführen geht nur mit einem Gerät, das einmal eine Sicherung von hier
eingelesen hat.“ Ersetzen bleibt über „Sicherung einlesen“ möglich.

### 5. Sicherheitsnetz

Vor jedem Zusammenführen wird der bisherige Stand unter einem eigenen Schlüssel aufgehoben (z. B.
`kilossos-vor-zusammenfuehren`). Ein Knopf „Zusammenführen rückgängig“ ist sichtbar, bis zum ersten eigenen Eintrag
oder zur ersten eigenen Änderung danach; dann verschwindet er samt Kopie, damit „rückgängig“ nie still neue Einträge
löscht (Entscheidung Claude nach Builder-Check).
Passt die Kopie nicht in den Speicher (localStorage hat meist ca. 5 MB, Fotos machen die Daten groß), wird nicht
zusammengeführt, bevor eine Sicherungsdatei heruntergeladen ist: „Auf diesem Handy ist zu wenig Platz für eine
Rückfall-Kopie. Speichere zuerst eine Sicherung, dann geht es weiter.“ Kein IndexedDB in Stufe 1.
(Absicherung gegen Datenverlust, deshalb drin, obwohl nicht ausdrücklich verlangt.)

### 6. Bedienung

Unter „Mehr“ beim bisherigen Bereich mit „Sicherung speichern“ und „Sicherung einlesen“:
- **„An anderes Gerät schicken“**: erzeugt dieselbe Datei wie „Sicherung speichern“, öffnet aber, wo der Browser es
  kann, das Teilen-Menü des Handys (WhatsApp, Bluetooth, E-Mail). Sonst wird die Datei heruntergeladen.
- **„Mit anderem Gerät zusammenführen“**: Datei auswählen → Rückfrage mit Zusammenfassung, zum Beispiel
  „Vom anderen Gerät: 3 neue Mahlzeiten, 1 neues Gewicht, 1 geänderte Mahlzeit, 1 gelöschte Mahlzeit. Zusammenführen?“
  → Bestätigen → Meldung „Zusammengeführt“. Ist nichts neu: „Beide Geräte sind schon auf demselben Stand.“
- Danach schickt das zweite Gerät seine Datei zurück, damit auch das andere Gerät alles hat (oder nur ein Gerät führt
  zusammen, je nach Haushalt). Die Anleitung erklärt den einfachsten Ablauf: „Abends: Handy B schickt an Handy A,
  Handy A führt zusammen. Wer auch auf Handy B alles sehen will, schickt danach von A zurück.“
- Im Demo-Modus sind beide Knöpfe gesperrt (wie heute „Alle Daten löschen“).
- Eigene Rückfragen über `js/rueckfrage.js`, keine Browser-Dialoge.

### 7. Texte, die sich ändern

- Anleitung „So nutzt du Kilossos“ und „Häufige Fragen“: neuer Abschnitt „Mehrere Personen füttern“.
- Hinweis in der App „Deine Einträge liegen nur auf diesem Handy“ bleibt wahr (Stufe 1 hat keinen Server). Ergänzung:
  „Du kannst sie mit einem zweiten Handy im Haushalt zusammenführen.“
- Datenschutzerklärung: unverändert, weil keine Daten an Kilossos gehen. Hinweis, dass beim Teilen per Messenger dessen
  Bedingungen gelten (Vorschlag Claude, vor dem Einbau Stefan zeigen).

### 8. Erfahrung aus dem ersten Koppeln (01.12.2026)

Stefan hat abends ein zweites Handy im Haushalt (Xiaomi Redmi, Opera, frisch eingerichtet) per „Sicherung einlesen“ in
der Einrichtung gekoppelt. Dabei hakte es:
- Per WhatsApp verschickt: Die Datei kam mit 0 B an.
- Per E-Mail verschickt und heruntergeladen: Der Dateimanager zeigte richtig ca. 167 KB, der Dateiwähler von Opera
  dieselbe Datei aber mit 0 B. Kilossos bekam eine leere Datei und meldete „Diese Datei ist keine Kilossos-Sicherung.“
  Vermutlich hatte Android die Größe beim Download-Beginn vermerkt und nicht nachgetragen.
- Gelöst: Im Dateimanager eine Kopie unter neuem Namen anlegen (`kito.json`), diese im Dateimanager markieren und
  „Auswählen“, dann einlesen. Erst so klappte es.

Folgen für Stufe 1:
- Der Weg „Datei verschicken und auf dem anderen Handy öffnen“ ist der wackligste Teil. Das Ziel „unter einer Minute,
  jeden Abend“ ist damit fraglich. Vor dem Bau neu abwägen, ob Stufe 1 trägt oder Stufe 2 früher nötig ist.
- Eigene Meldung für eine leere Datei (0 Byte), statt „keine Kilossos-Sicherung“: zum Beispiel „Die Datei ist leer,
  vermutlich wurde sie nicht ganz übertragen. Lege im Dateimanager eine Kopie unter neuem Namen an und wähle diese.“
- Anleitung „Mehrere Personen füttern“ nennt diesen Ausweg.
- Ein Teilen-Weg, der nicht über den Dateiwähler läuft, wäre robuster (z. B. Kilossos als Ziel im Teilen-Menü,
  Web Share Target). Der Builder prüft, ob das mit Opera als installierter Web-App geht.

## Dem Builder überlassen

- Genaue Funktionsaufteilung (Vorschlag: neue Datei `js/zusammenfuehren.js` mit reinen Funktionen, gut testbar).
- Wie der Vergleich beim Speichern technisch läuft (Kopie im Arbeitsspeicher, Prüfsumme je Eintrag o. Ä.).
- Ob `haushalt` nötig ist (siehe 2.).
- Feinheiten des Teilen-Menüs je Browser (Web Share API mit Dateien; Rückfall Download).
- Aussehen der Knöpfe nach `DESIGN.md` und Skill `mobile-design` (Tippflächen ≥ 48 px).
- Tests: Kitos und Zukis Zahlen als Beispiele; mindestens die Fälle neu / geändert / gelöscht / gelöscht und auf dem
  anderen Gerät geändert / fremde Datei / alte Sicherung Version 1 / rückgängig / Ersetzen ohne Vermerke /
  doppelte Futtersorte mit gleicher listeId / zu wenig Speicher für die Kopie.

## Später (Stufe 2, nicht Teil dieses Plans)

Automatischer Abgleich über Stefans Hetzner-Server mit Ende-zu-Ende-Verschlüsselung (Kopplung per QR-Code, der Server
sieht nur verschlüsselte Daten). Nur, wenn Tester es wirklich brauchen. Die Regeln aus Abschnitt 3 bleiben, nur der
Transport wird automatisch.
