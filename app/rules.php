<?php
declare(strict_types=1);

/* Spielregeln für die Punkteabrechnung – muss mit public/assets/js/shared.js übereinstimmen. */

function wave_eff(array $lv, int $wave, int $secs): int {
    return max(1, min((int)$lv['waves'], $wave, intdiv(max(0, $secs), 3) + 1));
}

function run_result(array $lv, int $wave, int $score, bool $won, int $secs): array {
    $w   = wave_eff($lv, $wave, $secs);
    $cap = (int)floor(1000 * ($w ** 2.2) * $lv['hpMul'] * ($lv['countMul'] ?? 1));
    $s   = max(0, min($cap, $score));
    $won = $won && $w >= (int)$lv['waves'];
    return ['score' => $s, 'wave' => $w, 'earned' => (int)floor($s / 10) + ($won ? 500 : 0)];
}

/** Ist das Level für den Spieler frei? (Kosten 0 = von Anfang an frei) */
function level_open(array $cfg, string $lid, array $levels): bool {
    return isset($cfg['levels'][$lid]) && ((int)($cfg['levels'][$lid]['unlockCost'] ?? 0) === 0 || in_array($lid, $levels, true));
}

/** Wendet ein Client-Ereignis an. Liefert einen Status-Text. */
function apply_event(PDO $pdo, array $cfg, int $uid, array $ev, int &$points, array &$unlocked, array &$levels): string {
    $type = (string)($ev['type'] ?? '');

    if ($type === 'unlock') {
        $t = (string)($ev['tower'] ?? '');
        if (!isset($cfg['lockedTowers'][$t])) return 'rejected';
        if (in_array($t, $unlocked, true)) return 'dup';
        $cost = (int)($cfg['lockedTowers'][$t]['cost'] ?? $cfg['unlockCost']);
        if ($points < $cost) return 'rejected';
        $points -= $cost;
        $unlocked[] = $t;
        return 'ok';
    }

    if ($type === 'unlockLevel') {
        $lid = (string)($ev['level'] ?? '');
        if (!isset($cfg['levels'][$lid])) return 'rejected';
        if (level_open($cfg, $lid, $levels)) return 'dup';
        $cost = (int)$cfg['levels'][$lid]['unlockCost'];
        if ($points < $cost) return 'rejected';
        $points -= $cost;
        $levels[] = $lid;
        return 'ok';
    }

    if ($type === 'run') {
        $lid = (string)($ev['level'] ?? '');
        if (!level_open($cfg, $lid, $levels)) return 'rejected';
        $lv    = $cfg['levels'][$lid];
        $wave  = (int)($ev['wave'] ?? 1);
        $score = (int)($ev['score'] ?? 0);
        $secs  = max(0, min(86400, (int)($ev['secs'] ?? 0)));
        $won   = !empty($ev['won']);

        // Mit Server-Token gestartete Runden gelten als „verifiziert“ (dürfen in die globale Bestenliste)
        $verified = false;
        $tok = (string)($ev['token'] ?? '');
        if (preg_match('/^[a-f0-9]{32}$/', $tok)) {
            $st = $pdo->prepare('SELECT started FROM runs WHERE token=? AND user_id=? AND level=? AND used=0');
            $st->execute([$tok, $uid, $lid]);
            if ($r = $st->fetch()) {
                $pdo->prepare('UPDATE runs SET used=1 WHERE token=?')->execute([$tok]);
                $secs = min($secs, max(0, time() - (int)$r['started']));
                $verified = true;
            }
        }
        $res = run_result($lv, $wave, $score, $won, $secs);
        $points += $res['earned'];
        if ($verified && $res['score'] > 0) {
            $pdo->prepare('INSERT INTO scores(user_id,level,score,wave,created) VALUES(?,?,?,?,?)
                ON CONFLICT(user_id,level) DO UPDATE SET score=excluded.score, wave=excluded.wave, created=excluded.created
                WHERE excluded.score > scores.score')
                ->execute([$uid, $lid, $res['score'], $res['wave'], time()]);
        }
        return $verified ? 'ok' : 'ok-unverified';
    }
    return 'rejected';
}
