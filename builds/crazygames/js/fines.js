// js/fines.js
// Система штрафов ГИБДД с начислением пеней за просрочку (+20%/сутки), отсрочкой и снижением через Офис УК,
// принудительным списанием приставами на 4-й день и обязательной рукописной подписью на бланке

import { CONFIG } from './config.js';
import {
  getState,
  generateId,
  clamp,
  adjustMoney,
  addFine,
  removeFine,
  applyDirectRatingPenalty,
  pushFloatingFeedback,
  generateLicensePlate,
  getCityPriceScale,
  getParkRt,
  isBackgroundSim
} from './state.js';
import { L, getLang } from './i18n.js';
import { svgIcon } from './icons.js';
import { formatClock } from './time.js';
import { formatRubles } from './economy.js';
import { getAcademyBonuses, getParkHqBonuses, getActiveShiftStatus, getZoneLevel } from './buildings.js';
import { playSfx } from './audio.js';

let overlayEl = null;
let activeFineId = null;
let batchPayMode = false;
let sigCtx = null;
let sigCanvas = null;
let isDrawing = false;
let lastPt = null;
let signatureLength = 0;
let sealCloseTimer = null;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getLawyerStatus() {
  const sh = getActiveShiftStatus('lawyer');
  const cfg = CONFIG.STAFF_ROLES.lawyer;
  const effLvl = Math.max(1, sh.level || 1);
  return {
    ...sh,
    hqBuilt: getZoneLevel('park_hq') >= 1,
    isActive: Boolean(sh.isAvailable),
    autoSettleChance: cfg?.autoSettleChanceByLevel?.[effLvl] ?? 0.45,
    discount: cfg?.fineDiscountByLevel?.[effLvl] ?? 0.10
  };
}

export function calculateDriverFineChance(driverRating, wasTired = false) {
  const f = CONFIG.FINES;
  const r = clamp(Number(driverRating) || 3.5, 1.5, 5.0);
  const norm = clamp((5.0 - r) / 2.5, 0, 1);
  let base = f.MIN_CHANCE + norm * (f.MAX_CHANCE - f.MIN_CHANCE);
  if (wasTired) base += f.TIRED_EXTRA_CHANCE;

  const acad = getAcademyBonuses();
  base *= 1 - acad.fineReduction;

  // При нанятом активном Юристе приходит на 60% меньше штрафов
  const lawyerSt = getLawyerStatus();
  if (lawyerSt.isAvailable) {
    base *= CONFIG.STAFF_ROLES.lawyer?.fineChanceMult ?? 0.40;
  }

  const disc = getState().director?.discipline ?? 1.0;
  if (disc < 0.95) {
    base *= 1 + (1 - disc) * 0.5;
  }

  return clamp(base, 0.015, f.MAX_CAPPED_CHANCE);
}

export function calculateDriverTip(driverRating, tripPayout, passengerScore, isNightUnpleasant = false) {
  const t = CONFIG.TIPS;
  if (isNightUnpleasant || passengerScore < t.MIN_TRIP_SCORE || driverRating < t.MIN_DRIVER_RATING) {
    return 0;
  }
  const chance = clamp((driverRating - 3.6) * 0.5, 0.08, t.MAX_CHANCE);
  if (Math.random() >= chance) return 0;

  const pct = clamp(
    t.MIN_PCT + (driverRating - 3.8) * 0.13 + (Math.random() * 0.06 - 0.02),
    0.06,
    t.MAX_PCT + 0.02
  );
  return Math.max(t.MIN_AMOUNT, Math.round((tripPayout * pct) / 10) * 10);
}

export function getEffectiveFineGraceDays() {
  return CONFIG.FINES.GRACE_DAYS + (getParkHqBonuses().extraGraceDays || 0);
}

export function isFineOverdue(fine, currentDay = getState().gameTime.day) {
  const ageDays = currentDay - (fine?.day || 1);
  return ageDays > getEffectiveFineGraceDays() || (fine?.penaltyAmount || 0) > 0;
}

export function getUnpaidFinesForDriver(driverId) {
  return (getState().fines || []).filter((f) => f.driverId === driverId);
}

export function isDriverSuspendedByFines(driverId) {
  const list = getUnpaidFinesForDriver(driverId);
  return list.length >= CONFIG.FINES.DRIVER_SUSPEND_UNPAID_COUNT || list.some((f) => isFineOverdue(f));
}

