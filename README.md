# Somnia Defense

Tower-Defense als Web-App und Android-App (TWA), offline spielbar.

## Aufbau

- `public/`     Webroot: statischer Client (`index.html`, `assets/`, `sw.js`, `manifest.webmanifest`) und JSON-API (`api/*.php`)
- `app/`        PHP-Logik (Datenbank, Login, Punkte-Regeln), nicht öffentlich
- `data/`       SQLite-Datenbank `somnia.sqlite` (wird automatisch angelegt), nicht öffentlich, nicht in Git
- `public/game-config.json`  Level, Wellen, Türme-Freischaltung (gemeinsame Quelle für Client und Server)

## Wie Online/Offline funktioniert

- Der Client läuft komplett ohne Server (Service Worker + localStorage). Ohne Konto spielst du als **Gast**, alles bleibt auf dem Gerät.
- Mit Konto werden Punkte und Freischaltungen als **Ereignisse** gesammelt und bei Verbindung per `/api/sync.php` abgeglichen. Der Server rechnet nach, prüft Obergrenzen und liefert den maßgeblichen Stand zurück.
- **Bestenliste:** Offline nur lokal (Top 10 pro Level auf dem Gerät). Online zusätzlich global: bester Score pro Level aus Runden, die online mit Server-Token gestartet wurden. Offline gespielte Runden bringen Punkte, kommen aber nicht in die globale Liste.
- Regeln der Punkteabrechnung stehen doppelt: `app/rules.php` (maßgeblich) und `public/assets/js/shared.js` (Anzeige). Beide müssen übereinstimmen.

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
6. `public/impressum.html` und `public/datenschutz.html` ausfüllen (TODO-Markierungen).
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
