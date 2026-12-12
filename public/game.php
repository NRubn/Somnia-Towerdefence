<?php
require __DIR__ . '/../app/bootstrap.php';
$p = require_login();
$levels = levels();
$id = (string)($_GET['level'] ?? '');
if (!isset($levels[$id])) redirect('index.php');
$lv = $levels[$id];

$_SESSION['run'] = [
    'id'    => bin2hex(random_bytes(8)),
    'level' => $id,
    'start' => time(),
    'done'  => false,
];
$cfg = [
    'csrf'     => csrf_token(),
    'run'      => $_SESSION['run']['id'],
    'seed'     => random_int(1, 2147483646),
    'level'    => ['id' => $lv['id'], 'name' => $lv['name'], 'waves' => $lv['waves'], 'hpMul' => $lv['hpMul'], 'path' => $lv['path']],
    'unlocked' => unlocked_towers($p),
];
page_head($lv['name']);
?>
<header class="top">
  <h1>Somnia Defense</h1>
  <div class="stats">
    <span class="chip"><?= e($lv['name']) ?></span>
    <span class="chip">Leben <b id="lives"></b></span>
    <span class="chip">Gold <b id="gold"></b></span>
    <span class="chip">Welle <b id="wave"></b></span>
    <span class="chip">Score <b id="score"></b></span>
  </div>
  <div class="ctl">
    <label class="chip chk"><input type="checkbox" id="auto"> Autostart</label>
    <button class="btn" id="quit">Beenden</button>
    <button class="btn" id="pause">Pause</button>
    <button class="btn acc" id="speed">1x</button>
    <button class="btn pri" id="start"></button>
  </div>
</header>
<main class="game">
  <div id="stage">
    <canvas id="cv"></canvas>
    <div id="toast"></div>
    <div id="ov"><div id="ovc"></div></div>
  </div>
  <aside>
    <div class="box"><h2>Türme</h2><div id="towers"></div></div>
    <div class="box" id="panel"></div>
    <div class="box keys">Tasten: 1–4 Turm wählen, Esc abwählen, Leertaste Pause, N nächste Welle, F Tempo, A Autostart, U Upgrade, S verkaufen.</div>
  </aside>
</main>
<script type="application/json" id="cfg"><?= json_encode($cfg, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
<script src="<?= e(asset('assets/game.js')) ?>"></script>
<?php page_foot();