export function getTotalUnpaidFinesAmount() {
  return (getState().fines || []).reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
}

export function getTotalUnpaidFinePenaltiesAmount() {
  return (getState().fines || []).reduce((sum, f) => sum + (Number(f.penaltyAmount) || 0), 0);
}

function pickWeightedViolation(driverRating) {
  const list = CONFIG.FINES.VIOLATIONS;
  const weights = list.map((v) => {
    if (v.severity === 3) return driverRating < 3.8 ? 1.8 : 0;
    if (v.severity === 2) return driverRating < 4.2 ? 2.2 : 0.7;
    return driverRating >= 4.2 ? 2.6 : 1.3;
  });
  const total = weights.reduce((s, w) => s + w, 0);
  let roll = Math.random() * Math.max(0.01, total);
  for (let i = 0; i < list.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return list[i];
  }
  return list[0];
}

function buildRandomUin() {
  let digits = '18810177';
  while (digits.length < 20) {
    digits += String(Math.floor(Math.random() * 10));
  }
  return digits;
}

export function rollAndIssueFineForTrip({ driver, car, order, wasTired = false }) {
  const state = getState();
  // Во время любой мини-игры никаких штрафов не приходит; вертолёты не попадают под дорожные камеры
  if (state.runtime?.activeMiniGame) return null;
  if (!driver || driver.isPlayer || !car || !order || car.class === 'heli') return null;
  let chance = calculateDriverFineChance(driver.rating, wasTired);
  if (isBackgroundSim()) {
    chance *= CONFIG.NETWORK_SIM.BG_FINE_MULT;
  }
  if (Math.random() >= chance) return null;

  const viol = pickWeightedViolation(driver.rating || 3.5);
  const scaledFineAmount = Math.round((viol.amount * getCityPriceScale()) / 100) * 100;
  const seriesLetters = ['NY', 'CA', 'TX', 'FL', 'NV'];
  const series = seriesLetters[Math.floor(Math.random() * seriesLetters.length)];
  const docNum = String(100000 + Math.floor(Math.random() * 899999));

  const lawyerSt = getLawyerStatus();
  const lawyerCfg = CONFIG.STAFF_ROLES.lawyer;
  // When a lawyer is hired on shift, fines settle/contest automatically without forcing manual clicks
  const requiresDirectorSign = !lawyerSt.isAvailable && viol.severity >= 3;

  const fine = {
    id: generateId('fine'),
    protocolNo: `${series}-${docNum}`,
    uin: buildRandomUin(),
    day: state.gameTime.day,
    timeStr: formatClock(state.gameTime.minuteOfDay),
    driverId: driver.id,
    driverName: driver.name,
    driverRating: Math.round((driver.rating || 3.5) * 100) / 100,
    carId: car.id,
    carName: car.name,
    carNameEn: car.nameEn || car.name,
    carPlate: car.plate || generateLicensePlate(),
    location: order.to || order.from,
    cameraId: `CAM-${104 + Math.floor(Math.random() * 880)}`,
    violationId: viol.id,
    severity: viol.severity,
    requiresDirectorSign,
    articleRu: viol.articleRu,
    articleEn: viol.articleEn,
    descRu: viol.descRu,
    descEn: viol.descEn,
    baseAmount: scaledFineAmount,
    penaltyAmount: 0,
    overdueDays: 0,
    amount: scaledFineAmount
  };

  // Если штатный юрист на смене и штраф не требует личной подписи директора — юрист сразу оплачивает его со скидкой
  if (lawyerSt.isAvailable && !requiresDirectorSign) {
    const discRatio = lawyerCfg?.fineDiscountByLevel?.[lawyerSt.level] ?? 0.10;
    const discountedPay = Math.max(100, Math.round((scaledFineAmount * (1 - discRatio)) / 50) * 50);
    if (state.money >= discountedPay) {
      adjustMoney(-discountedPay, 'fines', { lawyerAutoPaid: true, driverId: driver.id });
      state.lifetimeStats.finesPaidCount = (state.lifetimeStats.finesPaidCount || 0) + 1;
      state.lifetimeStats.finesPaidTotal = (state.lifetimeStats.finesPaidTotal || 0) + discountedPay;
      driver.finesCount = (driver.finesCount || 0) + 1;
      pushFloatingFeedback({
        text: L(`Юрист оплатил штраф: −${formatRubles(discountedPay)}`, `Lawyer settled fine: −${formatRubles(discountedPay)}`),
        subtext: `${driver.name} • ${L('без вашей подписи', 'auto-settled')}`,
        color: '#38bdf8'
      });
      return null;
    }
  }

  addFine(fine);
  driver.finesCount = (driver.finesCount || 0) + 1;
  driver.rating = clamp(Math.round(((driver.rating || 3.8) - 0.08) * 100) / 100, 1.5, 5.0);

  playSfx('warning');
  pushFloatingFeedback({
    text: L(`Дорожный штраф: ${formatRubles(fine.amount)}`, `Traffic Fine: ${formatRubles(fine.amount)}`),
    subtext: `${driver.name} • ${L(viol.articleRu, viol.articleEn)}`,
    color: '#ef4444',
    critical: viol.severity >= 3
  });
  return fine;
}

