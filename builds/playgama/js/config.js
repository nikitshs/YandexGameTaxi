// js/config.js
// Global Western Edition configuration: fast 90s dopamine loop, USD scale, 6 world cities, Western fleet & Balanced Sim

export const CONFIG = Object.freeze({
  SAVE_VERSION: 5,
  STORAGE_KEY: 'taxi_empire_global_save_v1',
  LEGACY_STORAGE_KEY: 'taxi_park_tycoon_save_v3',
  LEADERBOARD_NAME: 'parkValuation',

  DEV_CHEATS: Object.freeze({
    ENABLED: false,
    INFINITE_BALANCE: 999999999
  }),

  NETWORK_SIM: Object.freeze({
    MAX_CATCHUP_REAL_SEC: 45,
    BG_STEP_REAL_SEC: 2.0,
    BG_REVENUE_MULT: 0.8,
    BG_FINE_MULT: 0.4,
    BG_BREAK_MULT: 0.4,
    PASSIVE_BANK_INTERVAL_HOURS: 1.0,
    BG_CRITICAL_TOAST_COOLDOWN_MS: 90000,
    CITY_SYNERGY_BONUS_PER_CITY: 0.06
  }),

  SIMULATION: Object.freeze({
    FIXED_DT_MS: 100,
    FIXED_DT_SEC: 0.1,
    MAX_FRAME_DT_MS: 1000,
    MAX_STEPS_PER_FRAME: 40,
    SPEED_MULTIPLIERS: Object.freeze([1, 2, 4]),
    FIXED_STEP_MS: 1000 / 30,
    MAX_FRAME_DELTA_MS: 250,
    BASE_REAL_SEC_PER_GAME_HOUR: 10.5,
    AUTOSAVE_INTERVAL_SEC: 10,
    IDLE_DIRECTOR_PENALTY_ENABLED: false,
    FIRST_INTERSTITIAL_DELAY_MS: 240000, // 4 min strict minimum before 1st interstitial
    INTERSTITIAL_COOLDOWN_MS: 180000     // platform interstitial reference
  }),

  INITIAL: Object.freeze({
    MONEY: 1150,
    PARK_RATING: 5.0,
    NOVICE_TRIPS_COUNT: 6,
    RATING_WINDOW_SIZE: 40,
    START_DAY: 1,
    START_SEASON_INDEX: 0,
    START_MINUTE_OF_DAY: 660, // 11:00 AM bright sunny start
    CAR: Object.freeze({
      modelKey: 'econ_crown_cab',
      nameRu: 'Жёлтое такси Crown',
      nameEn: 'Crown Yellow Cab',
      carClass: 'economy',
      engine: 90,
      suspension: 90,
      fuel: 88,
      cleanliness: 94,
      tireType: 'summer',
      tireCondition: 90,
      mileage: 24500,
      isUsed: false,
      hasHiddenDefect: false,
      purchasePrice: 550
    }),
    PLAYER_DRIVER: Object.freeze({
      id: 'player',
      nameRu: 'Алекс Мерсер',
      nameEn: 'Alex Mercer',
      skill: 3,
      politeness: 4,
      speed: 3
    })
  }),

  TIME: Object.freeze({
    REAL_SECONDS_PER_GAME_HOUR: 10.5,
    MINUTES_PER_HOUR: 60,
    HOURS_PER_DAY: 24,
    MINUTES_PER_DAY: 1440,
    GAME_MINUTES_PER_REAL_SEC: 60 / 10.5,
    DAYS_PER_SEASON: 4,
    SKY_KEYFRAMES: Object.freeze([
      { hour: 0, skyTop: '#0d1832', skyBottom: '#192a4f', sunIntensity: 0.24, ambientIntensity: 0.34, streetLights: true },
      { hour: 5, skyTop: '#243a68', skyBottom: '#5a6f9c', sunIntensity: 0.42, ambientIntensity: 0.46, streetLights: true },
      { hour: 7, skyTop: '#6da2dc', skyBottom: '#ffd19c', sunIntensity: 1.15, ambientIntensity: 0.72, streetLights: false },
      { hour: 12, skyTop: '#6cb2f2', skyBottom: '#dcf0ff', sunIntensity: 1.56, ambientIntensity: 0.94, streetLights: false },
      { hour: 18, skyTop: '#694b86', skyBottom: '#ff9b62', sunIntensity: 1.04, ambientIntensity: 0.56, streetLights: false },
      { hour: 21, skyTop: '#111e3c', skyBottom: '#1d325c', sunIntensity: 0.28, ambientIntensity: 0.36, streetLights: true },
      { hour: 24, skyTop: '#0d1832', skyBottom: '#192a4f', sunIntensity: 0.24, ambientIntensity: 0.34, streetLights: true }
    ]),
    SEASONS: Object.freeze([
      {
        id: 'spring', index: 0, ru: 'Весна', en: 'Spring', shortRu: 'ВЕС', shortEn: 'SPR',
        weatherRu: 'переменная облачность', weatherEn: 'partly cloudy', icon: '🌱', days: 4, requiredTire: 'summer',
        requiresWinterTires: false, dirtMultiplier: 1.0, fuelMultiplier: 1.0, tireWearMultiplier: 1.0,
        demandMultiplier: 1.05, distanceMultiplier: 1.0, wearMult: 1.0, demandMult: 1.05, dirtMult: 1.0,
        groundColorDay: '#6d8b58', groundColorNight: '#1d2b1f', fogDay: '#c7d8c9', fogNight: '#111927',
        skyHex: '#243a5a', fogHex: '#182438'
      },
      {
        id: 'summer', index: 1, ru: 'Лето', en: 'Summer', shortRu: 'ЛЕТ', shortEn: 'SUM',
        weatherRu: 'солнечно', weatherEn: 'sunny', icon: '☀️', days: 4, requiredTire: 'summer',
        requiresWinterTires: false, dirtMultiplier: 0.85, fuelMultiplier: 1.0, tireWearMultiplier: 0.92,
        demandMultiplier: 1.15, distanceMultiplier: 0.90, wearMult: 0.92, demandMult: 1.15, dirtMult: 0.85,
        groundColorDay: '#769c48', groundColorNight: '#1f2e1a', fogDay: '#cfe4f5', fogNight: '#101827',
        skyHex: '#2c4d7a', fogHex: '#1c314e'
      },
      {
        id: 'autumn', index: 2, ru: 'Осень', en: 'Autumn', shortRu: 'ОСЕ', shortEn: 'AUT',
        weatherRu: 'дождь и слякоть', weatherEn: 'rain & sleet', icon: '🍂', days: 4, requiredTire: 'winter',
        requiresWinterTires: true, dirtMultiplier: 1.35, fuelMultiplier: 1.05, tireWearMultiplier: 1.08,
        demandMultiplier: 1.12, distanceMultiplier: 1.0, wearMult: 1.08, demandMult: 1.10, dirtMult: 1.35,
        groundColorDay: '#8e7347', groundColorNight: '#292117', fogDay: '#cbd2d9', fogNight: '#131a26',
        skyHex: '#253146', fogHex: '#171f2e'
      },
      {
        id: 'winter', index: 3, ru: 'Зима', en: 'Winter', shortRu: 'ЗИМ', shortEn: 'WIN',
        weatherRu: 'снег и гололёд', weatherEn: 'snow & ice', icon: '❄️', days: 4, requiredTire: 'winter',
        requiresWinterTires: true, dirtMultiplier: 1.45, fuelMultiplier: 1.16, tireWearMultiplier: 1.18,
        demandMultiplier: 1.28, distanceMultiplier: 1.05, wearMult: 1.18, demandMult: 1.24, dirtMult: 1.45,
        groundColorDay: '#dde5ec', groundColorNight: '#2d3b4e', fogDay: '#dfe7ef', fogNight: '#152033',
        skyHex: '#293952', fogHex: '#1b2638'
      }
    ]),
    PERIODS: Object.freeze([
      { id: 'morning_rush', ru: 'Утренний час пик', en: 'Morning Rush', startHour: 7, endHour: 10, startMin: 420, endMin: 600, demandMultiplier: 1.45, fareMultiplier: 1.18, unpleasantChanceMultiplier: 1.0, demandMult: 1.32, fareMult: 1.18 },
      { id: 'midday', ru: 'Дневной трафик', en: 'Midday Cruise', startHour: 10, endHour: 17, startMin: 600, endMin: 1020, demandMultiplier: 1.08, fareMultiplier: 1.0, unpleasantChanceMultiplier: 0.9, demandMult: 1.02, fareMult: 1.0 },
      { id: 'evening_rush', ru: 'Вечерний час пик', en: 'Evening Rush', startHour: 17, endHour: 21, startMin: 1020, endMin: 1260, demandMultiplier: 1.60, fareMultiplier: 1.25, unpleasantChanceMultiplier: 1.0, demandMult: 1.45, fareMult: 1.28 },
      { id: 'night_shift', ru: 'Вечерний город', en: 'Nightlife', startHour: 21, endHour: 24, startMin: 1260, endMin: 1440, demandMultiplier: 1.15, fareMultiplier: 1.32, unpleasantChanceMultiplier: 1.2, demandMult: 0.85, fareMult: 1.36 },
      { id: 'late_night', ru: 'Глубокая ночь', en: 'Late Night', startHour: 0, endHour: 7, startMin: 0, endMin: 420, demandMultiplier: 0.80, fareMultiplier: 1.38, unpleasantChanceMultiplier: 1.4, demandMult: 0.72, fareMult: 1.40 }
    ])
  }),

  WAREHOUSE: Object.freeze({
    RESOURCES: Object.freeze({
      fuel: { id: 'fuel', group: 'fuel', ru: 'Бензин АИ-95', en: 'Regular Gas', unitRu: 'л', unitEn: 'gal', baseCap: 400, start: 180, unitCost: 1.1, color: '#22c55e', tankLitersPerCar: 18 },
      energy: { id: 'energy', group: 'fuel', ru: 'Электрозарядка', en: 'EV Supercharge', unitRu: 'кВт·ч', unitEn: 'kWh', baseCap: 350, start: 160, unitCost: 0.45, color: '#a855f7', kwhPerCar: 65 },
      chem: { id: 'chem', group: 'service', ru: 'Автошампунь и воск', en: 'Wash & Wax', unitRu: 'л', unitEn: 'gal', baseCap: 80, start: 30, unitCost: 2.2, color: '#0ea5e9', perWash: 3.5 },
      parts: { id: 'parts', group: 'service', ru: 'Запчасти СТО', en: 'Service Parts', unitRu: 'шт.', unitEn: 'pcs', baseCap: 45, start: 18, unitCost: 8.5, color: '#f59e0b', perMaint: 2, perRepair: 5 },
      oil: { id: 'oil', group: 'service', ru: 'Моторное масло', en: 'Motor Oil', unitRu: 'л', unitEn: 'qt', baseCap: 60, start: 24, unitCost: 3.6, color: '#eab308', perMaint: 3.0, perRepair: 4.5 },
      tires: { id: 'tires', group: 'service', ru: 'Сезонные шины', en: 'Season Tires', unitRu: 'компл.', unitEn: 'sets', baseCap: 20, start: 8, unitCost: 42.0, color: '#64748b', perChange: 1 },
      provisions: { id: 'provisions', group: 'service', ru: 'Снеки и кофе', en: 'Diner Snacks', unitRu: 'кор.', unitEn: 'box', baseCap: 120, start: 40, unitCost: 1.8, color: '#fb7185', perSale: 1.8 }
    }),
    BATCHES: Object.freeze([
      { id: 'small', ru: 'Быстро (25%)', en: 'Quick (25%)', fillRatio: 0.25, discount: 0.0, deliverySec: 6 },
      { id: 'medium', ru: 'Опт (55%, −8%)', en: 'Bulk (55%, −8%)', fillRatio: 0.55, discount: 0.08, deliverySec: 9 },
      { id: 'full', ru: 'Макс (−15%)', en: 'Max (−15%)', fillRatio: 1.0, discount: 0.15, deliverySec: 12 }
    ]),
    SUPPLIER_TIERS: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', costMult: 0.82, deliveryMult: 1.25, wearMult: 1.12, ratingBonus: -0.05, qualityScore: 0.72, descRu: '−18% цена, едет дольше', descEn: '−18% cost, +12% wear' },
      standard: { id: 'standard', ru: 'Стандарт', en: 'Standard', costMult: 1.0, deliveryMult: 1.0, wearMult: 1.0, ratingBonus: 0.0, qualityScore: 1.0, descRu: 'Оригинальный поставщик', descEn: 'Balanced OEM price & spec' },
      premium: { id: 'premium', ru: 'Премиум', en: 'Premium', costMult: 1.25, deliveryMult: 0.8, wearMult: 0.85, ratingBonus: 0.12, qualityScore: 1.25, descRu: 'Быстрый грузовик, −15% износ', descEn: 'Faster truck, −15% wear & +0.12★' }
    }),
    BUILDING_HOURLY_DRAIN: Object.freeze({
      energyPerActiveBuilding: 0.8,
      provisionsPerCafeHour: 1.8,
      oilPerWorkshopHour: 0.22
    }),
    STORAGE_UPGRADES: Object.freeze({
      MAX_LEVEL: 5,
      CAPACITY_MULTS: Object.freeze([1.0, 1.0, 1.55, 2.25, 3.2, 4.5]),
      BASE_COSTS: Object.freeze({
        fuel: 420,
        energy: 380,
        chem: 320,
        parts: 460,
        oil: 340,
        tires: 440,
        provisions: 300
      }),
      COST_MULT: 1.75
    })
  }),

  MARKET: Object.freeze({
    DRIFT_INTERVAL_HOURS: 6,
    EVENT_MIN_GAP_HOURS: 32,
    EVENT_MAX_GAP_HOURS: 52,
    FIRST_EVENT_HOURS: 14,
    EVENT_BANNER_DURATION_SEC: 12,
    LOCAL_EVENT_COOLDOWN_MIN_H: 18,
    LOCAL_EVENT_COOLDOWN_MAX_H: 30,
    TARIFF_MIN_OFFSET: -25,
    TARIFF_MAX_OFFSET: 65,
    EVENTS: Object.freeze([
      {
        id: 'import_fuel_surge',
        kind: 'crisis',
        durationHours: 18,
        ru: 'Скачок цен на бензин и запчасти',
        en: 'Gas & Parts Surge',
        descRu: 'Бензин +45%, масло +25%. Конкуренты подняли тарифы (+28%).',
        descEn: 'Gas +45%, oil +25%. Rivals raised fares (+28%).',
        resourceMults: { fuel: 1.45, oil: 1.25, parts: 1.2 },
        competitorShiftPct: 28,
        demandShift: 0.10
      },
      {
        id: 'ev_subsidy_boom',
        kind: 'deal',
        durationHours: 20,
        ru: 'Субсидии на электротранспорт',
        en: 'Green EV Subsidy',
        descRu: 'Зарядка −30%, шины −18%! Бум заказов на электрокары.',
        descEn: 'Supercharge −30%, Tires −18%! EV demand surge.',
        resourceMults: { energy: 0.70, tires: 0.82 },
        competitorShiftPct: 10,
        demandShift: 0.22
      },
      {
        id: 'city_festival',
        kind: 'boom',
        durationHours: 16,
        ru: 'Крупный музыкальный фестиваль',
        en: 'Mega Music Festival',
        descRu: 'Взлёт спроса по всему городу (+35%) и повышенные тарифы!',
        descEn: 'Massive festival crowds (+35% demand, +22% rival fares)!',
        resourceMults: { provisions: 1.25 },
        competitorShiftPct: 22,
        demandShift: 0.35
      },
      {
        id: 'supply_discount',
        kind: 'deal',
        durationHours: 18,
        ru: 'Оптовая распродажа расходников',
        en: 'Wholesale Supply Sale',
        descRu: 'Скидка −28% на все позиции склада!',
        descEn: 'Depot bulk sale: −28% off all fleet supplies!',
        resourceMults: { fuel: 0.72, parts: 0.72, oil: 0.72, chem: 0.72, tires: 0.72 },
        competitorShiftPct: 0,
        demandShift: 0.08
      }
    ]),
    LOCAL_EVENTS: Object.freeze([
      {
        id: 'sudden_rain',
        kind: 'boom',
        icon: '🌧️',
        durationHours: 5,
        ru: 'Ливень в час пик',
        en: 'Heavy Local Rainstorm',
        descRu: 'Спрос +32%, тарифы +15% по всему городу.',
        descEn: 'Ride demand +32%, rival fares +15%, faster dirt buildup.',
        resourceMults: { chem: 1.12 },
        competitorMult: 1.15,
        demandMult: 1.32
      },
      {
        id: 'stadium_match',
        kind: 'boom',
        icon: '🏟️',
        durationHours: 4.5,
        ru: 'Конец матча на стадионе',
        en: 'Stadium Match Ending',
        descRu: 'Болельщики ищут такси: спрос +42%, Комфорт +30%!',
        descEn: 'Surge after match: demand +42%, market rates +18%.',
        resourceMults: {},
        competitorMult: 1.18,
        demandMult: 1.42,
        classDemandMult: { comfort: 1.3, comfort_plus: 1.3 }
      },
      {
        id: 'local_fuel_promo',
        kind: 'deal',
        icon: '⛽',
        durationHours: 6,
        ru: 'Скидка на топливо и масло',
        en: 'Local Depot Fuel Promo',
        descRu: 'Бензин −24% и масло −15% на 6 часов!',
        descEn: 'Gas −24% & oil −15% for 6 hours! Great time to stock up.',
        resourceMults: { fuel: 0.76, oil: 0.85 },
        competitorMult: 0.94,
        demandMult: 1.05
      },
      {
        id: 'tech_conference',
        kind: 'boom',
        icon: '💼',
        durationHours: 6,
        ru: 'Деловой бизнес-форум',
        en: 'Downtown Business Summit',
        descRu: 'Спрос на VIP и EV +38%, тарифы +20%!',
        descEn: 'VIP & EV surge +38%, executive fares +20%.',
        resourceMults: {},
        competitorMult: 1.20,
        demandMult: 1.26,
        classDemandMult: { business: 1.38, electro: 1.35 }
      }
    ])
  }),

  STATION_BREAKDOWN: Object.freeze({
    MIN_TOTAL_SERVICES: 15,
    MIN_USES_BEFORE_BREAK: 35,
    MIN_USES_BEFORE_RISK: 35,
    MAX_USES_GUARANTEED: 55,
    BASE_CHANCE_AT_MIN: 0.06,
    STEP_CHANCE: 0.05
  }),

  BUILDING_EVENTS: Object.freeze({
    MAX_ACTIVE: 1,
    INITIAL_DELAY_REAL_SEC: 180,
    MIN_GAP_REAL_SEC: 240,
    MAX_GAP_REAL_SEC: 360
  }),

  CONSTRUCTION_AD_SKIP: Object.freeze({
    SHORT_MAX_SEC: 180,
    MEDIUM_MAX_SEC: 600,
    MAX_ADS: 3
  }),

  LAND_SECTORS: Object.freeze({
    west_roadside: {
      id: 'west_roadside',
      ru: 'Западный бульвар',
      en: 'West Boulevard',
      descRu: 'Коммерческая линия у трассы (2 придорожных слота).',
      descEn: 'Highway-facing commercial frontage (2 roadside slots).',
      cost: 1400,
      slotType: 'roadside',
      bounds: { cx: -24.5, cz: 17.2, w: 20.4, d: 8.6 },
      slotIds: ['slot_rw_1', 'slot_rw_2']
    },
    east_roadside: {
      id: 'east_roadside',
      ru: 'Восточный бульвар',
      en: 'East Boulevard',
      descRu: 'Восточный выезд к клиентам (2 придорожных слота).',
      descEn: 'East exit frontage with customer bays (2 roadside slots).',
      cost: 1900,
      slotType: 'roadside',
      bounds: { cx: 24.5, cz: 17.2, w: 20.4, d: 8.6 },
      slotIds: ['slot_re_1', 'slot_re_2']
    },
    north_courtyard: {
      id: 'north_courtyard',
      ru: 'Северный двор',
      en: 'North Yard',
      descRu: 'Просторная база (3 слота под Штаб, Кафе и Академию).',
      descEn: 'Spacious compound sector (3 courtyard slots for HQ, Diner & Academy).',
      cost: 2200,
      slotType: 'courtyard',
      bounds: { cx: 0.0, cz: -28.0, w: 38.0, d: 11.4 },
      slotIds: ['slot_nc_1', 'slot_nc_2', 'slot_nc_3']
    },
    west_industrial: {
      id: 'west_industrial',
      ru: 'Западное крыло',
      en: 'West Wing',
      descRu: 'Западная сервисная зона с подъездом (3 крупных слота).',
      descEn: 'Western service wing with dedicated road (3 large slots).',
      cost: 2900,
      slotType: 'courtyard',
      bounds: { cx: -39.0, cz: -5.5, w: 11.4, d: 33.4 },
      slotIds: ['slot_wi_1', 'slot_wi_2', 'slot_wi_3']
    },
    east_industrial: {
      id: 'east_industrial',
      ru: 'Восточное крыло',
      en: 'East Wing',
      descRu: 'Восточная техзона под шиномонтаж и VIP-площадку (2 слота).',
      descEn: 'Eastern tech wing for tire & VIP expansion (2 large slots).',
      cost: 3500,
      slotType: 'courtyard',
      bounds: { cx: 39.0, cz: -5.5, w: 11.4, d: 33.4 },
      slotIds: ['slot_ei_1', 'slot_ei_2']
    }
  }),

  BUILD_SLOTS: Object.freeze({
    slot_rw_1: { id: 'slot_rw_1', sectorId: 'west_roadside', slotType: 'roadside', lotCost: 350, x: -29.6, z: 16.8, yaw: 0, ru: 'Зап. бульвар №1', en: 'Blvd West #1' },
    slot_rw_2: { id: 'slot_rw_2', sectorId: 'west_roadside', slotType: 'roadside', lotCost: 450, x: -19.4, z: 16.8, yaw: 0, ru: 'Зап. бульвар №2', en: 'Blvd West #2' },
    slot_re_1: { id: 'slot_re_1', sectorId: 'east_roadside', slotType: 'roadside', lotCost: 400, x: 19.4, z: 16.8, yaw: 0, ru: 'Вост. бульвар №1', en: 'Blvd East #1' },
    slot_re_2: { id: 'slot_re_2', sectorId: 'east_roadside', slotType: 'roadside', lotCost: 500, x: 29.6, z: 16.8, yaw: 0, ru: 'Вост. бульвар №2', en: 'Blvd East #2' },
    slot_nc_1: { id: 'slot_nc_1', sectorId: 'north_courtyard', slotType: 'courtyard', lotCost: 320, x: -13.0, z: -28.2, yaw: 0, ru: 'Северный участок №1', en: 'North Lot #1' },
    slot_nc_2: { id: 'slot_nc_2', sectorId: 'north_courtyard', slotType: 'courtyard', lotCost: 420, x: 0.0, z: -28.2, yaw: 0, ru: 'Северный участок №2', en: 'North Lot #2' },
    slot_nc_3: { id: 'slot_nc_3', sectorId: 'north_courtyard', slotType: 'courtyard', lotCost: 560, x: 13.0, z: -28.2, yaw: 0, ru: 'Северный участок №3', en: 'North Lot #3' },
    slot_wi_1: { id: 'slot_wi_1', sectorId: 'west_industrial', slotType: 'courtyard', lotCost: 650, x: -39.2, z: -16.5, yaw: Math.PI / 2, ru: 'Западный участок №1', en: 'West Lot #1' },
    slot_wi_2: { id: 'slot_wi_2', sectorId: 'west_industrial', slotType: 'courtyard', lotCost: 750, x: -39.2, z: -5.5, yaw: Math.PI / 2, ru: 'Западный участок №2', en: 'West Lot #2' },
    slot_wi_3: { id: 'slot_wi_3', sectorId: 'west_industrial', slotType: 'courtyard', lotCost: 850, x: -39.2, z: 5.5, yaw: Math.PI / 2, ru: 'Западный участок №3', en: 'West Lot #3' },
    slot_ei_1: { id: 'slot_ei_1', sectorId: 'east_industrial', slotType: 'courtyard', lotCost: 800, x: 39.2, z: -13.2, yaw: -Math.PI / 2, ru: 'Восточный участок №1', en: 'East Lot #1' },
    slot_ei_2: { id: 'slot_ei_2', sectorId: 'east_industrial', slotType: 'courtyard', lotCost: 900, x: 39.2, z: 1.8, yaw: -Math.PI / 2, ru: 'Восточный участок №2', en: 'East Lot #2' },
    slot_city_nw: { id: 'slot_city_nw', sectorId: 'west_industrial', slotType: 'street', lotCost: 1100, x: -60.6, z: -24.0, yaw: Math.PI / 2, ru: 'Зап. авеню (Север)', en: 'West Ave North' },
    slot_city_sw: { id: 'slot_city_sw', sectorId: 'west_industrial', slotType: 'street', lotCost: 1200, x: -60.6, z: 11.0, yaw: Math.PI / 2, ru: 'Зап. авеню (Юг)', en: 'West Ave South' },
    slot_city_ne: { id: 'slot_city_ne', sectorId: 'east_industrial', slotType: 'street', lotCost: 1150, x: 60.6, z: -24.0, yaw: -Math.PI / 2, ru: 'Вост. авеню (Север)', en: 'East Ave North' },
    slot_city_se: { id: 'slot_city_se', sectorId: 'east_industrial', slotType: 'street', lotCost: 1300, x: 60.6, z: 11.0, yaw: -Math.PI / 2, ru: 'Вост. авеню (Юг)', en: 'East Ave South' },
    slot_city_n1: { id: 'slot_city_n1', sectorId: 'north_courtyard', slotType: 'street', lotCost: 1450, x: -18.0, z: -50.4, yaw: 0, ru: 'Главная ул. (Север) №1', en: 'Main St North #1' },
    slot_city_n2: { id: 'slot_city_n2', sectorId: 'north_courtyard', slotType: 'street', lotCost: 1650, x: 18.0, z: -50.4, yaw: 0, ru: 'Главная ул. (Север) №2', en: 'Main St North #2' },
    slot_across_fuel: { id: 'slot_across_fuel', sectorId: null, slotType: 'across_road', lotCost: 0, x: 18.0, z: 41.5, yaw: Math.PI, ru: 'АЗС у трассы', en: 'Highway Gas' },
    slot_infl_west: { id: 'slot_infl_west', sectorId: null, slotType: 'inflatable', lotCost: 0, x: -14.8, z: 19.8, yaw: 0, ru: 'Западная промо-точка', en: 'West Promo Spot' },
    slot_infl_east: { id: 'slot_infl_east', sectorId: null, slotType: 'inflatable', lotCost: 0, x: 14.8, z: 19.8, yaw: 0, ru: 'Восточная промо-точка', en: 'East Promo Spot' },
    slot_infl_across: { id: 'slot_infl_across', sectorId: null, slotType: 'inflatable', lotCost: 0, x: 7.4, z: 36.6, yaw: Math.PI, ru: 'Промо-точка у АЗС', en: 'Gas Promo Spot' }
  }),

  PLOT_OPS: Object.freeze({
    CAFE_REFILL_COST_PER_PCT: 2.5,
    CAFE_DRAIN_PER_DRIVER_HOUR: 1.8,
    CAFE_RAISE_REDUCTION: 0.55,
    DEPOT_SELL_FACTOR: 0.88,
    PROMO_MODES: Object.freeze([
      { id: 'balanced', ru: 'Баланс', en: 'Balanced' },
      { id: 'economy', ru: 'Эконом +', en: 'Economy +' },
      { id: 'comfort', ru: 'Комфорт +', en: 'Comfort +' },
      { id: 'electro', ru: 'Электро EV +', en: 'Electro EV +' },
      { id: 'business', ru: 'VIP Бизнес +', en: 'VIP Biz +' }
    ]),
    TENDER_TEMPLATES: Object.freeze([
      { id: 't_corp_econ', targetClass: 'any', count: 4, hours: 14, reward: 480, ru: 'Горзаказ: 4 любых рейса за 14ч', en: 'City Contract: 4 any trips in 14h' },
      { id: 't_corp_comf', targetClass: 'comfort', count: 4, hours: 16, reward: 850, ru: 'Контракт с отелем: 4 Комфорта за 16ч', en: 'Hotel Deal: 4 Comfort rides in 16h' },
      { id: 't_corp_ev', targetClass: 'electro', count: 4, hours: 16, reward: 1100, ru: 'Эко-квота: 4 EV-рейса за 16ч', en: 'Green Pledge: 4 EV trips in 16h' },
      { id: 't_corp_biz', targetClass: 'business', count: 3, hours: 18, reward: 1650, ru: 'VIP-саммит: 3 Бизнес-рейса за 18ч', en: 'VIP Summit: 3 Business rides in 18h' }
    ])
  }),

  RAISE_DEMANDS: Object.freeze({
    MIN_DAY: 999,
    MIN_TRIPS: 999999,
    CHECK_INTERVAL_SEC: 9999,
    TIMER_SEC: 45,
    RAISE_MIN_PCT: 8,
    RAISE_MAX_PCT: 12,
    MAX_ACTIVE: 0
  }),

  // 16 buildings scaled cleanly for Tier 1..6 and 90-second early dopamine
  ZONES: Object.freeze({
    parking_canopy: {
      id: 'parking_canopy',
      placement: 'core',
      startLevel: 1,
      maxLevel: 4,
      ru: 'Главный бокс и гараж',
      en: 'Taxi Terminal',
      descRu: 'Крытые места таксопарка (3 → 6 → 10 → 14 мест).',
      descEn: 'Covered fleet terminal & dispatch bays (3 → 6 → 10 → 14 bays).',
      levelVisualRu: ['', 'Concrete apron & 3 bays', 'LED arched terminal (6 bays)', 'Two-row skybridge (10 bays)', 'Flagship solar hub (14 bays)'],
      levelVisualEn: ['', 'Concrete apron & steel canopy (3 bays)', 'LED-lit arched gallery (6 bays)', 'Two-row skybridge hub (10 bays)', 'Solar flagship terminal (14 bays)'],
      costs: [0, 650, 2400, 7500],
      buildSec: [0, 35, 95, 195],
      baysByLevel: [0, 3, 6, 10, 14],
      consumableMult: [1, 1.0, 1.0, 1.0, 1.0]
    },
    fuel_station: {
      id: 'fuel_station',
      placement: 'core',
      staffRole: 'fueler',
      startLevel: 1,
      maxLevel: 3,
      ru: 'АЗС и Электрозарядка',
      en: 'Gas & EV Hub',
      descRu: 'Заправка и EV-станция. Больше колонок и −10%/−20% расхода.',
      descEn: 'Fuel & EV bay. Upgrades add pumps & cut resource drain (−10%/−20%).',
      levelVisualRu: ['', 'Single pump bay', 'Twin pump canopy', '3-bay EV Superhub'],
      levelVisualEn: ['', 'Single pump island & tank', 'Twin pump canopy & lounge', '3-bay EV Supercharger hub'],
      costs: [0, 520, 1900],
      buildSec: [0, 40, 110],
      baysByLevel: [0, 1, 2, 3],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },
    car_wash: {
      id: 'car_wash',
      placement: 'core',
      staffRole: 'washer',
      startLevel: 1,
      maxLevel: 3,
      ru: 'Автомойка',
      en: 'Auto Car Wash',
      descRu: 'Экспресс-мойка. Апгрейд добавляет тоннель и экономит шампунь.',
      descEn: 'Express wash bay. Upgrades add glass tunnel, twin bay & save foam.',
      levelVisualRu: ['', 'Open wash arch', 'Glass wash tunnel', 'Twin turbo dryers'],
      levelVisualEn: ['', 'Open pressure wash arch', 'Enclosed glass tunnel', 'Twin turbo wash center'],
      costs: [0, 420, 1600],
      buildSec: [0, 35, 95],
      baysByLevel: [0, 1, 1, 2],
      consumableMult: [1, 1.0, 0.88, 0.78]
    },
    workshop: {
      id: 'workshop',
      placement: 'core',
      staffRole: 'mechanic',
      startLevel: 1,
      maxLevel: 3,
      ru: 'Автосервис СТО',
      en: 'Auto Service Bay',
      descRu: 'ТО и ремонт. На 2 ур. — двойной подъёмник и сканер Б/У авто.',
      descEn: 'Tune-ups & repairs. Lvl 2: twin lifts & scanner. Lvl 3: parts saver.',
      levelVisualRu: ['', 'Open lift rack', 'Twin steel garage', 'Glass diagnostic hub'],
      levelVisualEn: ['', 'Open service lift rack', 'Twin-door steel garage', 'Diagnostic tech center'],
      costs: [0, 580, 2100],
      buildSec: [0, 45, 120],
      baysByLevel: [0, 1, 2, 2],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },

    promo_plaza: {
      id: 'promo_plaza',
      emoji: '📣',
      minCityTier: 2,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Медиа-пилон',
      en: 'Media Pylon',
      descRu: '+15%..+45% спроса с улицы и рост тарифа.',
      descEn: '+15%..+45% street ride demand & tariff focus.',
      levelVisualRu: ['Plot', 'LED Pylon', 'Media Arch', 'Tri-sided Beacon'],
      levelVisualEn: ['Plot', 'LED tariff pylon', 'Twin media arch', 'Tri-sided LED beacon'],
      costs: [950, 2200, 5200],
      buildSec: [35, 90, 180],
      demandBonus: [0.0, 0.15, 0.28, 0.45]
    },
    roadside_fuel: {
      id: 'roadside_fuel',
      emoji: '⛽',
      minCityTier: 1,
      placement: 'across_road',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Трассовая АЗС-плаза',
      en: 'Highway Gas Plaza',
      descRu: 'Заправляет проезжающие авто за стабильный пассивный доход.',
      descEn: 'Refuels passing traffic from warehouse for steady passive cash.',
      levelVisualRu: ['Across street', '2-pump plaza', '3-lane plaza', 'Flagship EV plaza'],
      levelVisualEn: ['Across street', '2-pump island & shop', '3 lanes & 4 pumps', 'Flagship EV plaza'],
      costs: [750, 1800, 4200],
      buildSec: [35, 90, 185],
      clientsPerHour: [0, 4.5, 7.5, 11.0],
      markupMult: [1.0, 1.50, 1.65, 1.85]
    },
    roadside_market: {
      id: 'roadside_market',
      emoji: '🏪',
      minCityTier: 1,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Автокофейня',
      en: 'Drive-Thru Coffee',
      descRu: 'Продаёт кофе и снеки водителям для быстрой выручки.',
      descEn: 'Sells coffee & snacks to passing commuters for steady cash.',
      levelVisualRu: ['Roadside', 'Coffee kiosk', 'Patio market', '2F food hub'],
      levelVisualEn: ['Roadside', 'Express coffee kiosk', 'Patio market', '2F food hub'],
      costs: [620, 1500, 3600],
      buildSec: [30, 80, 165],
      clientsPerHour: [0, 4.8, 7.8, 11.5],
      markupMult: [1.0, 1.95, 2.2, 2.5]
    },
    car_showroom: {
      id: 'car_showroom',
      emoji: '🚘',
      minCityTier: 3,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Автосалон-дилер',
      en: 'Auto Showroom',
      descRu: 'Скидка −6% / −11% / −16% на покупку всех машин в парк.',
      descEn: '−6% / −11% / −16% discount on all fleet car purchases.',
      levelVisualRu: ['Roadside', 'Display podium', 'Twin showroom', 'Glass auto hub'],
      levelVisualEn: ['Roadside', 'Display podium', 'Twin showroom', 'Two-story glass hub'],
      costs: [1600, 3600, 8200],
      buildSec: [50, 130, 260],
      discountByLevel: [0, 0.06, 0.11, 0.16]
    },
    driver_cafe: {
      id: 'driver_cafe',
      emoji: '☕',
      minCityTier: 1,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Столовая водителей',
      en: 'Driver Diner',
      descRu: 'Ускоряет отдых и снижает дневные зарплаты водителей.',
      descEn: 'Recharges driver stamina fast & lowers shift wages.',
      levelVisualRu: ['Lot', 'Diner deck', 'Lounge cafe', 'Rooftop diner'],
      levelVisualEn: ['Lot', 'Diner deck', 'Cozy lounge', 'Rooftop diner'],
      costs: [680, 1650, 3900],
      buildSec: [35, 85, 175],
      restSpeed: [1.0, 1.9, 2.4, 3.0],
      salaryDisc: [0.0, 0.08, 0.13, 0.18],
      lunchReduction: [1.0, 0.75, 0.60, 0.45]
    },
    dispatch_hub: {
      id: 'dispatch_hub',
      emoji: '📡',
      minCityTier: 1,
      placement: 'courtyard',
      staffRole: 'dispatcher',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Диспетчерская вышка',
      en: 'Dispatch Tower',
      descRu: 'Открывает авто-диспетчера, +3..+10 к очереди и VIP-заказы!',
      descEn: 'Unlocks Auto-Dispatcher, +3..+10 order queue & VIP trips!',
      levelVisualRu: ['Lot', 'Dispatch office', '2F analytics', 'Radar tower'],
      levelVisualEn: ['Lot', 'Dispatch office', '2F analytics hub', 'Radar tower'],
      costs: [950, 2400, 5800],
      buildSec: [45, 115, 225],
      extraQueue: [0, 3, 6, 10],
      vipBonus: [0, 0.10, 0.18, 0.28]
    },
    logistics_depot: {
      id: 'logistics_depot',
      emoji: '📦',
      minCityTier: 2,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Солнечное депо',
      en: 'Solar Depot',
      descRu: 'Склад ×1.5..×2.9 и бесплатная солнечная энергия для EV каждый час.',
      descEn: 'Storage ×1.5..×2.9, free solar kWh & surplus sell-back.',
      levelVisualRu: ['Lot', 'Solar hangar', 'Twin dock hub', 'Auto solar depot'],
      levelVisualEn: ['Lot', 'Solar hangar', 'Twin dock hub', 'Automated solar depot'],
      costs: [1400, 3200, 7400],
      buildSec: [50, 125, 250],
      capMult: [1.0, 1.5, 2.1, 2.9],
      solarKwhPerHour: [0, 12, 26, 45]
    },
    tire_center: {
      id: 'tire_center',
      emoji: '🛞',
      minCityTier: 1,
      placement: 'courtyard',
      staffRole: 'tire_master',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Шинный пит-стоп',
      en: 'Tire Pitstop',
      descRu: 'Быстрая сезонная переобувка без загрузки СТО.',
      descEn: 'Fast seasonal tire swaps without blocking repair lifts.',
      levelVisualRu: ['Lot', '1-bay tire shop', '2-bay shop', '3-bay pitstop'],
      levelVisualEn: ['Lot', '1-bay tire shop', '2-bay shop', '3-bay pitstop'],
      costs: [720, 1750, 4100],
      buildSec: [35, 90, 185],
      baysByLevel: [0, 1, 2, 3],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },
    training_academy: {
      id: 'training_academy',
      emoji: '🎓',
      minCityTier: 2,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Академия вождения',
      en: 'Pro Academy',
      descRu: '−15%..−40% риск штрафов и курсы повышения класса.',
      descEn: '−15%..−40% traffic ticket chance & driver skill courses.',
      levelVisualRu: ['Lot', 'Training pad', '2F skidpad', 'Indoor academy'],
      levelVisualEn: ['Lot', 'Training pad', '2F skidpad', 'Indoor academy'],
      costs: [1100, 2600, 5800],
      buildSec: [45, 115, 230],
      fineReduction: [0, 0.15, 0.28, 0.40],
      trainCost: [0, 220, 180, 140]
    },
    park_hq: {
      id: 'park_hq',
      emoji: '⚖️',
      minCityTier: 2,
      placement: 'courtyard',
      staffRole: 'lawyer',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Штаб и Юротдел',
      en: 'HQ & Legal Desk',
      descRu: 'Открывает юриста (−60% штрафов) и снижает содержание парка.',
      descEn: 'Unlocks Attorney (−60% tickets) & cuts fleet upkeep.',
      levelVisualRu: ['Lot', 'Legal office', '2F HQ hall', '3F corporate tower'],
      levelVisualEn: ['Lot', 'Legal office', '2F HQ hall', '3F corporate tower'],
      costs: [1200, 2800, 6400],
      buildSec: [45, 120, 240],
      penaltyReduction: [0, 0.30, 0.50, 0.70],
      extraGraceDays: [0, 0, 1, 1],
      upkeepDiscount: [0, 0.08, 0.14, 0.20]
    },
    med_station: {
      id: 'med_station',
      emoji: '🏥',
      minCityTier: 1,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Медцентр и отдых',
      en: 'Wellness Hub',
      descRu: '+15%..+40% выносливость смен и рейтинг безопасности.',
      descEn: '+15%..+40% shift stamina & safety star rating.',
      levelVisualRu: ['Lot', 'Health cabin', 'Clinic porch', '2F wellness hub'],
      levelVisualEn: ['Lot', 'Wellness pod', 'Clinic porch', '2F wellness hub'],
      costs: [850, 2000, 4600],
      buildSec: [40, 100, 200],
      staminaBonus: [0, 0.15, 0.28, 0.40],
      ratingBonus: [0, 0.08, 0.14, 0.20]
    },
    towing_depot: {
      id: 'towing_depot',
      emoji: '🚛',
      minCityTier: 1,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Эвакуатор и Логистика',
      en: 'Express Towing',
      descRu: 'Грузовики на 15..40% быстрее, меньше простоев при поломках.',
      descEn: 'Deliveries 15..40% faster & lower breakdown rating loss.',
      levelVisualRu: ['Lot', 'Tow bay', 'Twin bays', 'Recovery depot'],
      levelVisualEn: ['Lot', 'Tow bay', 'Twin bays', 'Recovery ramp depot'],
      costs: [900, 2100, 4900],
      buildSec: [40, 105, 210],
      deliverySpeedMult: [1.0, 0.85, 0.72, 0.60],
      breakdownPenaltyMult: [1.0, 0.78, 0.60, 0.45]
    },

    street_bistro: {
      id: 'street_bistro',
      emoji: '🍔',
      minCityTier: 3,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Уличная бургерная',
      en: 'Street Burger',
      descRu: 'Оживлённое кафе у дороги для прохожих и таксистов.',
      descEn: 'City avenue bistro serving residents & drivers for steady income.',
      levelVisualRu: ['Street lot', 'Burger stand', 'Corner bistro', '2F gastro bar'],
      levelVisualEn: ['Street lot', 'Burger kiosk deck', 'Corner bistro', '2F gastro bar'],
      costs: [1400, 3200, 7200],
      buildSec: [35, 90, 180],
      clientsPerHour: [0, 5.5, 9.0, 14.0],
      markupMult: [1.0, 2.05, 2.30, 2.65]
    },
    street_boutique: {
      id: 'street_boutique',
      emoji: '🛍️',
      minCityTier: 4,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Городской минимаркет',
      en: 'City Boutique',
      descRu: 'Стабильная выручка с розницы и рост спроса в районе.',
      descEn: 'Steady district retail rent + city ride demand boost.',
      levelVisualRu: ['Street lot', 'Glass boutique', 'Retail arcade', 'Neon mini-mall'],
      levelVisualEn: ['Street lot', 'Glass boutique', 'Retail arcade', 'Neon mini-mall'],
      costs: [2200, 4900, 10500],
      buildSec: [45, 115, 225],
      hourlyPassiveIncome: [0, 90, 185, 340],
      demandBonus: [0, 0.08, 0.16, 0.26]
    },
    ev_supercharger: {
      id: 'ev_supercharger',
      emoji: '⚡',
      minCityTier: 3,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Городская EV-станция',
      en: 'Public EV Hub',
      descRu: 'Публичные быстрые зарядки для городских электрокаров + СЭС.',
      descEn: 'Public street EV superchargers + free solar power for your fleet.',
      levelVisualRu: ['Street lot', '2 chargers', '4-bay EV canopy', 'Solar EV hub'],
      levelVisualEn: ['Street lot', '2 fast chargers', '4-bay EV canopy', 'Solar EV terminal'],
      costs: [2400, 5400, 12000],
      buildSec: [45, 115, 230],
      hourlyPassiveIncome: [0, 85, 170, 310],
      solarKwhPerHour: [0, 10, 20, 36]
    },
    vip_auto_spa: {
      id: 'vip_auto_spa',
      emoji: '✨',
      minCityTier: 4,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'VIP Детейлинг-спа',
      en: 'VIP Auto Spa',
      descRu: 'Доход от люкс-детейлинга и −15..−35% загрязнения машин.',
      descEn: 'Luxury detailing income + −15%/−25%/−35% fleet dirt buildup.',
      levelVisualRu: ['Street lot', 'Nano-wash bay', 'Twin studio', 'Glass VIP spa'],
      levelVisualEn: ['Street lot', 'Nano-wash box', 'Twin studio', 'Glass VIP spa'],
      costs: [3200, 7200, 16000],
      buildSec: [50, 130, 260],
      hourlyPassiveIncome: [0, 130, 260, 480],
      dirtMult: [1.0, 0.85, 0.75, 0.65]
    },
    city_billboard_hub: {
      id: 'city_billboard_hub',
      emoji: '📺',
      minCityTier: 5,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: '3D Медиа-экран',
      en: 'Mega LED Tower',
      descRu: 'Огромный 3D-экран: +18..+50% спроса и VIP-трансферов.',
      descEn: 'Giant 3D city screen: +18%/+32%/+50% demand & VIP transfers.',
      levelVisualRu: ['Street lot', 'Twin billboard', 'Corner LED screen', '3D media tower'],
      levelVisualEn: ['Street lot', 'Twin billboard', 'Corner LED screen', '3D media tower'],
      costs: [4200, 9400, 21000],
      buildSec: [55, 140, 280],
      demandBonus: [0, 0.18, 0.32, 0.50],
      vipBonus: [0, 0.05, 0.10, 0.18]
    },

    // --- 6 ICONIC CITY-EXCLUSIVE LANDMARKS ---
    farmers_bazaar: {
      id: 'farmers_bazaar',
      emoji: '🥐',
      cityOnly: 'suburbia',
      minCityTier: 1,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Закусочная Оаквуда',
      en: 'Oakwood Bakery & Diner',
      descRu: 'Эксклюзив пригорода: свежая выпечка и +12..34% сил водителям.',
      descEn: 'Oakwood Exclusive: Roadside bakery sales + +12..34% driver stamina.',
      levelVisualRu: ['Roadside', 'Brick bakery', 'Patio market', 'Fair pavilion'],
      levelVisualEn: ['Roadside', 'Brick bakery', 'Village market', 'Fair pavilion'],
      costs: [680, 1600, 3800],
      buildSec: [35, 85, 175],
      clientsPerHour: [0, 5.2, 8.6, 12.8],
      markupMult: [1.0, 2.05, 2.30, 2.60],
      staminaBonus: [0, 0.12, 0.22, 0.34]
    },
    resort_pier: {
      id: 'resort_pier',
      emoji: '⛵',
      cityOnly: 'miami',
      minCityTier: 2,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Пирс-клуб Майами',
      en: 'Miami Pier Club',
      descRu: 'Эксклюзив Майами: пляжные туристы (+20..+45% спроса) и выручка причала.',
      descEn: 'Miami Exclusive: Beach tourists (+20..+45% demand) + marina cash.',
      levelVisualRu: ['Promenade lot', 'Beach lounge', 'Palm terrace', 'Marina yacht club'],
      levelVisualEn: ['Promenade lot', 'Beach lounge', 'Palm terrace', 'Marina yacht club'],
      costs: [1400, 3100, 6900],
      buildSec: [45, 115, 225],
      demandBonus: [0, 0.20, 0.32, 0.45],
      hourlyPassiveIncome: [0, 110, 220, 410]
    },
    station_kiosk: {
      id: 'station_kiosk',
      emoji: '🚉',
      cityOnly: 'new_york',
      minCityTier: 3,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Вокзал Гранд-Сентрал',
      en: 'Grand Central Clock Hub',
      descRu: 'Эксклюзив Нью-Йорка: +22..+55% заказов и +15..40с к таймеру.',
      descEn: 'NYC Exclusive: +22..+55% commuter order flow & +15..40s timer.',
      levelVisualRu: ['Roadside', 'Clock pavilion', 'Dual wing hub', 'Grand station'],
      levelVisualEn: ['Roadside', 'Clock pavilion', 'Dual wing hub', 'Grand station'],
      costs: [1900, 4300, 9500],
      buildSec: [45, 120, 240],
      demandBonus: [0, 0.22, 0.38, 0.55],
      ttlBonusSec: [0, 15, 25, 40]
    },
    cargo_hub: {
      id: 'cargo_hub',
      emoji: '🏗️',
      cityOnly: 'london',
      minCityTier: 4,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Доки Темзы',
      en: 'Thames Logistics Hub',
      descRu: 'Эксклюзив Лондона: грузовые контракты и +10%/+20%/+32% склада.',
      descEn: 'London Exclusive: Freight contracts + +10%/+20%/+32% depot space.',
      levelVisualRu: ['Lot', 'Container yard', 'Gantry crane dock', 'Logistics mega-hub'],
      levelVisualEn: ['Lot', 'Container yard', 'Gantry crane dock', 'Logistics mega-hub'],
      costs: [2500, 5600, 12500],
      buildSec: [50, 130, 260],
      capMult: [1.0, 1.10, 1.20, 1.32],
      hourlyPassiveIncome: [0, 140, 280, 520]
    },
    business_lounge: {
      id: 'business_lounge',
      emoji: '🏢',
      cityOnly: 'tokyo',
      minCityTier: 5,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Скай-лаунж Синдзюку',
      en: 'Tokyo Neon Lounge',
      descRu: 'Эксклюзив Токио: +12..+34% к тарифам Комфорт/Бизнес и −18..−35% грязи.',
      descEn: 'Tokyo Exclusive: +12..+34% Comfort/Business fares & −18..−35% dirt.',
      levelVisualRu: ['Lot', 'Glass atrium', 'Sky lounge', 'VIP neon tower'],
      levelVisualEn: ['Lot', 'Glass atrium', 'Neon sky lounge', 'VIP executive tower'],
      costs: [3400, 7600, 17000],
      buildSec: [55, 140, 280],
      fareBonusHighClass: [0, 0.12, 0.22, 0.34],
      dirtMult: [1.0, 0.82, 0.74, 0.65]
    },
    heli_vip_pad: {
      id: 'heli_vip_pad',
      emoji: '🚁',
      minCityTier: 5,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'VIP Вертолётная площадка',
      en: 'VIP Skyport Helipad',
      descRu: 'Открывает аэротакси (1 → 2 → 3 площадки), пилотов и VIP-перелёты.',
      descEn: 'Unlocks AirTaxis (1 → 2 → 3 pads), Pilots, VIP Heli rides & sky fees.',
      levelVisualRu: ['Lot (Tier 5+)', 'H-pad deck (1 heli)', '2F sky terminal (2)', 'Flagship skyport (3)'],
      levelVisualEn: ['Lot (Tier 5+)', 'H-pad deck (1 heli)', '2F sky terminal (2 helis)', 'Flagship skyport (3 helis)'],
      costs: [4800, 10800, 24000],
      buildSec: [60, 150, 300],
      baysByLevel: [0, 1, 2, 3],
      vipBonus: [0, 0.20, 0.36, 0.55],
      hourlyPassiveIncome: [0, 220, 440, 820]
    },
    aero_express: {
      id: 'aero_express',
      emoji: '🛫',
      cityOnly: 'dubai',
      minCityTier: 6,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Королевский Скайпорт VIP',
      en: 'Dubai Royal Skyport',
      descRu: 'Эксклюзив Дубая: +24..+65% к высоким классам, +60% VIP и чартерам.',
      descEn: 'Dubai Exclusive: +24..+65% Comfort/Biz fares, +60% VIP & jet terminal fees.',
      levelVisualRu: ['Terminal lot', 'VIP arrivals hall', 'Boarding gallery', 'Royal sky-hub'],
      levelVisualEn: ['Terminal lot', 'VIP arrivals hall', 'Boarding gallery', 'Royal sky-hub'],
      costs: [6500, 14500, 32000],
      buildSec: [60, 150, 300],
      fareBonusHighClass: [0, 0.24, 0.42, 0.65],
      vipBonus: [0, 0.25, 0.40, 0.60],
      hourlyPassiveIncome: [0, 340, 680, 1300]
    },

    inflatable_fuel: {
      id: 'inflatable_fuel',
      emoji: '🎈',
      minCityTier: 1,
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Зазывала АЗС',
      en: 'Gas Tube-Man',
      descRu: '+25%..+70% трафика с трассы на вашу АЗС.',
      descEn: '+25%..+70% highway traffic to Gas Plaza.',
      levelVisualRu: ['Shoulder', 'Green tube-man', 'Spotlit beacon', 'Twin neon dancers'],
      levelVisualEn: ['Shoulder', 'Green tube-man', 'Spotlit beacon', 'Twin neon dancers'],
      costs: [280, 680, 1500],
      buildSec: [25, 60, 120],
      trafficBonus: [0, 0.25, 0.45, 0.70],
      themeColor: '#10b981',
      accentColor: '#ffb800'
    },
    inflatable_shop: {
      id: 'inflatable_shop',
      emoji: '🎈',
      minCityTier: 1,
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Зазывала Магазинов',
      en: 'Shop Tube-Man',
      descRu: '+25%..+70% покупателей с улицы в ваши точки.',
      descEn: '+25%..+70% highway shoppers to your stores.',
      levelVisualRu: ['Shoulder', 'Coral tube-man', 'Spotlit arrow', 'Twin dancers'],
      levelVisualEn: ['Shoulder', 'Coral tube-man', 'Spotlit arrow', 'Twin festive dancers'],
      costs: [280, 680, 1500],
      buildSec: [25, 60, 120],
      trafficBonus: [0, 0.25, 0.45, 0.70],
      themeColor: '#fb7185',
      accentColor: '#fde047'
    },
    inflatable_cafe: {
      id: 'inflatable_cafe',
      emoji: '🎈',
      minCityTier: 1,
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Зазывала Кафе',
      en: 'Diner & Taxi Tube-Man',
      descRu: '+15..42% гостей в кафе и +8..24% спроса на поездки.',
      descEn: '+15..42% diner guests & +8..24% taxi ride demand.',
      levelVisualRu: ['Shoulder', 'Sky tube-man', 'Gate neon sign', 'Twin gate dancers'],
      levelVisualEn: ['Shoulder', 'Sky tube-man', 'Spotlit gate sign', 'Twin gate dancers'],
      costs: [280, 680, 1500],
      buildSec: [25, 60, 120],
      cafeBonus: [0, 0.15, 0.28, 0.42],
      demandBonus: [0, 0.08, 0.15, 0.24],
      themeColor: '#38bdf8',
      accentColor: '#ffb800'
    }
  }),

  STAFF_ROLES: Object.freeze({
    fueler: {
      id: 'fueler',
      zoneId: 'fuel_station',
      ru: 'Заправщик АЗС',
      en: 'Fuel Attendant',
      descRu: 'Заправляет и заряжает такси в смену. 1 ур.: 16с, 5 ур.: 6с.',
      descEn: 'Auto-refuels & charges cabs on shift. Lvl 1: 16s, Lvl 5: 6s.',
      costs: [320, 750, 1650, 3400, 6800],
      hourlyWage: 8,
      serviceSecByLevel: [0, 16, 13, 10, 8, 6]
    },
    washer: {
      id: 'washer',
      zoneId: 'car_wash',
      ru: 'Автомойщик',
      en: 'Detail Tech',
      descRu: 'Моет грязные машины в смену. 1 ур.: 18с, 5 ур.: 7с.',
      descEn: 'Auto-washes dirty cabs on shift. Lvl 1: 18s, Lvl 5: 7s.',
      costs: [280, 650, 1450, 3000, 6000],
      hourlyWage: 7,
      serviceSecByLevel: [0, 18, 15, 12, 9, 7]
    },
    mechanic: {
      id: 'mechanic',
      zoneId: 'workshop',
      ru: 'Автомеханик СТО',
      en: 'Master Mechanic',
      descRu: 'Чинит и обслуживает авто в смену. 1 ур.: 22с, 5 ур.: 8с.',
      descEn: 'Auto-repairs & services cabs on shift. Lvl 1: 22s, Lvl 5: 8s.',
      costs: [420, 950, 2100, 4200, 8400],
      hourlyWage: 10,
      serviceSecByLevel: [0, 22, 18, 14, 11, 8]
    },
    tire_master: {
      id: 'tire_master',
      zoneId: 'tire_center',
      ru: 'Мастер шиномонтажа',
      en: 'Tire Pit Tech',
      descRu: 'Быстро меняет сезонные шины. 1 ур.: 14с, 5 ур.: 5с.',
      descEn: 'Swaps seasonal tires in the Tire Pitstop. Lvl 1: 14s, Lvl 5: 5s.',
      costs: [340, 780, 1700, 3500, 7000],
      hourlyWage: 8,
      serviceSecByLevel: [0, 14, 11, 9, 7, 5]
    },
    dispatcher: {
      id: 'dispatcher',
      zoneId: 'dispatch_hub',
      ru: 'IT-диспетчер эфира',
      en: 'Auto Dispatcher',
      descRu: 'Автоматически распределяет заказы и растит чек (+5..+25%).',
      descEn: 'Auto-dispatches rides on shift & boosts fares (+5..+25%).',
      costs: [420, 980, 2200, 4600, 9200],
      hourlyWage: 12,
      dispatchIntervalSec: [1.6, 1.1, 0.8, 0.55, 0.35, 0.25],
      ttlBonusSec: [0, 15, 25, 35, 45, 60],
      fareBonus: [0, 0.05, 0.10, 0.15, 0.20, 0.25]
    },
    lawyer: {
      id: 'lawyer',
      zoneId: 'park_hq',
      ru: 'Автоюрист парка',
      en: 'Fleet Attorney',
      descRu: 'Снижает риск штрафов на −60% и сам оспаривает квитанции.',
      descEn: 'Cuts ticket risk by −60% on shift & auto-settles traffic tickets.',
      costs: [480, 1100, 2400, 5000, 9800],
      hourlyWage: 11,
      fineChanceMult: 0.40,
      autoSettleChanceByLevel: [0, 0.45, 0.55, 0.65, 0.72, 0.80],
      fineDiscountByLevel: [0, 0.05, 0.10, 0.15, 0.20, 0.25],
      autoSettleMaxSeverityByLevel: [0, 1, 2, 2, 3, 3],
      fineReductionRatio: 0.60
    }
  }),

  STAFF_SHIFTS: Object.freeze({
    day: { id: 'day', startHour: 8, endHour: 20, ru: 'День (08–20)', en: 'Day Shift (08:00–20:00)' },
    night: { id: 'night', startHour: 20, endHour: 8, ru: 'Ночь (20–08)', en: 'Night Shift (20:00–08:00)' },
    HANDOVER_SEC: 12,
    BREAKS: Object.freeze({
      lunch: { id: 'lunch', ru: 'Кофе-брейк', en: 'Coffee Break', minSec: 28, maxSec: 38 },
      smoke: { id: 'smoke', ru: 'Разминка', en: 'Stretch Break', minSec: 20, maxSec: 28 },
      restroom: { id: 'restroom', ru: 'Перерыв', en: 'Restroom break', minSec: 12, maxSec: 18 }
    })
  }),

  CARS: Object.freeze({
    CLASSES: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', isEv: false, basePrice: 1200, dailyUpkeep: 35, fuelPerKm: 0.45, wearEnginePerKm: 0.14, wearSuspensionPerKm: 0.16, wearTiresPerKm: 0.14, dirtPerKm: 0.48, color: '#f59e0b' },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', isEv: false, basePrice: 5400, dailyUpkeep: 75, fuelPerKm: 0.48, wearEnginePerKm: 0.12, wearSuspensionPerKm: 0.14, wearTiresPerKm: 0.12, dirtPerKm: 0.42, color: '#f8fafc' },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', isEv: false, basePrice: 24000, dailyUpkeep: 180, fuelPerKm: 0.54, wearEnginePerKm: 0.10, wearSuspensionPerKm: 0.12, wearTiresPerKm: 0.11, dirtPerKm: 0.36, color: '#1e293b' },
      electro: { id: 'electro', ru: 'Электро EV', en: 'Electro EV', isEv: true, basePrice: 18500, dailyUpkeep: 65, fuelPerKm: 0.48, wearEnginePerKm: 0.06, wearSuspensionPerKm: 0.12, wearTiresPerKm: 0.13, dirtPerKm: 0.38, color: '#10b981' },
      heli: { id: 'heli', ru: 'Авиа VIP', en: 'Air VIP', isEv: false, isHeli: true, basePrice: 240000, dailyUpkeep: 650, fuelPerKm: 1.0, wearEnginePerKm: 0.09, wearSuspensionPerKm: 0.03, wearTiresPerKm: 0, dirtPerKm: 0.12, color: '#06b6d4' },
      exclusive: { id: 'exclusive', ru: 'Эксклюзив', en: 'Exclusive', isEv: false, shopHidden: true, ignoresBayLimit: true, basePrice: 160000, dailyUpkeep: 30, fuelPerKm: 0.44, wearEnginePerKm: 0.055, wearSuspensionPerKm: 0.065, wearTiresPerKm: 0.06, dirtPerKm: 0.22, color: '#a855f7' }
    }),
    CATALOG: Object.freeze([
      { key: 'econ_crown_cab', ru: 'Жёлтое такси Crown', en: 'Crown Yellow Cab', carClass: 'economy', price: 550, fareMult: 1.00, bodyStyle: 'sedan_boxy', bodyRu: 'Городское такси', bodyEn: 'US Yellow Cab' },
      { key: 'econ_euro_hatch', ru: 'Евро Гольфи Хэтч', en: 'Euro Golfi Hatch', carClass: 'economy', price: 1650, fareMult: 1.08, bodyStyle: 'sedan_compact', bodyRu: 'Городской хэтчбек', bodyEn: 'Euro Hatchback' },
      { key: 'econ_civix', ru: 'Хонду Сивикс', en: 'Hondu Civix', carClass: 'economy', price: 2200, fareMult: 1.14, bodyStyle: 'sedan_sleek', bodyRu: 'Компактный седан', bodyEn: 'Compact Sedan' },
      { key: 'econ_focus', ru: 'Форза Фокус Универсал', en: 'Forza Focus Wagon', carClass: 'economy', price: 2900, fareMult: 1.22, bodyStyle: 'wagon', bodyRu: 'Городской универсал', bodyEn: 'City Wagon' },
      { key: 'comf_prios', ru: 'Тойо Приос Гибрид', en: 'Toyo Prios Hybrid', carClass: 'comfort', price: 5400, fareMult: 1.00, bodyStyle: 'liftback', bodyRu: 'Гибридный лифтбек', bodyEn: 'Hybrid Liftback' },
      { key: 'comf_camry', ru: 'Тойо Камри Седан', en: 'Toyo Kamry Sedan', carClass: 'comfort', price: 7200, fareMult: 1.08, bodyStyle: 'sedan_wide', bodyRu: 'Седан бизнес-стандарт', bodyEn: 'Midsize Sedan' },
      { key: 'comf_accordia', ru: 'Хонду Аккордия', en: 'Hondu Accordia', carClass: 'comfort', price: 9500, fareMult: 1.16, bodyStyle: 'fastback', bodyRu: 'Спорт-фастбек', bodyEn: 'Sport Fastback' },
      { key: 'comf_ravix', ru: 'Тойо Равикс Кроссовер', en: 'Toyo Ravix SUV', carClass: 'comfort', price: 12500, fareMult: 1.25, bodyStyle: 'crossover', bodyRu: 'Городской кроссовер', bodyEn: 'Crossover SUV' },
      { key: 'ev_tesla_3', ru: 'Вольт Модель 3 (EV)', en: 'Volt Model 3 (EV)', carClass: 'electro', price: 18500, fareMult: 1.00, bodyStyle: 'sedan_ev', bodyRu: 'Электроседан', bodyEn: 'Electric Sedan' },
      { key: 'ev_cybercab', ru: 'Вольт КиберКэб (EV)', en: 'Volt CyberCab (EV)', carClass: 'electro', price: 38000, fareMult: 1.12, bodyStyle: 'shooting_brake', bodyRu: 'Кибер-электрокар', bodyEn: 'Cyber EV' },
      { key: 'ev_lucid', ru: 'Люсия Эйр (EV)', en: 'Lucia Air (EV)', carClass: 'electro', price: 68000, fareMult: 1.24, bodyStyle: 'crossover_ev_lux', bodyRu: 'Люкс-электроседан', bodyEn: 'Luxury EV' },
      { key: 'ev_robotaxi', ru: 'ВейБот РобоТакси', en: 'WayBot RoboTaxi (AI)', carClass: 'electro', price: 110000, fareMult: 1.36, isAutonomous: true, bodyStyle: 'crossover_ev', bodyRu: 'Автономный электрокар', bodyEn: 'Autonomous AI EV' },
      { key: 'biz_merc_e', ru: 'Мерко E-Класс', en: 'Merco E-Class', carClass: 'business', price: 24000, fareMult: 1.00, bodyStyle: 'exec_sedan', bodyRu: 'Представительский седан', bodyEn: 'Executive Sedan' },
      { key: 'biz_bmw5', ru: 'Бимер 5-Серии', en: 'Beemer 5-Series', carClass: 'business', price: 32000, fareMult: 1.08, bodyStyle: 'exec_sedan_sport', bodyRu: 'Бизнес-спорт седан', bodyEn: 'Sport Executive' },
      { key: 'biz_escalade', ru: 'Кэдди Эскала VIP', en: 'Caddy Escala VIP', carClass: 'business', price: 44000, fareMult: 1.16, bodyStyle: 'luxury_suv', bodyRu: 'Люкс-внедорожник', bodyEn: 'Luxury SUV' },
      { key: 'biz_merc_v', ru: 'Мерко V-Лимо', en: 'Merco V-Limo', carClass: 'business', price: 58000, fareMult: 1.22, bodyStyle: 'minivan_vip', bodyRu: 'VIP-микроавтобус', bodyEn: 'VIP Limo Van' },
      { key: 'heli_skybell', ru: 'СкайБелл 407 АэроТакси', en: 'SkyBell 407 AirTaxi', carClass: 'heli', price: 240000, fareMult: 1.00, bodyStyle: 'helicopter', bodyRu: 'Аэротакси (3 места)', bodyEn: 'AirTaxi (3-seat)' },
      { key: 'heli_aerojet', ru: 'АэроДжет H160 VIP', en: 'AeroJet H160 VIP', carClass: 'heli', price: 520000, fareMult: 1.28, bodyStyle: 'helicopter_vip', bodyRu: 'VIP-вертолёт (6 мест)', bodyEn: 'VIP Chopper (6-seat)' },
      { key: 'biz_roulette_gt', ru: 'Роял Рулет GT', en: 'Royale Roulette GT', carClass: 'business', price: 65000, bodyStyle: 'exec_sedan_sport', bodyRu: 'Бизнес-трофей (колесо)', bodyEn: 'Wheel Trophy Sedan', capacity: 4, luggage: 'large', isEv: false, shopHidden: true, wheelOnly: true, ignoresBayLimit: true, fareMult: 1.28, exclusiveTheme: { a: '#f59e0b', b: '#fbbf24', c: '#38bdf8', glow: 'rgba(251,191,36,0.55)' } },
      { key: 'excl_aether_gtx', ru: 'Этер GT-X', en: 'Aether GT-X', carClass: 'exclusive', price: 145000, bodyStyle: 'excl_hypercar', bodyRu: 'Гипер-купе (EV)', bodyEn: 'Hyper Coupe (EV)', capacity: 2, luggage: 'compact', isEv: true, shopHidden: true, ignoresBayLimit: true, fareMult: 1.72, speedBonusPct: 20, exclusiveTheme: { a: '#a855f7', b: '#ec4899', c: '#fbbf24', glow: 'rgba(168,85,247,0.55)' } },
      { key: 'excl_sovereign_v12', ru: 'Соверен Фантом V12', en: 'Sovereign Phantom V12', carClass: 'exclusive', price: 185000, bodyStyle: 'excl_limo', bodyRu: 'Президентский лимузин', bodyEn: 'Presidential Limo', capacity: 6, luggage: 'large', isEv: false, shopHidden: true, ignoresBayLimit: true, fareMult: 1.95, exclusiveTheme: { a: '#fbbf24', b: '#f59e0b', c: '#fde68a', glow: 'rgba(251,191,36,0.58)' } },
      { key: 'excl_solstice_spyder', ru: 'Солстис Спайдер', en: 'Solstice Spyder', carClass: 'exclusive', price: 138000, bodyStyle: 'excl_spyder', bodyRu: 'Люкс-кабриолет', bodyEn: 'Luxury Roadster', capacity: 2, luggage: 'compact', isEv: false, shopHidden: true, ignoresBayLimit: true, fareMult: 1.65, tipBonusPct: 40, exclusiveTheme: { a: '#fb7185', b: '#f97316', c: '#fbbf24', glow: 'rgba(251,113,133,0.55)' } },
      { key: 'excl_nova_6x6', ru: 'Нова Горизонт 6×6', en: 'Nova Horizon 6×6', carClass: 'exclusive', price: 168000, bodyStyle: 'excl_6x6', bodyRu: 'VIP-внедорожник 6×6', bodyEn: '6×6 VIP Off-Roader', capacity: 7, luggage: 'xl', isEv: false, shopHidden: true, ignoresBayLimit: true, fareMult: 1.80, exclusiveTheme: { a: '#10b981', b: '#34d399', c: '#fbbf24', glow: 'rgba(16,185,129,0.55)' } },
      { key: 'excl_chronos_pod', ru: 'Хронос Аэро-Шаттл', en: 'Chronos Aero-Shuttle', carClass: 'exclusive', price: 158000, bodyStyle: 'excl_shuttle', bodyRu: 'Концепт-шаттл (EV)', bodyEn: 'Aero Concept Shuttle', capacity: 5, luggage: 'large', isEv: true, shopHidden: true, ignoresBayLimit: true, fareMult: 1.76, wearMult: 0.45, exclusiveTheme: { a: '#06b6d4', b: '#3b82f6', c: '#ec4899', glow: 'rgba(6,182,212,0.55)' } }
    ]),
    USED_MARKET: Object.freeze({
      OFFERS_COUNT: 4,
      REFRESH_HOURS: 8,
      DISCOUNT_MIN: 0.30,
      DISCOUNT_MAX: 0.50,
      INITIAL_WEAR_MIN: 15,
      INITIAL_WEAR_MAX: 42,
      MILEAGE_MIN: 22000,
      MILEAGE_MAX: 95000,
      HIDDEN_DEFECT_CHANCE: 0.14,
      HIDDEN_DEFECT_BREAKDOWN_PER_GAME_HOUR: 0.012
    }),
    THRESHOLDS: Object.freeze({
      AUTO_REFUEL_BELOW: 45,
      AUTO_WASH_BELOW: 62,
      AUTO_MAINT_BELOW: 64,
      DIRTY_PENALTY_MILD: 40,
      DIRTY_PENALTY_SEVERE: 18,
      ENGINE_PENALTY_CONDITION: 30,
      BREAKDOWN_RISK_START_CONDITION: 35,
      BASE_LOW_CONDITION_BREAKDOWN_PER_HOUR: 0.035,
      WRONG_SEASON_TIRE_BREAKDOWN_PER_HOUR: 0.0, // Balanced Sim: zero instant breakdown from tires
      WRONG_SEASON_TIRE_WEAR_MULTIPLIER: 1.45,
      TIRE_PENALTY_REAL_SEC: 0, // Balanced Sim: removed 5-min real-time lock
      TIRE_SEASON_GRACE_HOURS: 24,
      COMFORT_PLUS_MIN_CONDITION: 65,
      COMFORT_PLUS_MIN_CLEANLINESS: 60
    }),
    TIRES: Object.freeze({
      summer: { id: 'summer', ru: 'Лето / Всесезон', en: 'All-Season (Spring–Summer)' },
      winter: { id: 'winter', ru: 'Зима / Шипы', en: 'Winter Grip (Fall–Winter)' }
    }),
    DEPRECIATION_FACTOR_FOR_VALUATION: 0.78
  }),

  DRIVERS: Object.freeze({
    CANDIDATES_POOL_SIZE: 4,
    CANDIDATES_REFRESH_HOURS: 16,
    CANDIDATES_MANUAL_REFRESH_COST: 120,
    PILOT_COOLDOWN_HOURS: 36,
    HIRE_COST_PER_SKILL: 95,
    BASE_HOURLY_SALARY: 6.5,
    SALARY_PER_STAT_POINT: 0.9,
    MIN_EFFECTIVE_HOURLY: 7,
    STAMINA_HOURS_MIN: 10,
    STAMINA_HOURS_MAX: 15,
    MANDATORY_REST_HOURS: 2.5,
    LOW_STAMINA_THRESHOLD_RATIO: 0.18,
    SKILL_WEAR_REDUCTION_PER_STAR: 0.08,
    SPEED_DURATION_BONUS_PER_STAR: 0.08,
    BREAK_MIN_GAP_SEC: 240,
    BREAK_MAX_GAP_SEC: 360,
    BREAKS: Object.freeze({
      lunch: { id: 'lunch', ru: 'Кофе-пауза', en: 'Coffee Break', minSec: 6, maxSec: 10 },
      smoke: { id: 'smoke', ru: 'Разминка', en: 'Stretch Break', minSec: 5, maxSec: 8 },
      restroom: { id: 'restroom', ru: 'Пит-стоп', en: 'Pit Stop', minSec: 4, maxSec: 7 }
    }),
    FIRST_NAMES_RU: Object.freeze(['Алекс', 'Джордан', 'Майя', 'Лиам', 'Хлоя', 'Маркус', 'София', 'Итан', 'Ной', 'Оливия', 'Лукас', 'Эмма', 'Матео', 'Зои', 'Кай', 'Харпер']),
    LAST_NAMES_RU: Object.freeze(['Картер', 'Миллер', 'Брукс', 'Хейз', 'Тейлор', 'Грант', 'Паркер', 'Рид', 'Коул', 'Беннетт', 'Морган', 'Фостер', 'Купер', 'Бэйли', 'Прайс', 'Уорд']),
    FIRST_NAMES_EN: Object.freeze(['Alex', 'Jordan', 'Maya', 'Liam', 'Chloe', 'Marcus', 'Sofia', 'Ethan', 'Noah', 'Olivia', 'Lucas', 'Emma', 'Mateo', 'Zoe', 'Kai', 'Harper']),
    LAST_NAMES_EN: Object.freeze(['Carter', 'Miller', 'Brooks', 'Hayes', 'Taylor', 'Grant', 'Parker', 'Reed', 'Cole', 'Bennett', 'Morgan', 'Foster', 'Cooper', 'Bailey', 'Price', 'Ward'])
  }),

  FINES: Object.freeze({
    MIN_CHANCE: 0.015,
    MAX_CHANCE: 0.10,
    TIRED_EXTRA_CHANCE: 0.03,
    MAX_CAPPED_CHANCE: 0.14,
    DRIVER_SUSPEND_UNPAID_COUNT: 99, // Balanced Sim: tickets never lock drivers out
    GRACE_DAYS: 2,
    DAILY_PENALTY_RATE: 0.10,
    BAILIFF_OVERDUE_DAYS: 99,
    BAILIFF_RATING_PENALTY: 0.02,
    OVERDUE_DAYS: 3,
    OVERDUE_RATING_PENALTY: 0.02,
    MIN_SIGNATURE_LENGTH_PX: 0,
    VIOLATIONS: Object.freeze([
      { id: 'speed_20_40', severity: 1, amount: 60, articleRu: 'КоАП §22350 Превышение', articleEn: 'City Code §22350 Speeding', descRu: 'Превышение скорости на городском участке.', descEn: '12 mph over speed limit on boulevard cam.' },
      { id: 'stop_line', severity: 1, amount: 75, articleRu: 'КоАП §21453 Стоп-линия', articleEn: 'City Code §21453 Stop Line', descRu: 'Заезд за стоп-линию перед переходом.', descEn: 'Rolling past crosswalk line at intersection.' },
      { id: 'marking_cross', severity: 1, amount: 85, articleRu: 'КоАП §21658 Сплошная', articleEn: 'City Code §21658 Solid Line', descRu: 'Пересечение сплошной линии разметки.', descEn: 'Quick lane cut across double solid line.' },
      { id: 'bus_lane', severity: 1, amount: 95, articleRu: 'Выделенная полоса ОТ', articleEn: 'DOT Bus Lane Ticket', descRu: 'Посадка пассажира на полосе общественного транспорта.', descEn: 'Brief curb pickup in express bus lane.' },
      { id: 'wrong_parking', severity: 2, amount: 120, articleRu: 'Остановка у красной зоны', articleEn: 'Metro Red Curb Ticket', descRu: 'Высадка под знаком «Остановка запрещена».', descEn: 'Drop-off inside fire/loading curb zone.' },
      { id: 'red_light', severity: 2, amount: 150, articleRu: 'Камера: красный свет', articleEn: 'Signal Camera Citation', descRu: 'Проезд перекрёстка на запрещающий сигнал.', descEn: 'Late crossing on amber-to-red signal.' },
      { id: 'speed_40_60', severity: 2, amount: 180, articleRu: 'Камера на магистрали', articleEn: 'Expressway Speed Citation', descRu: 'Превышение скорости при перестроении на магистраль.', descEn: '25 mph over limit rushing an airport fare.' }
    ])
  }),

  ACCIDENTS: Object.freeze({
    MIN_CHANCE: 0.004,
    MAX_CHANCE: 0.06,
    CHEAP_DRIVER_BONUS: 0.015,
    TIRED_EXTRA_CHANCE: 0.02,
    WRONG_TIRE_EXTRA_CHANCE: 0.0,
    MAX_CAPPED_CHANCE: 0.08,
    PARK_RATING_PENALTY: 0.08,
    DRIVER_RATING_PENALTY: 0.15,
    REPAIR_SEC_BY_WORKSHOP_LVL: Object.freeze([24, 24, 18, 12]),
    ENGINE_DROP: 28,
    SUSP_DROP: 32
  }),

  DIRECTOR: Object.freeze({
    IDLE_GRACE_REAL_SEC: 999999,
    IDLE_FULL_DECAY_SEC: 999999,
    MIN_DISCIPLINE: 1.0,
    INCIDENT_MIN_HOURS: 18,
    INCIDENT_MAX_HOURS: 30,
    INCIDENT_TIMER_REAL_SEC: 40,
    MAX_IGNORED_BEFORE_FREEZE: 99,
    UNFREEZE_FINE: 150,
    INCIDENTS: Object.freeze([
      {
        id: 'vip_request',
        ru: 'Срочный VIP-чартер',
        en: 'VIP Rush Charter',
        descRu: 'Ключевой клиент просит немедленную подачу авто!',
        descEn: 'Corporate VIP offers a rush cash bonus if you confirm right now!',
        choices: [
          { ru: 'Подтвердить VIP (+$350)', en: 'Confirm VIP (+$350)', money: 350, rating: 0.05 },
          { ru: 'Поставить в очередь (+$120)', en: 'Pass to Queue (+$120)', money: 120, rating: 0.01 }
        ]
      },
      {
        id: 'pax_dispute',
        ru: 'Спор по маршруту объезда',
        en: 'Passenger Route Review',
        descRu: 'Пассажир уточняет причину объезда моста.',
        descEn: 'Passenger asked about a bridge detour and partial credit.',
        choices: [
          { ru: 'Компенсация клиенту −$80 (+0.06★)', en: 'Give $80 Credit (+0.06★)', money: -80, rating: 0.06 },
          { ru: 'Оставить оплату (-0.04★)', en: 'Keep Full Fare (-0.04★)', money: 0, rating: -0.04 }
        ]
      }
    ])
  }),

  NOTIFICATIONS: Object.freeze({
    GLOBAL_COOLDOWN_REAL_SEC: 40,
    STARTUP_GRACE_REAL_SEC: 45,
    INCIDENT_MIN_REAL_GAP_SEC: 120,
    RAISE_MIN_REAL_GAP_SEC: 9999,
    ECONOMY_MIN_REAL_GAP_SEC: 95,
    TIRE_SNOOZE_REAL_SEC: 180,
    TIRE_SOON_WARN_HOURS: 4.0,
    TOAST_DURATION_MS: 2600
  }),

  TIPS: Object.freeze({
    MIN_DRIVER_RATING: 3.6,
    MIN_TRIP_SCORE: 3.7,
    MAX_CHANCE: 0.78,
    MIN_PCT: 0.10,
    MAX_PCT: 0.25,
    MIN_AMOUNT: 15
  }),

  ORDERS: Object.freeze({
    BASE_MAX_QUEUE_SIZE: 6,
    ORDER_TTL_SEC: 80,
    SPAWN_INTERVAL_MIN_SEC: 2.2,
    SPAWN_INTERVAL_MAX_SEC: 5.2,
    FLASH_ORDER_INTERVAL_SEC: 38,
    FLASH_ORDER_TTL_SEC: 15,
    FLASH_FARE_MULTIPLIER: 2.2,
    BASE_TRIP_SEC: 2.5,
    REAL_SEC_PER_KM: 1.45,
    BASE_UNPLEASANT_CHANCE: 0.04,
    CLASSES: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', boardingFare: 95, baseFarePerKm: 24, minKm: 2, maxKm: 6, weight: 0.46 },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', boardingFare: 260, baseFarePerKm: 58, minKm: 4, maxKm: 10, weight: 0.24 },
      comfort_plus: { id: 'comfort_plus', ru: 'Комфорт+', en: 'Comfort+', boardingFare: 340, baseFarePerKm: 75, minKm: 5, maxKm: 12, weight: 0.11 },
      electro: { id: 'electro', ru: 'Зелёный EV', en: 'Green EV', boardingFare: 520, baseFarePerKm: 115, minKm: 4, maxKm: 12, weight: 0.10 },
      business: { id: 'business', ru: 'VIP Бизнес', en: 'VIP Business', boardingFare: 720, baseFarePerKm: 165, minKm: 6, maxKm: 15, weight: 0.09 },
      exclusive: { id: 'exclusive', ru: 'Эксклюзив', en: 'Exclusive', boardingFare: 1280, baseFarePerKm: 295, minKm: 6, maxKm: 16, weight: 0.07 },
      heli: { id: 'heli', ru: 'Авиа VIP', en: 'Air VIP', boardingFare: 4800, baseFarePerKm: 820, minKm: 8, maxKm: 20, weight: 0.16, isHeli: true }
    }),
    HELI_POINTS_RU: Object.freeze(['Деловой Скайпорт', 'VIP-терминал джетов', 'Вертодром Марины', 'Башня Саммит', 'Гольф-клуб']),
    HELI_POINTS_EN: Object.freeze(['Downtown Skyport', 'VIP Jet Terminal', 'Marina Helipad', 'Summit Tower Pad', 'Golf Club Pad']),
    STREETS_FROM_RU: Object.freeze(['Оук-стрит, 4', 'Бульвар Сансет', 'Вокзал Юнион', 'ТРЦ Вестфилд', 'Мейпл-авеню, 18', 'Технокампус', 'Аэропорт Т1', 'Пирс Гавани 3', 'Сентрал-парк Вест', 'Бродвей, 42']),
    STREETS_TO_RU: Object.freeze(['Гранд Плаза', 'Скайлайн Лофтс', 'Сити Арена', 'Аэропорт Т2', 'Отель Бэйфронт', 'Финансовый центр', 'Хайленд-роуд', 'Университи-авеню', 'Оушен-драйв', 'Башня 5-й авеню']),
    STREETS_FROM_EN: Object.freeze(['Oak St & 4th', 'Sunset Blvd', 'Union Station', 'Westfield Mall', 'Maple Ave 18', 'Tech Campus', 'Airport T1', 'Harbor Pier 3', 'Central Park West', 'Broadway 42']),
    STREETS_TO_EN: Object.freeze(['Grand Plaza', 'Skyline Lofts', 'City Arena', 'Airport T2', 'Bayfront Hotel', 'Financial Ctr', 'Highland Rd', 'University Ave', 'Ocean Drive', '5th Ave Tower']),
    RATING: Object.freeze({
      BASE_SCORE: 5.0,
      PENALTY_BREAKDOWN: 1.2,
      MAX_SCORE_ON_BREAKDOWN: 2.2,
      PENALTY_DIRTY_MILD: 0.45,
      PENALTY_DIRTY_SEVERE: 0.95,
      PENALTY_LOW_ENGINE: 0.35,
      PENALTY_WRONG_SEASON_TIRES: 0.25,
      PENALTY_WINTER_WITHOUT_WINTER_TIRES: 0.25,
      POLITENESS_FACTOR: 0.3,
      PENALTY_TIRED_DRIVER: 0.35,
      PENALTY_NIGHT_UNPLEASANT: 0.65,
      EV_ECO_BONUS: 0.18,
      NOISE_AMPLITUDE: 0.12,
      MIN_SCORE: 1.0,
      MAX_SCORE: 5.0,
      FARE_MULT_MIN: 0.85,
      FARE_MULT_MAX: 1.30,
      DEMAND_FACTOR_MIN: 0.35,
      DEMAND_FACTOR_MAX: 1.40,
      VIP_THRESHOLD: 4.65,
      VIP_BASE_CHANCE: 0.26,
      VIP_FARE_MULTIPLIER: 1.8,
      LOW_RATING_THRESHOLD: 3.3,
      LOW_RATING_BLOCK_CHANCE: 0.25,
      CRITICAL_RATING_THRESHOLD: 2.8,
      AGGREGATOR_BAN_DURATION_SEC: 25,
      AGGREGATOR_POST_BAN_COOLDOWN_SEC: 120
    })
  }),

  NITRO: Object.freeze({
    DURATION_MS: 5000,
    SPEED_MULT: 2.15,
    BASE_TAP_BONUS: 35,
    MAX_COMBO: 5,
    COMBO_WINDOW_MS: 3200
  }),

  RESEARCH: Object.freeze([
    { id: 'gps_dispatch', ru: 'ИИ-навигация GPS', en: 'AI GPS Routing', descRu: 'Рейсы завершаются на +18% быстрее', descEn: '+18% faster trip completion', cost: 850 },
    { id: 'bulk_contracts', ru: 'Топливные карты парка', en: 'Fleet Gas Cards', descRu: 'Скидка −18% на все закупки склада', descEn: '−18% cost on all warehouse supplies', cost: 1600 },
    { id: 'ceramic_wax', ru: 'Керамическая защита', en: 'Hydrophobic Coating', descRu: '−30% к загрязнению кузова', descEn: '−30% car dirt buildup in all weather', cost: 2400 },
    { id: 'synthetic_oil', ru: 'Синтетическое масло', en: 'Synthetic Lubricants', descRu: '−25% износ двигателя и подвески', descEn: '−25% engine and suspension wear', cost: 3400 },
    { id: 'fast_nozzles', ru: 'Скоростные насосы', en: 'Hyper Flow Pumps', descRu: '−15% расход постов и +25% скорость ручного ремонта', descEn: '−15% bay drain & +25% faster manual mini-games', cost: 4600 },
    { id: 'driver_academy', ru: 'Скрипт сервиса 5★', en: '5★ Hospitality Script', descRu: '+0.20★ к оценке пассажиров за каждую поездку', descEn: '+0.20★ passenger score on every trip', cost: 6400 },
    { id: 'vip_contracts', ru: 'Корпоративные клиенты', en: 'Corporate VIP Accounts', descRu: '+15% к чекам поездок и больше VIP-заказов', descEn: '+15% trip payouts and higher VIP rate', cost: 11500 },
    { id: 'auto_logistics', ru: 'Экспресс-доставка грузов', en: 'Express Logistics', descRu: 'Доставка расходников на склад на −20% быстрее', descEn: '−20% supply delivery time & early alerts', cost: 14000 }
  ]),

  MARKETING: Object.freeze([
    { id: 'flyers', ru: 'Флаеры на стаканчиках кофе', en: 'Local Promo Flyers', maxLevel: 5, baseCost: 340, costMult: 1.65, demandPerLvl: 0.08, vipPerLvl: 0.01 },
    { id: 'social', ru: 'Геотаргетинг в соцсетях', en: 'Social Media Ads', maxLevel: 5, baseCost: 820, costMult: 1.7, demandPerLvl: 0.11, vipPerLvl: 0.02 },
    { id: 'radio', ru: 'Реклама на радио в час пик', en: 'Drive-Time Radio', maxLevel: 5, baseCost: 1950, costMult: 1.75, demandPerLvl: 0.14, vipPerLvl: 0.03 },
    { id: 'billboards', ru: 'Билборды на шоссе', en: 'Freeway Billboards', maxLevel: 5, baseCost: 4400, costMult: 1.8, demandPerLvl: 0.18, vipPerLvl: 0.04 },
    { id: 'aggregator_top', ru: 'Топ-партнёр в приложении', en: 'Ride-App Top Sponsor', maxLevel: 5, baseCost: 9800, costMult: 1.85, demandPerLvl: 0.25, vipPerLvl: 0.06 }
  ]),

  BANK: Object.freeze({
    DEPOSIT_DAILY_RATE: 0.04,
    STARTER_AUTO_LOAN: Object.freeze({
      MARKUP_RATE: 0.12,
      TRIP_REPAY_RATE: 0.20,
      ELIGIBLE_CLASS: 'economy'
    })
  }),

  // 6 Iconic World Cities (Suburbia -> Miami -> New York -> London -> Tokyo -> Dubai)
  CITIES: Object.freeze([
    {
      id: 'suburbia',
      tier: 1,
      emoji: '🏡',
      shortRu: 'Пригород',
      shortEn: 'Suburbia',
      biome: 'village',
      archStyle: 'suburban_us',
      uniqueZoneId: 'farmers_bazaar',
      ru: 'Пригород Оаквуд',
      en: 'Oakwood Suburbs',
      terrainRu: 'Зелёные улочки и стартовая площадь',
      terrainEn: 'Green suburban avenues & starter plaza',
      highwayCode: 'US-1',
      descRu: 'Уютный старт · 6 участков · Закусочная и Жёлтые такси.',
      descEn: 'Friendly American suburbs · 6 lots · Diner & Yellow Cabs.',
      defaultNameRu: 'Такси Оаквуд',
      defaultNameEn: 'Oakwood Cabs',
      fareScale: 1.0,
      priceScale: 1.0,
      unlockCost: 0,
      minCars: 0,
      minRating: 0,
      mapPos: { x: 14, y: 58 },
      starterCarKey: 'econ_crown_cab',
      starterOwnedLots: ['slot_nc_1'],
      lotIds: ['slot_rw_1', 'slot_re_1', 'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1'],
      layout: Object.freeze({
        laneZ: 7.0,
        entryX: -8.5,
        exitX: 9.5,
        kpp: { x: -3.5, z: 13.6 },
        barrierX: -5.8,
        acrossFuelX: 18.0,
        streetsLevel: 2,
        slotShift: { ncX: 0, wiZ: 0, eiZ: 0 },
        core: Object.freeze({
          parking_canopy: { x: -1.5, z: -1.0 },
          fuel_station: { x: -21.8, z: -8.5 },
          car_wash: { x: 21.5, z: 2.2 },
          workshop: { x: 21.2, z: -11.8 }
        })
      })
    },
    {
      id: 'miami',
      tier: 2,
      emoji: '🌴',
      shortRu: 'Майами',
      shortEn: 'Miami',
      biome: 'waterfront',
      archStyle: 'miami_deco',
      uniqueZoneId: 'resort_pier',
      ru: 'Майами-Бич',
      en: 'Miami Beach',
      terrainRu: 'Пальмовые бульвары и набережная',
      terrainEn: 'Palm boulevards, Art Deco & oceanfront',
      highwayCode: 'I-95',
      descRu: 'Туристический бум у океана · 9 участков · Пирс-клуб.',
      descEn: 'Sunny tourist resort · 9 lots · Miami Pier Club.',
      defaultNameRu: 'Майами Бриз',
      defaultNameEn: 'Miami Breeze Cab',
      fareScale: 1.85,
      priceScale: 1.75,
      unlockCost: 6500,
      minCars: 2,
      minRating: 4.0,
      mapPos: { x: 28, y: 74 },
      starterCarKey: 'comf_prios',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: ['slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2', 'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1', 'slot_ei_1'],
      layout: Object.freeze({
        laneZ: 7.6,
        entryX: 9.0,
        exitX: -9.0,
        kpp: { x: 4.5, z: 13.6 },
        barrierX: 6.8,
        acrossFuelX: -18.5,
        streetsLevel: 3,
        slotShift: { ncX: 1.5, wiZ: 0.8, eiZ: -0.8 },
        core: Object.freeze({
          parking_canopy: { x: 0.0, z: -2.0 },
          fuel_station: { x: 21.8, z: -10.5 },
          car_wash: { x: -21.5, z: -10.5 },
          workshop: { x: -21.5, z: 2.0 }
        })
      })
    },
    {
      id: 'new_york',
      tier: 3,
      emoji: '🗽',
      shortRu: 'Нью-Йорк',
      shortEn: 'New York',
      biome: 'town',
      archStyle: 'nyc_metro',
      uniqueZoneId: 'station_kiosk',
      ru: 'Нью-Йорк',
      en: 'New York City',
      terrainRu: 'Улицы Манхэттена и трафик жёлтых кэбов',
      terrainEn: 'Manhattan grid & Grand Central commuter rush',
      highwayCode: 'FDR',
      descRu: 'Деловой центр · 12 участков · Вокзал Гранд-Сентрал.',
      descEn: 'Nonstop Manhattan avenues · 12 lots · Grand Central Hub.',
      defaultNameRu: 'Метро Нью-Йорк',
      defaultNameEn: 'Metro NYC Cabs',
      fareScale: 3.4,
      priceScale: 3.1,
      unlockCost: 32000,
      minCars: 4,
      minRating: 4.1,
      mapPos: { x: 35, y: 42 },
      starterCarKey: 'comf_camry',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: [
        'slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2',
        'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1',
        'slot_wi_2', 'slot_ei_1', 'slot_city_nw', 'slot_city_ne'
      ],
      layout: Object.freeze({
        laneZ: 8.0,
        entryX: -6.5,
        exitX: 6.5,
        kpp: { x: 0.0, z: 13.6 },
        barrierX: -4.2,
        acrossFuelX: 18.5,
        streetsLevel: 3,
        slotShift: { ncX: -2.0, wiZ: -1.2, eiZ: 1.2 },
        core: Object.freeze({
          parking_canopy: { x: 0.0, z: -9.0 },
          fuel_station: { x: -21.8, z: -1.5 },
          car_wash: { x: 21.8, z: -12.0 },
          workshop: { x: 21.5, z: 1.5 }
        })
      })
    },
    {
      id: 'london',
      tier: 4,
      emoji: '🎡',
      shortRu: 'Лондон',
      shortEn: 'London',
      biome: 'industrial',
      archStyle: 'london_brick',
      uniqueZoneId: 'cargo_hub',
      ru: 'Лондон',
      en: 'London',
      terrainRu: 'Старинные кварталы и доки Темзы',
      terrainEn: 'Georgian brick streets & Thames logistics',
      highwayCode: 'M25',
      descRu: 'Исторический центр · 12 участков · Доки Темзы и Спа.',
      descEn: 'Historic brick avenues · 12 lots · Thames Hub & VIP Spa.',
      defaultNameRu: 'Королевский Кэб',
      defaultNameEn: 'Royal London Cabs',
      fareScale: 6.5,
      priceScale: 5.8,
      unlockCost: 150000,
      minCars: 6,
      minRating: 4.25,
      mapPos: { x: 54, y: 31 },
      starterCarKey: 'biz_bmw5',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: [
        'slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2',
        'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1',
        'slot_wi_2', 'slot_ei_1', 'slot_city_nw', 'slot_city_ne'
      ],
      layout: Object.freeze({
        laneZ: 7.4,
        entryX: -8.0,
        exitX: 8.0,
        kpp: { x: -2.0, z: 13.6 },
        barrierX: -4.8,
        acrossFuelX: 18.0,
        streetsLevel: 3,
        slotShift: { ncX: 0, wiZ: 0, eiZ: 0 },
        core: Object.freeze({
          parking_canopy: { x: 0.5, z: -1.8 },
          fuel_station: { x: -21.8, z: -2.0 },
          car_wash: { x: 21.8, z: -10.5 },
          workshop: { x: 21.5, z: 2.2 }
        })
      })
    },
    {
      id: 'tokyo',
      tier: 5,
      emoji: '🗼',
      shortRu: 'Токио',
      shortEn: 'Tokyo',
      biome: 'metro_center',
      archStyle: 'tokyo_neon',
      uniqueZoneId: 'business_lounge',
      ru: 'Неоновый Токио',
      en: 'Tokyo Neon',
      terrainRu: 'Неоновые небоскрёбы и EV-проспекты',
      terrainEn: 'Neon downtown towers & AirTaxi helipads',
      highwayCode: 'C1',
      descRu: 'Техно-мегаполис · 15 участков · Электропарк и вертодромы.',
      descEn: 'Neon skyline hub · 15 lots · Helipads & EV Superhub.',
      defaultNameRu: 'Токио Экспресс',
      defaultNameEn: 'Neo Tokyo VIP',
      fareScale: 13.0,
      priceScale: 11.5,
      unlockCost: 720000,
      minCars: 8,
      minRating: 4.4,
      mapPos: { x: 86, y: 40 },
      starterCarKey: 'ev_tesla_3',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: [
        'slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2',
        'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1',
        'slot_wi_2', 'slot_wi_3', 'slot_ei_1', 'slot_city_nw',
        'slot_city_ne', 'slot_city_sw', 'slot_city_n1'
      ],
      layout: Object.freeze({
        laneZ: 7.4,
        entryX: 10.5,
        exitX: -10.5,
        kpp: { x: 5.2, z: 13.6 },
        barrierX: 7.6,
        acrossFuelX: -18.5,
        streetsLevel: 4,
        slotShift: { ncX: 1.8, wiZ: 1.0, eiZ: -1.0 },
        core: Object.freeze({
          parking_canopy: { x: 1.8, z: -2.2 },
          fuel_station: { x: -21.8, z: -11.0 },
          car_wash: { x: -21.5, z: 2.5 },
          workshop: { x: 21.8, z: -9.5 }
        })
      })
    },
    {
      id: 'dubai',
      tier: 6,
      emoji: '💎',
      shortRu: 'Дубай',
      shortEn: 'Dubai',
      biome: 'airport',
      archStyle: 'dubai_lux',
      uniqueZoneId: 'aero_express',
      ru: 'Скайлайн Дубая',
      en: 'Dubai Skyline',
      terrainRu: 'Золотые башни и Королевский Скайпорт',
      terrainEn: 'Gold skyline, RoboTaxis & Royal Jet Skyport',
      highwayCode: 'E11',
      descRu: 'Столица люкса · 16 участков · Скайпорт и VIP-чартеры.',
      descEn: 'Global luxury finale · all 16 lots & Royal Skyport VIP.',
      defaultNameRu: 'Дубай Роял',
      defaultNameEn: 'Dubai Royal Fleet',
      fareScale: 26.0,
      priceScale: 22.0,
      unlockCost: 3500000,
      minCars: 10,
      minRating: 4.55,
      mapPos: { x: 70, y: 66 },
      starterCarKey: 'ev_robotaxi',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: [
        'slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2',
        'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1',
        'slot_wi_2', 'slot_ei_1',
        'slot_city_nw', 'slot_city_ne', 'slot_city_sw', 'slot_city_n1',
        'slot_city_se', 'slot_city_n2'
      ],
      layout: Object.freeze({
        laneZ: 8.2,
        entryX: -9.5,
        exitX: 9.5,
        kpp: { x: 0.0, z: 13.6 },
        barrierX: -6.8,
        acrossFuelX: 18.5,
        streetsLevel: 4,
        slotShift: { ncX: 0, wiZ: 0, eiZ: 0 },
        core: Object.freeze({
          parking_canopy: { x: 0.0, z: -3.5 },
          fuel_station: { x: -22.0, z: 0.8 },
          car_wash: { x: 22.0, z: 0.8 },
          workshop: { x: -21.5, z: -12.5 }
        })
      })
    }
  ]),

  BRANCHES: Object.freeze([
    { id: 'suburb', ru: 'Пригородный шаттл', en: 'Suburban Shuttle', maxLevel: 5, unlockCost: 2400, upgradeBase: 1600, hourlyIncomePerLvl: 32, globalMultPerLvl: 0.04 },
    { id: 'downtown', ru: 'Центральный экспресс', en: 'Downtown Express', maxLevel: 5, unlockCost: 9500, upgradeBase: 5800, hourlyIncomePerLvl: 110, globalMultPerLvl: 0.06 },
    { id: 'airport', ru: 'Аэропорт ФастЛейн', en: 'Airport FastLane', maxLevel: 5, unlockCost: 34000, upgradeBase: 19500, hourlyIncomePerLvl: 360, globalMultPerLvl: 0.08 },
    { id: 'neighbor_city', ru: 'Прибрежная франшиза', en: 'Coastal Franchise', maxLevel: 5, unlockCost: 110000, upgradeBase: 62000, hourlyIncomePerLvl: 1150, globalMultPerLvl: 0.11 },
    { id: 'capital', ru: 'Глобальный Мега-Хаб', en: 'Global Mega-Hub', maxLevel: 5, unlockCost: 380000, upgradeBase: 210000, hourlyIncomePerLvl: 3800, globalMultPerLvl: 0.15 }
  ]),

  ECONOMY: Object.freeze({
    UNPAID_UPKEEP_RATING_PENALTY: 0.05,
    ZONE_VALUATION_FACTOR: 0.85,
    DEMOLISH_REFUND_RATIO: 0.50
  }),

  // USD Store Packs (Playgama Bridge)
  IAP_PRODUCTS: Object.freeze([
    {
      id: 'cash_1m',
      icon: '💼',
      image: 'assets/iap/cash_1m.png',
      priceUsd: 0.99,
      consumable: true,
      bonusCash: 15000,
      badgeRu: 'Стартовый буст',
      badgeEn: 'Starter Boost',
      ru: 'Пакет инвестора (+$15K)',
      en: 'Investor Cash Pack (+$15K)',
      descRu: 'Мгновенно +$15 000 в кассу таксопарка.',
      descEn: 'Instant +$15,000 boost! Buy comfort cabs, upgrade your hub, or unlock Miami.'
    },
    {
      id: 'cash_5m',
      icon: '💰',
      image: 'assets/iap/cash_5m.png',
      priceUsd: 2.99,
      consumable: true,
      bonusCash: 85000,
      badgeRu: '+40% выгоды',
      badgeEn: '+40% Value',
      ru: 'Сейф магната (+$85K)',
      en: 'Tycoon Vault (+$85K)',
      descRu: 'Мгновенно +$85 000 на развитие парка.',
      descEn: 'Instant +$85,000 cash injection (+40% bonus). Unlock New York & EV fleet!'
    },
    {
      id: 'cash_10m',
      icon: '🏦',
      image: 'assets/iap/cash_10m.png',
      priceUsd: 4.99,
      consumable: true,
      bonusCash: 300000,
      badgeRu: '+75% выгоды',
      badgeEn: '+75% Value',
      ru: 'Корпоративный фонд (+$300K)',
      en: 'Corporate Fund (+$300K)',
      descRu: 'Мгновенно +$300 000 на расширение сети.',
      descEn: 'Instant +$300,000 funding (+75% value). Unlock London & Executive VIPs!'
    },
    {
      id: 'cash_100m',
      icon: '👑',
      image: 'assets/iap/cash_100m.png',
      priceUsd: 14.99,
      consumable: true,
      bonusCash: 2500000,
      badgeRu: '5× выгода',
      badgeEn: '5× Value',
      ru: 'Фонд мировой империи (+$2.5M)',
      en: 'Global Empire Pack (+$2.5M)',
      descRu: 'Максимальный грант +$2 500 000.',
      descEn: 'Ultimate +$2.5M vault (5× value!). Conquer Tokyo, Dubai & AirTaxis.'
    }
  ]),

  // 7-Day Daily Rewards Calendar (Cash, 2x Boost, Free Upgrade, Free Cars)
  DAILY_REWARDS: Object.freeze([
    { day: 1, type: 'cash', amount: 600, icon: '💵', title: 'Welcome Cash', titleRu: 'Приветственный кэш', label: '+$600', labelRu: '+$600' },
    { day: 2, type: 'boost', boostMin: 10, cashBonus: 800, icon: '⚡', title: '2× Income Rush', titleRu: '2× доход на 10 мин', label: '2× 10m + $800', labelRu: '2× 10м + $800' },
    { day: 3, type: 'upgrade', cashFallback: 2200, icon: '🛠️', title: 'Free Base Upgrade', titleRu: 'Бесплатный апгрейд', label: 'Free Upgrade', labelRu: 'Беспл. апгрейд' },
    { day: 4, type: 'cash', amount: 3500, icon: '💰', title: 'Tycoon Stash', titleRu: 'Сейф магната', label: '+$3.5K', labelRu: '+$3.5K' },
    { day: 5, type: 'car', carKey: 'comf_prios', cashFallback: 5400, icon: '🚕', title: 'Free Hybrid Cab', titleRu: 'Гибрид в подарок', label: 'Toyo Prios', labelRu: 'Тойо Приос' },
    { day: 6, type: 'boost', boostMin: 20, cashBonus: 8000, icon: '🔥', title: 'Mega Surge', titleRu: 'Мега-ускорение', label: '2× 20m + $8K', labelRu: '2× 20м + $8K' },
    { day: 7, type: 'exclusive_random', cashBonus: 25000, cashFallback: 60000, icon: '★', title: 'Random Exclusive ★', titleRu: 'Случайный Эксклюзив ★', label: '1 of 5 ★ + $25K', labelRu: '1 из 5 ★ + $25K' }
  ]),

  // 8-Slice Lucky Spin Wheel (first spin FREE + every 5 min or Rewarded Ad)
  LUCKY_SPIN: Object.freeze({
    COOLDOWN_MS: 300000,
    EXCLUSIVE_PITY_LIMIT: 25,
    EXCLUSIVE_CHANCE_PCT: 3,
    JACKPOT_CHANCE_PCT: 4,
    SLICES: Object.freeze([
      { id: 'cash_small', type: 'cash', mult: 1.0, weight: 24, color: '#f59e0b', label: 'CASH DROP', labelEn: 'CASH DROP', labelRu: 'КЭШ-ДРОП', icon: '💵' },
      { id: 'boost_5m', type: 'boost', boostMin: 5, weight: 18, color: '#10b981', label: '2× INCOME', labelEn: '2× INCOME', labelRu: '2× ДОХОД', icon: '⚡' },
      { id: 'tune_all', type: 'tune', weight: 15, color: '#38bdf8', label: 'FULL TUNE', labelEn: 'FULL TUNE', labelRu: 'ТОП-ТЮНИНГ', icon: '🛠️' },
      { id: 'cash_big', type: 'cash', mult: 2.5, weight: 17, color: '#eab308', label: 'BIG BAG', labelEn: 'BIG BAG', labelRu: 'КРУПНЫЙ КУШ', icon: '💰' },
      { id: 'green_wave', type: 'wave', durationMs: 45000, weight: 10, color: '#22c55e', label: 'GREEN WAVE', labelEn: 'GREEN WAVE', labelRu: 'ЗЕЛЁНАЯ ВОЛНА', icon: '🟢' },
      { id: 'free_upg', type: 'upgrade', weight: 9, color: '#a855f7', label: 'FREE UPGRADE', labelEn: 'FREE UPGRADE', labelRu: 'БЕСПЛ. АПГРЕЙД', icon: '🏗️' },
      { id: 'jackpot', type: 'cash', mult: 18.0, weight: 4, color: '#ffb800', label: 'JACKPOT!', labelEn: 'JACKPOT!', labelRu: 'ДЖЕКПОТ!', icon: '👑', isJackpot: true },
      { id: 'exclusive_car', type: 'exclusive', weight: 3, color: '#c084fc', label: 'EXCLUSIVE ★', labelEn: 'EXCLUSIVE ★', labelRu: 'ЭКСКЛЮЗИВ ★', icon: '★', isExclusive: true }
    ])
  }),

  QUEST_CHAIN: Object.freeze([
    { id: 'q1_trip1', metric: 'trips_completed', target: 1, reward: 220, shortRu: 'Поездка', shortEn: 'Ride', ru: 'Выполнить первый заказ', en: 'Complete your first taxi ride' },
    { id: 'q2_trips3', metric: 'trips_completed', target: 3, reward: 380, shortRu: 'Поездки', shortEn: 'Rides', ru: 'Выполнить 3 поездки', en: 'Complete 3 passenger rides' },
    { id: 'q3_driver1', metric: 'drivers_hired_count', target: 1, reward: 450, shortRu: 'Водитель', shortEn: 'Driver', ru: 'Нанять первого водителя', en: 'Hire your first driver in Staff' },
    { id: 'q4_cars2', metric: 'cars_count', target: 2, reward: 750, shortRu: 'Авто', shortEn: 'Fleet', ru: 'Купить второе жёлтое такси', en: 'Expand your fleet to 2 cars' },
    { id: 'q5_dispatch', metric: 'zone_dispatch_hub', target: 1, reward: 950, shortRu: 'Вышка', shortEn: 'Tower', ru: 'Построить диспетчерскую вышку', en: 'Build Dispatch Tower for Auto-Dispatch' },
    { id: 'q6_staff1', metric: 'base_staff_count', target: 1, reward: 800, shortRu: 'Персонал', shortEn: 'Staff', ru: 'Нанять специалиста на станцию', en: 'Hire your first station tech or operator' },
    { id: 'q7_ad1', metric: 'marketing_total_levels', target: 1, reward: 700, shortRu: 'Реклама', shortEn: 'Ads', ru: 'Улучшить рекламу парка', en: 'Boost ride demand in Business → Ads' },
    { id: 'q8_trips10', metric: 'trips_completed', target: 10, reward: 1400, shortRu: 'Поездки', shortEn: 'Rides', ru: 'Выполнить 10 поездок', en: 'Complete 10 passenger rides' },
    { id: 'q9_land1', metric: 'land_sectors_owned', target: 1, reward: 1800, shortRu: 'Участок', shortEn: 'Land', ru: 'Купить 1-й участок расширения', en: 'Buy 1st expansion land sector' },
    { id: 'q10_canopy2', metric: 'zone_parking_canopy', target: 2, reward: 2200, shortRu: 'Терминал', shortEn: 'Terminal', ru: 'Улучшить терминал до 2 ур.', en: 'Upgrade Taxi Terminal to Lvl 2' },
    { id: 'q11_cars4', metric: 'cars_count', target: 4, reward: 3200, shortRu: 'Авто', shortEn: 'Fleet', ru: 'Собрать автопарк из 4 машин', en: 'Grow fleet to 4 active cabs' },
    { id: 'q12_miami', metric: 'branches_total_levels', target: 1, reward: 4800, shortRu: 'Филиал', shortEn: 'Hub', ru: 'Открыть региональный филиал', en: 'Launch a regional hub or expand to Miami' }
  ]),

  PROGRESSION: Object.freeze({
    LOGIN_REWARDS_7_DAYS: Object.freeze([600, 800, 2200, 3500, 5400, 8000, 25000]),
    OFFLINE_MIN_SEC: 180,
    OFFLINE_MAX_MS: 14400000,
    OFFLINE_EFFICIENCY: 0.5,
    SHORTFALL_AD_MAX_RATIO: 0.45,
    SESSION_TASKS: Object.freeze([
      { id: 'st_rides5', metric: 'trips', target: 5, ru: 'Серия заказов', en: 'Dispatch 5 rides' },
      { id: 'st_wave', metric: 'events', target: 1, ru: 'Поймать событие', en: 'Catch a street event' },
      { id: 'st_clean3', metric: 'cleanRides', target: 3, ru: '3 чистые поездки', en: '3 clean rides' }
    ]),
    REWARDED_AD: Object.freeze({
      REVENUE_MULTIPLIER: 2.0,
      REVENUE_BOOST_DURATION_MS: 300000, // 5 min 2x boost
      EMERGENCY_SUPPLY_RATIO: 1.0,
      CASH_COOLDOWN_MS: 120000,
      CASH_BASE: 650,
      CASH_PER_CAR: 350,
      CASH_VALUATION_RATE: 0.03,
      CASH_MIN: 800,
      CASH_MAX: 250000,
      EMERGENCY_ZERO_MONEY_REWARD: 1200
    }),
    PRESTIGE: Object.freeze({
      MIN_PARK_VALUATION: 500000,
      REVENUE_BONUS_PER_POINT: 0.20,
      VALUATION_DIVISOR: 500000
    }),
    ACHIEVEMENTS: Object.freeze([
      { id: 'first_trip', ru: 'Первый клиент', en: 'First Fare', descRu: 'Завершите свою первую поездку с пассажиром.', descEn: 'Complete your first passenger ride.', reward: 250 },
      { id: 'tactile_pro', ru: 'Мастер бокса', en: 'Pitstop Pro', descRu: 'Обслужите 3 машины на постах базы.', descEn: 'Manually service 3 cars at base bays.', reward: 650 },
      { id: 'first_driver', ru: 'Первый наём', en: 'Job Creator', descRu: 'Наймите первого водителя в штат.', descEn: 'Hire your first taxi driver.', reward: 400 },
      { id: 'automated_base', ru: 'Полный автопилот', en: 'Autopilot Hub', descRu: 'Наймите специалистов на 4 разные должности.', descEn: 'Hire staff across 4 different roles.', reward: 2400 },
      { id: 'fleet_4', ru: 'Малый автопарк', en: 'Growing Fleet', descRu: 'Имейте в парке одновременно 4 машины.', descEn: 'Own 4 cars simultaneously.', reward: 1600 },
      { id: 'fleet_10', ru: 'Крупный перевозчик', en: 'Metro Carrier', descRu: 'Расширьте автопарк до 10 машин.', descEn: 'Expand your fleet to 10 cars.', reward: 9500 },
      { id: 'ev_pioneer', ru: 'Нулевой выхлоп', en: 'Electric Pioneer', descRu: 'Купите электромобиль-такси (EV).', descEn: 'Purchase an Electro EV taxi.', reward: 4500 },
      { id: 'comfort_owner', ru: 'Класс Комфорт', en: 'Comfort Class', descRu: 'Купите автомобиль класса Комфорт.', descEn: 'Purchase a Comfort class car.', reward: 1800 },
      { id: 'business_owner', ru: 'Бизнес-статус', en: 'Executive Fleet', descRu: 'Купите автомобиль класса Бизнес.', descEn: 'Purchase a Business class car.', reward: 8500 },
      { id: 'all_plots', ru: 'Магнат недвижимости', en: 'Land Mogul', descRu: 'Откройте 5 секторов территории.', descEn: 'Unlock 5 land expansion sectors.', reward: 12000 },
      { id: 'branch_owner', ru: 'Владелец франшизы', en: 'City Franchise', descRu: 'Откройте первый региональный филиал.', descEn: 'Open your first regional franchise hub.', reward: 4200 },
      { id: 'vip_unlocked', ru: 'Сервис 5 звёзд', en: '5-Star Reputation', descRu: 'Удерживайте рейтинг ≥ 4.70★ после 15+ поездок.', descEn: 'Hold ≥ 4.70★ rating after 15+ rides.', reward: 2800 },
      { id: 'trips_100', ru: 'Сотня рейсов', en: '100 Rides Club', descRu: 'Выполните 100 поездок с пассажирами.', descEn: 'Complete 100 passenger rides.', reward: 6500 },
      { id: 'millionaire', ru: 'Миллионер', en: 'Dollar Millionaire', descRu: 'Достигните оценки таксопарка $1M.', descEn: 'Reach $1M empire valuation.', reward: 25000 }
    ])
  })
});
