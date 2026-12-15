// js/i18n.js
// Двуязычная локализация RU / EN с автоопределением языка из Yandex Games SDK

let currentLang = 'ru';
const langListeners = new Set();

export function normalizeLangCode(code) {
  if (!code || typeof code !== 'string') return 'ru';
  const low = code.trim().toLowerCase();
  if (low.startsWith('ru') || low.startsWith('be') || low.startsWith('kk') || low.startsWith('uk')) {
    return 'ru';
  }
  return 'en';
}

export function getLang() {
  return currentLang;
}

export function syncDocumentLangMeta(lang = currentLang) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.title = lang === 'en' ? 'Taxi Park Tycoon 3D' : 'Симулятор таксопарка 3D';
    const iconHref = lang === 'en' ? './assets/favicon_en.png' : './assets/favicon_ru.png';
    const fav = document.getElementById('app-favicon');
    if (fav) fav.setAttribute('href', iconHref);
    const apple = document.getElementById('app-apple-icon');
    if (apple) apple.setAttribute('href', iconHref);
  }
}

export function setLang(code) {
  const next = code === 'en' ? 'en' : 'ru';
  syncDocumentLangMeta(next);
  if (currentLang === next) return currentLang;
  currentLang = next;
  for (const cb of langListeners) {
    cb(next);
  }
  return currentLang;
}

export function onLangChange(cb) {
  langListeners.add(cb);
  return () => langListeners.delete(cb);
}

// Компактный двуязычный выбор строки: L('Гараж', 'Garage')
export function L(ru, en) {
  return currentLang === 'en' ? en : ru;
}

export function getCurrencySymbol() {
  return currentLang === 'en' ? '$' : '₽';
}

const NF_RU = new Intl.NumberFormat('ru-RU');
const NF_EN = new Intl.NumberFormat('en-US');

export function formatNumber(num) {
  return (currentLang === 'en' ? NF_EN : NF_RU).format(Math.round(Number(num) || 0));
}

export function formatDecimal(num, maxDecimals = 1) {
  const n = Number(num) || 0;
  const factor = Math.pow(10, Math.max(0, maxDecimals));
  const rounded = Math.round(n * factor) / factor;
  if (Number.isInteger(rounded) || maxDecimals <= 0) {
    return formatNumber(rounded);
  }
  const sign = rounded < 0 ? '−' : '';
  const absStr = Math.abs(rounded).toFixed(maxDecimals).replace(/\.?0+$/, '');
  const [intPart, fracPart] = absStr.split('.');
  const formattedInt = formatNumber(Number(intPart));
  return fracPart ? `${sign}${formattedInt}.${fracPart}` : `${sign}${formattedInt}`;
}