export function tickLawyerAutoPay(dtSec) {
  const state = getState();
  if (state.runtime?.activeMiniGame) return;
  if (!state.fines || state.fines.length === 0) return;

  const lawyerSt = getLawyerStatus();
  if (!lawyerSt.isAvailable) return;

  const rt = getParkRt();
  rt.lawyerAutoPayAcc = (rt.lawyerAutoPayAcc || 0) + dtSec;
  if (rt.lawyerAutoPayAcc < 5.0) return;
  rt.lawyerAutoPayAcc = 0;

  const lawyerCfg = CONFIG.STAFF_ROLES.lawyer;
  const discRatio = lawyerCfg?.fineDiscountByLevel?.[lawyerSt.level] ?? 0.10;
  const settleChance = lawyerCfg?.autoSettleChanceByLevel?.[lawyerSt.level] ?? 0.55;

  for (let i = 0; i < state.fines.length; i += 1) {
    const f = state.fines[i];
    if (f.id === activeFineId) continue;
    f.requiresDirectorSign = false;

    const baseAmt = Math.max(100, Math.round(((f.baseAmount ?? f.amount) * (1 - discRatio)) / 50) * 50);
    const penAmt = f.penaltyAmount || 0;
    const totalPay = baseAmt + penAmt;
    if (state.money < totalPay) continue;

    if (baseAmt > 0) adjustMoney(-baseAmt, 'fines', { lawyerAutoPaid: true, fineId: f.id });
    if (penAmt > 0) adjustMoney(-penAmt, 'fine_penalties', { lawyerAutoPaid: true, fineId: f.id });
    removeFine(f.id);
    state.lifetimeStats.finesPaidCount = (state.lifetimeStats.finesPaidCount || 0) + 1;
    state.lifetimeStats.finesPaidTotal = (state.lifetimeStats.finesPaidTotal || 0) + baseAmt;
    state.lifetimeStats.finePenaltiesPaidTotal = (state.lifetimeStats.finePenaltiesPaidTotal || 0) + penAmt;

    pushFloatingFeedback({
      text: L(`Юрист закрыл постановление: −${formatRubles(totalPay)}`, `Lawyer cleared ticket: −${formatRubles(totalPay)}`),
      subtext: f.protocolNo,
      color: '#38bdf8'
    });
    break; // По одному протоколу за тик юриста
  }
}

// Начисление пеней в 00:00 (+20%/день со скидкой Офиса УК) и взыскание приставами на 4-й день просрочки
export function processMidnightFinePenalties(newDay) {
  const state = getState();
  const fines = state.fines || [];
  const hq = getParkHqBonuses();
  const graceDays = getEffectiveFineGraceDays();
  const effectivePenaltyRate = CONFIG.FINES.DAILY_PENALTY_RATE * (1 - hq.penaltyReduction);

  let newPenaltiesAccrued = 0;
  let bailiffCount = 0;
  let bailiffCollected = 0;

  for (let i = fines.length - 1; i >= 0; i -= 1) {
    const f = fines[i];
    if (typeof f.baseAmount !== 'number') f.baseAmount = Number(f.amount) || 0;
    if (typeof f.penaltyAmount !== 'number') f.penaltyAmount = 0;

    const ageDays = newDay - (f.day || 1);
    if (ageDays > graceDays) {
      f.overdueDays = ageDays - graceDays;
      const addedPenalty = Math.max(50, Math.round(f.baseAmount * effectivePenaltyRate));
      f.penaltyAmount += addedPenalty;
      f.amount = f.baseAmount + f.penaltyAmount;
      newPenaltiesAccrued += addedPenalty;

      if (f.overdueDays >= CONFIG.FINES.BAILIFF_OVERDUE_DAYS) {
        const payBase = Math.min(state.money, f.baseAmount);
        if (payBase > 0) adjustMoney(-payBase, 'fines', { bailiff: true, fineId: f.id });
        const payPen = Math.min(state.money, f.penaltyAmount);
        if (payPen > 0) adjustMoney(-payPen, 'fine_penalties', { bailiff: true, fineId: f.id });

        bailiffCollected += payBase + payPen;
        bailiffCount += 1;
        applyDirectRatingPenalty(CONFIG.FINES.BAILIFF_RATING_PENALTY);
        removeFine(f.id);
      }
    }
  }

  return {
    newPenaltiesAccrued,
    bailiffCount,
    bailiffCollected,
    remainingFinesCount: (state.fines || []).length,
    remainingFinesTotal: getTotalUnpaidFinesAmount()
  };
}

