// js/icons.js
// Единая система контурных векторных SVG-иконок (stroke 2px, 24x24) без использования системных эмодзи

const PATHS = Object.freeze({
  taxi: '<path d="M5 11l2-5h10l2 5"/><rect x="3" y="11" width="18" height="7" rx="2"/><circle cx="7.5" cy="15" r="1"/><circle cx="16.5" cy="15" r="1"/><path d="M9 6V4h6v2"/><path d="M5 18v2M19 18v2"/>',
  beacon: '<path d="M7 9h10l2 6H5l2-6z"/><path d="M9 9V6h6v3"/><path d="M3 15h18"/><path d="M12 2v2M4.5 4.5l1.5 1.5M19.5 4.5L18 6"/>',
  fuel: '<path d="M4 20V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15"/><path d="M3 20h13"/><path d="M15 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/><rect x="7" y="6" width="5" height="4" rx="0.8"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/>',
  droplet: '<path d="M12 2.5l5.5 6.5a7.5 7.5 0 1 1-11 0L12 2.5z"/><path d="M9.5 14.5a3 3 0 0 0 3 2.5"/>',
  wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2-2 1.6-3.6z"/>',
  tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  oil: '<path d="M12 3l4 5.5a5.2 5.2 0 1 1-8 0L12 3z"/><path d="M4 19h16"/><path d="M10 13.5a2 2 0 0 0 2 2"/>',
  building: '<path d="M3 21h18"/><path d="M5 21V6a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15"/><path d="M15 11h3a1 1 0 0 1 1 1v9"/><path d="M8 9h4M8 13h4M8 17h4"/>',
  supply: '<path d="M3 7h12v10H3z"/><path d="M15 10h3l3 3v4h-6z"/><circle cx="7.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>',
  users: '<circle cx="9" cy="7" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="8.5" r="2.5"/><path d="M16 20a4.5 4.5 0 0 1 5 0"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  empire: '<path d="M3 21h18"/><path d="M6 21V9l6-5 6 5v12"/><path d="M10 13h4M10 17h4"/>',
  radar: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4.5-4.5"/><circle cx="12" cy="12" r="3"/>',
  chart: '<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6" rx="0.8"/><rect x="11" y="7" width="3" height="10" rx="0.8"/><rect x="16" y="4" width="3" height="13" rx="0.8"/>',
  tag: '<path d="M20 12l-8 8-9-9V4h7l10 8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  megaphone: '<path d="M4 11v3a1 1 0 0 0 1 1h2l4 4v-4l8 3V6l-8 3H5a1 1 0 0 0-1 1z"/>',
  bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/><path d="M12 14v4M8 20h8"/>',
  diamond: '<path d="M6 3h12l4 6-10 12L2 9l4-6z"/><path d="M2 9h20"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12.5h5"/><circle cx="16.5" cy="12.5" r="0.8"/>',
  star: '<polygon points="12 3 14.9 8.8 21.3 9.7 16.6 14.2 17.7 20.6 12 17.6 6.3 20.6 7.4 14.2 2.7 9.7 9.1 8.8 12 3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  play: '<polygon points="7 5 19 12 7 19 7 5"/>',
  pause: '<rect x="7" y="5" width="3.5" height="14" rx="1"/><rect x="13.5" y="5" width="3.5" height="14" rx="1"/>',
  volume: '<polygon points="11 5 6 9 3 9 3 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<polygon points="11 5 6 9 3 9 3 15 6 15 11 19 11 5"/><path d="M16 9l5 6M21 9l-5 6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z"/>',
  snowflake: '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/>',
  leaf: '<path d="M19 4c-7 0-13 5-13 13 8 0 13-6 13-13z"/><path d="M6 17l7-7"/>',
  sprout: '<path d="M12 21V10"/><path d="M12 13c-4.5 0-7-3-7-7 4.5 0 7 3 7 7z"/><path d="M12 11c4 0 6.5-2.5 6.5-6-4 0-6.5 2.5-6.5 6z"/>',
  coffee: '<path d="M4 8h12v6a5 5 0 0 1-10 0V8z"/><path d="M16 9h2.5a2.5 2.5 0 0 1 0 5H16"/><path d="M4 20h12"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1z"/>',
  cloud: '<path d="M17.5 19H7a5 5 0 0 1-.5-9.97A6.5 6.5 0 0 1 19 10.5a4.25 4.25 0 0 1-1.5 8.5z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  alert: '<path d="M12 3L2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><polygon points="16 10 21 7 21 17 16 14 16 10"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12"/>',
  document: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  med: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  tow: '<path d="M2 17h15V9h-5l-2-4H4v12"/><path d="M17 12h3l2 3v2h-5"/><circle cx="6.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/><path d="M11 7l6-4"/>',
  legal: '<path d="M12 3l8 4v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V7l8-4z"/><path d="M9 12l2 2 4-4"/>',
  school: '<path d="M2 10l10-5 10 5-10 5-10-5z"/><path d="M6 12v5c0 2 2.7 3 6 3s6-1 6-3v-5"/>',
  showroom: '<path d="M3 20h18"/><path d="M5 20V8l7-4 7 4v12"/><rect x="8" y="12" width="8" height="5" rx="1"/>',
  land: '<polygon points="3 7 9 4 15 7 21 4 21 17 15 20 9 17 3 20 3 7"/><path d="M9 4v13M15 7v13"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
  menu: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  hourglass: '<path d="M5 22h14M5 2h14M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21M5.6 5.6l4.6 4.6M13.8 13.8l4.6 4.6M18.4 5.6l-4.6 4.6M10.2 13.8l-4.6 4.6"/>',
  crown: '<path d="M2 18h20l-2-11-5 4-3-6-3 6-5-4-2 11z"/>',
  flame: '<path d="M12 2s4 4.5 4 8.5a4 4 0 1 1-8 0c0-1.5.5-3 1.5-4C9.5 8 10.5 9 12 2z"/>'
});

