// scripts/build-western.mjs
// Builds clean CrazyGames SDK v3 and Playgama Bridge v2 distribution folders and ZIP archives.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(REPO_ROOT, 'TaxiSim');
const BUILDS_DIR = path.join(REPO_ROOT, 'builds');
const CG_DIR = path.join(BUILDS_DIR, 'crazygames');
const PG_DIR = path.join(BUILDS_DIR, 'playgama');
const CG_ZIP = path.join(BUILDS_DIR, 'taxi-empire-crazygames.zip');
const PG_ZIP = path.join(BUILDS_DIR, 'taxi-empire-playgama.zip');

const EXCLUDED_FILES = new Set([
  'assets/banner_ru.jpg',
  'assets/icon_ru.jpg',
  'assets/favicon_ru.png'
]);

function copyFilteredTree(srcBase, dstBase, rel = '') {
  const curSrc = rel ? path.join(srcBase, rel) : srcBase;
  const curDst = rel ? path.join(dstBase, rel) : dstBase;
  fs.mkdirSync(curDst, { recursive: true });
  for (const entry of fs.readdirSync(curSrc, { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (EXCLUDED_FILES.has(childRel)) continue;
    if (entry.isDirectory()) {
      copyFilteredTree(srcBase, dstBase, childRel);
    } else if (entry.isFile()) {
      fs.copyFileSync(path.join(curSrc, entry.name), path.join(curDst, entry.name));
    }
  }
}

function patchIndexHtml(html, platform) {
  let out = html
    .replace(/<html\s+lang="[^"]*"/i, '<html lang="en"')
    .replace(/\s*<script[^>]*src="[^"]*sdk\.js"[^>]*><\/script>\r?\n?/gi, '\n')
    .replace(/\s*<script[^>]*src="https:\/\/bridge\.playgama\.com[^"]*"[^>]*><\/script>\r?\n?/gi, '\n')
    .replace(/\s*<script[^>]*src="https:\/\/sdk\.crazygames\.com[^"]*"[^>]*><\/script>\r?\n?/gi, '\n');

  if (platform === 'crazygames') {
    out = out.replace(
      '<head>',
      '<head>\n  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'
    );
  } else if (platform === 'playgama') {
    // Playgama Bridge requires its script to be the very first tag in <head>
    out = out.replace(
      '<head>',
      '<head>\n  <script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>'
    );
  }
  return out;
}

function createZipFromDir(folderDir, outZip) {
  if (fs.existsSync(outZip)) fs.rmSync(outZip, { force: true });
  const psScript = `
    $ErrorActionPreference = 'Stop'
    $src = '${folderDir.replace(/'/g, "''")}'
    $dst = '${outZip.replace(/'/g, "''")}'
    $items = Get-ChildItem -LiteralPath $src | Select-Object -ExpandProperty FullName
    Compress-Archive -Path $items -DestinationPath $dst -CompressionLevel Optimal
  `;
  execFileSync('pwsh', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
}

function verifyBuildDir(dir, platform) {
  const indexHtml = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('src="/sdk.js"'), `${platform}: /sdk.js must be removed`);
  assert.ok(!fs.existsSync(path.join(dir, 'assets', 'banner_ru.jpg')), `${platform}: banner_ru.jpg must be excluded`);
  if (platform === 'crazygames') {
    assert.ok(indexHtml.includes('https://sdk.crazygames.com/crazygames-sdk-v3.js'), 'CrazyGames SDK script missing');
  } else {
    const headIdx = indexHtml.indexOf('<head>');
    const pgIdx = indexHtml.indexOf('https://bridge.playgama.com/v2/stable/playgama-bridge.js');
    assert.ok(pgIdx > headIdx && pgIdx < indexHtml.indexOf('<meta'), 'Playgama Bridge script must be first inside <head>');
    const cfgRaw = fs.readFileSync(path.join(dir, 'playgama-bridge-config.json'), 'utf8');
    const cfg = JSON.parse(cfgRaw);
    assert.equal(cfg.payments.length, 4, 'Playgama bridge config must define 4 USD IAP products');
  }
}

function buildAll() {
  fs.mkdirSync(BUILDS_DIR, { recursive: true });
  for (const targetDir of [CG_DIR, PG_DIR]) {
    if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  }

  // 1. CrazyGames build
  copyFilteredTree(SRC_DIR, CG_DIR);
  const baseHtml = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');
  fs.writeFileSync(path.join(CG_DIR, 'index.html'), patchIndexHtml(baseHtml, 'crazygames'), 'utf8');
  verifyBuildDir(CG_DIR, 'crazygames');
  createZipFromDir(CG_DIR, CG_ZIP);

  // 2. Playgama build
  copyFilteredTree(SRC_DIR, PG_DIR);
  fs.writeFileSync(path.join(PG_DIR, 'index.html'), patchIndexHtml(baseHtml, 'playgama'), 'utf8');
  const pgConfig = {
    platforms: {
      playgama: { gameId: 'taxi_empire_3d' }
    },
    advertisement: {
      interstitial: {
        placementFallback: { showOn: ['city_unlock', 'day_report_close', 'lucky_spin_free'] }
      }
    },
    payments: [
      { id: 'cash_1m', price: 0.99, currency: 'USD', consumable: true },
      { id: 'cash_5m', price: 2.99, currency: 'USD', consumable: true },
      { id: 'cash_10m', price: 4.99, currency: 'USD', consumable: true },
      { id: 'cash_100m', price: 14.99, currency: 'USD', consumable: true }
    ],
    leaderboards: [
      { id: 'parkValuation', type: 'numeric', sort: 'desc' }
    ]
  };
  fs.writeFileSync(path.join(PG_DIR, 'playgama-bridge-config.json'), JSON.stringify(pgConfig, null, 2) + '\n', 'utf8');
  verifyBuildDir(PG_DIR, 'playgama');
  createZipFromDir(PG_DIR, PG_ZIP);

  const cgBytes = fs.statSync(CG_ZIP).size;
  const pgBytes = fs.statSync(PG_ZIP).size;
  console.log(`BUILD_WESTERN_OK | crazygames.zip=${cgBytes}B | playgama.zip=${pgBytes}B`);
}

buildAll();