export function payFineWithSignature(fineId, _opts = {}) {
  const state = getState();
  const fine = (state.fines || []).find((f) => f.id === fineId);
  if (!fine) return { ok: false, reason: L('Штраф уже оплачен', 'Ticket already paid') };
  if (state.money < fine.amount) {
    return {
      ok: false,
      reason: L(`Нужно ${formatRubles(fine.amount)}`, `Need ${formatRubles(fine.amount)}`)
    };
  }

  const baseAmt = fine.baseAmount ?? fine.amount;
  const penAmt = fine.penaltyAmount ?? 0;
  if (baseAmt > 0) adjustMoney(-baseAmt, 'fines', { fineId: fine.id, driverId: fine.driverId });
  if (penAmt > 0) adjustMoney(-penAmt, 'fine_penalties', { fineId: fine.id, driverId: fine.driverId });

  removeFine(fine.id);
  state.lifetimeStats.finesPaidCount = (state.lifetimeStats.finesPaidCount || 0) + 1;
  state.lifetimeStats.finesPaidTotal = (state.lifetimeStats.finesPaidTotal || 0) + baseAmt;
  state.lifetimeStats.finePenaltiesPaidTotal = (state.lifetimeStats.finePenaltiesPaidTotal || 0) + penAmt;

  playSfx('cash');
  pushFloatingFeedback({
    text: L(`Штраф оплачен: −${formatRubles(fine.amount)}`, `Ticket paid: −${formatRubles(fine.amount)}`),
    subtext: L(`Постановление №${fine.protocolNo}`, `Citation #${fine.protocolNo}`),
    color: '#4ade80'
  });
  return { ok: true, fine };
}

export function payAllFinesInstant() {
  const state = getState();
  const list = [...(state.fines || [])];
  if (list.length === 0) return { ok: false, reason: L('Нет неоплаченных штрафов', 'No open traffic tickets') };
  let paidCount = 0;
  let paidTotal = 0;
  for (const fine of list) {
    if (state.money < fine.amount) break;
    const res = payFineWithSignature(fine.id);
    if (res.ok) {
      paidCount += 1;
      paidTotal += fine.amount;
    }
  }
  if (paidCount === 0) {
    return {
      ok: false,
      reason: L(`Нужно ${formatRubles(list[0].amount)} для оплаты штрафа`, `Need ${formatRubles(list[0].amount)} to pay ticket`)
    };
  }
  return { ok: true, paidCount, paidTotal };
}

function formatPlateBadgeHtml(plateStr) {
  const txt = String(plateStr || 'NYC-402').trim();
  return `<span class="ru-plate-badge"><span class="ru-plate-num">${escapeHtml(txt)}</span><span class="ru-plate-reg"><small>TAXI</small></span></span>`;
}

function updateSignatureUiState() {
  if (!overlayEl) return;
  const fine = (getState().fines || []).find((f) => f.id === activeFineId);
  const canAfford = fine ? getState().money >= fine.amount : false;

  const statusEl = overlayEl.querySelector('.fine-sig-status');
  if (statusEl) {
    if (!canAfford) {
      statusEl.className = 'fine-sig-status err';
      statusEl.textContent = L(
        `Недостаточно средств (нужно ${formatRubles(fine?.amount || 0)})`,
        `Insufficient funds (need ${formatRubles(fine?.amount || 0)})`
      );
    } else {
      statusEl.className = 'fine-sig-status ok';
      statusEl.textContent = L('Готово к мгновенной оплате в 1 клик', 'Ready for 1-click ticket settlement');
    }
  }

  const payBtn = overlayEl.querySelector('[data-fine-action="pay"]');
  if (payBtn) payBtn.disabled = !canAfford;
}

