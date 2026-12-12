<?php
require __DIR__ . '/../../app/bootstrap.php';
guard_post();
$in   = body();
$name = trim((string)($in['name'] ?? ''));
$pw   = (string)($in['password'] ?? '');
if (!preg_match('/^[\p{L}\p{N}_-]{3,20}$/u', $name)) fail('Name: 3–20 Zeichen (Buchstaben, Zahlen, _ und -).');
if (strlen($pw) < 6 || strlen($pw) > 72) fail('Das Passwort braucht 6 bis 72 Zeichen.');
$pdo = db();
if ((int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() >= MAX_PLAYERS) fail('Registrierung derzeit nicht möglich.', 503);
try {
    $pdo->prepare('INSERT INTO users(ukey,name,pass,created) VALUES(?,?,?,?)')
        ->execute([player_key($name), $name, password_hash($pw, PASSWORD_DEFAULT), time()]);
} catch (PDOException $e) {
    fail('Dieser Name ist schon vergeben.', 409);
}
$_SESSION['uid'] = (int)$pdo->lastInsertId();
session_regenerate_id(true);
out(['csrf' => csrf_token(), 'user' => public_user(current_user())]);
