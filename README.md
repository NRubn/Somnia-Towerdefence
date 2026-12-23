# Somnia Defense

Tower-Defense als Web-App und Android-App (TWA), offline spielbar.

## Aufbau

- `public/`     Webroot: statischer Client (`index.html`, `assets/`, `sw.js`, `manifest.webmanifest`) und JSON-API (`api/*.php`)
- `app/`        PHP-Logik (Datenbank, Login, Punkte-Regeln), nicht öffentlich
- `legal/`      Impressum und Datenschutz als HTML-Ausschnitte (echte Dateien nicht in Git, nur die Vorlagen)
- `data/`       SQLite-Datenbank `somnia.sqlite` (wird automatisch angelegt), nicht öffentlich, nicht in Git
- `public/game-config.json`  Level, Wellen, Türme-Freischaltung (gemeinsame Quelle für Client und Server)

## Türme

| Turm | Freischalten | Besonderheit |
|---|---|---|
| Traumfänger | frei | schnell und zuverlässig |
| Seelenlicht | frei | verlangsamt Gegner |
| Nachtschatten | 1.000 Punkte | Scharfschütze, hoher Schaden |
| Sternenregen | 1.000 Punkte | Flächenschaden |
| Windrose | 2.500 Punkte | schießt gleichzeitig in 8 Richtungen, ab Stufe 2 in 16. Kurze Reichweite, Geschosse treffen den ersten Gegner |
| Lichtspeer | 2.500 Punkte | schießt nur waagerecht oder senkrecht, der Strahl geht bis zum Spielfeldrand und trifft jeden Gegner in der Linie einmal |

- Preise stehen je Turm als `cost` in `public/game-config.json` (`lockedTowers`). Spielwerte (Schaden, Reichweite, Feuerrate) stehen in `public/assets/js/engine.js` im Objekt `TW`.
- **Lichtspeer-Tipp:** Türme dürfen nicht auf dem Pfad stehen. Am besten setzt man ihn am Ende einer langen Geraden hinter eine Kurve, dann liegt die ganze Gerade in seiner Schusslinie. Der Turm wählt automatisch die Richtung mit den meisten Gegnern.

## Level, Lanes und Freischaltung

Alle Werte stehen in `public/game-config.json` (gilt für Spiel und Server):

| Level | Name | Wellen | Lanes | Freischalten |
|---|---|---|---|---|
| 1 | Traumpfad | 20 | 1 | frei |
| 2 | Schlangenpfad | 25 | 1 | 10.000 Punkte |
| 3 | Zickzack | 30 | 1 | 20.000 Punkte |
| 4 | Zwillingspfade | 25 | 2 | 30.000 Punkte |
| 5 | Kreuzweg | 30 | 2 (kreuzen sich) | 40.000 Punkte |
| 6 | Gegenstrom | 30 | 2 (von links und rechts) | 50.000 Punkte |
| 7 | Labyrinth | 30 | 2 | 60.000 Punkte |
| 8 | Zufallslevel | 30 | 1 oder 2 (zufällig) | 70.000 Punkte |

- **Lanes:** Bei mehreren Lanes laufen die Gegner auf allen Wegen gleichzeitig. Pro Takt erscheint auf jeder Lane ein Gegner, und die Welle hat entsprechend mehr Gegner (`countMul`). Türme dürfen nicht auf einem Pfad stehen und können mehrere Lanes zugleich abdecken.
- **Punkte:** Es gibt keinen Level-Bonus mehr. Punkte einer Runde = Score ÷ 10, bei einem Sieg zusätzlich 500. Die Freischaltung eines Level kostet `unlockCost` (Level 1 hat 0 und ist immer frei). Türme: siehe unten.
- **Pfade:** Jede Lane ist eine Liste von Eckpunkten in Zellkoordinaten (Zellmitte = x+0.5, Start und Ziel außerhalb des Spielfelds bei -0.5 bzw. 16.5 / 11.5). `paths: null` erzeugt zufällige Lanes.
- Spielstände älterer Versionen behalten ihre Punkte, die bisher freien Level 2, 3 und das Zufallslevel müssen jetzt freigeschaltet werden.

## Wie Online/Offline funktioniert

