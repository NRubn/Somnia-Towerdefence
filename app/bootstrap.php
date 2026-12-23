<?php
declare(strict_types=1);

const DB_FILE     = __DIR__ . '/../data/somnia.sqlite';
const CONFIG_FILE = __DIR__ . '/../public/game-config.json';
const MAX_PLAYERS = 10000;

ini_set('display_errors', getenv('APP_DEBUG') ? '1' : '0');
ini_set('log_errors', '1');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
$https = !empty($_SERVER['HTTPS']) || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

function out(array $d, int $code = 200): never {
    http_response_code($code);
    echo json_encode($d, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): never { out(['error' => $msg], $code); }

function cfg(): array {
    static $c = null;
    return $c ??= json_decode((string)file_get_contents(CONFIG_FILE), true);
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $pdo = new PDO('sqlite:' . DB_FILE, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 5,
        ]);
        $pdo->exec('PRAGMA journal_mode=WAL');
        $pdo->exec('CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT, ukey TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pass TEXT NOT NULL,
            points INTEGER NOT NULL DEFAULT 0, unlocked TEXT NOT NULL DEFAULT \'[]\',
            fails INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)');
        // Ältere Datenbanken: Spalte für freigeschaltete Level nachrüsten
        $cols = array_column($pdo->query('PRAGMA table_info(users)')->fetchAll(), 'name');
        if (!in_array('levels', $cols, true)) $pdo->exec("ALTER TABLE users ADD COLUMN levels TEXT NOT NULL DEFAULT '[]'");
        $pdo->exec('CREATE TABLE IF NOT EXISTS events(user_id INTEGER NOT NULL, id TEXT NOT NULL, PRIMARY KEY(user_id,id))');
        $pdo->exec('CREATE TABLE IF NOT EXISTS runs(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, level TEXT NOT NULL,
            started INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)');
        $pdo->exec('CREATE TABLE IF NOT EXISTS scores(user_id INTEGER NOT NULL, level TEXT NOT NULL, score INTEGER NOT NULL,
            wave INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id,level))');
    } catch (Throwable $t) {
        error_log('DB: ' . $t->getMessage());
        fail('Datenbank nicht verfügbar (data/ beschreibbar? PHP-Erweiterung pdo_sqlite aktiv?)', 500);
    }
    return $pdo;
}

function body(): array {
    $d = json_decode((string)file_get_contents('php://input'), true);
    return is_array($d) ? $d : [];
}

/* ---------- CSRF / Login ---------- */
function csrf_token(): string { return $_SESSION['csrf'] ??= bin2hex(random_bytes(16)); }
function guard_post(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('POST erforderlich', 405);
    $t = $_SERVER['HTTP_X_CSRF'] ?? '';
    if (!is_string($t) || !hash_equals(csrf_token(), $t)) fail('csrf', 403);
}
function player_key(string $name): string { return function_exists('mb_strtolower') ? mb_strtolower($name) : strtolower($name); }

function current_user(): ?array {
    if (empty($_SESSION['uid'])) return null;
    $st = db()->prepare('SELECT * FROM users WHERE id=?');
    $st->execute([$_SESSION['uid']]);
    $u = $st->fetch();
    if (!$u) unset($_SESSION['uid']);
    return $u ?: null;
}
function require_user(): array { return current_user() ?? fail('Nicht angemeldet', 401); }

function public_user(array $u): array {
    return [
        'name'     => $u['name'],
        'points'   => (int)$u['points'],
        'unlocked' => array_values(json_decode($u['unlocked'], true) ?: []),
        'levels'   => array_values(json_decode($u['levels'] ?? '[]', true) ?: []),
    ];
}

/** Prüft Name+Passwort mit Fehlversuch-Sperre (5 Fehler = 5 Minuten) und gibt den Spieler zurück. */
function authenticate(string $name, string $pw): array {
    $pdo = db();
    $st = $pdo->prepare('SELECT * FROM users WHERE ukey=?');
    $st->execute([player_key(trim($name))]);
    $u = $st->fetch();
    if (!$u) { password_hash($pw, PASSWORD_DEFAULT); usleep(300000); fail('Name oder Passwort falsch.', 401); }
    if ((int)$u['lock_until'] > time()) fail('Zu viele Fehlversuche. Bitte in 5 Minuten erneut versuchen.', 429);
    if (!password_verify($pw, $u['pass'])) {
        $f = (int)$u['fails'] + 1;
        $lock = $f >= 5 ? time() + 300 : 0;
        $pdo->prepare('UPDATE users SET fails=?, lock_until=? WHERE id=?')->execute([$f >= 5 ? 0 : $f, $lock, $u['id']]);
        usleep(300000);
        fail('Name oder Passwort falsch.', 401);
    }
    if ((int)$u['fails'] > 0 || (int)$u['lock_until'] > 0) {
        $pdo->prepare('UPDATE users SET fails=0, lock_until=0 WHERE id=?')->execute([$u['id']]);
    }
    return $u;
}

require_once __DIR__ . '/rules.php';
