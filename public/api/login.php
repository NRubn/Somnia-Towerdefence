<?php
require __DIR__ . '/../../app/bootstrap.php';
guard_post();
$in = body();
$u = authenticate((string)($in['name'] ?? ''), (string)($in['password'] ?? ''));
session_regenerate_id(true);
$_SESSION['uid'] = (int)$u['id'];
out(['csrf' => csrf_token(), 'user' => public_user($u)]);
