<?php
// Konto löschen (auch von der öffentlichen Seite konto-loeschen.html nutzbar)
require __DIR__ . '/../../app/bootstrap.php';
guard_post();
$in = body();
$u  = authenticate((string)($in['name'] ?? ''), (string)($in['password'] ?? ''));
$pdo = db();
$pdo->exec('BEGIN IMMEDIATE');
foreach (['events', 'runs', 'scores'] as $t) $pdo->prepare("DELETE FROM $t WHERE user_id=?")->execute([$u['id']]);
$pdo->prepare('DELETE FROM users WHERE id=?')->execute([$u['id']]);
$pdo->exec('COMMIT');
if (($_SESSION['uid'] ?? 0) == $u['id']) { $_SESSION = []; session_destroy(); }
out(['ok' => true]);
