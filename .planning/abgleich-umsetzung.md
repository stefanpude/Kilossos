# Abgleich mehrerer Geräte (Haustest)

Stand 03.12.2026. Auslöser: Auf einem zweiten Handy im Haushalt wurden Mahlzeiten eingetragen, die auf dem ersten fehlen.
Entscheidung Stefan (03.12.2026): automatischer Abgleich, QR-Verbindung, zuerst nur zu Hause testen.
Ersetzt Stufe 1 (Datei) aus `docs/superpowers/specs/2026-12-01-geraete-zusammenfuehren-design.md`.

## Wege
1. Datei hin- und herschicken: am 01.12. im Alltag gescheitert (0 B), verworfen.
2. Konto mit E-Mail: speichert fremde Personendaten, verworfen.
3. **QR-Code, verschlüsselter Server: gewählt.**

## Bausteine
- `js/zusammenfuehren.js`: reine Funktionen. Änderungszeiten und Löschvermerke liegen **neben** den Daten
  (`kilossos-abgleich`). Das Datenformat bleibt Version 1, alte Sicherungen bleiben gültig.
- `js/abgleich.js`: Verschlüsselung (HKDF, AES-GCM) und Netz. Der Server sieht nur Zufallskennung, Größe und Zeit.
- `js/qr.js`: QR-Code ohne Zusatzpaket.
- `abgleich-server/server.js`: Node ohne Zusatzpakete. Höchstens `MAX_RAEUME` Haushalte (Standard 1).
- `app.js`: Eintrag unter „Mehr“, nur nach Öffnen mit `?abgleich` sichtbar. Für alle anderen ändert sich nichts.

## Regeln
- Neueste Änderung gewinnt. Gelöschtes bleibt gelöscht, außer der Eintrag wurde danach geändert.
- Erstes Verbinden: Einträge beider Seiten bleiben. Bei Unterschieden gilt das erste Handy. Vorher Sicherungsdatei und Rückfrage.
- Kein gemeinsames Tier: kein Verbinden.
- Eingelesene Sicherung oder „Alle Daten löschen“ trennt das Gerät. Es entstehen keine Löschvermerke.
- Offenes Fenster: Übernehmen wartet.

## Zurück
„Trennen“ löscht nur `kilossos-abgleich`, die Einträge bleiben auf beiden Handys. Der Server hält die letzten 10 Stände.

## Vor der Freigabe für andere (nicht jetzt)
Datenschutz, Nutzungsbedingungen, Store-Angaben, Server-Backups, Löschen des Haushalts vom Server.
