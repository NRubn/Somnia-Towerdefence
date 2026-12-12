# Somnia Defense (PHP)

Voraussetzung: PHP 8.1+ (ohne Datenbank, Spielerdaten liegen in `data/players.json`).

Starten:

    php -S localhost:8000 -t public

Dann http://localhost:8000 öffnen. Registrieren, spielen, Punkte sammeln.

Aufbau:
- `public/`  einziges Web-Verzeichnis (Document Root): Seiten, `api.php`, `assets/`
- `app/`     Logik (Datenspeicher, Login, Level), nicht öffentlich erreichbar
- `data/`    Spielerdaten (Name, Passwort-Hash, Punkte, freigeschaltete Türme), nicht öffentlich erreichbar

Bei Apache/Nginx muss der Document Root auf `public/` zeigen und `data/` für den Webserver-Benutzer beschreibbar sein.

Punkte: Score aus dem Spiel / 10, mal Level-Faktor, +500 bei Sieg. Die Abrechnung läuft serverseitig
(Run-ID in der Session, einmalig einlösbar, Score nach Welle begrenzt). Das ist ein leichter Schutz,
kein vollständiger Cheat-Schutz, da das Spiel im Browser läuft.

Docker:

    cp .env.example .env     # PUID/PGID mit `id -u` / `id -g` abgleichen
    docker compose up --build

Dann http://localhost:8080 öffnen. Der Ordner `./data` wird in den Container gemountet,
die Spielerdaten liegen also als `./data/players.json` direkt im Projekt und gehören
deinem Benutzer (über PUID/PGID). Sie überstehen Neustarts und Neubauten des Containers.

Sicherheit / Betrieb:
- Document Root muss `public/` sein. Bei nginx zusätzlich `app/` und `data/` nicht ausliefern
  (bei Apache übernimmt das `data/.htaccess`, sofern `AllowOverride` aktiv ist).
- Unter HTTPS betreiben (Session-Cookie bekommt dann automatisch das Secure-Flag).
- Fehlermeldungen werden nicht im Browser angezeigt. Zum Entwickeln `APP_DEBUG=1` setzen.
- Regelmäßig `data/players.json` sichern. Sie enthält Passwort-Hashes.
- Bereits eingechecktes `players.json` entfernen: `git rm --cached data/players.json`
  (liegt es schon in der Historie, Passwörter der Spieler zurücksetzen oder Historie bereinigen).
