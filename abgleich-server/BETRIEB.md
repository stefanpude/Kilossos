# Abgleich-Server: Einrichtung und Betreuung

Stand 04.12.2026. Hetzner Cloud CAX11 (Arm, 2 vCPU, 4 GB, Falkenstein), Ubuntu 26.04, Adresse `abgleich.kilossos.de`.

## Was läuft
- `kilossos-abgleich.service`: `/usr/bin/node /opt/kilossos-abgleich/server.js`, eigener Benutzer ohne Rechte
  (`DynamicUser`), Daten in `/var/lib/private/kilossos-abgleich/<raum>/<stand>`, die letzten 10 Stände je Haushalt.
  Umgebung: `PORT=8081 HERKUNFT=https://kilossos.de MAX_RAEUME=25`
  (Obergrenze der Haushalte, seit 11.12.2026; je Haushalt höchstens ca. 80 MB).
- Caddy: HTTPS mit Let's Encrypt, leitet an `127.0.0.1:8081` weiter, höchstens 9 MB je Anfrage, kein Zugriffsprotokoll.
- Anmeldung nur mit Schlüssel (`/etc/ssh/sshd_config.d/00-kilossos.conf`), Passwort von root gesperrt.
- Sicherheitsupdates täglich (unattended-upgrades), Neustart bei Bedarf um 04:00 (`/etc/apt/apt.conf.d/52kilossos`).
- Hetzner-Firewall: 22, 80 und 443 für alle, ICMP für alle. Port 22 ist seit 06.12.2026 offen, weil die Heimadresse
  fast täglich wechselt. Schutz: nur Schlüssel (`PasswordAuthentication no`, `PermitRootLogin prohibit-password`,
  `MaxAuthTries 3` in `/etc/ssh/sshd_config.d/01-kilossos-versuche.conf`) und fail2ban
  (`/etc/fail2ban/jail.d/kilossos.conf`: 5 Fehlversuche in 10 Min. = 1 h Sperre, Wiederholer länger, höchstens 1 Woche).
  Prüfen: `fail2ban-client status sshd`.

## Überwachung
- GitHub Actions `.github/workflows/abgleich-pruefen.yml` prüft alle 30 Minuten Antwort und Zertifikat. Fehlschlag = Mail an
  Stefan (GitHub-Einstellung „Actions: Benachrichtigung bei fehlgeschlagenen Workflows“ muss an sein).
- Hetzner-Backups sind an (seit 04.12.2026).
- Monatliche Erinnerung an die Routine: geplante Aufgabe `kilossos-server-routine` (1. des Monats).

## Neue Fassung aufspielen
`server.js` nach `/opt/kilossos-abgleich/` kopieren, dann `systemctl restart kilossos-abgleich`.

## Routine (monatlich, ca. 10 Minuten, mit Claude)
1. `systemctl is-active kilossos-abgleich caddy`, `journalctl -u kilossos-abgleich --since -30d -p warning`
2. `df -h /`, `apt list --upgradable`, `cat /var/run/reboot-required` (gibt es nur, wenn ein Neustart aussteht)
3. Zertifikat: Ablaufdatum von `abgleich.kilossos.de` (Caddy erneuert selbst)
4. Backups bei Hetzner vorhanden

## Vorsicht
- Löschbefehle mit Variablen nie ohne Prüfung, dass die Variable gefüllt ist (04.12.2026: leere Variable löschte den
  ganzen Datenordner, zum Glück nur Testdaten).
- „Trennen“ in der App lässt den Raum auf dem Server liegen, und ein noch verbundenes Handy legt einen weggeräumten
  Raum beim nächsten Abgleich wieder an. Vor dem Wegräumen also auf allen Handys trennen. Weggeräumte Räume liegen in
  `/root/abgleich-ablage/`.
