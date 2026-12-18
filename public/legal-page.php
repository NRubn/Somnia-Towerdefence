<?php
declare(strict_types=1);

/*
 * Zeigt eine Rechtsseite an (Impressum, Datenschutz).
 * Der Text kommt aus legal/<slug>.html (nicht in Git), sonst aus der Vorlage legal/<slug>.example.html.
 * Diese Datei ist bewusst unabhängig von app/, damit die Seiten auch bei teilweise aktualisierten Dateien laufen.
 */
function legal_page(string $slug, string $title): void {
    ini_set('display_errors', getenv('APP_DEBUG') ? '1' : '0');
    ini_set('log_errors', '1');

    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'self'; form-action 'none'; frame-ancestors 'none'");

    $t = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');
    $notice = '';
    $body = '';
    try {
        $dir  = __DIR__ . '/../legal/';
        $real = $dir . $slug . '.html';
        if (is_file($real) && is_readable($real)) {
            $body = (string)file_get_contents($real);
        } else {
            $example = $dir . $slug . '.example.html';
            $body = (is_file($example) && is_readable($example)) ? (string)file_get_contents($example) : '<p>Der Text wurde noch nicht angelegt.</p>';
            $notice = is_file($real)
                ? 'Die Datei <code>legal/' . $slug . '.html</code> ist für den Webserver nicht lesbar (Rechte prüfen).'
                : 'Platzhalter: Lege <code>legal/' . $slug . '.html</code> an, um diesen Text zu ersetzen.';
        }
    } catch (Throwable $e) {
        error_log('legal_page(' . $slug . '): ' . $e->getMessage());
        http_response_code(500);
        $body = '<p>Die Seite konnte gerade nicht geladen werden.</p>';
    }

    echo '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width, initial-scale=1">'
       . '<meta name="theme-color" content="#080812"><title>' . $t . ' – Somnia Defense</title>'
       . '<link rel="stylesheet" href="assets/style.css"></head><body><main class="page"><h1>' . $t . '</h1>'
       . ($notice !== '' ? '<p class="flash">' . $notice . '</p>' : '')
       . $body . '<p><a href="./">Zurück zum Spiel</a></p></main></body></html>';
}