function setupSignatureCanvas() {
  if (!overlayEl) return;
  sigCanvas = overlayEl.querySelector('.fine-sig-canvas');
  if (!sigCanvas) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = sigCanvas.clientWidth || 400;
  const cssH = sigCanvas.clientHeight || 112;
  sigCanvas.width = Math.round(cssW * dpr);
  sigCanvas.height = Math.round(cssH * dpr);

  sigCtx = sigCanvas.getContext('2d');
  sigCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSignatureBaseline(cssW, cssH);

  const getLocalPos = (e) => {
    const r = sigCanvas.getBoundingClientRect();
    return {
      x: clamp(e.clientX - r.left, 2, (r.width || cssW) - 2),
      y: clamp(e.clientY - r.top, 2, (r.height || cssH) - 2)
    };
  };

  sigCanvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isDrawing = true;
    lastPt = getLocalPos(e);
    sigCanvas.setPointerCapture?.(e.pointerId);
    sigCtx.strokeStyle = '#1e3a8a';
    sigCtx.lineWidth = 2.6;
    sigCtx.lineCap = 'round';
    sigCtx.lineJoin = 'round';
    sigCtx.beginPath();
    sigCtx.moveTo(lastPt.x, lastPt.y);
    sigCtx.lineTo(lastPt.x + 0.2, lastPt.y + 0.2);
    sigCtx.stroke();
    signatureLength += 2;
    updateSignatureUiState();
  });

  sigCanvas.addEventListener('pointermove', (e) => {
    if (!isDrawing || !lastPt) return;
    e.preventDefault();
    const nextPt = getLocalPos(e);
    const seg = Math.hypot(nextPt.x - lastPt.x, nextPt.y - lastPt.y);
    if (seg < 0.8) return;
    sigCtx.strokeStyle = '#1e3a8a';
    sigCtx.lineWidth = 2.6;
    sigCtx.lineCap = 'round';
    sigCtx.lineJoin = 'round';
    sigCtx.beginPath();
    sigCtx.moveTo(lastPt.x, lastPt.y);
    sigCtx.lineTo(nextPt.x, nextPt.y);
    sigCtx.stroke();
    lastPt = nextPt;
    signatureLength += seg;
    updateSignatureUiState();
  });

  const endDraw = () => {
    isDrawing = false;
    lastPt = null;
  };
  sigCanvas.addEventListener('pointerup', endDraw);
  sigCanvas.addEventListener('pointercancel', endDraw);
}

function drawSignatureBaseline(cssW, cssH) {
  if (!sigCtx) return;
  sigCtx.clearRect(0, 0, cssW, cssH);
  sigCtx.save();
  sigCtx.strokeStyle = '#cbd5e1';
  sigCtx.lineWidth = 1;
  sigCtx.setLineDash([4, 4]);
  sigCtx.beginPath();
  sigCtx.moveTo(16, cssH - 22);
  sigCtx.lineTo(cssW - 16, cssH - 22);
  sigCtx.stroke();
  sigCtx.restore();
}

function clearSignaturePad() {
  if (!sigCanvas || !sigCtx) return;
  signatureLength = 0;
  isDrawing = false;
  lastPt = null;
  drawSignatureBaseline(sigCanvas.clientWidth || 400, sigCanvas.clientHeight || 112);
  updateSignatureUiState();
}

export function isFineDocumentOpen() {
  return Boolean(activeFineId || batchPayMode);
}

export function closeFineDocumentModal() {
  if (sealCloseTimer) {
    clearTimeout(sealCloseTimer);
    sealCloseTimer = null;
  }
  activeFineId = null;
  batchPayMode = false;
  isDrawing = false;
  lastPt = null;
  signatureLength = 0;
  sigCtx = null;
  sigCanvas = null;
  if (overlayEl) {
    overlayEl.style.display = 'none';
    overlayEl.innerHTML = '';
  }
}

