<?php
require __DIR__ . '/../../app/bootstrap.php';
guard_post();
$_SESSION = [];
session_destroy();
out(['ok' => true]);
