<?php
require __DIR__ . '/../../app/bootstrap.php';
$lid = (string)($_GET['level'] ?? '');
if (!isset(cfg()['levels'][$lid])) fail('Unbekanntes Level');
$st = db()->prepare('SELECT u.name AS name, s.score AS score, s.wave AS wave FROM scores s
    JOIN users u ON u.id = s.user_id WHERE s.level=? ORDER BY s.score DESC, s.created ASC LIMIT 20');
$st->execute([$lid]);
out(['level' => $lid, 'rows' => $st->fetchAll()]);
