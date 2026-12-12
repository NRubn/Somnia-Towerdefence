<?php
require __DIR__ . '/../app/bootstrap.php';
header('Content-Type: application/json; charset=utf-8');

function out(array $d, int $code = 200): never { http_response_code($code); echo json_encode($d); exit; }

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => false, 'error' => 'POST erforderlich'], 405);
    $in = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($in)) out(['ok' => false, 'error' => 'Ungültige Daten'], 400);
    if (!csrf_ok($_SERVER['HTTP_X_CSRF'] ?? ($in['csrf'] ?? null))) out(['ok' => false, 'error' => 'CSRF'], 403);
    if (empty($_SESSION['pk'])) out(['ok' => false, 'error' => 'Nicht angemeldet'], 401);
    $key = $_SESSION['pk'];

    if (($in['action'] ?? '') !== 'finish') out(['ok' => false, 'error' => 'Unbekannte Aktion'], 400);

    $run = $_SESSION['run'] ?? null;
    if (!$run || $run['done'] || !hash_equals($run['id'], (string)($in['run'] ?? ''))) {
        out(['ok' => false, 'error' => 'Run ungültig oder schon abgerechnet'], 409);
    }
    $_SESSION['run']['done'] = true;

    $lv    = levels()[$run['level']];
    $maxW  = $lv['waves'];
    $secs  = max(0, time() - (int)$run['start']);
    // Welle darf nicht höher sein als die Spielzeit plausibel erlaubt (mind. ~3 s pro Welle)
    $wave  = max(1, min($maxW, (int)($in['wave'] ?? 1), intdiv($secs, 3) + 1));
    $cap   = (int)(1000 * ($wave ** 2.2) * $lv['hpMul']);   // grobe Plausibilitätsgrenze
    $score = max(0, min($cap, (int)($in['score'] ?? 0)));
    $won   = !empty($in['won']) && $wave >= $maxW;
    $earned = (int)floor($score / 10 * $lv['ptsMul']) + ($won ? 500 : 0);

    $total = db_update(function (array &$db) use ($key, $earned) {
        if (!isset($db[$key])) return 0;
        $db[$key]['points'] = ($db[$key]['points'] ?? 0) + $earned;
        return $db[$key]['points'];
    });
    out(['ok' => true, 'earned' => $earned, 'total' => $total]);
} catch (Throwable $t) {
    out(['ok' => false, 'error' => 'Serverfehler'], 500);
}