export function svgIcon(name, size = 18, extraClass = '') {
  const inner = PATHS[name] || PATHS.taxi;
  const cls = extraClass ? ` class="ui-svg ${extraClass}"` : ' class="ui-svg"';
  return `<svg${cls} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export function seasonSvg(seasonId, size = 16) {
  if (seasonId === 'summer') return svgIcon('sun', size);
  if (seasonId === 'autumn') return svgIcon('leaf', size);
  if (seasonId === 'winter') return svgIcon('snowflake', size);
  return svgIcon('sprout', size);
}

export function resourceSvg(resId, size = 16) {
  switch (resId) {
    case 'fuel': return svgIcon('fuel', size);
    case 'energy': return svgIcon('bolt', size);
    case 'chem': return svgIcon('droplet', size);
    case 'parts': return svgIcon('wrench', size);
    case 'oil': return svgIcon('oil', size);
    case 'tires': return svgIcon('tire', size);
    case 'provisions': return svgIcon('coffee', size);
    default: return svgIcon('supply', size);
  }
}

export function zoneSvg(zoneId, size = 18) {
  switch (zoneId) {
    case 'parking_canopy': return svgIcon('taxi', size);
    case 'fuel_station': return svgIcon('fuel', size);
    case 'car_wash': return svgIcon('droplet', size);
    case 'workshop': return svgIcon('wrench', size);
    case 'driver_cafe': return svgIcon('coffee', size);
    case 'promo_plaza': return svgIcon('megaphone', size);
    case 'dispatch_hub': return svgIcon('radar', size);
    case 'logistics_depot': return svgIcon('box', size);
    case 'roadside_fuel': return svgIcon('fuel', size);
    case 'roadside_market': return svgIcon('coffee', size);
    case 'car_showroom': return svgIcon('showroom', size);
    case 'tire_center': return svgIcon('tire', size);
    case 'training_academy': return svgIcon('school', size);
    case 'park_hq': return svgIcon('legal', size);
    case 'med_station': return svgIcon('med', size);
    case 'towing_depot': return svgIcon('tow', size);
    case 'tractor_garage': return svgIcon('wrench', size);
    case 'eco_glamping': return svgIcon('sprout', size);
    case 'farmers_bazaar': return svgIcon('coffee', size);
    case 'cargo_hub': return svgIcon('box', size);
    case 'station_kiosk': return svgIcon('clock', size);
    case 'resort_pier': return svgIcon('compass', size);
    case 'business_lounge': return svgIcon('diamond', size);
    case 'heli_vip_pad': return svgIcon('radar', size);
    case 'aero_express': return svgIcon('beacon', size);
    case 'street_bistro': return svgIcon('coffee', size);
    case 'street_boutique': return svgIcon('tag', size);
    case 'ev_supercharger': return svgIcon('bolt', size);
    case 'vip_auto_spa': return svgIcon('droplet', size);
    case 'city_billboard_hub': return svgIcon('megaphone', size);
    case 'inflatable_fuel': return svgIcon('fuel', size);
    case 'inflatable_shop': return svgIcon('megaphone', size);
    case 'inflatable_cafe': return svgIcon('coffee', size);
    default: return svgIcon('building', size);
  }
}

// Flat colorful SVG icon library replacing system emojis uniformly across all OS/browsers
const COLOR_PATHS = Object.freeze({
  target: '<circle cx="12" cy="12" r="9.5" fill="#ef4444"/><circle cx="12" cy="12" r="6.2" fill="#f8fafc"/><circle cx="12" cy="12" r="3" fill="#ef4444"/><path d="M12 12l7.5-7.5" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/><path d="M17 4.5h3v3" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  bolt: '<path d="M13.5 1.8L4 13.5h6.6l-1.3 8.7L20 10.2h-6.6z" fill="#fbbf24" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>',
  money: '<path d="M8.5 7L7 3.5h10L15.5 7z" fill="#f59e0b"/><rect x="8.2" y="6.2" width="7.6" height="2" rx="1" fill="#b45309"/><path d="M5.5 15.5C5.5 10.8 8.3 8 12 8s6.5 2.8 6.5 7.5c0 4-2.5 6-6.5 6s-6.5-2-6.5-6z" fill="#10b981" stroke="#065f46" stroke-width="1.2"/><text x="12" y="18.2" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fef08a" font-family="system-ui,sans-serif">$</text>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2" fill="#10b981" stroke="#065f46" stroke-width="1.2"/><circle cx="12" cy="12" r="3.2" fill="#a7f3d0"/><rect x="4.5" y="8" width="2.2" height="2.2" rx="0.5" fill="#065f46"/><rect x="17.3" y="13.8" width="2.2" height="2.2" rx="0.5" fill="#065f46"/>',
  blimp: '<ellipse cx="12" cy="10.5" rx="8.5" ry="5" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/><path d="M3.8 9.2h16.4v2.6H3.8z" fill="#0f172a" opacity="0.22"/><path d="M9 15.5h6l-0.8 3H9.8z" fill="#334155"/><path d="M3.5 10.5L1.5 7v7z" fill="#ef4444"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.2" fill="#d97706" stroke="#78350f" stroke-width="1.2"/><path d="M8.5 7V5.2A1.7 1.7 0 0 1 10.2 3.5h3.6a1.7 1.7 0 0 1 1.7 1.7V7" fill="none" stroke="#78350f" stroke-width="1.8"/><rect x="3" y="11" width="18" height="2.2" fill="#fde047"/><rect x="10.4" y="10.2" width="3.2" height="3.8" rx="0.6" fill="#fef08a" stroke="#78350f" stroke-width="0.9"/>',
  dot_green: '<circle cx="12" cy="12" r="8" fill="#22c55e" stroke="#14532d" stroke-width="1.6"/><circle cx="9.5" cy="9.5" r="2.5" fill="#86efac"/>',
  dot_red: '<circle cx="12" cy="12" r="8" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.6"/><circle cx="9.5" cy="9.5" r="2.2" fill="#fca5a5"/>',
  star: '<polygon points="12 2.4 14.9 8.6 21.6 9.5 16.7 14.2 17.9 20.8 12 17.6 6.1 20.8 7.3 14.2 2.4 9.5 9.1 8.6 12 2.4" fill="#fbbf24" stroke="#b45309" stroke-width="1" stroke-linejoin="round"/>',
  star_empty: '<polygon points="12 2.4 14.9 8.6 21.6 9.5 16.7 14.2 17.9 20.8 12 17.6 6.1 20.8 7.3 14.2 2.4 9.5 9.1 8.6 12 2.4" fill="none" stroke="#64748b" stroke-width="1.8" stroke-linejoin="round"/>',
  sparkle: '<path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z" fill="#38bdf8"/><circle cx="18.5" cy="5" r="2" fill="#fde047"/><circle cx="5.5" cy="18.5" r="1.6" fill="#f472b6"/>',
  gift: '<rect x="3" y="8.5" width="18" height="4" rx="1" fill="#f97316"/><rect x="4.5" y="12.5" width="15" height="8.5" rx="1.2" fill="#fbbf24"/><rect x="10.4" y="8.5" width="3.2" height="12.5" fill="#ef4444"/><path d="M12 8.5c-2.5 0-4.5-1.2-4.5-2.8S9 3.5 10.6 5.2L12 8.5zm0 0c2.5 0 4.5-1.2 4.5-2.8S15 3.5 13.4 5.2L12 8.5z" fill="#ef4444"/>',
  trophy: '<path d="M6.5 3.5h11v6a5.5 5.5 0 0 1-11 0z" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/><path d="M6.5 5.5H3.5v2.2A3 3 0 0 0 6.5 10.5M17.5 5.5h3v2.2a3 3 0 0 1-3 2.8" fill="none" stroke="#f59e0b" stroke-width="2"/><rect x="10.5" y="14.5" width="3" height="3.5" fill="#d97706"/><rect x="7.5" y="18" width="9" height="2.8" rx="1" fill="#b45309"/>',
  crown: '<path d="M2.5 18.5h19L19.5 7l-4.5 4.2L12 4.5l-3 6.7L4.5 7z" fill="#fbbf24" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/><rect x="3.2" y="17.8" width="17.6" height="2.6" rx="1" fill="#f59e0b"/><circle cx="12" cy="14" r="1.4" fill="#ef4444"/><circle cx="7.5" cy="14.5" r="1.1" fill="#38bdf8"/><circle cx="16.5" cy="14.5" r="1.1" fill="#38bdf8"/>',
  diamond: '<polygon points="6.5 3.5 17.5 3.5 21.5 9.2 12 20.5 2.5 9.2" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2" stroke-linejoin="round"/><polygon points="6.5 3.5 12 9.2 2.5 9.2" fill="#bae6fd"/><polygon points="17.5 3.5 21.5 9.2 12 9.2" fill="#7dd3fc"/><polygon points="7.5 9.2 12 20.5 16.5 9.2" fill="#0ea5e9"/>',
  flame: '<path d="M12 2c3.5 4 7 7.5 7 12a7 7 0 0 1-14 0c0-3 1.8-5.5 3.5-7-.2 1.8.8 3 2 3C9.8 6.5 11.2 4 12 2z" fill="#f97316"/><path d="M12 10.5c2 2.2 3.5 3.8 3.5 6.2a3.5 3.5 0 0 1-7 0c0-2 1.3-4 3.5-6.2z" fill="#fde047"/>',
  warn: '<path d="M12 2.8L2.2 20h19.6z" fill="#fbbf24" stroke="#92400e" stroke-width="1.4" stroke-linejoin="round"/><rect x="11" y="9" width="2" height="5.8" rx="1" fill="#1e293b"/><circle cx="12" cy="17.4" r="1.2" fill="#1e293b"/>',
  check: '<circle cx="12" cy="12" r="9.5" fill="#22c55e" stroke="#15803d" stroke-width="1.2"/><polyline points="7.5 12.5 10.6 15.6 16.8 8.8" fill="none" stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  cross: '<circle cx="12" cy="12" r="9.5" fill="#ef4444"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>',
  doc: '<path d="M14 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.5z" fill="#f1f5f9" stroke="#64748b" stroke-width="1.2"/><path d="M14 2.5v6h6" fill="#cbd5e1"/><path d="M8 12.5h8M8 16h5" stroke="#475569" stroke-width="1.6" stroke-linecap="round"/>',
  fuel: '<rect x="4" y="4" width="11" height="16.5" rx="1.6" fill="#ef4444" stroke="#991b1b" stroke-width="1.2"/><rect x="6" y="6.2" width="7" height="4.8" rx="0.8" fill="#bae6fd"/><path d="M15 8.5h2.2a1.8 1.8 0 0 1 1.8 1.8v5.7a1.5 1.5 0 0 0 3 0V7.8l-2.8-2.8" fill="none" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>',
  wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2-2 1.6-3.6z" fill="#94a3b8" stroke="#334155" stroke-width="1.2" stroke-linejoin="round"/>',
  tire: '<circle cx="12" cy="12" r="9.5" fill="#1e293b" stroke="#0f172a" stroke-width="1.2"/><circle cx="12" cy="12" r="5" fill="#cbd5e1"/><circle cx="12" cy="12" r="2" fill="#334155"/><path d="M12 7v10M7 12h10" stroke="#64748b" stroke-width="1.4"/>',
  oil: '<path d="M12 3l5.2 6.8a6.6 6.6 0 1 1-10.4 0z" fill="#f59e0b" stroke="#92400e" stroke-width="1.2"/><ellipse cx="10" cy="14" rx="1.5" ry="2.2" fill="#fef08a" opacity="0.7"/>',
  wash: '<path d="M12 2.5l5.5 6.8a7.4 7.4 0 1 1-11 0z" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2"/><path d="M9.5 14.5a3 3 0 0 0 3 2.5" fill="none" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"/>',
  coffee: '<path d="M4 8h12v6.5a5 5 0 0 1-10 0V8z" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/><path d="M16 9.5h2.2a2.2 2.2 0 0 1 0 4.4H16" fill="none" stroke="#b45309" stroke-width="1.8"/><rect x="3" y="19" width="14" height="2" rx="1" fill="#78350f"/>',
  taxi: '<path d="M5 11.5l2.2-5h9.6l2.2 5" fill="#fde047" stroke="#b45309" stroke-width="1.2"/><rect x="3" y="11" width="18" height="7" rx="2" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/><rect x="9" y="4" width="6" height="2.4" rx="0.8" fill="#1e293b"/><circle cx="7.2" cy="14.5" r="1.3" fill="#fef9c3"/><circle cx="16.8" cy="14.5" r="1.3" fill="#fef9c3"/><rect x="5" y="18" width="3.2" height="2.4" rx="0.8" fill="#1e293b"/><rect x="15.8" y="18" width="3.2" height="2.4" rx="0.8" fill="#1e293b"/>',
  heli: '<path d="M4 6h16M12 6v4" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/><rect x="7" y="10" width="11" height="6.5" rx="3" fill="#06b6d4" stroke="#0e7490" stroke-width="1.2"/><path d="M18 13h4v-2" stroke="#0e7490" stroke-width="2.2" stroke-linecap="round"/><path d="M8.5 18.5h8" stroke="#64748b" stroke-width="2" stroke-linecap="round"/><circle cx="11.2" cy="13" r="1.6" fill="#e0f2fe"/>',
  wheel: '<circle cx="12" cy="12" r="9.5" fill="#a855f7" stroke="#fbbf24" stroke-width="2"/><path d="M12 12L12 2.5A9.5 9.5 0 0 1 21.5 12z" fill="#38bdf8"/><path d="M12 12L21.5 12A9.5 9.5 0 0 1 12 21.5z" fill="#22c55e"/><path d="M12 12L12 21.5A9.5 9.5 0 0 1 2.5 12z" fill="#f59e0b"/><circle cx="12" cy="12" r="3" fill="#0f172a" stroke="#fbbf24" stroke-width="1.4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2" fill="#fbbf24" stroke="#92400e" stroke-width="1.2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none" stroke="#94a3b8" stroke-width="2.2"/><circle cx="12" cy="15.5" r="1.5" fill="#78350f"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2" fill="#34d399" stroke="#065f46" stroke-width="1.2"/><path d="M8 10.5V7.2a4 4 0 0 1 7.6-1.6" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="15.5" r="1.5" fill="#065f46"/>',
  chart: '<rect x="3" y="19" width="18" height="2" rx="1" fill="#64748b"/><rect x="4.5" y="12" width="3.8" height="7" rx="0.8" fill="#38bdf8"/><rect x="10.1" y="7.5" width="3.8" height="11.5" rx="0.8" fill="#fbbf24"/><rect x="15.7" y="4" width="3.8" height="15" rx="0.8" fill="#22c55e"/>',
  chart_down: '<rect x="3" y="19" width="18" height="2" rx="1" fill="#64748b"/><polyline points="4 7 10 13 14 10 20 16" fill="none" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  building: '<rect x="4" y="4" width="10" height="17" rx="1" fill="#38bdf8" stroke="#0369a1" stroke-width="1.1"/><rect x="14" y="10" width="6" height="11" rx="0.8" fill="#64748b"/><rect x="6.5" y="7" width="2" height="2" fill="#fef08a"/><rect x="10" y="7" width="2" height="2" fill="#fef08a"/><rect x="6.5" y="11" width="2" height="2" fill="#e0f2fe"/><rect x="10" y="11" width="2" height="2" fill="#fef08a"/>',
  crane: '<rect x="4" y="19.5" width="16" height="2" rx="1" fill="#64748b"/><rect x="7" y="5" width="2.4" height="15" fill="#fbbf24"/><rect x="4.5" y="4.5" width="15" height="2.4" rx="0.8" fill="#f59e0b"/><path d="M17 7v5.5" stroke="#334155" stroke-width="1.5"/><rect x="15.2" y="12.5" width="3.6" height="2.5" rx="0.5" fill="#ef4444"/>',
  bank: '<polygon points="12 3 2.5 8.5 21.5 8.5" fill="#fbbf24" stroke="#92400e" stroke-width="1.1"/><rect x="4.8" y="8.5" width="2.4" height="9" fill="#cbd5e1"/><rect x="10.8" y="8.5" width="2.4" height="9" fill="#cbd5e1"/><rect x="16.8" y="8.5" width="2.4" height="9" fill="#cbd5e1"/><rect x="2.5" y="17.5" width="19" height="2.8" rx="0.8" fill="#64748b"/>',
  truck: '<rect x="2.5" y="7" width="12.5" height="9.5" rx="1.4" fill="#38bdf8" stroke="#0369a1" stroke-width="1.1"/><path d="M15 9.5h3.5l3 3.2v3.8H15z" fill="#fbbf24" stroke="#b45309" stroke-width="1.1"/><circle cx="7" cy="17.5" r="2.3" fill="#1e293b" stroke="#cbd5e1" stroke-width="1"/><circle cx="17.5" cy="17.5" r="2.3" fill="#1e293b" stroke="#cbd5e1" stroke-width="1"/>',
  megaphone: '<path d="M3.5 10.5v3a1 1 0 0 0 1 1H7l5 4v-13l-5 4H4.5a1 1 0 0 0-1 1z" fill="#ef4444" stroke="#991b1b" stroke-width="1.1"/><path d="M12 7.5l7.5-2.5v14L12 16.5z" fill="#fbbf24" stroke="#b45309" stroke-width="1.1"/>',
  box: '<polygon points="12 2.5 21 7.2 21 16.8 12 21.5 3 16.8 3 7.2" fill="#d97706" stroke="#78350f" stroke-width="1.1"/><polyline points="3 7.2 12 12 21 7.2" fill="none" stroke="#fde68a" stroke-width="1.3"/><line x1="12" y1="12" x2="12" y2="21.5" stroke="#78350f" stroke-width="1.3"/>',
  shield: '<path d="M12 2.8l8 3.6v5.2c0 4.9-3.4 8.3-8 9.8-4.6-1.5-8-4.9-8-9.8V6.4z" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2"/><polyline points="8.5 12 11 14.5 15.8 9.2" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  sun: '<circle cx="12" cy="12" r="5" fill="#fbbf24"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>',
  moon: '<path d="M20 14.8A8.5 8.5 0 0 1 9.2 4a7.3 7.3 0 1 0 10.8 10.8z" fill="#fde047" stroke="#ca8a04" stroke-width="1.1"/>',
  snowflake: '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1" stroke="#7dd3fc" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.5" fill="#e0f2fe"/>',
  leaf: '<path d="M19.5 4c-7.5 0-14 5.2-14 13.5 8.2 0 14-6 14-13.5z" fill="#f97316" stroke="#9a3412" stroke-width="1.1"/><path d="M5.5 17.5l8-8" stroke="#fef08a" stroke-width="1.4" stroke-linecap="round"/>',
  sprout: '<path d="M12 21v-9.5" stroke="#16a34a" stroke-width="2.2" stroke-linecap="round"/><path d="M12 13.5c-4.5 0-7-3-7-7 4.5 0 7 3 7 7z" fill="#4ade80"/><path d="M12 11.5c4 0 6.5-2.5 6.5-6-4 0-6.5 2.5-6.5 6z" fill="#22c55e"/>',
  pin: '<path d="M12 2.5a6.8 6.8 0 0 1 6.8 6.8c0 5-6.8 12.2-6.8 12.2S5.2 14.3 5.2 9.3A6.8 6.8 0 0 1 12 2.5z" fill="#ef4444" stroke="#991b1b" stroke-width="1.1"/><circle cx="12" cy="9.2" r="2.7" fill="#fef2f2"/>',
  party: '<polygon points="4 20 10.5 7 17 13.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.1"/><circle cx="15" cy="5.5" r="1.5" fill="#ec4899"/><circle cx="19" cy="8.5" r="1.5" fill="#38bdf8"/><circle cx="18.5" cy="15.5" r="1.3" fill="#22c55e"/><circle cx="11.5" cy="4.2" r="1.2" fill="#a855f7"/>',
  heart: '<path d="M12 20.5s-7.5-4.7-9.2-9C1.2 7.5 4.2 3.8 8.2 4.5c1.7.3 3 1.4 3.8 2.7.8-1.3 2.1-2.4 3.8-2.7 4-.7 7 3 5.4 7-1.7 4.3-9.2 9-9.2 9z" fill="#ef4444" stroke="#991b1b" stroke-width="1"/>',
  bag: '<path d="M5 8h14l1 12.5H4z" fill="#ec4899" stroke="#9d174d" stroke-width="1.2"/><path d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="#fbcfe8" stroke-width="2"/>',
  robot: '<rect x="5" y="7" width="14" height="12" rx="3" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2"/><path d="M12 3.5V7" stroke="#64748b" stroke-width="2"/><circle cx="12" cy="3" r="1.6" fill="#fbbf24"/><circle cx="9.2" cy="12.5" r="1.7" fill="#0f172a"/><circle cx="14.8" cy="12.5" r="1.7" fill="#0f172a"/><rect x="9" y="15.8" width="6" height="1.6" rx="0.8" fill="#fef08a"/>',
  clock: '<circle cx="12" cy="12" r="9.5" fill="#e2e8f0" stroke="#475569" stroke-width="1.5"/><polyline points="12 6.5 12 12 16 14" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/>',
  hourglass: '<path d="M6 3h12M6 21h12" stroke="#cbd5e1" stroke-width="2.2" stroke-linecap="round"/><path d="M7.5 3.5v4l4.5 4.5 4.5-4.5v-4z" fill="#fbbf24"/><path d="M7.5 20.5v-4L12 12l4.5 4.5v4z" fill="#fde047"/>',
  rocket: '<path d="M12 2.5c3.5 2.5 5 6.8 5 11.5H7c0-4.7 1.5-9 5-11.5z" fill="#e2e8f0" stroke="#475569" stroke-width="1.1"/><circle cx="12" cy="9.5" r="2" fill="#38bdf8"/><path d="M7 12l-3 4h3M17 12l3 4h-3" fill="#ef4444"/><path d="M9.8 14.5h4.4L12 21z" fill="#f97316"/>',
  map: '<polygon points="2.5 6 8.8 3.5 15.2 6.2 21.5 3.5 21.5 18 15.2 20.5 8.8 17.8 2.5 20.5" fill="#34d399" stroke="#065f46" stroke-width="1.1"/><line x1="8.8" y1="3.5" x2="8.8" y2="17.8" stroke="#065f46" stroke-width="1.1"/><line x1="15.2" y1="6.2" x2="15.2" y2="20.5" stroke="#065f46" stroke-width="1.1"/>',
  users: '<circle cx="9.2" cy="7.5" r="3.4" fill="#38bdf8"/><path d="M3 19.5a6.2 6.2 0 0 1 12.4 0z" fill="#0ea5e9"/><circle cx="16.8" cy="8.8" r="2.6" fill="#fbbf24"/><path d="M15.4 19.5a4.6 4.6 0 0 1 5.6 0z" fill="#f59e0b"/>',
  hammer: '<path d="M4.5 19.5L13 11" stroke="#92400e" stroke-width="3.2" stroke-linecap="round"/><rect x="10.8" y="4" width="8.5" height="4.8" rx="1" transform="rotate(45 15 6.4)" fill="#94a3b8" stroke="#334155" stroke-width="1.1"/>',
  card: '<rect x="2.5" y="5.5" width="19" height="13" rx="2" fill="#3b82f6" stroke="#1e3a8a" stroke-width="1.1"/><rect x="2.5" y="8.5" width="19" height="3" fill="#0f172a"/><rect x="5.2" y="14" width="4.5" height="2" rx="0.5" fill="#fde047"/>',
  pen: '<path d="M4 20l4.2-1 10.6-10.6a2.2 2.2 0 0 0-3.1-3.1L5.1 15.9z" fill="#fbbf24" stroke="#92400e" stroke-width="1.1"/>',
  tag: '<path d="M20.5 12l-8.5 8.5L3 11.5V3.5h8z" fill="#f472b6" stroke="#9d174d" stroke-width="1.1"/><circle cx="7.4" cy="7.4" r="1.5" fill="#fef08a"/>',
  factory: '<rect x="3" y="11" width="18" height="9.5" fill="#64748b" stroke="#334155" stroke-width="1.1"/><polygon points="3 11 9 7.5 9 11 15 7.5 15 11 21 7.5 21 11" fill="#94a3b8"/><rect x="16.5" y="3.5" width="3" height="5" fill="#475569"/>',
  city: '<rect x="3" y="9" width="6" height="11.5" fill="#475569"/><rect x="9" y="4" width="7" height="16.5" fill="#38bdf8"/><rect x="16" y="11" width="5" height="9.5" fill="#64748b"/><rect x="10.8" y="6.8" width="1.5" height="1.8" fill="#fef08a"/><rect x="13.2" y="6.8" width="1.5" height="1.8" fill="#fef08a"/><rect x="10.8" y="10.5" width="1.5" height="1.8" fill="#fef08a"/>',
  radar: '<circle cx="12" cy="12" r="9.5" fill="#0f172a" stroke="#10b981" stroke-width="1.6"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#34d399" stroke-width="1.2"/><path d="M12 12l6-5.5" stroke="#4ade80" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="#4ade80"/>',
  med: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/><path d="M12 7v10M7 12h10" stroke="#ef4444" stroke-width="3.2" stroke-linecap="round"/>',
  ticket: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" fill="#a855f7" stroke="#581c87" stroke-width="1.2"/><line x1="9" y1="6.5" x2="9" y2="17.5" stroke="#f5d0fe" stroke-width="1.4" stroke-dasharray="2 2"/>',
  cookie: '<circle cx="12" cy="12" r="8.8" fill="#d97706" stroke="#78350f" stroke-width="1.2"/><path d="M8 10.5c1.5-2 6.5-2 8 0" fill="none" stroke="#fef3c7" stroke-width="1.5" stroke-linecap="round"/><circle cx="9.2" cy="14" r="1.2" fill="#451a03"/><circle cx="14.5" cy="13.5" r="1.2" fill="#451a03"/>',
  cake: '<rect x="4" y="12" width="16" height="8" rx="1.5" fill="#f472b6" stroke="#9d174d" stroke-width="1.1"/><rect x="4" y="10" width="16" height="3.5" rx="1.5" fill="#fef3c7"/><rect x="11" y="5.5" width="2" height="4.5" fill="#38bdf8"/><circle cx="12" cy="4.2" r="1.4" fill="#fbbf24"/>',
  drink: '<polygon points="7 7 17 7 15.8 20.5 8.2 20.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.1"/><rect x="6" y="5.5" width="12" height="2" rx="1" fill="#f8fafc"/><line x1="12" y1="5.5" x2="15" y2="2.2" stroke="#ef4444" stroke-width="1.8" stroke-linecap="round"/>',
  ice: '<rect x="5" y="6" width="14" height="14" rx="2.5" fill="#38bdf8" stroke="#0369a1" stroke-width="1.1"/><path d="M8 9.5l3 3M13 8.5l3 3" stroke="#e0f2fe" stroke-width="1.8" stroke-linecap="round"/>',
  sandwich: '<polygon points="3.5 16.5 12 6 20.5 16.5" fill="#fde047" stroke="#92400e" stroke-width="1.2"/><rect x="4.5" y="14.2" width="15" height="2.2" rx="0.8" fill="#22c55e"/><rect x="4" y="16.2" width="16" height="2.5" rx="1" fill="#d97706"/>'
});

export function colorSvg(name, size = 15, extraClass = '') {
  const inner = COLOR_PATHS[name] || COLOR_PATHS.star;
  const cls = extraClass ? ` class="ui-svg ui-csvg ${extraClass}"` : ' class="ui-svg ui-csvg"';
  return `<svg${cls} width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}

