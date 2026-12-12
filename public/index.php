<?php
require __DIR__ . '/../app/bootstrap.php';
$p = require_login();
$key = $_SESSION['pk'];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'unlock') {
    $tower = (string)($_POST['tower'] ?? '');
    if (!csrf_ok($_POST['csrf'] ?? null) || !isset(LOCKED_TOWERS[$tower])) {
        $_SESSION['flash'] = 'Ungültige Anfrage.';
    } else {
        $_SESSION['flash'] = db_update(function (array &$db) use ($key, $tower) {
            $pl = &$db[$key];
            if (in_array($tower, $pl['unlocked'] ?? [], true)) return 'Bereits freigeschaltet.';
            if (($pl['points'] ?? 0) < UNLOCK_COST) return 'Nicht genug Punkte.';
            $pl['points'] -= UNLOCK_COST;
            $pl['unlocked'][] = $tower;
            return LOCKED_TOWERS[$tower]['name'] . ' freigeschaltet!';
        });
    }
    redirect('index.php');
}

$flash = $_SESSION['flash'] ?? ''; unset($_SESSION['flash']);
$open  = unlocked_towers($p);
$all   = db_read();
uasort($all, fn($a, $b) => ($b['points'] ?? 0) <=> ($a['points'] ?? 0));
$top = array_slice($all, 0, 10);

page_head('Menü');
?>
<header class="top">
  <h1>Somnia Defense</h1>
  <div class="stats">
    <span class="chip">Spieler <b><?= e($p['name']) ?></b></span>
    <span class="chip">Punkte <b><?= e($p['points']) ?></b></span>
  </div>
  <form method="post" action="logout.php">
    <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
    <button class="btn">Abmelden</button>
  </form>
</header>
<main class="menu">
  <?php if ($flash): ?><p class="flash"><?= e($flash) ?></p><?php endif; ?>

  <section>
    <h2>Türme freischalten</h2>
    <div class="cards">
      <?php foreach (LOCKED_TOWERS as $id => $t): $has = in_array($id, $open, true); ?>
        <form method="post" class="box card">
          <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
          <input type="hidden" name="action" value="unlock">
          <input type="hidden" name="tower" value="<?= e($id) ?>">
          <h3><?= e($t['name']) ?></h3>
          <p><?= e($t['desc']) ?></p>
          <?php if ($has): ?>
            <span class="ok">Freigeschaltet</span>
          <?php else: ?>
            <button class="btn acc" <?= $p['points'] < UNLOCK_COST ? 'disabled' : '' ?>>Freischalten (<?= UNLOCK_COST ?> Punkte)</button>
          <?php endif; ?>
        </form>
      <?php endforeach; ?>
    </div>
  </section>

  <section>
    <h2>Level wählen</h2>
    <div class="cards">
      <?php foreach (levels() as $lv): ?>
        <a class="box card lvl" href="game.php?level=<?= e($lv['id']) ?>">
          <h3><?= e($lv['name']) ?></h3>
          <p><?= e($lv['desc']) ?></p>
          <span class="hint"><?= e($lv['waves']) ?> Wellen · Punkte ×<?= e($lv['ptsMul']) ?></span>
        </a>
      <?php endforeach; ?>
    </div>
  </section>

  <section>
    <h2>Bestenliste</h2>
    <ol class="box top10">
      <?php foreach ($top as $q): ?><li><?= e($q['name']) ?> <b><?= e($q['points'] ?? 0) ?></b></li><?php endforeach; ?>
    </ol>
  </section>
</main>
<?php page_foot();
