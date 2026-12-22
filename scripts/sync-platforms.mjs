// scripts/sync-platforms.mjs
// Syncs the 23 shared JS modules from builds/playgama/js/ into TaxiSim/js/ and builds/crazygames/js/,
// enforces platform-specific exclusions, syncs shared streamlined CSS patch markers, and builds all 3 ZIP archives.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_JS = path.join(ROOT, 'builds', 'playgama', 'js');

const SHARED_MODULES = [
  'audio.js',
  'buildings.js',
  'buildings3d.js',
  'cars.js',
  'cars3d.js',
  'drivers.js',
  'economy.js',
  'events3d.js',
  'fines.js',
  'fx.js',
  'icons.js',
  'main.js',
  'market.js',
  'minigames.js',
  'models3d.js',
  'orders.js',
  'preview3d.js',
  'render.js',
  'save.js',
  'state.js',
  'tasks.js',
  'textures3d.js',
  'time.js',
  'tycoon.js',
  'ui.js',
  'warehouse.js'
];

const TARGETS = [
  { name: 'yandex', dir: path.join(ROOT, 'TaxiSim'), zip: path.join(ROOT, 'yandex-games-release.zip') },
  { name: 'playgama', dir: path.join(ROOT, 'builds', 'playgama'), zip: path.join(ROOT, 'builds', 'taxi-empire-playgama.zip') },
  { name: 'crazygames', dir: path.join(ROOT, 'builds', 'crazygames'), zip: path.join(ROOT, 'builds', 'taxi-empire-crazygames.zip') }
];

// 1. Copy shared JS modules from builds/playgama/js/
for (const mod of SHARED_MODULES) {
  const from = path.join(SRC_JS, mod);
  if (!fs.existsSync(from)) throw new Error(`Missing shared module: ${from}`);
  for (const t of TARGETS) {
    if (t.name === 'playgama') continue;
    const to = path.join(t.dir, 'js', mod);
    fs.copyFileSync(from, to);
  }
}

// 2. Keep TaxiSim EN brand assets & Fredoka font in sync
const taxiAssets = path.join(ROOT, 'TaxiSim', 'assets');
const pgAssets = path.join(ROOT, 'builds', 'playgama', 'assets');
for (const rel of ['banner_en.jpg', 'icon_en.jpg', 'favicon_en.png', path.join('fonts', 'fredoka-latin.woff2')]) {
  const src = path.join(pgAssets, rel);
  const dst = path.join(taxiAssets, rel);
  if (fs.existsSync(src)) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

// 2a. Sync local vendor loaders (GLTFLoader + BufferGeometryUtils, Three.js r160, zero CDN)
for (const vFile of ['GLTFLoader.js', 'BufferGeometryUtils.js']) {
  const vSrc = path.join(SRC_JS, 'vendor', vFile);
  if (!fs.existsSync(vSrc)) continue;
  for (const t of TARGETS) {
    if (t.name === 'playgama') continue;
    const vDst = path.join(t.dir, 'js', 'vendor', vFile);
    fs.mkdirSync(path.dirname(vDst), { recursive: true });
    fs.copyFileSync(vSrc, vDst);
  }
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 2b. Mirror baked 3D WebP previews, compressed audio assets, and optional GLB models to TaxiSim and CrazyGames
for (const sub of ['previews', 'audio', 'models']) {
  const srcDir = path.join(ROOT, 'builds', 'playgama', 'assets', sub);
  if (!fs.existsSync(srcDir)) continue;
  for (const t of TARGETS) {
    if (t.name === 'playgama') continue;
    const dst = path.join(t.dir, 'assets', sub);
    fs.rmSync(dst, { recursive: true, force: true });
    copyDirRecursive(srcDir, dst);
  }
}

// 3. Enforce CrazyGames exclusions (no IAP assets, no root Russian favicon.png, no Cyrillic fonts)
const cgDir = path.join(ROOT, 'builds', 'crazygames');
for (const bad of [
  path.join(cgDir, 'assets', 'iap'),
  path.join(cgDir, 'favicon.png'),
  path.join(cgDir, 'assets', 'favicon_ru.png'),
  path.join(cgDir, 'assets', 'banner_ru.jpg'),
  path.join(cgDir, 'assets', 'icon_ru.jpg'),
  path.join(cgDir, 'assets', 'fonts', 'montserrat-cyrillic.woff2'),
  path.join(cgDir, 'assets', 'fonts', 'rubik-cyrillic.woff2'),
  path.join(cgDir, 'assets', 'fonts', 'rubik-latin.woff2')
]) {
  if (fs.existsSync(bad)) {
    fs.rmSync(bad, { recursive: true, force: true });
    console.log(`Removed excluded CrazyGames asset: ${path.relative(ROOT, bad)}`);
  }
}

// 4. Pack ZIPs with forward slashes via .NET ZipArchive (PowerShell 7)
function buildZip(srcDir, zipPath) {
  const psScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = '${srcDir.replace(/'/g, "''")}'
$dst = '${zipPath.replace(/'/g, "''")}'
if (Test-Path $dst) { Remove-Item -Force $dst }
$fs = [System.IO.File]::Open($dst, [System.IO.FileMode]::CreateNew)
$zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length).TrimStart('\\','/').Replace('\\','/')
    $entry = $zip.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
    $es = $entry.Open()
    $in = [System.IO.File]::OpenRead($_.FullName)
    try { $in.CopyTo($es) } finally { $in.Dispose(); $es.Dispose() }
  }
} finally {
  $zip.Dispose()
  $fs.Dispose()
}
`;
  execFileSync('pwsh', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
}

for (const t of TARGETS) {
  buildZip(t.dir, t.zip);
  const stat = fs.statSync(t.zip);
  const count = execFileSync('pwsh', ['-NoProfile', '-Command', `(Get-ChildItem -Path '${t.dir.replace(/'/g, "''")}' -Recurse -File).Count`]).toString().trim();
  console.log(`[SYNC+ZIP] ${t.name}: ${count} files, ${path.basename(t.zip)} = ${(stat.size / 1024 / 1024).toFixed(2)} MB (${stat.size} B)`);
}
