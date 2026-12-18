<?php
// Listet die MP3-Dateien in public/resource/music/ (leere Liste, wenn der Ordner fehlt oder leer ist).
require __DIR__ . '/../../app/bootstrap.php';
$dir = __DIR__ . '/../resource/music';
$tracks = [];
if (is_dir($dir)) {
    foreach (scandir($dir) ?: [] as $f) {
        if ($f[0] !== '.' && preg_match('/\.mp3$/i', $f) && is_file($dir . '/' . $f)) $tracks[] = $f;
    }
}
sort($tracks, SORT_NATURAL | SORT_FLAG_CASE);
out(['tracks' => $tracks]);
