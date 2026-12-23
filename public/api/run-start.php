<?php
require __DIR__ . '/../../app/bootstrap.php';
$u = require_user();
guard_post();
$lid = (string)(body()['level'] ?? '');
if (!isset(cfg()['levels'][$lid])) fail('Unbekanntes Level');
if (!level_open(cfg(), $lid, json_decode($u['levels'] ?? '[]', true) ?: [])) fail('Level noch nicht freigeschaltet', 403);
$pdo = db();
$pdo->prepare('DELETE FROM runs WHERE started < ?')->execute([time() - 172800]);
$pdo->prepare('DELETE FROM runs WHERE user_id=? AND token NOT IN
    (SELECT token FROM runs WHERE user_id=? ORDER BY started DESC LIMIT 19)')->execute([$u['id'], $u['id']]);
$tok = bin2hex(random_bytes(16));
$pdo->prepare('INSERT INTO runs(token,user_id,level,started) VALUES(?,?,?,?)')->execute([$tok, $u['id'], $lid, time()]);
out(['token' => $tok]);
