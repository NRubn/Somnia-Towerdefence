<?php
require __DIR__ . '/../app/bootstrap.php';
if (current_player()) redirect('index.php');

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!csrf_ok($_POST['csrf'] ?? null)) {
        $error = 'Sitzung abgelaufen, bitte erneut versuchen.';
    } else {
        $key = player_key(trim((string)($_POST['name'] ?? '')));
        $pw  = (string)($_POST['password'] ?? '');
        // Prüfung + Fehlversuchszähler unter einer Sperre (5 Fehlversuche = 5 Minuten Pause für dieses Konto)
        $res = db_update(function (array &$db) use ($key, $pw) {
            if (!isset($db[$key])) { password_hash($pw, PASSWORD_DEFAULT); return 'bad'; } // ähnliche Laufzeit wie bei echtem Konto
            $p = &$db[$key];
            if (($p['lock_until'] ?? 0) > time()) return 'locked';
            if (password_verify($pw, $p['password'])) { unset($p['fails'], $p['lock_until']); return 'ok'; }
            $p['fails'] = ($p['fails'] ?? 0) + 1;
            if ($p['fails'] >= 5) { $p['lock_until'] = time() + 300; $p['fails'] = 0; }
            return 'bad';
        });
        if ($res === 'ok') {
            session_regenerate_id(true);
            $_SESSION['pk'] = $key;
            redirect('index.php');
        }
        usleep(300000);
        $error = $res === 'locked' ? 'Zu viele Fehlversuche. Bitte in 5 Minuten erneut versuchen.' : 'Name oder Passwort falsch.';
    }
}
page_head('Anmelden');
?>
<main class="auth">
  <h1>Somnia Defense</h1>
  <form method="post" class="box form">
    <h2>Anmelden</h2>
    <?php if ($error): ?><p class="err"><?= e($error) ?></p><?php endif; ?>
    <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
    <label>Name <input name="name" required autocomplete="username" value="<?= e($_POST['name'] ?? '') ?>"></label>
    <label>Passwort <input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn pri">Anmelden</button>
    <p class="hint">Noch kein Konto? <a href="register.php">Registrieren</a></p>
  </form>
</main>
<?php page_foot();