export function openFineDocumentModal(fineId) {
  if (typeof document === 'undefined') return false;
  if (!overlayEl) overlayEl = document.getElementById('fine-doc-overlay');
  if (!overlayEl) return false;

  const fine = (getState().fines || []).find((f) => f.id === fineId);
  if (!fine) return false;

  if (sealCloseTimer) {
    clearTimeout(sealCloseTimer);
    sealCloseTimer = null;
  }

  activeFineId = fine.id;
  batchPayMode = false;
  signatureLength = 0;
  isDrawing = false;
  lastPt = null;

  const overdue = isFineOverdue(fine);
  const baseAmt = fine.baseAmount ?? fine.amount;
  const penAmt = fine.penaltyAmount ?? 0;
  const article = getLang() === 'en' ? fine.articleEn : fine.articleRu;
  const desc = getLang() === 'en' ? fine.descEn : fine.descRu;
  const carTitle = getLang() === 'en' ? fine.carNameEn || fine.carName : fine.carName;

  overlayEl.style.display = 'flex';
  overlayEl.innerHTML = `
    <div class="fine-paper-doc" role="dialog" aria-modal="true" aria-labelledby="fine-doc-title">
      <button class="fine-doc-close" type="button" data-fine-action="close" aria-label="${L('Закрыть постановление', 'Close fine document')}">
        ${svgIcon('close', 17)}
      </button>

      <div class="fine-doc-header">
        <div>
          <div class="fine-doc-agency">${L('ДЕПАРТАМЕНТ ТРАНСПОРТА · ДОРОЖНЫЙ ШТРАФ', 'DEPARTMENT OF TRANSPORTATION · TRAFFIC TICKET')}</div>
          <h3 id="fine-doc-title">${L('ПОСТАНОВЛЕНИЕ №', 'CITATION #')}${escapeHtml(fine.protocolNo)}</h3>
          <div class="fine-doc-sub">${L('Муниципальный штраф автопарка — оплата в 1 клик', 'Municipal fleet traffic citation — 1-click settlement')}</div>
        </div>
        <div class="fine-official-seal" aria-hidden="true">
          <svg width="64" height="64" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" fill="none" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="3 2"/>
            <circle cx="32" cy="32" r="22" fill="none" stroke="#1d4ed8" stroke-width="1.2"/>
            <text x="32" y="29" text-anchor="middle" fill="#1d4ed8" font-size="8" font-weight="800">${L('ГОР.', 'CITY')}</text>
            <text x="32" y="39" text-anchor="middle" fill="#1d4ed8" font-size="7" font-weight="700">${L('ГИБДД', 'DOT')}</text>
          </svg>
        </div>
      </div>

      ${overdue ? `<div class="fine-overdue-banner">${L(`ПРОСРОЧЕНО (${fine.overdueDays || 1} дн.) — НАЧИСЛЯЮТСЯ ПЕНИ`, `OVERDUE (${fine.overdueDays || 1}d) — LATE FEES ACCRUING`)}</div>` : ''}

      <div class="fine-meta-strip">
        <span><b>${L('УИН:', 'Ref:')}</b> ${escapeHtml(fine.uin)}</span>
        <span><b>${L('Выписан:', 'Issued:')}</b> ${L(`День ${fine.day}`, `Day ${fine.day}`)}, ${escapeHtml(fine.timeStr)}</span>
      </div>

      <div class="fine-fields">
        <div class="fine-field-row">
          <span class="fine-field-lbl">${L('Водитель:', 'Driver:')}</span>
          <span class="fine-field-val"><b>${escapeHtml(fine.driverName)}</b> (★ ${Number(fine.driverRating || 3.5).toFixed(2)})</span>
        </div>
        <div class="fine-field-row">
          <span class="fine-field-lbl">${L('Автомобиль:', 'Vehicle:')}</span>
          <span class="fine-field-val">${escapeHtml(carTitle)} ${formatPlateBadgeHtml(fine.carPlate)}</span>
        </div>
        <div class="fine-field-row">
          <span class="fine-field-lbl">${L('Камера / Место:', 'Camera / Spot:')}</span>
          <span class="fine-field-val">${escapeHtml(fine.location)} · ${escapeHtml(fine.cameraId)}</span>
        </div>
        <div class="fine-field-row">
          <span class="fine-field-lbl">${L('Нарушение:', 'Violation:')}</span>
          <span class="fine-field-val"><b>${escapeHtml(article)}</b></span>
        </div>
        <div class="fine-field-desc">${escapeHtml(desc)}</div>
      </div>

      <div class="fine-amount-box">
        <div style="width:100%">
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:4px;">
            <span>${L('Сумма штрафа:', 'Base Ticket:')}</span>
            <b>${formatRubles(baseAmt)}</b>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:${penAmt > 0 ? '#b91c1c' : '#64748b'};margin-bottom:6px;">
            <span>${L('Пени за просрочку:', 'Late Fee:')}</span>
            <b>+${formatRubles(penAmt)}</b>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px dashed #fca5a5;padding-top:6px;">
            <span>${L('ИТОГО К ОПЛАТЕ:', 'TOTAL DUE:')}</span>
            <strong>${formatRubles(fine.amount)}</strong>
          </div>
        </div>
      </div>

      <div class="fine-sig-status ok" style="margin:8px 0;"></div>

      <div class="fine-doc-actions">
        <button type="button" class="btn ghost" data-fine-action="close">${L('Закрыть', 'Close')}</button>
        ${getLawyerStatus().isHired ? `<button type="button" class="btn comfort" data-fine-action="contest">${svgIcon('shield', 15)} <span>${L('Оспорить (Юрист)', 'Contest (Lawyer)')}</span></button>` : ''}
        <button type="button" class="btn emerald" data-fine-action="pay">${svgIcon('check', 15)} <span>${L('Оплатить — ', 'Pay — ')}${formatRubles(fine.amount)}</span></button>
      </div>

      <div class="fine-paid-stamp" aria-hidden="true">${L('ОПЛАЧЕНО', 'PAID IN FULL')}</div>
    </div>
  `;

  updateSignatureUiState();
  playSfx('click');
  return true;
}

