// js/i18n.js
// Bilingual localization (EN / RU) and compact currency formatting ($1.5K, $2.4M, $10B, $1.2T)

let currentLang = 'en';
const langListeners = new Set();

export function normalizeLangCode(code) {
  const s = String(code || '').trim().toLowerCase();
  return s.startsWith('ru') ? 'ru' : 'en';
}

export function getLang() {
  return currentLang;
}

export function syncDocumentLangMeta() {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = currentLang === 'ru' ? 'ru' : 'en';
    document.title = currentLang === 'ru' ? 'Таксопарк 3D: Империя' : 'Taxi Empire 3D';
    const fav = document.getElementById('app-favicon');
    if (fav) fav.setAttribute('href', './assets/favicon_en.png');
    const apple = document.getElementById('app-apple-icon');
    if (apple) apple.setAttribute('href', './assets/favicon_en.png');
  }
}

export function setLang(langCode) {
  const next = normalizeLangCode(langCode);
  const changed = next !== currentLang;
  currentLang = next;
  syncDocumentLangMeta();
  if (changed) {
    for (const cb of langListeners) {
      try { cb(currentLang); } catch { /* ignore */ }
    }
  }
  return currentLang;
}

export function onLangChange(cb) {
  langListeners.add(cb);
  return () => langListeners.delete(cb);
}

export function L(ru, en) {
  if (currentLang === 'ru') {
    return ru !== undefined && ru !== null ? ru : en;
  }
  return en !== undefined && en !== null ? en : ru;
}

export function getCurrencySymbol() {
  return '$';
}

const NF_EN = new Intl.NumberFormat('en-US');
const NF_RU = new Intl.NumberFormat('ru-RU');

function getNf() {
  return currentLang === 'ru' ? NF_RU : NF_EN;
}

export function formatNumber(num) {
  return getNf().format(Math.round(Number(num) || 0));
}

export function formatCompactNumber(num) {
  const n = Number(num) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const fmt = (val, suffix) => {
    const rounded = val >= 100 ? Math.round(val) : Math.round(val * 10) / 10;
    const str = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
    return `${sign}${str}${suffix}`;
  };
  if (abs >= 1e12) return fmt(abs / 1e12, 'T');
  if (abs >= 1e9) return fmt(abs / 1e9, 'B');
  if (abs >= 1e6) return fmt(abs / 1e6, 'M');
  if (abs >= 1e3) return fmt(abs / 1e3, 'K');
  return `${sign}${getNf().format(Math.round(abs))}`;
}

export function formatExactUsd(num) {
  const n = Math.round(Number(num) || 0);
  const sign = n < 0 ? '-' : '';
  return `${sign}$${getNf().format(Math.abs(n))}`;
}

export function formatCompactUsd(num) {
  const n = Number(num) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs < 1000) return `${sign}$${getNf().format(Math.round(abs))}`;
  return `${sign}$${formatCompactNumber(abs)}`;
}

export function formatDecimal(num, maxDecimals = 1) {
  const n = Number(num) || 0;
  const factor = Math.pow(10, Math.max(0, maxDecimals));
  const rounded = Math.round(n * factor) / factor;
  if (Number.isInteger(rounded) || maxDecimals <= 0) {
    return formatNumber(rounded);
  }
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toFixed(maxDecimals).replace(/\.?0+$/, '');
  const [intPart, fracPart] = absStr.split('.');
  const formattedInt = formatNumber(Number(intPart));
  return fracPart ? `${sign}${formattedInt}.${fracPart}` : `${sign}${formattedInt}`;
}
