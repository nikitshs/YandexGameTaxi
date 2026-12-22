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
