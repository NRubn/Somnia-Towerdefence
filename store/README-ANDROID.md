# Android-App bauen und veröffentlichen (Trusted Web Activity)

Die App ist eine Hülle um `https://somnia.beewulf.de`. Spielstand, Offline-Cache und Musik laufen über den Browser-Speicher von Chrome. Updates am Spiel kommen ohne neue App-Version an (Hosting aktualisieren, in `public/sw.js` die Version `VER` erhöhen).

## 0. Vorher auf dem Server fertig haben
1. Die Seite läuft unter `https://somnia.beewulf.de` mit gültigem Zertifikat (siehe Haupt-README).
2. `https://somnia.beewulf.de/api/me.php` liefert JSON, `https://somnia.beewulf.de/manifest.webmanifest` und `/sw.js` sind erreichbar.
3. Impressum und Datenschutz ausgefüllt, Konto-Löschseite erreichbar.
4. Prüfen: `bubblewrap validate --url=https://somnia.beewulf.de` (siehe unten). Die Seite muss offline starten können (ist eingebaut).

## 1. Werkzeuge
- Node.js, Java JDK 17 und das Android SDK (Bubblewrap bietet beim ersten Start an, beides herunterzuladen).
- **Bubblewrap-CLI mindestens 1.25.0.** Ältere Versionen (bis 1.24.x) bauen mit Ziel-API 35. Google Play nimmt neue Apps und Updates seit dem 31. August 2026 nur noch mit Ziel-API 36 an. Prüfen mit `bubblewrap --version`, Update mit `npm i -g @bubblewrap/cli@latest`.
  Alternative ohne Installation: Docker-Image `ghcr.io/googlechromelabs/bubblewrap:latest` oder die Oberfläche pwabuilder.com. Bei PWABuilder unbedingt prüfen, dass das erzeugte Paket Ziel-API 36 hat, sonst lehnt Play den Upload ab.

## 2. Projekt anlegen
```
mkdir somnia-android && cd somnia-android
bubblewrap init --manifest=https://somnia.beewulf.de/manifest.webmanifest
```
Antworten im Assistenten:

| Frage | Wert |
|---|---|
| Domain / Start-URL | somnia.beewulf.de, `/` |
| App-Name | Somnia Defense |
| Kurzname (unter dem Symbol) | Somnia |
| Anwendungs-ID (Paketname) | `de.beewulf.somnia` (nach Veröffentlichung nicht mehr änderbar) |
| Anzeige | standalone |
| Farben | Theme/Hintergrund `#080812` |
| Symbole | werden aus dem Manifest übernommen (inkl. maskierbares Symbol) |
| Benachrichtigungen | Nein |
| Signaturschlüssel | neu erstellen, Alias z. B. `somnia` |

**Den Schlüssel (`android.keystore`) und sein Passwort sicher sichern!** Sie sind in `.gitignore` ausgeschlossen. Mit dem Upload-Schlüssel signierst du künftige Updates.

Danach prüfen: In `app/build.gradle` im erzeugten Projekt muss `targetSdkVersion 36` stehen.

## 3. Bauen
```
bubblewrap build
```
Ergebnis: `app-release-bundle.aab` (für Google Play) und `app-release-signed.apk` (zum Testen). Test auf dem Handy: `bubblewrap install` oder die APK per USB installieren.

## 4. Digital Asset Links eintragen (damit die Browserleiste verschwindet)
1. Bubblewrap zeigt nach dem Build den SHA-256-Fingerabdruck des Upload-Schlüssels (`bubblewrap fingerprint list`).
2. Trage ihn in `public/.well-known/assetlinks.json` ein (Paketname `de.beewulf.somnia`) und lade die Datei auf den Server. Aufruf prüfen: `https://somnia.beewulf.de/.well-known/assetlinks.json`.
3. **Nach dem ersten Upload in die Play Console** (mit Play App Signing) kennt Google einen zweiten Schlüssel. Kopiere in der Console unter *Einrichtung → App-Signatur* den **SHA-256-Fingerabdruck des App-Signaturschlüssels** und füge ihn **zusätzlich** in `assetlinks.json` ein (zwei Einträge in der Liste `sha256_cert_fingerprints`). Ohne diesen Eintrag zeigt die über den Store installierte App eine Adressleiste.

## 5. Offline-Test (vor dem Upload)
1. App installieren, einmal online öffnen, Menü und ein Spiel starten (der Service Worker lädt alles).
2. Flugmodus an, App komplett schließen und neu öffnen: Menü und Spiel müssen starten, Anzeige „offline“, Bestenliste nur „Lokal“.
3. Musik: einmal online abspielen lassen, danach geht sie auch offline.
4. Hoch- und Querformat, Tastatur/Gesten, Zurück-Taste prüfen.

## 6. Play Console
1. Entwicklerkonto anlegen und verifizieren (Privatperson: Identitätsprüfung, einmalige Gebühr).
2. Neue App → Spiel, kostenlos, Sprache Deutsch.
3. Store-Eintrag mit den Texten aus `store-listing-de.md` und den Grafiken aus `graphics/` und `screenshots/`.
4. Formulare: Datenschutzerklärung (URL), Data Safety und Zielgruppe/Inhalte (siehe `data-safety-de.md`), Kontolöschung (URL), Anzeigen: keine.
5. **Play App Signing aktivieren** (Standard bei neuen Apps) und `.aab` hochladen.
6. **Bei neuem Privatkonto:** Closed Test mit mindestens 12 Testern über 14 Tage am Stück, danach Produktionszugang beantragen. Tester laden dir über Tester-Liste oder Google-Gruppe die App aus dem Test-Link.
7. Entwicklerverifizierung (neue Google-Regel für Android-Entwickler) in der Console abschließen, sobald sie dir angezeigt wird.

## 7. Updates
- **Spiel-Änderungen:** nur Server aktualisieren und `VER` in `public/sw.js` erhöhen. Keine neue App nötig.
- **App-Änderungen** (Symbol, Name, Zielversion): `bubblewrap update`, danach `bubblewrap build`, neue Versionsnummer, erneut hochladen. Jedes Jahr zur Frist (derzeit 31. August) die Zielversion anheben.

## Hinweise
- Android 16 erzwingt Edge-to-Edge. Das Spiel berücksichtigt die Sicherheitsabstände (`env(safe-area-inset-*)`), bitte auf einem echten Gerät trotzdem kurz prüfen.
- Chrome prüft bei Trusted Web Activities Qualitätskriterien: gültige Verknüpfung, Startseite ohne Fehler, auch offline. Das ist umgesetzt, aber auf einem echten Gerät noch nicht getestet.
