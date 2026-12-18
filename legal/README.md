# Rechtstexte pflegen

Impressum und Datenschutzerklärung stehen **nicht** im Code, sondern in zwei Dateien in diesem Ordner:

| Datei | Wird angezeigt unter |
|---|---|
| `legal/impressum.html` | `/impressum.php` |
| `legal/datenschutz.html` | `/datenschutz.php` |

1. Vorlage kopieren: `cp legal/impressum.example.html legal/impressum.html` (ebenso für `datenschutz`).
2. Datei bearbeiten. Es ist ein HTML-Ausschnitt, kein ganzes Dokument. Erlaubt und nützlich: `<h2>`, `<p>`, `<ul><li>`, `<a href="…">`, `<strong>`, `<br>`. Skripte werden vom Browser blockiert.
3. Speichern. Eine Änderung ist sofort sichtbar (kein Neubau nötig, bei Docker liegt der Ordner als Mount im Container).
4. Die echten Dateien sind in `.gitignore` eingetragen und landen nicht in Git. Nur die `*.example.html`-Vorlagen werden eingecheckt.

Gibt es die echte Datei noch nicht, zeigt die Seite die Vorlage mit einem Hinweis „Platzhalter“.

Beim Hosting den Ordner `legal/` neben `app/` und `data/` hochladen (nicht in `public/`).
Auf Geräten mit der App wird die Seite beim ersten Besuch für den Offline-Betrieb gemerkt. Nach größeren Textänderungen reicht ein erneuter Aufruf mit Netz.

## Wenn die Seite einen Fehler (HTTP 500) zeigt
- Der Text liegt in `legal/impressum.html` bzw. `legal/datenschutz.html` (Ordner `legal/` neben `app/`, **nicht** in `public/`). Dateien `impressum.php` oder `impressum.html` direkt in `public/` werden nicht gebraucht und sollten dort nicht liegen: `public/impressum.php` gehört zum Spiel und darf nicht überschrieben werden.
- Die Fehlermeldung steht im Server-Log. Bei Docker: `docker compose logs somnia --tail 30`. Bei WebGo im Panel unter den Fehlerprotokollen.
- Bei Docker nach einem Update immer neu bauen: `docker compose up --build`.
