# „Gestern unter der Freigabe“ auf „Heute“ (Design, 05.12.2026)

## Warum
Am laufenden Tag zeigt die Kachel neutral „Noch x kcal“. Die Warnung „weniger als die freigegebenen … kcal“
steht nur beim Zurückblättern. Auf „Heute“ erschien bisher nur „gestern weniger als die Hälfte“ (Fettleber).
Folge im Live-Test: Zuki lag vom 28.11. bis 02.12. an fünf Tagen unter 90 % der Freigabe, ohne dass es auffiel.

## Ziel
Lag gestern unter der Freigabe (gleiche Grenze wie beim Zurückblättern: unter 90 %), steht auf „Heute“ oben
eine Warnung „achtung“ (bernstein). Bei mehreren Tagen am Stück nennt sie die Zahl der Tage.

## Nicht-Ziele
- Keine Warnung am laufenden Tag (Fehlalarm, wenn die letzte Portion spät kommt; Weg B verworfen).
- Keine neue Grenze: Es gilt dieselbe Prüfung wie `warnungen()` in `js/rechnen.js`.
- Keine Futtermenge, kein Vorschlag.

## Ansätze
- **A (gewählt):** am nächsten Morgen „Gestern unter der Freigabe“ mit Anzahl Tage am Stück.
- B: abends ab 19 Uhr Kachel bernstein. Verworfen: warnt jeden Abend vor der späten Portion.
- C: A und B. Verworfen: mehr Meldungen, Risiko aus B bleibt.

## Verhalten
- Neue reine Funktion `gesternUnterFreigabe(name, tage)` in `js/rechnen.js`. `tage`: Eingaben wie für
  `warnungen()`, gestern zuerst, höchstens 14 Tage.
- Nur wenn gestern `unter-freigabe` (mit Freigabe) oder `unter-untergrenze` (ohne Freigabe) ergibt.
  Bei „weniger als die Hälfte“ bleibt die rote Warnung von `gesternWenigGefressen` allein.
- Tage am Stück: gestern und davor, solange einer dieser drei Fälle gilt (auch „weniger als die Hälfte“).
  Ein leerer Tag oder ein Tag im Rahmen beendet die Zählung.
- Text 1 Tag: „Gestern: 201 kcal – weniger als die freigegebenen 268 kcal. Nicht dauerhaft unterschreiten.“
- Text ab 2 Tagen: „Zuki lag an den letzten 3 Tagen unter der Freigabe, gestern 201 von 268 kcal. Nicht dauerhaft
  unterschreiten.“ Ab 14: „an den letzten 14 Tagen oder länger“.
- Ohne Freigabe sinngemäß mit der Untergrenze und dem Satz „Bitte nicht auf eigene Faust kürzen.“
- Quelle wie beim Zurückblättern.
