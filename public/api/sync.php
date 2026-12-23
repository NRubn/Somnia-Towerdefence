<?php
require __DIR__ . '/../../app/bootstrap.php';
$u = require_user();
guard_post();
$in     = body();
$events = is_array($in['events'] ?? null) ? array_slice($in['events'], 0, 50) : [];
$cfg    = cfg();
$pdo    = db();

$pdo->exec('BEGIN IMMEDIATE');
try {
    $st = $pdo->prepare('SELECT points,unlocked,levels FROM users WHERE id=?');
    $st->execute([$u['id']]);
    $row      = $st->fetch();
    $points   = (int)$row['points'];
    $unlocked = json_decode($row['unlocked'], true) ?: [];
    $levels   = json_decode($row['levels'], true) ?: [];
    $done = [];
    $seen = $pdo->prepare('SELECT 1 FROM events WHERE user_id=? AND id=?');
    $mark = $pdo->prepare('INSERT OR IGNORE INTO events(user_id,id) VALUES(?,?)');
    foreach ($events as $ev) {
        $id = is_array($ev) ? (string)($ev['id'] ?? '') : '';
        if (!preg_match('/^[A-Za-z0-9_-]{8,64}$/', $id)) { $done[] = ['id' => $id, 'status' => 'rejected']; continue; }
        $seen->execute([$u['id'], $id]);
        if ($seen->fetch()) { $done[] = ['id' => $id, 'status' => 'dup']; continue; }
        $status = apply_event($pdo, $cfg, (int)$u['id'], $ev, $points, $unlocked, $levels);
        $mark->execute([$u['id'], $id]);
        $done[] = ['id' => $id, 'status' => $status];
    }
    $pdo->prepare('UPDATE users SET points=?, unlocked=?, levels=? WHERE id=?')
        ->execute([$points, json_encode(array_values($unlocked)), json_encode(array_values($levels)), $u['id']]);
    $pdo->exec('COMMIT');
} catch (Throwable $t) {
    try { $pdo->exec('ROLLBACK'); } catch (Throwable $ignored) {}
    error_log('sync: ' . $t->getMessage());
    fail('Serverfehler', 500);
}
out(['points' => $points, 'unlocked' => array_values($unlocked), 'levels' => array_values($levels), 'done' => $done]);
