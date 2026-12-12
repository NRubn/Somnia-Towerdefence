<?php
require __DIR__ . '/../app/bootstrap.php';
if (current_player()) redirect('index.php');

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $name = trim((string)($_POST['name'] ?? ''));
    $pw   = (string)($_POST['password'] ?? '');
    if (!csrf_ok($_POST['csrf'] ?? null)) {
        $error = 'Sitzung abgelaufen, bitte erneut versuchen.';
    } elseif (!preg_match('/^[\p{L}\p{N}_-]{3,20}$/u', $name)) {
        $error = 'Name: 3–20 Zeichen (Buchstaben, Zahlen, _ und -).';
    } elseif (strlen($pw) < 6 || strlen($pw) > 72) {
        $error = 'Das Passwort braucht 6 bis 72 Zeichen.';
    } elseif ($pw !== (string)($_POST['password2'] ?? '')) {
        $error = 'Die Passwörter stimmen nicht überein.';
    } else {
        $key = player_key($name);
        $error = db_update(function (array &$db) use ($key, $name, $pw) {
            if (isset($db[$key])) return 'Dieser Name ist schon vergeben.';
            if (count($db) >= MAX_PLAYERS) return 'Registrierung derzeit nicht möglich.';
            $db[$key] = [
                'name'     => $name,
                'password' => password_hash($pw, PASSWORD_DEFAULT),
                'points'   => 0,
                'unlocked' => [],
                'created'  => date('c'),
            ];
            return '';
        });
        if ($error === '') {
            session_regenerate_id(true);
            $_SESSION['pk'] = $key;
            redirect('index.php');
        }
    }
}
page_head('Registrieren');
?>
<main class="auth">
  <h1>Somnia Defense</h1>
  <form method="post" class="box form">
    <h2>Registrieren</h2>
    <?php if ($error): ?><p class="err"><?= e($error) ?></p><?php endif; ?>
    <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
    <label>Name <input name="name" required minlength="3" maxlength="20" autocomplete="username" value="<?= e($_POST['name'] ?? '') ?>"></label>
    <label>Passwort <input type="password" name="password" required minlength="6" maxlength="72" autocomplete="new-password"></label>
    <label>Passwort wiederholen <input type="password" name="password2" required minlength="6" autocomplete="new-password"></label>
    <button class="btn pri">Konto erstellen</button>
    <p class="hint">Schon registriert? <a href="login.php">Anmelden</a></p>
  </form>
</main>
<?php page_foot();