export function openPayAllFinesModal() {
  if (typeof document === 'undefined') return false;
  if (!overlayEl) overlayEl = document.getElementById('fine-doc-overlay');
  if (!overlayEl) return false;
  const fines = [...(getState().fines || [])];
  if (fines.length === 0) return false;
  if (sealCloseTimer) {
    clearTimeout(sealCloseTimer);
    sealCloseTimer = null;
  }
  activeFineId = null;
  batchPayMode = true;

  const totalDue = getTotalUnpaidFinesAmount();
  const totalPen = getTotalUnpaidFinePenaltiesAmount();
  const baseSum = Math.max(0, totalDue - totalPen);
  const canAfford = getState().money >= totalDue;
  const overdueCnt = fines.filter((f) => isFineOverdue(f)).length;

  const rowsHtml = fines.map((f) => {
    const art = getLang() === 'en' ? (f.articleEn || f.articleRu) : (f.articleRu || f.articleEn);
    const over = isFineOverdue(f);
    return `
      <div class="fine-batch-row">
        <div class="fine-batch-main">
          <b>${escapeHtml(f.protocolNo)}</b> · ${escapeHtml(f.driverName)} ${formatPlateBadgeHtml(f.carPlate)}
          <div class="fine-batch-sub">${escapeHtml(art)}${over ? ` · <span style="color:#b91c1c;font-weight:700;">${L('ПРОСРОЧЕН', 'OVERDUE')}</span>` : ''}</div>
        </div>
        <b class="fine-batch-amt">${formatRubles(f.amount)}</b>
      </div>
    `;
  }).join('');

  overlayEl.style.display = 'flex';
  overlayEl.innerHTML = `
    <div class="fine-paper-doc" role="dialog" aria-modal="true" aria-labelledby="fine-doc-title">
      <button class="fine-doc-close" type="button" data-fine-action="close" aria-label="${L('Закрыть реестр', 'Close batch summary')}">
        ${svgIcon('close', 17)}
      </button>

      <div class="fine-doc-header">
        <div>
          <div class="fine-doc-agency">${L('ДЕПАРТАМЕНТ ТРАНСПОРТА · СВОДНЫЙ РЕЕСТР', 'DEPARTMENT OF TRANSPORTATION · BATCH RECEIPT')}</div>
          <h3 id="fine-doc-title">${L(`ВСЕ ШТРАФЫ (${fines.length} шт.)`, `ALL CITATIONS (${fines.length})`)}</h3>
          <div class="fine-doc-sub">${L('Краткая сводка по всем открытым постановлениям', 'Summary of all open fleet traffic citations')}</div>
        </div>
        <div class="fine-official-seal" aria-hidden="true">
          <svg width="64" height="64" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" fill="none" stroke="#1d4ed8" stroke-width="2" stroke-dasharray="3 2"/>
            <circle cx="32" cy="32" r="22" fill="none" stroke="#1d4ed8" stroke-width="1.2"/>
            <text x="32" y="29" text-anchor="middle" fill="#1d4ed8" font-size="8" font-weight="800">${L('ГОР.', 'CITY')}</text>
            <text x="32" y="39" text-anchor="middle" fill="#1d4ed8" font-size="7" font-weight="700">${L('ГИБДД', 'DOT')}</text>
          </svg>
        </div>
      </div>

      ${overdueCnt > 0 ? `<div class="fine-overdue-banner">${L(`ПРОСРОЧЕНО: ${overdueCnt} из ${fines.length} — НАЧИСЛЯЮТСЯ ПЕНИ`, `OVERDUE: ${overdueCnt} of ${fines.length} — LATE FEES ACCRUING`)}</div>` : ''}

      <div class="fine-batch-list">${rowsHtml}</div>

      <div class="fine-amount-box">
        <div style="width:100%">
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:4px;">
            <span>${L(`Сумма штрафов (${fines.length} шт.):`, `Base Tickets (${fines.length}):`)}</span>
            <b>${formatRubles(baseSum)}</b>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:${totalPen > 0 ? '#b91c1c' : '#64748b'};margin-bottom:6px;">
            <span>${L('Пени за просрочку:', 'Late Fees:')}</span>
            <b>+${formatRubles(totalPen)}</b>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px dashed #fca5a5;padding-top:6px;">
            <span>${L('ИТОГО К ОПЛАТЕ:', 'TOTAL DUE:')}</span>
            <strong>${formatRubles(totalDue)}</strong>
          </div>
        </div>
      </div>

      <div class="fine-sig-status ${canAfford ? 'ok' : 'err'}" style="margin:8px 0;">
        ${canAfford ? L('Готово к пакетному погашению в 1 клик', 'Ready for batch 1-click settlement') : L(`Недостаточно средств (нужно ${formatRubles(totalDue)})`, `Insufficient funds (need ${formatRubles(totalDue)})`)}
      </div>

      <div class="fine-doc-actions">
        <button type="button" class="btn ghost" data-fine-action="close">${L('Закрыть', 'Close')}</button>
        <button type="button" class="btn emerald" data-fine-action="pay-all" ${canAfford ? '' : 'disabled'}>${svgIcon('check', 15)} <span>${L('Оплатить все — ', 'Pay All — ')}${formatRubles(totalDue)}</span></button>
      </div>

      <div class="fine-paid-stamp" aria-hidden="true">${L('ОПЛАЧЕНО', 'PAID IN FULL')}</div>
    </div>
  `;
  playSfx('click');
  return true;
}