- Der Client läuft komplett ohne Server (Service Worker + localStorage). Ohne Konto spielst du als **Gast**, alles bleibt auf dem Gerät.
- Mit Konto werden Punkte und Freischaltungen als **Ereignisse** gesammelt und bei Verbindung per `/api/sync.php` abgeglichen. Der Server rechnet nach, prüft Obergrenzen und liefert den maßgeblichen Stand zurück.
- **Bestenliste:** Offline nur lokal (Top 10 pro Level auf dem Gerät). Online zusätzlich global: bester Score pro Level aus Runden, die online mit Server-Token gestartet wurden. Offline gespielte Runden bringen Punkte, kommen aber nicht in die globale Liste.
- Regeln der Punkteabrechnung stehen doppelt: `app/rules.php` (maßgeblich) und `public/assets/js/shared.js` (Anzeige). Beide müssen übereinstimmen.

## Ton

- **Soundeffekte** (Schüsse, Treffer, Bauen, Upgrade, Welle, Boss, Sieg/Niederlage u. a.) werden per Web Audio im Spiel erzeugt. Es sind keine Dateien nötig, sie funktionieren sofort offline. Ein- und Ausschalten sowie Lautstärke im Menü unter „Einstellungen“, im Spiel mit dem Button „Ton“ oder der Taste `M`.
- **Musik:** Lege MP3-Dateien in `public/resource/music/`. `api/music.php` prüft den Ordner. Ist mindestens eine Datei da, spielt das Spiel zufällig einen Titel, danach wieder zufällig (nie zweimal derselbe hintereinander). Ist der Ordner leer, bleibt es ohne Musik.
- **Format MP3** (128–192 kbit/s, Stereo, möglichst unter 5 MB je Titel): läuft auf Android/Chrome (auch in der TWA-App), iOS und allen Desktop-Browsern, ist klein und bei Rechten und Lizenzen einfach zu handhaben. Nur Musik verwenden, für die du die Rechte hast.
- **Offline:** Ein Titel wird beim ersten Abspielen im Gerät gemerkt (höchstens 12 Titel) und läuft danach auch ohne Verbindung. Die letzte Titelliste speichert das Spiel lokal.
- Der Ton startet erst nach der ersten Berührung (Vorgabe der Browser).

## Lokal starten

PHP 8.1+ mit `pdo_sqlite`:

    php -S localhost:8000 -t public

Oder mit Docker:

    cp .env.example .env     # PUID/PGID mit `id -u` / `id -g` abgleichen
    docker compose up --build    # http://localhost:8080

## Deployment bei WebGo (somnia.beewulf.de)

1. Im Hosting-Panel die Subdomain `somnia.beewulf.de` anlegen, PHP 8.3 wählen, Let's Encrypt aktivieren.
2. Projekt so hochladen (SFTP/Git), dass **`public/` der Dokumentenstamm der Subdomain** ist und `app/` und `data/` daneben liegen (nicht darin).
3. `data/` für den Webserver beschreibbar machen (z. B. `chmod 775`, je nach Hoster-Konfiguration).
4. Prüfen: `https://somnia.beewulf.de/api/me.php` liefert JSON mit `"user":null`.
5. In `public/.htaccess` nach erfolgreichem HTTPS-Betrieb die HSTS-Zeile aktivieren.
6. Rechtstexte anlegen: `legal/impressum.html` und `legal/datenschutz.html` aus den Vorlagen `legal/*.example.html` erstellen (siehe `legal/README.md`). Den Ordner `legal/` neben `app/` hochladen. Die echten Dateien sind in `.gitignore`.
7. Backups der Datei `data/somnia.sqlite` einplanen (Cronjob).

Falls der Dokumentenstamm nicht auf `public/` gelegt werden kann, melde dich: dann brauchen wir eine angepasste Verzeichnisstruktur.

## Android-App (Trusted Web Activity)

1. Mit PWABuilder (pwabuilder.com) oder Bubblewrap die URL `https://somnia.beewulf.de` verpacken. Paketname z. B. `de.beewulf.somnia`, Ziel-API 36.
2. `.aab` in der Play Console hochladen, **Play App Signing** aktivieren.
3. SHA-256-Fingerprint des App-Signing-Schlüssels in `public/.well-known/assetlinks.json` eintragen (Paketname muss übereinstimmen), hochladen, Zugriff auf `https://somnia.beewulf.de/.well-known/assetlinks.json` prüfen.
4. Offline-Test im Flugmodus, danach Closed Test (bei neuem Privatkonto 12 Tester über 14 Tage).
5. Data-Safety-Formular: Konto-Löschseite `https://somnia.beewulf.de/konto-loeschen.html` angeben.

## Updates ausliefern

Bei Änderungen an Client-Dateien in `public/sw.js` die Konstante `VER` erhöhen (z. B. `somnia-v2`), damit Geräte die Dateien neu laden.
