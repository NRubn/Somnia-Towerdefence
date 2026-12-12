<?php
require __DIR__ . '/../../app/bootstrap.php';
$u = current_user();
out(['csrf' => csrf_token(), 'user' => $u ? public_user($u) : null]);