export function initFinesOverlay() {
  if (typeof document === 'undefined') return;
  overlayEl = document.getElementById('fine-doc-overlay');
  if (!overlayEl) return;

  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) {
      closeFineDocumentModal();
      return;
    }
    const btn = e.target.closest('[data-fine-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-fine-action');

    if (action === 'close') {
      closeFineDocumentModal();
    } else if (action === 'contest') {
      if (!activeFineId) return;
      removeFine(activeFineId);
      playSfx('fanfare');
      pushFloatingFeedback({ text: L('Юрист оспорил штраф!', 'Lawyer dismissed the citation!'), color: '#38bdf8' });
      closeFineDocumentModal();
    } else if (action === 'clear') {
      playSfx('click');
      clearSignaturePad();
    } else if (action === 'pay-all') {
      const res = payAllFinesInstant();
      if (!res.ok) return;
      const docEl = overlayEl.querySelector('.fine-paper-doc');
      if (docEl) docEl.classList.add('paid');
      const payBtn = overlayEl.querySelector('[data-fine-action="pay-all"]');
      if (payBtn) payBtn.disabled = true;
      sealCloseTimer = setTimeout(() => {
        closeFineDocumentModal();
      }, 720);
    } else if (action === 'pay') {
      if (!activeFineId) return;
      const res = payFineWithSignature(activeFineId, { signatureLength });
      if (!res.ok) {
        updateSignatureUiState();
        return;
      }
      const docEl = overlayEl.querySelector('.fine-paper-doc');
      if (docEl) docEl.classList.add('paid');
      const payBtn = overlayEl.querySelector('[data-fine-action="pay"]');
      const clrBtn = overlayEl.querySelector('[data-fine-action="clear"]');
      if (payBtn) payBtn.disabled = true;
      if (clrBtn) clrBtn.disabled = true;
      sealCloseTimer = setTimeout(() => {
        closeFineDocumentModal();
      }, 650);
    }
  });
}
