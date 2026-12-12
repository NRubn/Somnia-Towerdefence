<?php
declare(strict_types=1);

const DATA_FILE   = __DIR__ . '/../data/players.json';
const UNLOCK_COST = 1000;
const MAX_PLAYERS = 10000;
const LOCKED_TOWERS = [
    'nacht' => ['name' => 'Nachtschatten', 'desc' => 'Scharfschütze mit hohem Schaden'],
    'stern' => ['name' => 'Sternenregen',  'desc' => 'Flächenschaden um das Ziel'],
];

// Keine Pfade/Warnungen im Browser ausgeben (mit Umgebungsvariable APP_DEBUG=1 zum Entwickeln)
ini_set('display_errors', getenv('APP_DEBUG') ? '1' : '0');
ini_set('log_errors', '1');

ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
session_start();

// Sicherheits-Header (Skripte nur von der eigenen Domain, Config als JSON-Datenblock)
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; "
     . "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
     . "img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");

function e(string|int|float $s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function redirect(string $url): never { header('Location: ' . $url); exit; }

/* ---------- Datenspeicher (JSON mit Dateisperre) ---------- */
function db_read(): array {
    if (!is_file(DATA_FILE)) return [];
    $fh = fopen(DATA_FILE, 'r');
    if (!$fh) return [];
    flock($fh, LOCK_SH);
    $db = json_decode((string)stream_get_contents($fh), true);
    flock($fh, LOCK_UN); fclose($fh);
    return is_array($db) ? $db : [];
}

/** Liest, ändert (per Referenz im Callback) und schreibt atomar unter exklusiver Sperre. */
function ensure_storage(): void {
    $dir = dirname(DATA_FILE);
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    if (!is_dir($dir) || !is_writable($dir) || (is_file(DATA_FILE) && !is_writable(DATA_FILE))) {
        $user = function_exists('posix_getpwuid') ? (posix_getpwuid(posix_geteuid())['name'] ?? 'www-data') : 'www-data';
        http_response_code(500);
        header('Content-Type: text/plain; charset=utf-8');
        exit("Speicherfehler: Der Ordner data/ ist für den Webserver-Benutzer '$user' nicht beschreibbar.\n"
           . "Abhilfe: chown -R $user:$user data && chmod 775 data");
    }
}

function db_update(callable $fn): mixed {
    ensure_storage();
    $fh = fopen(DATA_FILE, 'c+');
    if (!$fh) throw new RuntimeException('Datenspeicher nicht beschreibbar');
    flock($fh, LOCK_EX);
    try {
        $db = json_decode((string)stream_get_contents($fh), true);
        if (!is_array($db)) $db = [];
        $res = $fn($db);
        ftruncate($fh, 0); rewind($fh);
        fwrite($fh, json_encode($db, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        fflush($fh);
        return $res;
    } finally {
        flock($fh, LOCK_UN); fclose($fh);
    }
}

/* ---------- Spieler / Session ---------- */
function player_key(string $name): string { return mb_strtolower($name); }

function current_player(): ?array {
    if (empty($_SESSION['pk'])) return null;
    $p = db_read()[$_SESSION['pk']] ?? null;
    if (!$p) unset($_SESSION['pk']);
    return $p;
}
function require_login(): array {
    $p = current_player();
    if (!$p) redirect('login.php');
    return $p;
}
function unlocked_towers(array $p): array {
    return array_values(array_unique(array_merge(['traum', 'seele'], $p['unlocked'] ?? [])));
}

/* ---------- CSRF ---------- */
function csrf_token(): string { return $_SESSION['csrf'] ??= bin2hex(random_bytes(16)); }
function csrf_ok(mixed $t): bool { return is_string($t) && hash_equals(csrf_token(), $t); }

/* ---------- Level (Pfade in Zellkoordinaten, Zellmitte = x+.5) ---------- */
function levels(): array {
    return [
        '1' => ['id' => '1', 'name' => 'Traumpfad', 'desc' => 'Der klassische Weg mit vier Kurven. 20 Waves',
                'waves' => 20, 'hpMul' => 1.0, 'ptsMul' => 1.0,
                'path' => [[-.5,5.5],[4.5,5.5],[4.5,2.5],[10.5,2.5],[10.5,8.5],[13.5,8.5],[13.5,5.5],[16.5,5.5]]],
        '2' => ['id' => '2', 'name' => 'Schlangenpfad', 'desc' => 'Langer Weg, dafür zähere Gegner.',
                'waves' => 25, 'hpMul' => 1.15, 'ptsMul' => 1.2,
                'path' => [[-.5,1.5],[13.5,1.5],[13.5,4.5],[2.5,4.5],[2.5,7.5],[13.5,7.5],[13.5,9.5],[16.5,9.5]]],
        '3' => ['id' => '3', 'name' => 'Zickzack', 'desc' => 'Kurze Strecke, harte Gegner.',
                'waves' => 30, 'hpMul' => 1.3, 'ptsMul' => 1.5,
                'path' => [[-.5,5.5],[3.5,5.5],[3.5,1.5],[7.5,1.5],[7.5,9.5],[11.5,9.5],[11.5,5.5],[16.5,5.5]]],
        'random' => ['id' => 'random', 'name' => 'Zufallslevel', 'desc' => 'Bei jedem Start ein neuer Pfad.',
                'waves' => 25, 'hpMul' => 1.1, 'ptsMul' => 1.3, 'path' => null],
    ];
}

/* ---------- Layout ---------- */
function page_head(string $title): void {
    echo '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">'
       . '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
       . '<title>' . e($title) . ' – Somnia Defense</title>'
       . '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&display=swap">'
       . '<link rel="stylesheet" href="assets/style.css"></head><body>';
}
function page_foot(): void { echo '</body></html>'; }
