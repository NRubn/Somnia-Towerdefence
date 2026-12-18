<?php
declare(strict_types=1);

/** Zeigt eine Rechtsseite an. Der Text kommt aus legal/<slug>.html (nicht in Git), sonst aus der Vorlage <slug>.example.html. */
function legal_page(string $slug, string $title): void {
    $dir     = __DIR__ . '/../legal/';
    $real    = $dir . $slug . '.html';
    $isDraft = !is_file($real);
    $file    = $isDraft ? $dir . $slug . '.example.html' : $real;
    $body    = is_file($file) ? (string)file_get_contents($file) : '<p>Der Text wurde noch nicht angelegt.</p>';

    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'self'; form-action 'none'; frame-ancestors 'none'");

    $t = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');
    echo '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width, initial-scale=1">'
       . '<meta name="theme-color" content="#080812"><title>' . $t . ' – Somnia Defense</title>'
       . '<link rel="stylesheet" href="assets/style.css"></head><body><main class="page"><h1>' . $t . '</h1>';
    if ($isDraft) {
        echo '<p class="flash">Platzhalter: Lege <code>legal/' . htmlspecialchars($slug, ENT_QUOTES, 'UTF-8') . '.html</code> an, um diesen Text zu ersetzen.</p>';
    }
    echo $body . '<p><a href="./">Zurück zum Spiel</a></p></main></body></html>';
}