export function starsSvg(count = 1, max = 3, size = 13) {
  const n = Math.max(0, Math.round(count));
  const m = Math.max(n, Math.round(max));
  let out = '';
  for (let i = 0; i < m; i += 1) {
    out += colorSvg(i < n ? 'star' : 'star_empty', size, 'ui-star');
  }
  return `<span class="ui-stars">${out}</span>`;
}

// Replace raw emoji symbols in arbitrary strings with colorful SVG icons (safe for HTML output)
const EMOJI_TO_ICON = Object.freeze({
  '🎯': 'target', '⚡': 'bolt', '💰': 'money', '💵': 'cash', '🎈': 'blimp', '💼': 'briefcase',
  '🟢': 'dot_green', '🔴': 'dot_red', '🌟': 'sparkle', '✨': 'sparkle', '⭐': 'star',
  '🎁': 'gift', '🏆': 'trophy', '👑': 'crown', '💎': 'diamond', '🔥': 'flame',
  '⚠': 'warn', '✅': 'check', '✓': 'check', '❌': 'cross', '✕': 'cross',
  '📄': 'doc', '⛽': 'fuel', '🔧': 'wrench', '🛠': 'wrench', '🛞': 'tire', '🛢': 'oil',
  '🧽': 'wash', '☕': 'coffee', '🚕': 'taxi', '🚘': 'taxi', '🚁': 'heli', '🛫': 'heli',
  '🎡': 'wheel', '🎟': 'ticket', '🔒': 'lock', '🔓': 'unlock', '📈': 'chart', '📊': 'chart',
  '📉': 'chart_down', '🏢': 'building', '🏗': 'crane', '🏦': 'bank', '🚛': 'truck', '🚜': 'truck',
  '📣': 'megaphone', '📻': 'megaphone', '📦': 'box', '🛡': 'shield', '⚖': 'shield',
  '☀': 'sun', '🌙': 'moon', '☾': 'moon', '❄': 'snowflake', '🍂': 'leaf', '🌱': 'sprout',
  '📍': 'pin', '🎉': 'party', '❤': 'heart', '🛍': 'bag', '🏪': 'building', '🤖': 'robot',
  '⏱': 'clock', '⏳': 'hourglass', '🚀': 'rocket', '🗺': 'map', '📐': 'map', '👥': 'users',
  '👤': 'users', '🔨': 'hammer', '💳': 'card', '✎': 'pen', '✒': 'pen', '🏷': 'tag',
  '🏭': 'factory', '🏙': 'city', '🌆': 'city', '🛣': 'map', '📡': 'radar', '🏥': 'med',
  '🥐': 'cookie', '🍰': 'cake', '🧃': 'drink', '🧊': 'ice', '🥪': 'sandwich', '🍔': 'sandwich',
  '🛒': 'bag', '🧱': 'crane', '🎓': 'shield', '📺': 'building', '⛵': 'blimp', '🚉': 'building',
  '🏡': 'building', '🌴': 'sprout', '🗽': 'city', '🗼': 'city', '🌧': 'wash', '🏟': 'trophy',
  '🔬': 'sparkle', '💤': 'moon', '👆': 'target', '🌍': 'map', '★': 'star', '☆': 'star_empty'
});
const EMOJI_STRIP_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B50}\u{2B55}\u{2705}\u{274C}\u{274E}\u{2753}-\u{2757}★☆]\uFE0F?/gu;

export function stripEmojis(str) {
  return String(str || '').replace(EMOJI_STRIP_RE, '').replace(/\s{2,}/g, ' ').trim();
}

export function emojizeToSvg(html, size = 14) {
  const s = String(html || '');
  if (!EMOJI_STRIP_RE.test(s)) return s;
  EMOJI_STRIP_RE.lastIndex = 0;
  return s.split(/(<option\b[^>]*>[\s\S]*?<\/option>|<[^>]+>)/gi).map((part) => {
    if (!part) return part;
    if (/^<option\b/i.test(part)) {
      return part.replace(EMOJI_STRIP_RE, '');
    }
    if (part.charCodeAt(0) === 60) {
      return part.replace(EMOJI_STRIP_RE, '');
    }
    return part.replace(EMOJI_STRIP_RE, (tok) => {
      const base = tok.replace(/\uFE0F/g, '');
      const key = EMOJI_TO_ICON[base];
      return key ? colorSvg(key, size) : '';
    });
  }).join('');
}

const SKIP_EMOJI_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'OPTION', 'INPUT', 'TITLE', 'NOSCRIPT']);
let emojiObserverInstalled = false;

function scrubEmojiSubtree(root) {
  if (!root || typeof document === 'undefined') return;
  const nodes = [];
  if (root.nodeType === 3) {
    if (root.nodeValue && EMOJI_STRIP_RE.test(root.nodeValue)) {
      EMOJI_STRIP_RE.lastIndex = 0;
      const par = root.parentElement;
      if (par && !SKIP_EMOJI_TAGS.has(par.tagName) && !par.closest('svg')) nodes.push(root);
    }
  } else if (root.nodeType === 1 && !SKIP_EMOJI_TAGS.has(root.tagName) && root.tagName !== 'svg') {
    for (const attr of ['title', 'aria-label', 'placeholder', 'alt']) {
      const v = root.getAttribute?.(attr);
      if (v && EMOJI_STRIP_RE.test(v)) {
        EMOJI_STRIP_RE.lastIndex = 0;
        root.setAttribute(attr, stripEmojis(v));
      }
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let cur;
    while ((cur = walker.nextNode())) {
      const p = cur.parentElement;
      if (!p || SKIP_EMOJI_TAGS.has(p.tagName) || p.closest('svg')) continue;
      if (cur.nodeValue && EMOJI_STRIP_RE.test(cur.nodeValue)) {
        EMOJI_STRIP_RE.lastIndex = 0;
        nodes.push(cur);
      }
    }
    for (const opt of root.querySelectorAll('option, [title], [aria-label]')) {
      if (opt.tagName === 'OPTION' && opt.textContent && EMOJI_STRIP_RE.test(opt.textContent)) {
        EMOJI_STRIP_RE.lastIndex = 0;
        opt.textContent = stripEmojis(opt.textContent);
      }
      for (const attr of ['title', 'aria-label', 'placeholder', 'alt']) {
        const v = opt.getAttribute?.(attr);
        if (v && EMOJI_STRIP_RE.test(v)) {
          EMOJI_STRIP_RE.lastIndex = 0;
          opt.setAttribute(attr, stripEmojis(v));
        }
      }
    }
  }
  for (const tn of nodes) {
    const txt = tn.nodeValue;
    if (!txt || !tn.parentNode) continue;
    const html = emojizeToSvg(txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), 14);
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    tn.parentNode.replaceChild(tpl.content, tn);
  }
}

export function installEmojiSvgObserver() {
  if (emojiObserverInstalled || typeof MutationObserver === 'undefined' || !document.body) return;
  emojiObserverInstalled = true;
  scrubEmojiSubtree(document.body);
  const obs = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') scrubEmojiSubtree(m.target);
      else if (m.type === 'attributes') {
        const v = m.target.getAttribute?.(m.attributeName);
        if (v && EMOJI_STRIP_RE.test(v)) {
          EMOJI_STRIP_RE.lastIndex = 0;
          m.target.setAttribute(m.attributeName, stripEmojis(v));
        }
      } else {
        for (const n of m.addedNodes) scrubEmojiSubtree(n);
      }
    }
  });
  obs.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'placeholder', 'alt']
  });
}
