// js/config.js
// Единый конфигурационный модуль v3: расширенная территория, 5 участков земли, 12 слотов, 16 зданий,
// 2 смены по 5 уровней (30->15с / 40->20с / 60->30с), 7 расходников, жёсткая экономика и анти-AFK

export const CONFIG = Object.freeze({
  SAVE_VERSION: 4,
  STORAGE_KEY: 'taxi_park_tycoon_save_v3',
  LEGACY_STORAGE_KEY: 'taxi_park_tycoon_save_v2',
  LEADERBOARD_NAME: 'parkValuation',

  DEV_CHEATS: Object.freeze({
    ENABLED: false,
    INFINITE_BALANCE: 999999999
  }),

  NETWORK_SIM: Object.freeze({
    BG_REVENUE_MULT: 0.80,
    BG_FINE_MULT: 0.40,
    BG_BREAK_MULT: 0.40,
    BG_CRITICAL_TOAST_COOLDOWN_MS: 35000,
    CITY_SYNERGY_BONUS_PER_CITY: 0.06
  }),

  SIMULATION: Object.freeze({
    FIXED_DT_MS: 100,
    FIXED_DT_SEC: 0.1,
    MAX_FRAME_DT_MS: 1000,
    MAX_STEPS_PER_FRAME: 40,
    SPEED_MULTIPLIERS: Object.freeze([1, 2, 4]),
    BASE_REAL_SEC_PER_GAME_HOUR: 10.5,
    AUTOSAVE_INTERVAL_SEC: 25,
    IDLE_DIRECTOR_PENALTY_ENABLED: false,
    FIRST_INTERSTITIAL_DELAY_MS: 0,
    INTERSTITIAL_COOLDOWN_MS: 65000
  }),

  INITIAL: Object.freeze({
    MONEY: 55000,
    PARK_RATING: 5.0,
    NOVICE_TRIPS_COUNT: 6,
    RATING_WINDOW_SIZE: 40,
    START_DAY: 1,
    START_SEASON_INDEX: 0, // Весна -> летние шины
    START_MINUTE_OF_DAY: 660, // 11:00 AM bright sunny start
    CAR: Object.freeze({
      modelKey: 'econ_sedan_old',
      nameRu: 'Ладия Гранто (б/у)',
      nameEn: 'Ladia Granto (Used)',
      carClass: 'economy',
      engine: 72,
      suspension: 70,
      fuel: 42,
      cleanliness: 52,
      tireType: 'summer',
      tireCondition: 78,
      mileage: 78400,
      isUsed: true,
      hasHiddenDefect: false,
      purchasePrice: 65000
    }),
    PLAYER_DRIVER: Object.freeze({
      id: 'player',
      nameRu: 'Вы (Владелец)',
      nameEn: 'You (Owner)',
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
    DAYS_PER_SEASON: 5,
    PERIODS: Object.freeze([
      { id: 'night', ru: 'Ночь', en: 'Night', startHour: 0, endHour: 6, demandMultiplier: 0.45, fareMultiplier: 1.35, unpleasantChanceMultiplier: 1.8 },
      { id: 'morning_peak', ru: 'Утренний пик', en: 'Morning Rush', startHour: 7, endHour: 9, demandMultiplier: 1.9, fareMultiplier: 1.15, unpleasantChanceMultiplier: 1.0 },
      { id: 'day', ru: 'День', en: 'Daytime', startHour: 10, endHour: 16, demandMultiplier: 1.08, fareMultiplier: 1.0, unpleasantChanceMultiplier: 0.9 },
      { id: 'evening_peak', ru: 'Вечерний пик', en: 'Evening Rush', startHour: 17, endHour: 19, demandMultiplier: 2.0, fareMultiplier: 1.20, unpleasantChanceMultiplier: 1.0 },
      { id: 'evening', ru: 'Вечер', en: 'Evening', startHour: 20, endHour: 23, demandMultiplier: 1.25, fareMultiplier: 1.08, unpleasantChanceMultiplier: 1.15 }
    ]),
    SEASONS: Object.freeze([
      { id: 'spring', index: 0, requiredTire: 'summer', ru: 'Весна', en: 'Spring', weatherRu: 'переменная', weatherEn: 'partly cloudy', icon: '🌱', dirtMultiplier: 1.3, fuelMultiplier: 1.0, tireWearMultiplier: 1.0, demandMultiplier: 1.0, distanceMultiplier: 1.0, requiresWinterTires: false, groundColorDay: '#6d8b58', groundColorNight: '#1d2b1f', fogDay: '#c7d8c9', fogNight: '#111927' },
      { id: 'summer', index: 1, requiredTire: 'summer', ru: 'Лето', en: 'Summer', weatherRu: 'ясно', weatherEn: 'sunny', icon: '☀️', dirtMultiplier: 0.95, fuelMultiplier: 1.0, tireWearMultiplier: 1.0, demandMultiplier: 1.0, distanceMultiplier: 0.85, requiresWinterTires: false, groundColorDay: '#769c48', groundColorNight: '#1f2e1a', fogDay: '#cfe4f5', fogNight: '#101827' },
      { id: 'autumn', index: 2, requiredTire: 'winter', ru: 'Осень', en: 'Autumn', weatherRu: 'дождь и слякоть', weatherEn: 'rain & sleet', icon: '🍂', dirtMultiplier: 1.55, fuelMultiplier: 1.06, tireWearMultiplier: 1.15, demandMultiplier: 1.15, distanceMultiplier: 1.0, requiresWinterTires: true, groundColorDay: '#8e7347', groundColorNight: '#292117', fogDay: '#cbd2d9', fogNight: '#131a26' },
      { id: 'winter', index: 3, requiredTire: 'winter', ru: 'Зима', en: 'Winter', weatherRu: 'снег и гололёд', weatherEn: 'snow & ice', icon: '❄️', dirtMultiplier: 1.2, fuelMultiplier: 1.22, tireWearMultiplier: 1.65, demandMultiplier: 1.4, distanceMultiplier: 1.05, requiresWinterTires: true, groundColorDay: '#dde5ec', groundColorNight: '#2d3b4e', fogDay: '#dfe7ef', fogNight: '#152033' }
    ]),
    SKY_KEYFRAMES: Object.freeze([
      { hour: 0, skyTop: '#0d1832', skyBottom: '#192a4f', sunIntensity: 0.24, ambientIntensity: 0.34, streetLights: true },
      { hour: 5, skyTop: '#243a68', skyBottom: '#5a6f9c', sunIntensity: 0.42, ambientIntensity: 0.46, streetLights: true },
      { hour: 7, skyTop: '#6da2dc', skyBottom: '#ffd19c', sunIntensity: 1.15, ambientIntensity: 0.72, streetLights: false },
      { hour: 12, skyTop: '#6cb2f2', skyBottom: '#dcf0ff', sunIntensity: 1.56, ambientIntensity: 0.94, streetLights: false },
      { hour: 18, skyTop: '#694b86', skyBottom: '#ff9b62', sunIntensity: 1.04, ambientIntensity: 0.56, streetLights: false },
      { hour: 21, skyTop: '#111e3c', skyBottom: '#1d325c', sunIntensity: 0.28, ambientIntensity: 0.36, streetLights: true },
      { hour: 24, skyTop: '#0d1832', skyBottom: '#192a4f', sunIntensity: 0.24, ambientIntensity: 0.34, streetLights: true }
    ])
  }),

  // 7 расходников базы с плавным расходом и 3 уровнями качества поставщика
  WAREHOUSE: Object.freeze({
    RESOURCES: Object.freeze({
      fuel: { id: 'fuel', ru: 'Бензин АИ-95', en: 'Fuel AI-95', unitRu: 'л', unitEn: 'L', baseCap: 600, start: 220, unitCost: 36, color: '#22c55e', tankLitersPerCar: 65 },
      energy: { id: 'energy', ru: 'Заряд EV / Сеть', en: 'EV & Grid Power', unitRu: 'кВт·ч', unitEn: 'kWh', baseCap: 350, start: 140, unitCost: 11, color: '#a855f7', kwhPerCar: 85 },
      chem: { id: 'chem', ru: 'Автохимия', en: 'Wash Foam', unitRu: 'л', unitEn: 'L', baseCap: 60, start: 18, unitCost: 85, color: '#0ea5e9', perWash: 4.2 },
      parts: { id: 'parts', ru: 'Запчасти', en: 'Spare Parts', unitRu: 'шт', unitEn: 'pcs', baseCap: 36, start: 12, unitCost: 620, color: '#f59e0b', perMaint: 3, perRepair: 7 },
      oil: { id: 'oil', ru: 'Масло и фильтры', en: 'Oil & Filters', unitRu: 'л', unitEn: 'L', baseCap: 45, start: 15, unitCost: 250, color: '#eab308', perMaint: 4.0, perRepair: 6.0 },
      tires: { id: 'tires', ru: 'Сезонные шины', en: 'Season Tires', unitRu: 'кмп', unitEn: 'sets', baseCap: 16, start: 5, unitCost: 3200, color: '#64748b', perChange: 1 },
      provisions: { id: 'provisions', ru: 'Кофе и продукты', en: 'Coffee & Food', unitRu: 'порц', unitEn: 'pcs', baseCap: 120, start: 30, unitCost: 75, color: '#fb7185', perSale: 1.8 }
    }),
    BATCHES: Object.freeze([
      { id: 'small', ru: 'Малая (25%)', en: 'Small (25%)', fillRatio: 0.25, discount: 0.0, deliverySec: 16 },
      { id: 'medium', ru: 'Опт (55%, −8%)', en: 'Bulk (55%, −8%)', fillRatio: 0.55, discount: 0.08, deliverySec: 22 },
      { id: 'full', ru: 'Полный (−15%)', en: 'Full (−15%)', fillRatio: 1.0, discount: 0.15, deliverySec: 28 }
    ]),
    SUPPLIER_TIERS: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом (дешевле)', en: 'Economy', costMult: 0.82, deliveryMult: 1.25, wearMult: 1.12, ratingBonus: -0.05, qualityScore: 0.72, descRu: '−18% к цене, дольше доставка, +12% износ', descEn: '−18% price, slower truck, +12% wear' },
      standard: { id: 'standard', ru: 'Стандарт', en: 'Standard', costMult: 1.0, deliveryMult: 1.0, wearMult: 1.0, ratingBonus: 0.0, qualityScore: 1.0, descRu: 'Базовая цена и заводские нормы', descEn: 'Standard price and OEM specs' },
      premium: { id: 'premium', ru: 'Премиум (+ресурс)', en: 'Premium', costMult: 1.28, deliveryMult: 0.85, wearMult: 0.85, ratingBonus: 0.12, qualityScore: 1.25, descRu: '+28% к цене, быстрее доставка, −15% износ и +0.12★', descEn: '+28% price, faster delivery, −15% wear & +0.12★' }
    }),
    BUILDING_HOURLY_DRAIN: Object.freeze({
      energyPerActiveBuilding: 1.25,
      provisionsPerCafeHour: 2.5,
      oilPerWorkshopHour: 0.30
    }),
    STORAGE_UPGRADES: Object.freeze({
      MAX_LEVEL: 5,
      CAPACITY_MULTS: Object.freeze([1.0, 1.0, 1.55, 2.25, 3.2, 4.5]),
      BASE_COSTS: Object.freeze({
        fuel: 24000,
        energy: 22000,
        chem: 19000,
        parts: 26000,
        oil: 20000,
        tires: 25000,
        provisions: 18000
      }),
      COST_MULT: 1.75
    })
  }),

  MARKET: Object.freeze({
    DRIFT_INTERVAL_HOURS: 6,
    EVENT_MIN_GAP_HOURS: 36,
    EVENT_MAX_GAP_HOURS: 56,
    FIRST_EVENT_HOURS: 18,
    EVENT_BANNER_DURATION_SEC: 14,
    LOCAL_EVENT_COOLDOWN_MIN_H: 18,
    LOCAL_EVENT_COOLDOWN_MAX_H: 30,
    TARIFF_MIN_OFFSET: -30,
    TARIFF_MAX_OFFSET: 60,
    EVENTS: Object.freeze([
      {
        id: 'import_fuel_surge',
        kind: 'crisis',
        durationHours: 20,
        ru: 'Скачок цен на импорт ГСМ и запчасти',
        en: 'Fuel & Parts Import Surge',
        descRu: 'Бензин +55%, масло +30%, запчасти +25%. Конкуренты подняли тарифы (+28%).',
        descEn: 'Fuel +55%, oil +30%, parts +25%. Rivals raised fares (+28%).',
        resourceMults: { fuel: 1.55, oil: 1.30, parts: 1.25 },
        competitorMult: 1.28,
        demandMult: 0.96
      },
      {
        id: 'oil_crash',
        kind: 'deal',
        durationHours: 22,
        ru: 'Обвал мировых котировок нефти',
        en: 'Crude Oil Price Crash',
        descRu: 'Бензин подешевел (−42%), масло (−25%)! Закупайте резервуары и снижайте тарифы.',
        descEn: 'Fuel crashed (−42%), oil (−25%)! Stock up & undercut rivals.',
        resourceMults: { fuel: 0.58, oil: 0.75 },
        competitorMult: 0.86,
        demandMult: 1.15
      },
      {
        id: 'refinery_sale',
        kind: 'deal',
        durationHours: 18,
        ru: 'Оптовый слив излишков нефтебазы',
        en: 'Refinery Wholesale Sale',
        descRu: 'АИ-95 −35%, автохимия −20%. Удачный момент пополнить склады.',
        descEn: 'Fuel −35%, wash foam −20%. Ideal time to refill base storage.',
        resourceMults: { fuel: 0.65, chem: 0.80 },
        competitorMult: 0.92,
        demandMult: 1.08
      },
      {
        id: 'competitor_dumping',
        kind: 'dumping',
        durationHours: 18,
        ru: 'Ценовая война агрегаторов-конкурентов',
        en: 'Competitor Price War',
        descRu: 'Конкуренты уронили ценник (−22%)! Снижайте тарифы, иначе потеряете поток заказов.',
        descEn: 'Rivals slashed fares (−22%)! Lower tariffs to defend ride share.',
        resourceMults: { fuel: 0.92 },
        competitorMult: 0.78,
        demandMult: 1.04
      },
      {
        id: 'competitor_strike',
        kind: 'boom',
        durationHours: 16,
        ru: 'Забастовка водителей у конкурентов',
        en: 'Rival Fleet Strike',
        descRu: 'У конкурентов не хватает машин: их цены +35%, спрос в городе +40%!',
        descEn: 'Rival shortages push rates +35% and city demand +40%!',
        resourceMults: {},
        competitorMult: 1.35,
        demandMult: 1.40
      },
      {
        id: 'ev_green_week',
        kind: 'boom',
        durationHours: 24,
        ru: 'Городская программа «Чистый EV-транспорт»',
        en: 'Green City EV Week',
        descRu: 'Заказы на Эко EV +65%, электроэнергия −30%, бензин +18%.',
        descEn: 'EV ride demand +65%, grid power −30%, gasoline +18%.',
        resourceMults: { energy: 0.70, fuel: 1.18 },
        competitorMult: 1.10,
        demandMult: 1.12,
        classDemandMult: { electro: 1.65 }
      },
      {
        id: 'parts_shortage',
        kind: 'crisis',
        durationHours: 20,
        ru: 'Логистический кризис запчастей и шин',
        en: 'Parts & Tire Supply Crunch',
        descRu: 'Запчасти +48%, шины +42%, масло +25%. Ставки по городу выросли (+18%).',
        descEn: 'Parts +48%, tires +42%, oil +25%. City fares up +18%.',
        resourceMults: { parts: 1.48, tires: 1.42, oil: 1.25 },
        competitorMult: 1.18,
        demandMult: 1.0
      },
      {
        id: 'city_festival',
        kind: 'boom',
        durationHours: 16,
        ru: 'Международный форум и туристический пик',
        en: 'Global Forum & Tourism Peak',
        descRu: 'Спрос на Комфорт и Бизнес +50%, общий рынок тарифов +24%, продукты +18%.',
        descEn: 'Comfort & Business demand +50%, market fares +24%, food +18%.',
        resourceMults: { fuel: 1.10, provisions: 1.18 },
        competitorMult: 1.24,
        demandMult: 1.34,
        classDemandMult: { comfort: 1.45, comfort_plus: 1.5, business: 1.55 }
      },
      {
        id: 'energy_tariff_hike',
        kind: 'crisis',
        durationHours: 18,
        ru: 'Скачок промышленных тарифов на энергию',
        en: 'Industrial Power Tariff Spike',
        descRu: 'Электроэнергия +55%, бензин +12%, конкуренты подняли цены (+16%). Днём спасает своя СЭС!',
        descEn: 'Grid energy +55%, fuel +12%, rival fares +16%. Daytime solar helps!',
        resourceMults: { energy: 1.55, fuel: 1.12 },
        competitorMult: 1.16,
        demandMult: 0.98
      },
      {
        id: 'wholesale_chem_deal',
        kind: 'deal',
        durationHours: 20,
        ru: 'Распродажа на федеральной автобазе снабжения',
        en: 'Federal Depot Clearance',
        descRu: 'Скидки на автохимию (−40%), запчасти (−30%), масло (−28%) и шины (−28%)!',
        descEn: 'Clearance on Wash Foam (−40%), Parts (−30%), Oil (−28%) & Tires (−28%)!',
        resourceMults: { chem: 0.60, parts: 0.70, oil: 0.72, tires: 0.72 },
        competitorMult: 0.96,
        demandMult: 1.05
      },
      {
        id: 'inflation_wave',
        kind: 'crisis',
        durationHours: 22,
        ru: 'Волна инфляции и удорожание логистики',
        en: 'Inflation & Logistics Surge',
        descRu: 'Все расходники подорожали на +20..30%, но пассажиры готовы платить +22%.',
        descEn: 'All supplies up +20..30%, while market ride fares climb +22%.',
        resourceMults: { fuel: 1.22, parts: 1.28, provisions: 1.30, chem: 1.22, tires: 1.20 },
        competitorMult: 1.22,
        demandMult: 0.95
      },
      {
        id: 'tire_factory_boom',
        kind: 'deal',
        durationHours: 20,
        ru: 'Перепроизводство на шинном комбинате',
        en: 'Tire Plant Surplus Sale',
        descRu: 'Комплекты сезонных шин −45%! Отличный момент закупиться перед сменой сезона.',
        descEn: 'Seasonal tire sets −45% off! Stock up before the next season shift.',
        resourceMults: { tires: 0.55 },
        competitorMult: 0.98,
        demandMult: 1.04
      },
      {
        id: 'bad_weather_surge',
        kind: 'boom',
        durationHours: 14,
        ru: 'Штормовой циклон — бум вызовов такси',
        en: 'Storm Cyclone — Taxi Surge',
        descRu: 'Горожане пересели на такси: спрос +55%, цены конкурентов +26%, химия +20%.',
        descEn: 'Storm drives ride demand +55%, rival fares +26%, wash foam +20%.',
        resourceMults: { chem: 1.20 },
        competitorMult: 1.26,
        demandMult: 1.55
      },
      {
        id: 'food_harvest_deal',
        kind: 'deal',
        durationHours: 18,
        ru: 'Оптовая ярмарка кофе и продуктов',
        en: 'Wholesale Food & Coffee Expo',
        descRu: 'Кофе и продукты −40%, повышенный трафик у придорожного маркета!',
        descEn: 'Coffee & food −40%, boosted roadside market traffic!',
        resourceMults: { provisions: 0.60 },
        competitorMult: 1.0,
        demandMult: 1.08
      }
    ]),
    LOCAL_EVENTS: Object.freeze([
      {
        id: 'sudden_rain',
        kind: 'boom',
        icon: '🌧️',
        durationHours: 5,
        ru: 'Проливной ливень в районе',
        en: 'Heavy Local Rainstorm',
        descRu: 'Спрос на такси +32%, конкуренты подняли чеки (+15%), машины быстрее пачкаются.',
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
        ru: 'Окончание матча на стадионе',
        en: 'Stadium Match Ending',
        descRu: 'Болельщики разбирают машины: спрос +42% (Комфорт +30%), тарифы рынка +18%.',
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
        ru: 'Скидка дня на местной нефтебазе',
        en: 'Local Depot Fuel Promo',
        descRu: 'Бензин −24% и масло −15% на 6 часов! Выгодно залить склад впрок.',
        descEn: 'Fuel −24% & oil −15% for 6 hours! Great window to stock up.',
        resourceMults: { fuel: 0.76, oil: 0.85 },
        competitorMult: 0.94,
        demandMult: 1.05
      },
      {
        id: 'rival_promo_flash',
        kind: 'dumping',
        icon: '📉',
        durationHours: 5.5,
        ru: 'Промо-акция конкурентов с промокодами',
        en: 'Rival Promo Code Push',
        descRu: 'Агрегатор-конкурент снизил цены (−16%). Подправьте тарифы, чтобы не терять заказы.',
        descEn: 'Rival platform dropped fares (−16%). Adjust tariffs to keep order flow.',
        resourceMults: {},
        competitorMult: 0.84,
        demandMult: 0.95
      },
      {
        id: 'center_roadworks',
        kind: 'crisis',
        icon: '🚧',
        durationHours: 6,
        ru: 'Ремонт магистрали и пробки в центре',
        en: 'Downtown Roadworks & Gridlock',
        descRu: 'Заказы подорожали (+14%), но износ подвески и расход чуть выше; спрос −8%.',
        descEn: 'Rival fares +14% due to congestion, slight demand dip (−8%).',
        resourceMults: { fuel: 1.12 },
        competitorMult: 1.14,
        demandMult: 0.92
      },
      {
        id: 'flight_delays',
        kind: 'boom',
        icon: '✈️',
        durationHours: 5,
        ru: 'Массовое прибытие чартеров и поездов',
        en: 'Charter Flights Arrival Wave',
        descRu: 'Взлёт заказов Комфорт/Бизнес (+45%) и повышенный средний чек (+16%).',
        descEn: 'Comfort & Business rides +45%, market fares +16%.',
        resourceMults: {},
        competitorMult: 1.16,
        demandMult: 1.24,
        classDemandMult: { comfort: 1.35, comfort_plus: 1.45, business: 1.45 }
      },
      {
        id: 'grid_offpeak_discount',
        kind: 'deal',
        icon: '⚡',
        durationHours: 6,
        ru: 'Ночной/дневной дисконт энергосети',
        en: 'Off-Peak Grid Power Discount',
        descRu: 'Электричество для EV и базы −28%! Выгодно зарядить аккумуляторы.',
        descEn: 'EV & base electricity −28% off! Stock up grid capacity.',
        resourceMults: { energy: 0.72 },
        competitorMult: 1.0,
        demandMult: 1.04,
        classDemandMult: { electro: 1.25 }
      },
      {
        id: 'parts_shortage_local',
        kind: 'crisis',
        icon: '🔧',
        durationHours: 6.5,
        ru: 'Задержка фуры с запчастями и шинами',
        en: 'Local Parts Truck Delay',
        descRu: 'Запчасти +26%, шины +22%. Приберегите склад или компенсируйте тарифом (+10%).',
        descEn: 'Parts +26%, tires +22%. Market fares +10%.',
        resourceMults: { parts: 1.26, tires: 1.22 },
        competitorMult: 1.10,
        demandMult: 0.98
      },
      {
        id: 'commute_wave',
        kind: 'boom',
        icon: '🚕',
        durationHours: 4.5,
        ru: 'Деловой съезд и оживление в городе',
        en: 'City Business Rush Wave',
        descRu: 'Поток заказов +28% по всем тарифам, ставки конкурентов +12%.',
        descEn: 'Broad +28% order demand boost, rival rates +12%.',
        resourceMults: {},
        competitorMult: 1.12,
        demandMult: 1.28
      }
    ])
  }),

  STATION_BREAKDOWN: Object.freeze({
    MIN_TOTAL_SERVICES: 15,
    MIN_USES_BEFORE_BREAK: 35,
    MAX_USES_GUARANTEED: 50,
    BASE_CHANCE_AT_MIN: 0.08,
    STEP_CHANCE: 0.06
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

  // 5 выкупаемых секторов земли вокруг просторного комплекса и вдоль шоссе (Z = 28)
  LAND_SECTORS: Object.freeze({
    west_roadside: {
      id: 'west_roadside',
      ru: 'Западная полоса у шоссе',
      en: 'West Highway Frontage',
      descRu: 'Придорожный фасад с карманом парковки вдоль трассы (2 слота под маркет, шоурум, рекламу или уникальную постройку города).',
      descEn: 'Highway-facing frontage with customer parking bays (2 roadside slots).',
      cost: 85000,
      slotType: 'roadside',
      bounds: { cx: -24.5, cz: 17.2, w: 20.4, d: 8.6 },
      slotIds: ['slot_rw_1', 'slot_rw_2']
    },
    east_roadside: {
      id: 'east_roadside',
      ru: 'Восточная полоса у шоссе',
      en: 'East Highway Frontage',
      descRu: 'Восточный фасад с гостевой парковкой на выезде (2 придорожных слота под магазины и рекламу).',
      descEn: 'East highway exit frontage with parking bays (2 roadside commercial slots).',
      cost: 115000,
      slotType: 'roadside',
      bounds: { cx: 24.5, cz: 17.2, w: 20.4, d: 8.6 },
      slotIds: ['slot_re_1', 'slot_re_2']
    },
    north_courtyard: {
      id: 'north_courtyard',
      ru: 'Северный сектор базы',
      en: 'North Base Sector',
      descRu: 'Просторная территория за северным проездом (3 дворовых слота под офисы, кафе, автошколу и спецобъекты).',
      descEn: 'Spacious sector across the north avenue (3 courtyard slots for HQ, cafe, academy).',
      cost: 135000,
      slotType: 'courtyard',
      bounds: { cx: 0.0, cz: -28.0, w: 38.0, d: 11.4 },
      slotIds: ['slot_nc_1', 'slot_nc_2', 'slot_nc_3']
    },
    west_industrial: {
      id: 'west_industrial',
      ru: 'Западный промсектор',
      en: 'West Industrial Yard',
      descRu: 'Западное крыло комплекса с отдельным проездом (3 просторных слота под склад, СЭС, депо или шиномонтаж).',
      descEn: 'Western compound wing with dedicated road (3 spacious courtyard slots).',
      cost: 175000,
      slotType: 'courtyard',
      bounds: { cx: -39.0, cz: -5.5, w: 11.4, d: 33.4 },
      slotIds: ['slot_wi_1', 'slot_wi_2', 'slot_wi_3']
    },
    east_industrial: {
      id: 'east_industrial',
      ru: 'Восточный техсектор',
      en: 'East Service Yard',
      descRu: 'Восточное крыло техкомплекса за проездом (2 больших слота под сервис, шиномонтаж и спецздания).',
      descEn: 'Eastern service compound wing (2 large courtyard slots).',
      cost: 210000,
      slotType: 'courtyard',
      bounds: { cx: 39.0, cz: -5.5, w: 11.4, d: 33.4 },
      slotIds: ['slot_ei_1', 'slot_ei_2']
    }
  }),

  // 18 участков по двору, вдоль трассы и на улицах мини-города (покупаются и застраиваются точечно!)
  BUILD_SLOTS: Object.freeze({
    slot_rw_1: { id: 'slot_rw_1', sectorId: 'west_roadside', slotType: 'roadside', lotCost: 22000, x: -29.6, z: 16.8, yaw: 0, ru: 'Шоссе-Запад #1', en: 'Highway West #1' },
    slot_rw_2: { id: 'slot_rw_2', sectorId: 'west_roadside', slotType: 'roadside', lotCost: 26000, x: -19.4, z: 16.8, yaw: 0, ru: 'Шоссе-Запад #2', en: 'Highway West #2' },
    slot_re_1: { id: 'slot_re_1', sectorId: 'east_roadside', slotType: 'roadside', lotCost: 24000, x: 19.4, z: 16.8, yaw: 0, ru: 'Шоссе-Восток #1', en: 'Highway East #1' },
    slot_re_2: { id: 'slot_re_2', sectorId: 'east_roadside', slotType: 'roadside', lotCost: 28000, x: 29.6, z: 16.8, yaw: 0, ru: 'Шоссе-Восток #2', en: 'Highway East #2' },
    slot_nc_1: { id: 'slot_nc_1', sectorId: 'north_courtyard', slotType: 'courtyard', lotCost: 20000, x: -13.0, z: -28.2, yaw: 0, ru: 'Северный двор #1', en: 'North Yard #1' },
    slot_nc_2: { id: 'slot_nc_2', sectorId: 'north_courtyard', slotType: 'courtyard', lotCost: 24000, x: 0.0, z: -28.2, yaw: 0, ru: 'Северный двор #2', en: 'North Yard #2' },
    slot_nc_3: { id: 'slot_nc_3', sectorId: 'north_courtyard', slotType: 'courtyard', lotCost: 30000, x: 13.0, z: -28.2, yaw: 0, ru: 'Северный двор #3', en: 'North Yard #3' },
    slot_wi_1: { id: 'slot_wi_1', sectorId: 'west_industrial', slotType: 'courtyard', lotCost: 34000, x: -39.2, z: -16.5, yaw: Math.PI / 2, ru: 'Западный проезд #1', en: 'West Yard #1' },
    slot_wi_2: { id: 'slot_wi_2', sectorId: 'west_industrial', slotType: 'courtyard', lotCost: 38000, x: -39.2, z: -5.5, yaw: Math.PI / 2, ru: 'Западный проезд #2', en: 'West Yard #2' },
    slot_wi_3: { id: 'slot_wi_3', sectorId: 'west_industrial', slotType: 'courtyard', lotCost: 42000, x: -39.2, z: 5.5, yaw: Math.PI / 2, ru: 'Западный проезд #3', en: 'West Yard #3' },
    slot_ei_1: { id: 'slot_ei_1', sectorId: 'east_industrial', slotType: 'courtyard', lotCost: 40000, x: 39.2, z: -13.2, yaw: -Math.PI / 2, ru: 'Восточный проезд #1', en: 'East Yard #1' },
    slot_ei_2: { id: 'slot_ei_2', sectorId: 'east_industrial', slotType: 'courtyard', lotCost: 44000, x: 39.2, z: 1.8, yaw: -Math.PI / 2, ru: 'Восточный проезд #2', en: 'East Yard #2' },
    // Уличные кварталы мини-города (разбросаны вдоль внешних проспектов)
    slot_city_nw: { id: 'slot_city_nw', sectorId: 'west_industrial', slotType: 'street', lotCost: 62000, x: -60.6, z: -24.0, yaw: Math.PI / 2, ru: 'Западный пр-т · Север', en: 'West Ave North' },
    slot_city_sw: { id: 'slot_city_sw', sectorId: 'west_industrial', slotType: 'street', lotCost: 68000, x: -60.6, z: 11.0, yaw: Math.PI / 2, ru: 'Западный пр-т · Юг', en: 'West Ave South' },
    slot_city_ne: { id: 'slot_city_ne', sectorId: 'east_industrial', slotType: 'street', lotCost: 65000, x: 60.6, z: -24.0, yaw: -Math.PI / 2, ru: 'Восточный пр-т · Север', en: 'East Ave North' },
    slot_city_se: { id: 'slot_city_se', sectorId: 'east_industrial', slotType: 'street', lotCost: 72000, x: 60.6, z: 11.0, yaw: -Math.PI / 2, ru: 'Восточный пр-т · Юг', en: 'East Ave South' },
    slot_city_n1: { id: 'slot_city_n1', sectorId: 'north_courtyard', slotType: 'street', lotCost: 78000, x: -18.0, z: -50.4, yaw: 0, ru: 'Северный бульвар #1', en: 'North Blvd #1' },
    slot_city_n2: { id: 'slot_city_n2', sectorId: 'north_courtyard', slotType: 'street', lotCost: 85000, x: 18.0, z: -50.4, yaw: 0, ru: 'Северный бульвар #2', en: 'North Blvd #2' },
    // Через дорогу и вдоль обочин
    slot_across_fuel: { id: 'slot_across_fuel', sectorId: null, slotType: 'across_road', lotCost: 0, x: 18.0, z: 41.5, yaw: Math.PI, ru: 'АЗС через дорогу', en: 'Across-Highway Fuel' },
    slot_infl_west: { id: 'slot_infl_west', sectorId: null, slotType: 'inflatable', lotCost: 0, x: -14.8, z: 19.8, yaw: 0, ru: 'Зазывала Запад', en: 'West Promo Spot' },
    slot_infl_east: { id: 'slot_infl_east', sectorId: null, slotType: 'inflatable', lotCost: 0, x: 14.8, z: 19.8, yaw: 0, ru: 'Зазывала Восток', en: 'East Promo Spot' },
    slot_infl_across: { id: 'slot_infl_across', sectorId: null, slotType: 'inflatable', lotCost: 0, x: 7.4, z: 36.6, yaw: Math.PI, ru: 'Зазывала у АЗС', en: 'Fuel Promo Spot' }
  }),

  PLOT_OPS: Object.freeze({
    CAFE_REFILL_COST_PER_PCT: 35,
    CAFE_DRAIN_PER_DRIVER_HOUR: 2.2,
    CAFE_RAISE_REDUCTION: 0.55,
    DEPOT_SELL_FACTOR: 0.88,
    PROMO_MODES: Object.freeze([
      { id: 'balanced', ru: 'Баланс', en: 'Balanced' },
      { id: 'economy', ru: 'Эконом +', en: 'Economy +' },
      { id: 'comfort', ru: 'Комфорт +', en: 'Comfort +' },
      { id: 'electro', ru: 'Эко EV +', en: 'Electro EV +' },
      { id: 'business', ru: 'Бизнес VIP +', en: 'Business +' }
    ]),
    TENDER_TEMPLATES: Object.freeze([
      { id: 't_corp_econ', targetClass: 'any', count: 5, hours: 14, reward: 16000, ru: 'Госконтракт: 5 любых рейсов за 14ч', en: 'City Contract: 5 any trips in 14h' },
      { id: 't_corp_comf', targetClass: 'comfort', count: 4, hours: 16, reward: 26000, ru: 'Форум: 4 рейса Комфорт/Комфорт+ за 16ч', en: 'Forum: 4 Comfort/Comfort+ rides in 16h' },
      { id: 't_corp_ev', targetClass: 'electro', count: 4, hours: 16, reward: 30000, ru: 'Эко-саммит: 4 рейса Эко EV за 16ч', en: 'Eco Summit: 4 Green EV trips in 16h' },
      { id: 't_corp_biz', targetClass: 'business', count: 3, hours: 18, reward: 46000, ru: 'Делегация: 3 Бизнес-трансфера за 18ч', en: 'VIP Delegation: 3 Business rides in 18h' }
    ])
  }),

  RAISE_DEMANDS: Object.freeze({
    MIN_DAY: 2,
    MIN_TRIPS: 8,
    CHECK_INTERVAL_SEC: 180,
    TIMER_SEC: 45,
    RAISE_MIN_PCT: 12,
    RAISE_MAX_PCT: 18,
    MAX_ACTIVE: 1
  }),

  // Все 16 зданий: 4 стартовых + 4 придорожных + 8 дворовых с индивидуальной визуальной эволюцией
  ZONES: Object.freeze({
    parking_canopy: {
      id: 'parking_canopy',
      placement: 'core',
      startLevel: 1,
      maxLevel: 4,
      ru: 'Парковочный терминал такси',
      en: 'Taxi Parking Terminal',
      descRu: 'Крытый комплекс стоянки и выезда на линию (3 → 6 → 10 → 14 мест).',
      descEn: 'Covered fleet terminal & dispatch bays (3 → 6 → 10 → 14 bays).',
      levelVisualRu: [
        '',
        'Бетонный перрон и стальной козырёк на 3 места',
        'Широкая арочная галерея с LED-лентами на 6 мест',
        'Двухрядный терминал со стеклянным диспетчерским мостиком (10 мест)',
        'Флагманский хаб с солнечной кровлей, табло и 14 местами'
      ],
      levelVisualEn: [
        '',
        'Concrete apron & steel canopy for 3 bays',
        'Wide LED-lit arched gallery for 6 bays',
        'Two-row terminal with skybridge gallery (10 bays)',
        'Flagship solar-roofed hub with boards & 14 bays'
      ],
      costs: [0, 68000, 165000, 360000],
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
      ru: 'Своя АЗС и EV-хаб',
      en: 'Fleet Gas & EV Hub',
      descRu: 'Заправка АИ-95 и зарядка EV. Улучшения добавляют посты, резервуары и экономят расход (−10%/−20%).',
      descEn: 'Fuel & EV bay. Upgrades add bays, tank capacity & cut resource loss (−10%/−20%).',
      levelVisualRu: [
        '',
        '1 островок ТРК с операторской будкой и 1 цистерной',
        'Большой навес с витражным павильоном оператора, 2 ТРК и 3 цистернами',
        'Трёхпостовой энергокомплекс с суперчарджерами EV, стелой и 4 резервуарами'
      ],
      levelVisualEn: [
        '',
        '1 dispenser island, booth & single tank',
        'Wide canopy, glazed operator pavilion, 2 bays & 3 tanks',
        '3-bay energy hub with EV superchargers, pylon & 4 tanks'
      ],
      costs: [0, 115000, 265000],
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
      ru: 'Детейлинг-автомойка',
      en: 'Detailing Car Wash',
      descRu: 'Мойка кузова и салона. Улучшения строят стеклянный туннель, двойной бокс и экономят автохимию.',
      descEn: 'Body & cabin wash. Upgrades build enclosed tunnel, twin bay & save wash foam.',
      levelVisualRu: [
        '',
        'Открытый портал-арка высокого давления с брызгозащитой',
        'Крытый панорамный стеклянный туннель с вращающимися щётками',
        'Двойной экспресс-аквацентр со стенами из стекла и сушильными турбинами'
      ],
      levelVisualEn: [
        '',
        'Open high-pressure wash arch with splash barriers',
        'Enclosed panoramic glass tunnel with spinning brushes',
        'Twin express aqua-center with glass walls & air dryers'
      ],
      costs: [0, 96000, 225000],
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
      ru: 'Техцентр СТО',
      en: 'Service Workshop',
      descRu: 'ТО, ремонт поломок и диагностика. Ур.2: 2 поста и сканер б/у авто. Ур.3: капремонт с экономией запчастей.',
      descEn: 'Maintenance & repair hub. Lvl 2: 2 lifts & used-car scanner. Lvl 3: heavy repair bay saving parts.',
      levelVisualRu: [
        '',
        'Открытая смотровая эстакада с верстаком и краном-балкой',
        'Капитальный закрытый ангар с двумя секционными воротами и офисом приёмки',
        'Двухуровневый техцентр со стеклянным боксом диагностики и пристройкой агрегатного цеха'
      ],
      levelVisualEn: [
        '',
        'Open service rack with workbench & gantry beam',
        'Enclosed steel hangar with twin roll-up doors & reception',
        'Two-part tech center with glass diagnostic bay & engine wing'
      ],
      costs: [0, 130000, 290000],
      buildSec: [0, 45, 120],
      baysByLevel: [0, 1, 2, 2],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },

    // --- 4 ПРИДОРОЖНЫХ ЗДАНИЯ ---
    promo_plaza: {
      id: 'promo_plaza',
      emoji: '📣',
      minCityTier: 4,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Медиа-башня',
      en: 'Media Tower',
      descRu: '+15%..+45% к заказам с трассы и фокус тарифа.',
      descEn: '+15%..+45% highway orders & tariff focus.',
      levelVisualRu: ['Участок', 'Стела тарифов LED', 'Медиа-арка с плафоном', '3-гранный LED-маяк'],
      levelVisualEn: ['Plot', 'LED tariff pylon', 'Twin media arch', 'Tri-sided LED beacon'],
      costs: [58000, 115000, 210000],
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
      ru: 'Большая АЗС',
      en: 'Highway Fuel Plaza',
      descRu: 'Заправляет машины с трассы со склада.',
      descEn: 'Refuels passing highway cars from warehouse.',
      levelVisualRu: ['Через дорогу', 'Навес, 2 ТРК и маркет', '3 полосы и 4 ТРК', 'Энерго-хаб EV'],
      levelVisualEn: ['Across highway', '2 pump islands & shop', '3 lanes & 4 pumps', 'Flagship EV plaza'],
      costs: [78000, 148000, 265000],
      buildSec: [35, 90, 185],
      clientsPerHour: [0, 4.2, 7.0, 10.5],
      markupMult: [1.0, 1.48, 1.60, 1.75]
    },
    roadside_market: {
      id: 'roadside_market',
      emoji: '🏪',
      minCityTier: 1,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Автомаркет',
      en: 'Drive-Thru Market',
      descRu: 'Продаёт кофе и еду водителям с трассы.',
      descEn: 'Sells coffee & food to highway drivers.',
      levelVisualRu: ['У дороги', 'Экспресс-киоск', 'Маркет + терраса', '2-эт. фуд-хаб'],
      levelVisualEn: ['Roadside', 'Express kiosk', 'Market & patio', '2-floor food hub'],
      costs: [66000, 128000, 230000],
      buildSec: [30, 80, 165],
      clientsPerHour: [0, 4.5, 7.5, 11.0],
      markupMult: [1.0, 1.9, 2.1, 2.35]
    },
    car_showroom: {
      id: 'car_showroom',
      emoji: '🚘',
      minCityTier: 5,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Автошоурум',
      en: 'Auto Showroom',
      descRu: 'Скидка −6% / −11% / −16% на покупку авто.',
      descEn: '−6% / −11% / −16% fleet car purchase discount.',
      levelVisualRu: ['У дороги', 'Подиум с такси', 'Двойной зал', 'Премиум-автоцентр'],
      levelVisualEn: ['Roadside', 'Display podium', 'Twin showroom', 'Two-story glass hub'],
      costs: [95000, 185000, 320000],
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
      ru: 'Кафе отдыха',
      en: 'Driver Cafe',
      descRu: 'Ускоряет отдых и сокращает перерывы.',
      descEn: 'Speeds rest & shortens shift breaks.',
      levelVisualRu: ['Участок', 'Панорамное бистро', 'Зимний сад', 'Лаунж-терраса'],
      levelVisualEn: ['Lot', 'Bistro deck', 'Winter lounge', 'Rooftop cafe'],
      costs: [62000, 125000, 225000],
      buildSec: [35, 85, 175],
      restSpeed: [1.0, 1.85, 2.35, 2.9],
      salaryDisc: [0.0, 0.08, 0.13, 0.18],
      lunchReduction: [1.0, 0.78, 0.62, 0.48]
    },
    dispatch_hub: {
      id: 'dispatch_hub',
      emoji: '📡',
      minCityTier: 1,
      placement: 'courtyard',
      staffRole: 'dispatcher',
      startLevel: 0,
      maxLevel: 3,
      ru: 'IT-Диспетчерская',
      en: 'IT Dispatch',
      descRu: 'Открывает Оператора, +3..+10 заказов и VIP.',
      descEn: 'Unlocks Operator, +3..+10 queue & VIP.',
      levelVisualRu: ['Участок', 'Офис с антенной', '2-эт. аналитика', 'Башня с РЛС'],
      levelVisualEn: ['Lot', 'Dispatch office', '2F analytics', 'Radar tower'],
      costs: [115000, 210000, 360000],
      buildSec: [45, 115, 225],
      extraQueue: [0, 3, 6, 10],
      vipBonus: [0, 0.08, 0.15, 0.24]
    },
    logistics_depot: {
      id: 'logistics_depot',
      emoji: '📦',
      minCityTier: 4,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Логистика и СЭС',
      en: 'Logistics & Solar',
      descRu: 'Склад ×1.5..×2.9, солнечные кВт·ч и продажа избытка.',
      descEn: 'Storage ×1.5..×2.9, solar kWh & surplus market.',
      levelVisualRu: ['Участок', 'Ангар + СЭС', 'Двойной терминал', 'Авто-склад СЭС'],
      levelVisualEn: ['Lot', 'Solar hangar', 'Twin dock hub', 'Automated solar depot'],
      costs: [135000, 240000, 405000],
      buildSec: [50, 125, 250],
      capMult: [1.0, 1.5, 2.1, 2.9],
      solarKwhPerHour: [0, 9, 20, 36]
    },
    tire_center: {
      id: 'tire_center',
      emoji: '🛞',
      minCityTier: 1,
      placement: 'courtyard',
      staffRole: 'tire_master',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Шиномонтаж',
      en: 'Tire Center',
      descRu: 'Быстрая смена шин без очереди в СТО.',
      descEn: 'Fast seasonal tire swap without blocking workshop.',
      levelVisualRu: ['Участок', 'Бокс на 1 пост', 'Цех на 2 поста', 'Питстоп 3 поста'],
      levelVisualEn: ['Lot', '1-bay tire shop', '2-bay shop', '3-bay pitstop'],
      costs: [74000, 142000, 248000],
      buildSec: [35, 90, 185],
      baysByLevel: [0, 1, 2, 3],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },
    training_academy: {
      id: 'training_academy',
      emoji: '🎓',
      minCityTier: 3,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Автошкола',
      en: 'Academy',
      descRu: '−15%..−40% штрафов и курсы водителей.',
      descEn: '−15%..−40% fine risk & driver courses.',
      levelVisualRu: ['Участок', 'Класс и площадка', '2-эт. автодром', 'Крытый полигон'],
      levelVisualEn: ['Lot', 'Training pad', '2F skidpad', 'Indoor academy'],
      costs: [88000, 165000, 285000],
      buildSec: [45, 115, 230],
      fineReduction: [0, 0.15, 0.28, 0.40],
      trainCost: [0, 6500, 5500, 4500]
    },
    park_hq: {
      id: 'park_hq',
      emoji: '⚖️',
      minCityTier: 3,
      placement: 'courtyard',
      staffRole: 'lawyer',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Офис УК и Юрист',
      en: 'HQ & Legal',
      descRu: 'Открывает Юриста (−60% штрафов) и снижает содержание авто.',
      descEn: 'Unlocks Lawyer (−60% fines) & lowers fleet upkeep.',
      levelVisualRu: ['Участок', 'Деловой павильон', '2-эт. особняк УК', '3-эт. штаб-квартира'],
      levelVisualEn: ['Lot', 'Legal office', '2F HQ hall', '3F corporate tower'],
      costs: [92000, 178000, 315000],
      buildSec: [45, 120, 240],
      penaltyReduction: [0, 0.30, 0.50, 0.70],
      extraGraceDays: [0, 0, 1, 1],
      upkeepDiscount: [0, 0.08, 0.14, 0.20]
    },
    med_station: {
      id: 'med_station',
      emoji: '🏥',
      minCityTier: 2,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Медпункт',
      en: 'Med Station',
      descRu: '+15%..+40% выносливости смен и +оценка.',
      descEn: '+15%..+40% shift stamina & safety rating.',
      levelVisualRu: ['Участок', 'Медкабинет', 'Клиника осмотра', '2-эт. центр здоровья'],
      levelVisualEn: ['Lot', 'Med cabin', 'Clinic porch', '2F health hub'],
      costs: [76000, 146000, 255000],
      buildSec: [40, 100, 200],
      staminaBonus: [0, 0.15, 0.28, 0.40],
      ratingBonus: [0, 0.08, 0.14, 0.20]
    },
    towing_depot: {
      id: 'towing_depot',
      emoji: '🚛',
      minCityTier: 2,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Эвакуаторы',
      en: 'Towing Depot',
      descRu: 'Поставки быстрее на 15..40%, меньше штраф рейтинга.',
      descEn: 'Deliveries 15..40% faster, lower breakdown loss.',
      levelVisualRu: ['Участок', 'Навес эвакуатора', '2 бокса спецтехники', 'Депо с рампой'],
      levelVisualEn: ['Lot', 'Tow bay', 'Twin bays', 'Recovery ramp depot'],
      costs: [82000, 158000, 275000],
      buildSec: [40, 105, 210],
      deliverySpeedMult: [1.0, 0.85, 0.72, 0.60],
      breakdownPenaltyMult: [1.0, 0.78, 0.60, 0.45]
    },

    // --- КВАРТАЛЬНЫЕ И ГОРОДСКИЕ ПОСТРОЙКИ (РАЗБРОСАНЫ ПО УЛИЦАМ ГОРОДА) ---
    street_bistro: {
      id: 'street_bistro',
      emoji: '🍔',
      minCityTier: 5,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Уличное бистро',
      en: 'Street Bistro',
      descRu: 'Городское кафе на проспекте: продаёт кофе/еду горожанам и водителям.',
      descEn: 'City avenue bistro serving residents & drivers for steady income.',
      levelVisualRu: ['Квартал улицы', 'Бургер-киоск с верандой', 'Угловое кафе', '2-эт. гастро-бар'],
      levelVisualEn: ['Street lot', 'Burger kiosk deck', 'Corner bistro', '2F gastro bar'],
      costs: [85000, 165000, 290000],
      buildSec: [35, 90, 180],
      clientsPerHour: [0, 5.5, 9.0, 14.0],
      markupMult: [1.0, 2.05, 2.30, 2.65]
    },
    street_boutique: {
      id: 'street_boutique',
      emoji: '🛍️',
      minCityTier: 6,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Городской ТЦ-бутик',
      en: 'Street Retail Mall',
      descRu: 'Арендный доход с квартала + приток заказов на такси.',
      descEn: 'Steady district retail income + city ride demand boost.',
      levelVisualRu: ['Квартал улицы', 'Витринный павильон', 'Бутик-галерея', 'Неоновый мини-ТЦ'],
      levelVisualEn: ['Street lot', 'Glass boutique', 'Retail arcade', 'Neon mini-mall'],
      costs: [145000, 280000, 480000],
      buildSec: [45, 115, 225],
      hourlyPassiveIncome: [0, 1450, 2850, 5100],
      demandBonus: [0, 0.08, 0.16, 0.26]
    },
    ev_supercharger: {
      id: 'ev_supercharger',
      emoji: '⚡',
      minCityTier: 6,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Городской EV-Хаб',
      en: 'City EV Hub',
      descRu: 'Публичная зарядка EV на улице + солнечные кВт·ч для парка.',
      descEn: 'Public street EV supercharger + free solar kWh for your fleet.',
      levelVisualRu: ['Квартал улицы', '2 быстрых чарджера', 'Навес с 4 колонками', 'Стеклянный EV-терминал'],
      levelVisualEn: ['Street lot', '2 fast chargers', '4-bay EV canopy', 'Solar EV terminal'],
      costs: [160000, 310000, 540000],
      buildSec: [45, 115, 230],
      hourlyPassiveIncome: [0, 1300, 2600, 4700],
      solarKwhPerHour: [0, 8, 16, 28]
    },
    vip_auto_spa: {
      id: 'vip_auto_spa',
      emoji: '✨',
      minCityTier: 7,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Премиум Детейлинг-СПА',
      en: 'VIP Auto Spa',
      descRu: 'Доход с частных авто + −15%/−25%/−35% загрязнения такси.',
      descEn: 'Private car detailing income + −15%/−25%/−35% fleet dirt buildup.',
      levelVisualRu: ['Квартал улицы', 'Бокс нано-мойки', 'Двойная студия', 'Стеклянный VIP-СПА'],
      levelVisualEn: ['Street lot', 'Nano-wash box', 'Twin studio', 'Glass VIP spa'],
      costs: [220000, 420000, 740000],
      buildSec: [50, 130, 260],
      hourlyPassiveIncome: [0, 1950, 3900, 6900],
      dirtMult: [1.0, 0.85, 0.75, 0.65]
    },
    city_billboard_hub: {
      id: 'city_billboard_hub',
      emoji: '📺',
      minCityTier: 7,
      placement: 'street',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Сити-Медиа Центр',
      en: 'City Media Screen',
      descRu: 'Гигантский 3D-экран бренда: +18%/+32%/+50% заказов и VIP.',
      descEn: 'Giant 3D city screen: +18%/+32%/+50% demand & VIP transfers.',
      levelVisualRu: ['Квартал улицы', 'Двусторонний щит', 'Угловой медиа-экран', 'Башня с 3D-экраном'],
      levelVisualEn: ['Street lot', 'Twin billboard', 'Corner LED screen', '3D media tower'],
      costs: [260000, 490000, 860000],
      buildSec: [55, 140, 280],
      demandBonus: [0, 0.18, 0.32, 0.50],
      vipBonus: [0, 0.05, 0.10, 0.18]
    },

    // --- 8 УНИКАЛЬНЫХ ЗДАНИЙ ЛОКАЦИЙ ---
    tractor_garage: {
      id: 'tractor_garage',
      emoji: '🚜',
      cityOnly: 'rural_plain',
      minCityTier: 1,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Агро-мехбаза',
      en: 'Agro-Mech Barn',
      descRu: '−20..−45% износ подвески + доход от сельских перевозок.',
      descEn: '−20..−45% suspension wear + rural shuttle income.',
      levelVisualRu: ['Участок (Трасса)', 'Шиферный ангар', 'Кирпичная мехбаза', 'Агро-техкомплекс'],
      levelVisualEn: ['Lot', 'Timber barn', 'Brick mech-barn', 'Agro-tech hub'],
      costs: [54000, 105000, 185000],
      buildSec: [35, 85, 175],
      suspWearMult: [1.0, 0.80, 0.68, 0.55],
      hourlyPassiveIncome: [0, 450, 850, 1400]
    },
    eco_glamping: {
      id: 'eco_glamping',
      emoji: '🏕️',
      cityOnly: 'forest_outpost',
      minCityTier: 2,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Лесной Эко-кемпинг',
      en: 'Forest Eco-Camp',
      descRu: 'Трансфер туристов +12..30% выносливости смен и пассивный доход.',
      descEn: 'Eco-tourist shuttles: +12..30% driver stamina & steady income.',
      levelVisualRu: ['Участок (Лес)', 'Сруб и палатки', 'Кемпинг у ручья', 'Эко-лодж комплекс'],
      levelVisualEn: ['Lot', 'Timber lodge', 'Creek camp', 'Eco-resort lodge'],
      costs: [62000, 120000, 210000],
      buildSec: [40, 100, 200],
      staminaBonus: [0, 0.12, 0.22, 0.30],
      hourlyPassiveIncome: [0, 620, 1180, 1950]
    },
    farmers_bazaar: {
      id: 'farmers_bazaar',
      emoji: '🥐',
      cityOnly: 'village_town',
      minCityTier: 3,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Фермерская пекарня',
      en: 'Village Bakery',
      descRu: 'Продажа еды с парковкой + +12..34% бодрости экипажей.',
      descEn: 'Roadside bakery sales + +12..34% driver stamina.',
      levelVisualRu: ['У дороги (Деревня)', 'Кирпичная пекарня', 'Торговый ряд', 'Ярмарочный терем'],
      levelVisualEn: ['Roadside', 'Brick bakery', 'Village market', 'Fair pavilion'],
      costs: [68000, 132000, 235000],
      buildSec: [35, 85, 175],
      clientsPerHour: [0, 5.2, 8.6, 12.8],
      markupMult: [1.0, 2.05, 2.30, 2.60],
      staminaBonus: [0, 0.12, 0.22, 0.34]
    },
    cargo_hub: {
      id: 'cargo_hub',
      emoji: '🏗️',
      cityOnly: 'industrial_zone',
      minCityTier: 4,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Пром-терминал и Краны',
      en: 'Industrial Cargo Hub',
      descRu: 'Логистические подряды завода и +10%/+20%/+32% ёмкости склада.',
      descEn: 'Factory logistics contracts + +10%/+20%/+32% warehouse space.',
      levelVisualRu: ['Участок (Промзона)', 'Контейнерный двор', 'Рампа с козловым краном', 'Грузовой мегатерминал'],
      levelVisualEn: ['Lot', 'Container yard', 'Gantry crane dock', 'Industrial mega-hub'],
      costs: [105000, 200000, 350000],
      buildSec: [50, 130, 260],
      capMult: [1.0, 1.10, 1.20, 1.32],
      hourlyPassiveIncome: [0, 1050, 2100, 3600]
    },
    station_kiosk: {
      id: 'station_kiosk',
      emoji: '🚉',
      cityOnly: 'provincial_city',
      minCityTier: 5,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Вокзал с часами',
      en: 'Clock Station',
      descRu: '+22..+55% поток заказов с перрона и +15..40с таймер заказа.',
      descEn: '+22..+55% commuter order flow & +15..40s order TTL.',
      levelVisualRu: ['У дороги (Город)', 'Павильон с часами', 'Терминал рейсов', 'Вокзал-холл'],
      levelVisualEn: ['Roadside', 'Clock pavilion', 'Dual wing hub', 'Grand station'],
      costs: [86000, 168000, 295000],
      buildSec: [45, 120, 240],
      demandBonus: [0, 0.22, 0.38, 0.55],
      ttlBonusSec: [0, 15, 25, 40]
    },
    resort_pier: {
      id: 'resort_pier',
      emoji: '⛵',
      cityOnly: 'waterfront_bay',
      minCityTier: 6,
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Курортный Яхт-Клуб',
      en: 'Resort Pier Club',
      descRu: 'Привлекает туристов на такси (+20..+45% спрос) + доход с марины.',
      descEn: 'Draws waterfront tourists (+20..+45% demand) + marina revenue.',
      levelVisualRu: ['У променада', 'Пляжный павильон', 'Терраса с пальмами', 'Яхт-клуб с маяком'],
      levelVisualEn: ['Promenade lot', 'Beach lounge', 'Palm terrace', 'Marina yacht club'],
      costs: [145000, 275000, 480000],
      buildSec: [45, 115, 225],
      demandBonus: [0, 0.20, 0.32, 0.45],
      hourlyPassiveIncome: [0, 1750, 3400, 6000]
    },
    business_lounge: {
      id: 'business_lounge',
      emoji: '🏢',
      cityOnly: 'regional_center',
      minCityTier: 7,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Конгресс-холл',
      en: 'Congress Lounge',
      descRu: '+12..+34% чек Комфорт/Бизнес и −18..−35% загрязнения.',
      descEn: '+12..+34% Comfort/Business fares & −18..−35% dirt.',
      levelVisualRu: ['Участок (Центр)', 'Стеклянный атриум', 'Конгресс-лаунж', 'Бизнес-башня VIP'],
      levelVisualEn: ['Lot', 'Glass atrium', 'Congress lounge', 'VIP executive tower'],
      costs: [175000, 330000, 560000],
      buildSec: [55, 140, 280],
      fareBonusHighClass: [0, 0.12, 0.22, 0.34],
      dirtMult: [1.0, 0.82, 0.74, 0.65]
    },
    heli_vip_pad: {
      id: 'heli_vip_pad',
      emoji: '🚁',
      minCityTier: 7,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Вертолётная VIP',
      en: 'VIP Helipad',
      descRu: 'Открывает покупку вертолётов (1 → 2 → 3 борта), найм пилотов и Авиа VIP заказы.',
      descEn: 'Unlocks helicopters (1 → 2 → 3 pads), Pilot hiring, VIP Heli orders & sky charters.',
      levelVisualRu: ['Участок (Тир 7+)', 'Платформа H (1 борт)', '2-эт. скай-холл (2 борта)', 'Флагман-скайпорт (3 борта)'],
      levelVisualEn: ['Lot (Tier 7+)', 'H-pad deck (1 heli)', '2F sky terminal (2 helis)', 'Flagship skyport (3 helis)'],
      costs: [225000, 420000, 740000],
      buildSec: [60, 150, 300],
      baysByLevel: [0, 1, 2, 3],
      vipBonus: [0, 0.20, 0.36, 0.55],
      hourlyPassiveIncome: [0, 2800, 5600, 10200]
    },
    aero_express: {
      id: 'aero_express',
      emoji: '🛫',
      cityOnly: 'capital_metro',
      minCityTier: 8,
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Аэропорт-Экспресс VIP',
      en: 'Aero Express Terminal',
      descRu: 'Эксклюзив Аэропорта: +30..+70% чек Комфорт/Бизнес и +50% VIP.',
      descEn: 'Airport Exclusive: +30..+70% Comfort/Biz fares, +50% VIP & huge terminal fees.',
      levelVisualRu: ['Терминал', 'Стойка прилёта VIP', 'Галерея вылета', 'Международный скай-хаб'],
      levelVisualEn: ['Terminal lot', 'VIP arrivals hall', 'Boarding gallery', 'International sky-hub'],
      costs: [320000, 620000, 1050000],
      buildSec: [60, 150, 300],
      fareBonusHighClass: [0, 0.24, 0.42, 0.65],
      vipBonus: [0, 0.25, 0.40, 0.60],
      hourlyPassiveIncome: [0, 4200, 8400, 15000]
    },

    // --- 3 ПРИДОРОЖНЫЕ НАДУВНЫЕ ФИГУРЫ-ЗАЗЫВАЛЫ ---
    inflatable_fuel: {
      id: 'inflatable_fuel',
      emoji: '🎈',
      minCityTier: 1,
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Зазывала АЗС',
      en: 'Fuel Tube-Man',
      descRu: '+25%..+70% машин с трассы на вашу АЗС.',
      descEn: '+25%..+70% highway traffic to Fuel Plaza.',
      levelVisualRu: ['Обочина', 'Зелёный аэромен', 'Прожекторы 24/7', 'Пара гигантов'],
      levelVisualEn: ['Shoulder', 'Green tube-man', 'Spotlit beacon', 'Twin neon dancers'],
      costs: [12000, 26000, 48000],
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
      ru: 'Зазывала Магазина',
      en: 'Shop Tube-Man',
      descRu: '+25%..+70% покупателей в магазины у трассы.',
      descEn: '+25%..+70% highway shoppers to your stores.',
      levelVisualRu: ['Обочина', 'Коралловый аэромен', 'Стрелка заезда', 'Пара с иллюминацией'],
      levelVisualEn: ['Shoulder', 'Coral tube-man', 'Spotlit arrow', 'Twin festive dancers'],
      costs: [12000, 26000, 48000],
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
      ru: 'Зазывала Кафе и Такси',
      en: 'Cafe & Taxi Tube-Man',
      descRu: '+15..42% гости кафе и +8..24% спрос на такси.',
      descEn: '+15..42% cafe guests & +8..24% taxi demand.',
      levelVisualRu: ['Обочина', 'Голубой аэромен', 'Неоновый указатель', 'Дуэт у ворот'],
      levelVisualEn: ['Shoulder', 'Sky tube-man', 'Spotlit gate sign', 'Twin gate dancers'],
      costs: [12000, 26000, 48000],
      buildSec: [25, 60, 120],
      cafeBonus: [0, 0.15, 0.28, 0.42],
      demandBonus: [0, 0.08, 0.15, 0.24],
      themeColor: '#38bdf8',
      accentColor: '#ffb800'
    }
  }),

  // 2 смены (День 08:00-20:00 и Ночь 20:00-08:00), 5 уровней навыка, реальные таймеры 30->15с / 40->20с / 60->30с
  STAFF_ROLES: Object.freeze({
    fueler: {
      id: 'fueler',
      zoneId: 'fuel_station',
      ru: 'Заправщик ТРК',
      en: 'Fuel Attendant',
      descRu: 'Заправляет и заряжает такси в свою смену. На 1★ — 30 сек, на 5★ — 15 сек.',
      descEn: 'Refuels & charges taxis on shift. Lvl 1: 30s, Lvl 5: 15s.',
      costs: [11000, 20000, 36000, 62000, 105000],
      hourlyWage: 110,
      serviceSecByLevel: [0, 30, 26, 22, 18, 15]
    },
    washer: {
      id: 'washer',
      zoneId: 'car_wash',
      ru: 'Автомойщик',
      en: 'Car Washer',
      descRu: 'Моет машины в свою смену. На 1★ — 40 сек, на 5★ — 20 сек.',
      descEn: 'Washes dirty cars on shift. Lvl 1: 40s, Lvl 5: 20s.',
      costs: [10000, 18000, 32000, 56000, 92000],
      hourlyWage: 100,
      serviceSecByLevel: [0, 40, 35, 30, 25, 20]
    },
    mechanic: {
      id: 'mechanic',
      zoneId: 'workshop',
      ru: 'Автомеханик СТО',
      en: 'Workshop Mechanic',
      descRu: 'Проводит ТО и чинит поломки в свою смену. На 1★ — 60 сек (1 мин), на 5★ — 30 сек.',
      descEn: 'Repairs & services cars on shift. Lvl 1: 60s (1 min), Lvl 5: 30s.',
      costs: [16000, 29000, 52000, 86000, 140000],
      hourlyWage: 150,
      serviceSecByLevel: [0, 60, 52, 45, 37, 30]
    },
    tire_master: {
      id: 'tire_master',
      zoneId: 'tire_center',
      ru: 'Мастер шиномонтажа',
      en: 'Tire Technician',
      descRu: 'Переобувает резину в отдельном боксе Шиномонтажа. На 1★ — 35 сек, на 5★ — 15 сек.',
      descEn: 'Swaps seasonal tires in the Tire Center. Lvl 1: 35s, Lvl 5: 15s.',
      costs: [12000, 22000, 38000, 65000, 110000],
      hourlyWage: 125,
      serviceSecByLevel: [0, 35, 30, 25, 20, 15]
    },
    dispatcher: {
      id: 'dispatcher',
      zoneId: 'dispatch_hub',
      ru: 'Оператор эфира',
      en: 'Radio Operator',
      descRu: 'В свою смену автоматически раздаёт заказы водителям и повышает средний чек (+4..+20%).',
      descEn: 'Auto-dispatches orders on shift and boosts trip fares (+4..+20%).',
      costs: [38000, 70000, 120000, 200000, 320000],
      hourlyWage: 185,
      dispatchIntervalSec: [2.0, 1.5, 1.1, 0.8, 0.55, 0.35],
      ttlBonusSec: [0, 15, 25, 35, 45, 60],
      fareBonus: [0, 0.04, 0.08, 0.12, 0.16, 0.20]
    },
    lawyer: {
      id: 'lawyer',
      zoneId: 'park_hq',
      ru: 'Штатный юрист',
      en: 'Corporate Lawyer',
      descRu: 'При работе в смену приходит на 60% меньше штрафов! Сам оплачивает часть штрафов со скидкой (не все — сложные требуют вашей подписи).',
      descEn: 'Cuts incoming fines by −60% on shift and auto-settles minor/medium fines (complex ones still require your signature).',
      costs: [26000, 48000, 84000, 145000, 230000],
      hourlyWage: 165,
      fineChanceMult: 0.40,
      autoSettleChanceByLevel: [0, 0.45, 0.55, 0.65, 0.72, 0.80],
      fineDiscountByLevel: [0, 0.05, 0.10, 0.15, 0.20, 0.25]
    }
  }),

  STAFF_SHIFTS: Object.freeze({
    day: { id: 'day', startHour: 8, endHour: 20, ru: 'Дневная (08:00–20:00)', en: 'Day Shift (08:00–20:00)' },
    night: { id: 'night', startHour: 20, endHour: 8, ru: 'Ночная (20:00–08:00)', en: 'Night Shift (20:00–08:00)' },
    HANDOVER_SEC: 12,
    BREAKS: Object.freeze({
      lunch: { id: 'lunch', ru: 'Обед', en: 'Lunch break', minSec: 48, maxSec: 60 },
      smoke: { id: 'smoke', ru: 'Перекур', en: 'Smoke break', minSec: 32, maxSec: 44 },
      restroom: { id: 'restroom', ru: 'В туалет', en: 'Restroom break', minSec: 16, maxSec: 22 }
    })
  }),

  CARS: Object.freeze({
    CLASSES: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', isEv: false, basePrice: 175000, dailyUpkeep: 350, fuelPerKm: 0.58, wearEnginePerKm: 0.22, wearSuspensionPerKm: 0.26, wearTiresPerKm: 0.22, dirtPerKm: 0.72, color: '#f59e0b' },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', isEv: false, basePrice: 390000, dailyUpkeep: 700, fuelPerKm: 0.62, wearEnginePerKm: 0.19, wearSuspensionPerKm: 0.22, wearTiresPerKm: 0.19, dirtPerKm: 0.62, color: '#f8fafc' },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', isEv: false, basePrice: 920000, dailyUpkeep: 1350, fuelPerKm: 0.68, wearEnginePerKm: 0.16, wearSuspensionPerKm: 0.19, wearTiresPerKm: 0.18, dirtPerKm: 0.52, color: '#1e293b' },
      electro: { id: 'electro', ru: 'Электро EV', en: 'Electro EV', isEv: true, basePrice: 540000, dailyUpkeep: 550, fuelPerKm: 0.62, wearEnginePerKm: 0.10, wearSuspensionPerKm: 0.19, wearTiresPerKm: 0.21, dirtPerKm: 0.58, color: '#10b981' },
      heli: { id: 'heli', ru: 'Авиа VIP', en: 'Heli VIP', isEv: false, isHeli: true, basePrice: 2400000, dailyUpkeep: 4200, fuelPerKm: 1.35, wearEnginePerKm: 0.14, wearSuspensionPerKm: 0.04, wearTiresPerKm: 0, dirtPerKm: 0.16, color: '#06b6d4' },
      exclusive: { id: 'exclusive', ru: 'Эксклюзив', en: 'Exclusive', isEv: false, shopHidden: true, ignoresBayLimit: true, basePrice: 1850000, dailyUpkeep: 200, fuelPerKm: 0.56, wearEnginePerKm: 0.088, wearSuspensionPerKm: 0.105, wearTiresPerKm: 0.099, dirtPerKm: 0.30, color: '#a855f7' }
    }),
    CATALOG: Object.freeze([
      { key: 'econ_logan', ru: 'Ренард Логэн', en: 'Renard Logen', carClass: 'economy', price: 65000, fareMult: 1.00, bodyStyle: 'sedan_boxy', bodyRu: 'Седан', bodyEn: 'Sedan' },
      { key: 'econ_sedan_old', ru: 'Ладия Гранто', en: 'Ladia Granto', carClass: 'economy', price: 78000, fareMult: 1.05, bodyStyle: 'sedan_compact', bodyRu: 'Седан', bodyEn: 'Sedan' },
      { key: 'econ_largus', ru: 'Ладия Ларгос', en: 'Ladia Largos', carClass: 'economy', price: 210000, fareMult: 1.12, bodyStyle: 'wagon', bodyRu: 'Универсал', bodyEn: 'Wagon' },
      { key: 'econ_polo', ru: 'Волькс Полло', en: 'Volks Pollo', carClass: 'economy', price: 225000, fareMult: 1.16, bodyStyle: 'liftback', bodyRu: 'Лифтбэк', bodyEn: 'Liftback' },
      { key: 'econ_solaris', ru: 'Хенда Соларио', en: 'Henda Solario', carClass: 'economy', price: 255000, fareMult: 1.22, bodyStyle: 'sedan_sleek', bodyRu: 'Седан', bodyEn: 'Sedan' },
      { key: 'comf_octavia', ru: 'Шкорда Октава', en: 'Skorda Oktava', carClass: 'comfort', price: 410000, fareMult: 1.00, bodyStyle: 'liftback', bodyRu: 'Лифтбэк', bodyEn: 'Liftback' },
      { key: 'comf_k5', ru: 'Кио К5S', en: 'Kio K5S', carClass: 'comfort', price: 465000, fareMult: 1.08, bodyStyle: 'fastback', bodyRu: 'Фастбэк', bodyEn: 'Fastback' },
      { key: 'comf_jolion', ru: 'Хавелл Джоли', en: 'Havell Joli', carClass: 'comfort', price: 485000, fareMult: 1.14, bodyStyle: 'crossover', bodyRu: 'Кроссовер', bodyEn: 'Crossover' },
      { key: 'comf_camry', ru: 'Тойора Камро', en: 'Toyora Kamro', carClass: 'comfort', price: 510000, fareMult: 1.22, bodyStyle: 'sedan_wide', bodyRu: 'Бизнес-седан', bodyEn: 'Large Sedan' },
      { key: 'ev_moskvich', ru: 'Московит 3e (EV)', en: 'Moskovit 3e (EV)', carClass: 'electro', price: 540000, fareMult: 1.00, bodyStyle: 'crossover_ev', bodyRu: 'Электро-кросс', bodyEn: 'EV Crossover' },
      { key: 'ev_evolute', ru: 'Эволайт i-Pro (EV)', en: 'Evolite i-Pro (EV)', carClass: 'electro', price: 630000, fareMult: 1.09, bodyStyle: 'sedan_ev', bodyRu: 'Электро-седан', bodyEn: 'EV Sedan' },
      { key: 'ev_byd_song', ru: 'Байд Санг Плюс (EV)', en: 'Baid Sang Plus (EV)', carClass: 'electro', price: 760000, fareMult: 1.18, bodyStyle: 'crossover_ev_lux', bodyRu: 'Кроссовер EV', bodyEn: 'EV SUV' },
      { key: 'ev_zeekr', ru: 'Зикер 01 (EV)', en: 'Ziker 01 (EV)', carClass: 'electro', price: 1050000, fareMult: 1.32, bodyStyle: 'shooting_brake', bodyRu: 'Шутинг-брейк EV', bodyEn: 'Shooting Brake EV' },
      { key: 'biz_eclass', ru: 'Мерцель E-Серия', en: 'Merzel E-Series', carClass: 'business', price: 960000, fareMult: 1.00, bodyStyle: 'exec_sedan', bodyRu: 'Представительский седан', bodyEn: 'Executive Sedan' },
      { key: 'biz_bmw5', ru: 'БМР 5-серии', en: 'BMR 5-Series', carClass: 'business', price: 1100000, fareMult: 1.08, bodyStyle: 'exec_sedan_sport', bodyRu: 'Спорт-седан Бизнес', bodyEn: 'Sport Executive Sedan' },
      { key: 'biz_vclass', ru: 'Мерцель V-Серия', en: 'Merzel V-Series', carClass: 'business', price: 1240000, fareMult: 1.15, bodyStyle: 'minivan_vip', bodyRu: 'VIP-минивэн', bodyEn: 'VIP Minivan' },
      { key: 'biz_bmw_x5', ru: 'БМР X-5', en: 'BMR X-5', carClass: 'business', price: 1380000, fareMult: 1.22, bodyStyle: 'luxury_suv', bodyRu: 'Люкс-внедорожник', bodyEn: 'Luxury SUV' },
      { key: 'heli_robinson', ru: 'Робинс R44 СкайТакси', en: 'Robins R44 SkyTaxi', carClass: 'heli', price: 2400000, fareMult: 1.00, bodyStyle: 'helicopter', bodyRu: 'Вертолёт (3 места)', bodyEn: 'Helicopter (3-seat)' },
      { key: 'heli_airbus_h130', ru: 'Скайбас H130 VIP', en: 'Skybas H130 VIP', carClass: 'heli', price: 4800000, fareMult: 1.28, bodyStyle: 'helicopter_vip', bodyRu: 'VIP-вертолёт (6 мест)', bodyEn: 'VIP Helicopter (6-seat)' },
      { key: 'biz_roulette_gt', ru: 'Роял Рулет GT', en: 'Royale Roulette GT', carClass: 'business', price: 1450000, bodyStyle: 'exec_sedan_sport', bodyRu: 'Бизнес-трофей (колесо)', bodyEn: 'Wheel Trophy Sedan', capacity: 4, luggage: 'large', isEv: false, shopHidden: true, wheelOnly: true, ignoresBayLimit: true, fareMult: 1.28, exclusiveTheme: { a: '#f59e0b', b: '#fbbf24', c: '#38bdf8', glow: 'rgba(251,191,36,0.55)' } },
      { key: 'excl_aether_gtx', ru: 'Этер GT-X', en: 'Aether GT-X', carClass: 'exclusive', price: 1950000, bodyStyle: 'excl_hypercar', bodyRu: 'Гипер-купе (EV)', bodyEn: 'Hyper Coupe (EV)', capacity: 2, luggage: 'compact', isEv: true, shopHidden: true, ignoresBayLimit: true, fareMult: 1.72, speedBonusPct: 20, exclusiveTheme: { a: '#a855f7', b: '#ec4899', c: '#fbbf24', glow: 'rgba(168,85,247,0.55)' } },
      { key: 'excl_sovereign_v12', ru: 'Соверен Фантом V12', en: 'Sovereign Phantom V12', carClass: 'exclusive', price: 2250000, bodyStyle: 'excl_limo', bodyRu: 'Президентский лимузин', bodyEn: 'Presidential Limo', capacity: 6, luggage: 'large', isEv: false, shopHidden: true, ignoresBayLimit: true, fareMult: 1.95, exclusiveTheme: { a: '#fbbf24', b: '#f59e0b', c: '#fde68a', glow: 'rgba(251,191,36,0.58)' } },
      { key: 'excl_solstice_spyder', ru: 'Солстис Спайдер', en: 'Solstice Spyder', carClass: 'exclusive', price: 1800000, bodyStyle: 'excl_spyder', bodyRu: 'Люкс-кабриолет', bodyEn: 'Luxury Roadster', capacity: 2, luggage: 'compact', isEv: false, shopHidden: true, ignoresBayLimit: true, fareMult: 1.65, tipBonusPct: 40, exclusiveTheme: { a: '#fb7185', b: '#f97316', c: '#fbbf24', glow: 'rgba(251,113,133,0.55)' } },
      { key: 'excl_nova_6x6', ru: 'Нова Горизонт 6×6', en: 'Nova Horizon 6×6', carClass: 'exclusive', price: 2100000, bodyStyle: 'excl_6x6', bodyRu: 'VIP-внедорожник 6×6', bodyEn: '6×6 VIP Off-Roader', capacity: 7, luggage: 'xl', isEv: false, shopHidden: true, ignoresBayLimit: true, fareMult: 1.80, exclusiveTheme: { a: '#10b981', b: '#34d399', c: '#fbbf24', glow: 'rgba(16,185,129,0.55)' } },
      { key: 'excl_chronos_pod', ru: 'Хронос Аэро-Шаттл', en: 'Chronos Aero-Shuttle', carClass: 'exclusive', price: 2050000, bodyStyle: 'excl_shuttle', bodyRu: 'Концепт-шаттл (EV)', bodyEn: 'Aero Concept Shuttle', capacity: 5, luggage: 'large', isEv: true, shopHidden: true, ignoresBayLimit: true, fareMult: 1.76, wearMult: 0.45, exclusiveTheme: { a: '#06b6d4', b: '#3b82f6', c: '#ec4899', glow: 'rgba(6,182,212,0.55)' } }
    ]),
    USED_MARKET: Object.freeze({
      OFFERS_COUNT: 4,
      REFRESH_HOURS: 10,
      DISCOUNT_MIN: 0.32,
      DISCOUNT_MAX: 0.54,
      INITIAL_WEAR_MIN: 22,
      INITIAL_WEAR_MAX: 62,
      MILEAGE_MIN: 42000,
      MILEAGE_MAX: 185000,
      HIDDEN_DEFECT_CHANCE: 0.24,
      HIDDEN_DEFECT_BREAKDOWN_PER_GAME_HOUR: 0.022
    }),
    THRESHOLDS: Object.freeze({
      AUTO_REFUEL_BELOW: 42,
      AUTO_WASH_BELOW: 62,
      AUTO_MAINT_BELOW: 64,
      DIRTY_PENALTY_MILD: 42,
      DIRTY_PENALTY_SEVERE: 20,
      ENGINE_PENALTY_CONDITION: 32,
      BREAKDOWN_RISK_START_CONDITION: 42,
      BASE_LOW_CONDITION_BREAKDOWN_PER_HOUR: 0.055,
      WRONG_SEASON_TIRE_BREAKDOWN_PER_HOUR: 0.65,
      WRONG_SEASON_TIRE_WEAR_MULTIPLIER: 1.45,
      TIRE_PENALTY_REAL_SEC: 0, // Мягкий штраф вместо жёсткой блокировки на 5 мин
      TIRE_SEASON_GRACE_HOURS: 24,
      COMFORT_PLUS_MIN_CONDITION: 65,
      COMFORT_PLUS_MIN_CLEANLINESS: 60
    }),
    TIRES: Object.freeze({
      summer: { id: 'summer', ru: 'Летние (Весна–Лето)', en: 'Summer (Spring–Summer)' },
      winter: { id: 'winter', ru: 'Зимние шипы (Осень–Зима)', en: 'Winter Studded (Autumn–Winter)' }
    }),
    DEPRECIATION_FACTOR_FOR_VALUATION: 0.78
  }),

  // Сбалансированные зарплаты водителям: ~2 400 ₽/день на старте
  DRIVERS: Object.freeze({
    CANDIDATES_POOL_SIZE: 4,
    CANDIDATES_REFRESH_HOURS: 24,
    CANDIDATES_MANUAL_REFRESH_COST: 3500,
    PILOT_COOLDOWN_HOURS: 48,
    HIRE_COST_PER_SKILL: 1000,
    BASE_HOURLY_SALARY: 88,
    SALARY_PER_STAT_POINT: 11,
    MIN_EFFECTIVE_HOURLY: 100,
    STAMINA_HOURS_MIN: 9,
    STAMINA_HOURS_MAX: 13,
    MANDATORY_REST_HOURS: 4,
    LOW_STAMINA_THRESHOLD_RATIO: 0.2,
    SKILL_WEAR_REDUCTION_PER_STAR: 0.08,
    SPEED_DURATION_BONUS_PER_STAR: 0.07,
    BREAK_MIN_GAP_SEC: 240,
    BREAK_MAX_GAP_SEC: 360,
    BREAKS: Object.freeze({
      lunch: { id: 'lunch', ru: 'Обед', en: 'Lunch break', minSec: 6, maxSec: 10 },
      smoke: { id: 'smoke', ru: 'Перекур', en: 'Stretch break', minSec: 5, maxSec: 8 },
      restroom: { id: 'restroom', ru: 'В туалет', en: 'Pit stop', minSec: 4, maxSec: 7 }
    }),
    FIRST_NAMES_RU: Object.freeze(['Алексей', 'Дмитрий', 'Сергей', 'Руслан', 'Андрей', 'Максим', 'Тимур', 'Павел', 'Виктор', 'Николай', 'Артём', 'Ильдар', 'Михаил', 'Денис', 'Роман', 'Марат']),
    LAST_NAMES_RU: Object.freeze(['Иванов', 'Петров', 'Смирнов', 'Кузнецов', 'Соколов', 'Морозов', 'Волков', 'Ахметов', 'Новиков', 'Фёдоров', 'Орлов', 'Тарасов', 'Белов', 'Комаров', 'Макаров', 'Калинин']),
    FIRST_NAMES_EN: Object.freeze(['Alex', 'Daniel', 'Marcus', 'Victor', 'Ryan', 'Kevin', 'Lucas', 'Nathan', 'Oscar', 'Sam', 'Leo', 'Max']),
    LAST_NAMES_EN: Object.freeze(['Carter', 'Miller', 'Davis', 'Wilson', 'Taylor', 'Novak', 'Brooks', 'Reed', 'Cole', 'Hayes', 'Grant', 'Parker'])
  }),

  // Штрафы с пенями +20%/сутки и приставами на 4-й день
  FINES: Object.freeze({
    MIN_CHANCE: 0.03,
    MAX_CHANCE: 0.24,
    TIRED_EXTRA_CHANCE: 0.06,
    MAX_CAPPED_CHANCE: 0.32,
    DRIVER_SUSPEND_UNPAID_COUNT: 3,
    GRACE_DAYS: 1,
    DAILY_PENALTY_RATE: 0.20,
    BAILIFF_OVERDUE_DAYS: 4,
    BAILIFF_RATING_PENALTY: 0.18,
    OVERDUE_DAYS: 2,
    OVERDUE_RATING_PENALTY: 0.08,
    MIN_SIGNATURE_LENGTH_PX: 25,
    VIOLATIONS: Object.freeze([
      { id: 'speed_20_40', severity: 1, amount: 500, articleRu: 'ч. 2 ст. 12.9 КоАП РФ', articleEn: 'Art. 12.9(2) Admin Code', descRu: 'Превышение установленной скорости на 20–40 км/ч под камерой.', descEn: 'Exceeding speed limit by 20–40 km/h on traffic camera.' },
      { id: 'stop_line', severity: 1, amount: 600, articleRu: 'ч. 2 ст. 12.12 КоАП РФ', articleEn: 'Art. 12.12(2) Admin Code', descRu: 'Выезд за стоп-линию на запрещающий сигнал светофора.', descEn: 'Stopping past stop line on a red traffic light.' },
      { id: 'marking_cross', severity: 1, amount: 750, articleRu: 'ч. 1 ст. 12.16 КоАП РФ', articleEn: 'Art. 12.16(1) Admin Code', descRu: 'Пересечение сплошной линии разметки при перестроении.', descEn: 'Crossing a solid lane line during an abrupt lane change.' },
      { id: 'bus_lane', severity: 1, amount: 1050, articleRu: 'ч. 1.1 ст. 12.17 КоАП РФ', articleEn: 'Art. 12.17(1.1) Admin Code', descRu: 'Остановка на выделенной полосе в зоне временного запрета.', descEn: 'Stopping in a restricted bus lane.' },
      { id: 'no_seatbelt', severity: 1, amount: 1050, articleRu: 'ст. 12.6 КоАП РФ', articleEn: 'Art. 12.6 Admin Code', descRu: 'Перевозка пассажира с непристёгнутым ремнём безопасности.', descEn: 'Driving with an unfastened seat belt.' },
      { id: 'wrong_parking', severity: 2, amount: 1500, articleRu: 'ч. 4 ст. 12.16 КоАП РФ', articleEn: 'Art. 12.16(4) Admin Code', descRu: 'Посадка/высадка в зоне знака 3.27 «Остановка запрещена».', descEn: 'Pickup/drop-off inside a no-stopping zone.' },
      { id: 'red_light', severity: 2, amount: 1750, articleRu: 'ч. 1 ст. 12.12 КоАП РФ', articleEn: 'Art. 12.12(1) Admin Code', descRu: 'Проезд перекрёстка на запрещающий красный свет.', descEn: 'Running a red light at a controlled intersection.' },
      { id: 'pedestrian_yield', severity: 2, amount: 1750, articleRu: 'ст. 12.18 КоАП РФ', articleEn: 'Art. 12.18 Admin Code', descRu: 'Непредоставление преимущества пешеходу на переходе.', descEn: 'Failing to yield to a pedestrian at a crosswalk.' },
      { id: 'speed_40_60', severity: 2, amount: 2200, articleRu: 'ч. 3 ст. 12.9 КоАП РФ', articleEn: 'Art. 12.9(3) Admin Code', descRu: 'Грубое превышение скорости на 40–60 км/ч по пути на заказ.', descEn: 'Severe speeding (40–60 km/h over) en route to pickup.' },
      { id: 'dangerous_overtake', severity: 3, amount: 3200, articleRu: 'ч. 4 ст. 12.15 КоАП РФ', articleEn: 'Art. 12.15(4) Admin Code', descRu: 'Опасный выезд на встречную полосу перед перекрёстком.', descEn: 'Hazardous oncoming-lane overtake before intersection.' }
    ])
  }),

  // ДТП: зависит от рейтинга и класса водителя, снимает рейтинг и отправляет авто на долгий ремонт СТО
  ACCIDENTS: Object.freeze({
    MIN_CHANCE: 0.008,
    MAX_CHANCE: 0.14,
    CHEAP_DRIVER_BONUS: 0.03,
    TIRED_EXTRA_CHANCE: 0.04,
    WRONG_TIRE_EXTRA_CHANCE: 0.05,
    MAX_CAPPED_CHANCE: 0.20,
    PARK_RATING_PENALTY: 0.14,
    DRIVER_RATING_PENALTY: 0.28,
    REPAIR_SEC_BY_WORKSHOP_LVL: Object.freeze([180, 180, 150, 120]),
    ENGINE_DROP: 48,
    SUSP_DROP: 52
  }),

  // Анти-AFK система «Контроль директора»
  DIRECTOR: Object.freeze({
    IDLE_GRACE_REAL_SEC: 150, // 2.5 мин до начала падения дисциплины
    IDLE_FULL_DECAY_SEC: 150,
    MIN_DISCIPLINE: 0.30,
    INCIDENT_MIN_HOURS: 12,
    INCIDENT_MAX_HOURS: 20,
    INCIDENT_TIMER_REAL_SEC: 45,
    MAX_IGNORED_BEFORE_FREEZE: 3,
    UNFREEZE_FINE: 3500,
    INCIDENTS: Object.freeze([
      {
        id: 'pax_dispute',
        ru: 'Спор с пассажиром в эфире',
        en: 'Passenger Fare Dispute',
        descRu: 'Клиент жалуется на объезд пробки и требует возврат по заказу.',
        descEn: 'Passenger complains about a detour and demands a partial refund.',
        choices: [
          { ru: 'Компенсировать 900 ₽ (+0.05★)', en: 'Refund $900 (+0.05★)', money: -900, rating: 0.05 },
          { ru: 'Отказать (риск −0.08★)', en: 'Decline (−0.08★ risk)', money: 0, rating: -0.08 }
        ]
      },
      {
        id: 'gai_audit',
        ru: 'Выездная проверка ГИБДД на выезде',
        en: 'Roadside Police Inspection',
        descRu: 'Инспектор просит путевой лист и подтверждение предрейсового осмотра.',
        descEn: 'Officer requests waybill verification and pre-trip inspection sign-off.',
        choices: [
          { ru: 'Подписать акт и оплатить пошлину 1 200 ₽', en: 'Sign report & pay $1,200 fee', money: -1200, rating: 0.02 },
          { ru: 'Отправить на доп. проверку (−100 ₽, но −0.06★)', en: 'Delay check (−0.06★)', money: -100, rating: -0.06 }
        ]
      },
      {
        id: 'vip_request',
        ru: 'Срочный кортеж-запрос от бизнес-центра',
        en: 'Urgent VIP Transfer Call',
        descRu: 'Корпоративный клиент готов доплатить премию за личное подтверждение директора.',
        descEn: 'Corporate client offers a rush bonus if director confirms immediately.',
        choices: [
          { ru: 'Подтвердить бронь (+2 400 ₽)', en: 'Confirm VIP (+$2,400)', money: 2400, rating: 0.04 },
          { ru: 'Передать стандартной очереди (+600 ₽)', en: 'Pass to queue (+$600)', money: 600, rating: 0 }
        ]
      },
      {
        id: 'fuel_audit',
        ru: 'Ревизия счётчиков топливной колонки',
        en: 'Fuel Pump Meter Check',
        descRu: 'Датчик ТРК выдал расхождение — требуется ручная сверка директором.',
        descEn: 'Pump sensor flagged a variance — requires director sign-off.',
        choices: [
          { ru: 'Калибровать за 700 ₽ (без потерь)', en: 'Calibrate $700 (clean)', money: -700, rating: 0.03 },
          { ru: 'Проигнорировать (−30 л АИ-95)', en: 'Skip (−30L fuel loss)', money: 0, fuelLoss: 30, rating: -0.04 }
        ]
      },
      {
        id: 'terminal_glitch',
        ru: 'Сбой терминала эквайринга',
        en: 'Payment Terminal Glitch',
        descRu: 'Зависла транзакция за смену — перезагрузите шлюз вручную.',
        descEn: 'Payment batch stalled — reboot director terminal now.',
        choices: [
          { ru: 'Перезагрузить и подтвердить (+1 100 ₽)', en: 'Reboot & settle (+$1,100)', money: 1100, rating: 0.02 },
          { ru: 'Отложить (−500 ₽ комиссия)', en: 'Defer (−$500 fee)', money: -500, rating: -0.03 }
        ]
      }
    ])
  }),

  NOTIFICATIONS: Object.freeze({
    GLOBAL_COOLDOWN_REAL_SEC: 45,
    STARTUP_GRACE_REAL_SEC: 25,
    INCIDENT_MIN_REAL_GAP_SEC: 120,
    RAISE_MIN_REAL_GAP_SEC: 150,
    ECONOMY_MIN_REAL_GAP_SEC: 90,
    TIRE_SNOOZE_REAL_SEC: 180,
    TIRE_SOON_WARN_HOURS: 4.0,
    TOAST_DURATION_MS: 2800
  }),

  TIPS: Object.freeze({
    MIN_DRIVER_RATING: 3.8,
    MIN_TRIP_SCORE: 3.8,
    MAX_CHANCE: 0.72,
    MIN_PCT: 0.08,
    MAX_PCT: 0.22,
    MIN_AMOUNT: 60
  }),

  ORDERS: Object.freeze({
    BASE_MAX_QUEUE_SIZE: 6,
    ORDER_TTL_SEC: 90,
    SPAWN_INTERVAL_MIN_SEC: 3.4,
    SPAWN_INTERVAL_MAX_SEC: 7.6,
    BASE_TRIP_SEC: 4.0,
    REAL_SEC_PER_KM: 2.6,
    BASE_UNPLEASANT_CHANCE: 0.05,
    CLASSES: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', boardingFare: 680, baseFarePerKm: 220, minKm: 3, maxKm: 9, weight: 0.44 },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', boardingFare: 1080, baseFarePerKm: 340, minKm: 5, maxKm: 14, weight: 0.24 },
      comfort_plus: { id: 'comfort_plus', ru: 'Комфорт+', en: 'Comfort+', boardingFare: 1320, baseFarePerKm: 405, minKm: 6, maxKm: 16, weight: 0.11 },
      electro: { id: 'electro', ru: 'Эко EV', en: 'Green EV', boardingFare: 1250, baseFarePerKm: 390, minKm: 5, maxKm: 15, weight: 0.10 },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', boardingFare: 2180, baseFarePerKm: 585, minKm: 8, maxKm: 22, weight: 0.11 },
      exclusive: { id: 'exclusive', ru: 'Эксклюзив', en: 'Exclusive', boardingFare: 3900, baseFarePerKm: 1050, minKm: 8, maxKm: 22, weight: 0.07 },
      heli: { id: 'heli', ru: 'Авиа VIP', en: 'Heli VIP', boardingFare: 9400, baseFarePerKm: 1750, minKm: 12, maxKm: 32, weight: 0.16, isHeli: true }
    }),
    HELI_POINTS_RU: Object.freeze(['Вертолётная площадка «Сити»', 'VIP-терминал Аэропорта', 'Яхт-клуб «Лагуна»', 'Бизнес-башня «Олимп»', 'Гольф-клуб «Север»']),
    HELI_POINTS_EN: Object.freeze(['City Skyport Pad', 'Airport VIP Terminal', 'Lagoon Yacht Club', 'Olympus Tower Pad', 'North Golf Club']),
    STREETS_FROM_RU: Object.freeze(['ул. Ленина, 14', 'пр. Мира, 42', 'ЖД Вокзал', 'ТЦ «Галерея»', 'ул. Садовая, 8', 'БЦ «Высота»', 'Аэропорт', 'ул. Гагарина, 55', 'Парк Горького', 'м. Центральная']),
    STREETS_TO_RU: Object.freeze(['ул. Советская, 71', 'ЖК «Рассвет»', 'Технопарк', 'ул. Кирова, 27', 'ТРЦ «Мегаполис»', 'Аэропорт', 'Отель «Гранд»', 'ул. Чехова, 11', 'Стадион «Арена»', 'просп. Победы, 88']),
    STREETS_FROM_EN: Object.freeze(['Central Station', 'Mall Gallery', 'Airport T1', 'Tech Park', '5th Avenue', 'Riverfront 3', 'Sky Tower', 'City Park', 'Metro Plaza', 'Oak Street 19']),
    STREETS_TO_EN: Object.freeze(['Grand Hotel', 'Sunrise Condo', 'Arena Stadium', 'Airport T2', 'Harbor View', 'Business Hub', 'West End 42', 'University', 'Mega Mall', 'Victory Blvd 88']),
    RATING: Object.freeze({
      BASE_SCORE: 5.0,
      PENALTY_BREAKDOWN: 1.5,
      MAX_SCORE_ON_BREAKDOWN: 2.0,
      PENALTY_DIRTY_MILD: 0.55,
      PENALTY_DIRTY_SEVERE: 1.15,
      PENALTY_LOW_ENGINE: 0.4,
      PENALTY_WRONG_SEASON_TIRES: 0.85,
      PENALTY_WINTER_WITHOUT_WINTER_TIRES: 0.85,
      POLITENESS_FACTOR: 0.3,
      PENALTY_TIRED_DRIVER: 0.45,
      PENALTY_NIGHT_UNPLEASANT: 0.85,
      EV_ECO_BONUS: 0.15,
      NOISE_AMPLITUDE: 0.15,
      MIN_SCORE: 1.0,
      MAX_SCORE: 5.0,
      FARE_MULT_MIN: 0.8,
      FARE_MULT_MAX: 1.25,
      DEMAND_FACTOR_MIN: 0.2,
      DEMAND_FACTOR_MAX: 1.35,
      VIP_THRESHOLD: 4.75,
      VIP_BASE_CHANCE: 0.22,
      VIP_FARE_MULTIPLIER: 1.8,
      LOW_RATING_THRESHOLD: 3.5,
      LOW_RATING_BLOCK_CHANCE: 0.35,
      CRITICAL_RATING_THRESHOLD: 3.0,
      AGGREGATOR_BAN_DURATION_SEC: 50,
      AGGREGATOR_POST_BAN_COOLDOWN_SEC: 120
    })
  }),

  RESEARCH: Object.freeze([
    { id: 'gps_dispatch', ru: 'Цифровая рация и GPS', en: 'Digital GPS Dispatch', descRu: '+15% к скорости выполнения поездок', descEn: '+15% faster trip completion', cost: 42000 },
    { id: 'bulk_contracts', ru: 'Прямые контракты ГСМ', en: 'Wholesale Supply Deals', descRu: '−18% стоимость закупки всех 7 ресурсов', descEn: '−18% cost on all 7 warehouse supplies', cost: 68000 },
    { id: 'ceramic_wax', ru: 'Гидрофобный воск', en: 'Hydrophobic Coating', descRu: '−30% загрязнение машин в любую погоду', descEn: '−30% car dirt accumulation in all weather', cost: 78000 },
    { id: 'synthetic_oil', ru: 'Синтетические масла', en: 'Synthetic Lubricants', descRu: '−25% износ двигателя и подвески', descEn: '−25% engine and suspension wear', cost: 96000 },
    { id: 'fast_nozzles', ru: 'Экономичные форсунки', en: 'Eco Flow Nozzles', descRu: '−15% расход ресурсов на постах и +20% скорость ручных мини-игр', descEn: '−15% bay resource drain & +20% manual mini-game speed', cost: 115000 },
    { id: 'driver_academy', ru: 'Стандарты сервиса 5★', en: '5★ Service Standards', descRu: '+0.20★ к оценке каждой поездки', descEn: '+0.20★ passenger score on every trip', cost: 145000 },
    { id: 'vip_contracts', ru: 'Корпоративные VIP-договоры', en: 'Corporate VIP Contracts', descRu: '+15% к выручке поездок и больше VIP', descEn: '+15% trip payouts and higher VIP rate', cost: 225000 },
    { id: 'auto_logistics', ru: 'Экспресс-экспедиция грузов', en: 'Express Logistics Dispatch', descRu: '−15% время доставки поставок и раннее оповещение при остатке <30%', descEn: '−15% supply delivery time & early alert below 30% stock', cost: 240000 }
  ]),

  MARKETING: Object.freeze([
    { id: 'flyers', ru: 'Листовки у вокзалов', en: 'Station Flyers', maxLevel: 5, baseCost: 12000, costMult: 1.65, demandPerLvl: 0.07, vipPerLvl: 0.01 },
    { id: 'social', ru: 'Таргет в соцсетях', en: 'Social Media Ads', maxLevel: 5, baseCost: 26000, costMult: 1.7, demandPerLvl: 0.10, vipPerLvl: 0.02 },
    { id: 'radio', ru: 'Радио «Такси-FM»', en: 'City Radio Spots', maxLevel: 5, baseCost: 58000, costMult: 1.75, demandPerLvl: 0.14, vipPerLvl: 0.03 },
    { id: 'billboards', ru: 'Щиты на проспектах', en: 'Highway Billboards', maxLevel: 5, baseCost: 120000, costMult: 1.8, demandPerLvl: 0.18, vipPerLvl: 0.04 },
    { id: 'aggregator_top', ru: 'Топ-приоритет в агрегаторе', en: 'Aggregator Top Priority', maxLevel: 5, baseCost: 240000, costMult: 1.85, demandPerLvl: 0.25, vipPerLvl: 0.06 }
  ]),

  BANK: Object.freeze({
    DEPOSIT_DAILY_RATE: 0.035,
    STARTER_AUTO_LOAN: Object.freeze({
      MARKUP_RATE: 0.15,
      TRIP_REPAY_RATE: 0.20,
      ELIGIBLE_CLASS: 'economy'
    })
  }),

  CITIES: Object.freeze([
    {
      id: 'rural_plain',
      tier: 1,
      emoji: '🛣️',
      shortRu: 'Трасса',
      shortEn: 'Highway',
      biome: 'highway_rural',
      archStyle: 'rural_shed',
      uniqueZoneId: 'tractor_garage',
      ru: 'Трасса · Окраина',
      en: 'Highway Outpost',
      terrainRu: 'Поля и окраина',
      terrainEn: 'Rural highway',
      highwayCode: 'Р-132',
      descRu: 'Стартовая точка у трассы · 4 участка.',
      descEn: 'Starter highway base · 4 street lots.',
      defaultNameRu: 'Трасса-Такси',
      defaultNameEn: 'Highway Taxi',
      fareScale: 1.0,
      priceScale: 1.0,
      unlockCost: 0,
      minCars: 0,
      minRating: 0,
      mapPos: { x: 11, y: 55 },
      starterCarKey: 'econ_sedan_old',
      starterOwnedLots: ['slot_nc_1'],
      lotIds: ['slot_rw_1', 'slot_re_1', 'slot_nc_1', 'slot_nc_2'],
      layout: Object.freeze({
        laneZ: 7.2,
        entryX: -8.5,
        exitX: 9.5,
        kpp: { x: -3.5, z: 13.6 },
        barrierX: -5.8,
        acrossFuelX: 18.0,
        streetsLevel: 1,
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
      id: 'forest_outpost',
      tier: 2,
      emoji: '🌲',
      shortRu: 'Лес',
      shortEn: 'Forest',
      biome: 'forest',
      archStyle: 'rural_shed',
      uniqueZoneId: 'eco_glamping',
      ru: 'Лес и Опушка',
      en: 'Forest Glade',
      terrainRu: 'Хвойный бор и речка',
      terrainEn: 'Pine forest & creek',
      highwayCode: 'Р-134',
      descRu: 'Лесная дорога · 6 участков · Медпункт и Эвакуаторы.',
      descEn: 'Pine glade · 6 lots · Med Station & Towing.',
      defaultNameRu: 'Лесной-Такси',
      defaultNameEn: 'Forest Taxi',
      fareScale: 1.3,
      priceScale: 1.25,
      unlockCost: 140000,
      minCars: 2,
      minRating: 3.9,
      mapPos: { x: 19, y: 27 },
      starterCarKey: 'econ_logan',
      starterOwnedLots: ['slot_nc_1'],
      lotIds: ['slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_nc_1', 'slot_nc_2', 'slot_nc_3'],
      layout: Object.freeze({
        laneZ: 7.0,
        entryX: 8.5,
        exitX: -8.5,
        kpp: { x: 3.5, z: 13.6 },
        barrierX: 6.0,
        acrossFuelX: -18.5,
        streetsLevel: 1,
        slotShift: { ncX: 0, wiZ: 0, eiZ: 0 },
        core: Object.freeze({
          parking_canopy: { x: 1.5, z: -2.0 },
          fuel_station: { x: 21.5, z: -8.2 },
          car_wash: { x: -21.5, z: 2.0 },
          workshop: { x: -21.5, z: -11.8 }
        })
      })
    },
    {
      id: 'village_town',
      tier: 3,
      emoji: '🏘️',
      shortRu: 'Деревня',
      shortEn: 'Village',
      biome: 'village',
      archStyle: 'village_brick',
      uniqueZoneId: 'farmers_bazaar',
      ru: 'Деревня и Хутор',
      en: 'Village District',
      terrainRu: 'Коттеджи и 2-я улица',
      terrainEn: 'Cottages & 2nd lane',
      highwayCode: 'А-108',
      descRu: 'Кирпичный посёлок · 8 участков · УК Юрист и Автошкола.',
      descEn: 'Village · 8 lots · HQ Legal & Academy.',
      defaultNameRu: 'Деревня-Драйв',
      defaultNameEn: 'Village Taxi',
      fareScale: 1.65,
      priceScale: 1.55,
      unlockCost: 340000,
      minCars: 3,
      minRating: 4.0,
      mapPos: { x: 36, y: 29 },
      starterCarKey: 'econ_polo',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: ['slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2', 'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1'],
      layout: Object.freeze({
        laneZ: 6.8,
        entryX: 9.0,
        exitX: -8.5,
        kpp: { x: 4.0, z: 13.6 },
        barrierX: 6.2,
        acrossFuelX: -19.5,
        streetsLevel: 2,
        slotShift: { ncX: 2.2, wiZ: 1.5, eiZ: -1.5 },
        core: Object.freeze({
          parking_canopy: { x: 1.5, z: -8.2 },
          fuel_station: { x: 21.8, z: -6.5 },
          car_wash: { x: -21.5, z: 2.0 },
          workshop: { x: -21.2, z: -11.5 }
        })
      })
    },
    {
      id: 'industrial_zone',
      tier: 4,
      emoji: '🏭',
      shortRu: 'Промзона',
      shortEn: 'Industrial',
      biome: 'industrial',
      archStyle: 'soviet_panel',
      uniqueZoneId: 'cargo_hub',
      ru: 'Промзона · Заводы',
      en: 'Industrial Zone',
      terrainRu: 'Заводы, ж/д и 3 улицы',
      terrainEn: 'Factories & rail lines',
      highwayCode: 'А-112',
      descRu: 'Заводской узел · 10 участков · Логистика СЭС и Реклама.',
      descEn: 'Industrial hub · 10 lots · Logistics & Ads.',
      defaultNameRu: 'Пром-Экспресс',
      defaultNameEn: 'Cargo Taxi',
      fareScale: 2.1,
      priceScale: 1.95,
      unlockCost: 780000,
      minCars: 5,
      minRating: 4.1,
      mapPos: { x: 32, y: 67 },
      starterCarKey: 'comf_octavia',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: ['slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2', 'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1', 'slot_wi_2', 'slot_ei_1'],
      layout: Object.freeze({
        laneZ: 7.4,
        entryX: -8.0,
        exitX: 8.0,
        kpp: { x: -2.0, z: 13.6 },
        barrierX: -4.8,
        acrossFuelX: 18.0,
        streetsLevel: 2,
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
      id: 'provincial_city',
      tier: 5,
      emoji: '🏙️',
      shortRu: 'Город',
      shortEn: 'Town',
      biome: 'town',
      archStyle: 'soviet_panel',
      uniqueZoneId: 'station_kiosk',
      ru: 'Город · Жилые кварталы',
      en: 'Midtown Streets',
      terrainRu: 'Мини-город с проспектами',
      terrainEn: 'Mini-city street grid',
      highwayCode: 'М-5',
      descRu: 'Живые улицы и кварталы · 12 участков · Автосалон и Бистро.',
      descEn: 'Living mini-city · 12 lots · Showroom & Bistro.',
      defaultNameRu: 'Город-Такси',
      defaultNameEn: 'Town Express',
      fareScale: 2.75,
      priceScale: 2.5,
      unlockCost: 1600000,
      minCars: 7,
      minRating: 4.2,
      mapPos: { x: 51, y: 74 },
      starterCarKey: 'comf_octavia',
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
      id: 'waterfront_bay',
      tier: 6,
      emoji: '🌴',
      shortRu: 'Набережная',
      shortEn: 'Coast',
      biome: 'waterfront',
      archStyle: 'business_steel',
      uniqueZoneId: 'resort_pier',
      ru: 'Набережная и Пляж',
      en: 'Coastal Promenade',
      terrainRu: 'Пальмы, море и улицы',
      terrainEn: 'Beachfront avenues',
      highwayCode: 'М-4',
      descRu: 'Курортный район у моря · 13 участков · Бутики и EV-Хаб.',
      descEn: 'Beachfront streets · 13 lots · Retail & EV Hub.',
      defaultNameRu: 'Бриз-Такси',
      defaultNameEn: 'Coastal VIP',
      fareScale: 3.5,
      priceScale: 3.15,
      unlockCost: 3200000,
      minCars: 9,
      minRating: 4.35,
      mapPos: { x: 84, y: 44 },
      starterCarKey: 'comf_jolion',
      starterOwnedLots: ['slot_nc_1', 'slot_rw_1'],
      lotIds: [
        'slot_rw_1', 'slot_rw_2', 'slot_re_1', 'slot_re_2',
        'slot_nc_1', 'slot_nc_2', 'slot_nc_3', 'slot_wi_1',
        'slot_wi_2', 'slot_ei_1', 'slot_city_nw', 'slot_city_ne', 'slot_city_se'
      ],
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
      id: 'regional_center',
      tier: 7,
      emoji: '🌆',
      shortRu: 'Центр',
      shortEn: 'Downtown',
      biome: 'metro_center',
      archStyle: 'business_steel',
      uniqueZoneId: 'business_lounge',
      ru: 'Деловой Центр',
      en: 'Metro Downtown',
      terrainRu: 'Небоскрёбы и 4 проспекта',
      terrainEn: 'Downtown skyline grid',
      highwayCode: 'М-7',
      descRu: 'Плотный центр штата · 15 участков · Вертолётная VIP и СПА.',
      descEn: 'State capital core · 15 lots · Helipad & Auto Spa.',
      defaultNameRu: 'Центр-Сити',
      defaultNameEn: 'Downtown VIP',
      fareScale: 4.4,
      priceScale: 3.9,
      unlockCost: 6200000,
      minCars: 11,
      minRating: 4.5,
      mapPos: { x: 56, y: 46 },
      starterCarKey: 'biz_camry',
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
      id: 'capital_metro',
      tier: 8,
      emoji: '✈️',
      shortRu: 'Аэропорт',
      shortEn: 'Airport',
      biome: 'airport',
      archStyle: 'metro_hitech',
      uniqueZoneId: 'aero_express',
      ru: 'Международный Аэропорт',
      en: 'International Airport',
      terrainRu: 'ВПП, терминалы и Сити',
      terrainEn: 'Runways & sky-express',
      highwayCode: 'М-11',
      descRu: 'Финал штата · все 16 уличных участков и Аэро-Экспресс VIP.',
      descEn: 'State finale · all 16 street lots & Aero-Express VIP.',
      defaultNameRu: 'Аэро-Элит',
      defaultNameEn: 'Aero VIP',
      fareScale: 5.8,
      priceScale: 5.0,
      unlockCost: 12000000,
      minCars: 14,
      minRating: 4.65,
      mapPos: { x: 80, y: 78 },
      starterCarKey: 'ev_byd_song',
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
    { id: 'suburb', ru: 'Южный спальный район', en: 'South Suburbs Hub', maxLevel: 5, unlockCost: 180000, upgradeBase: 125000, hourlyIncomePerLvl: 650, globalMultPerLvl: 0.03 },
    { id: 'downtown', ru: 'Деловой Сити-центр', en: 'Downtown Business Hub', maxLevel: 5, unlockCost: 480000, upgradeBase: 310000, hourlyIncomePerLvl: 1450, globalMultPerLvl: 0.05 },
    { id: 'airport', ru: 'Терминал Аэропорта', en: 'Airport Express Hub', maxLevel: 5, unlockCost: 1100000, upgradeBase: 650000, hourlyIncomePerLvl: 3200, globalMultPerLvl: 0.07 },
    { id: 'neighbor_city', ru: 'Соседний миллионник', en: 'Neighboring Metropolis', maxLevel: 5, unlockCost: 2500000, upgradeBase: 1450000, hourlyIncomePerLvl: 7400, globalMultPerLvl: 0.10 },
    { id: 'capital', ru: 'Столичный мегахаб', en: 'Capital Mega-Hub', maxLevel: 5, unlockCost: 6200000, upgradeBase: 3400000, hourlyIncomePerLvl: 18000, globalMultPerLvl: 0.14 }
  ]),

  ECONOMY: Object.freeze({
    UNPAID_UPKEEP_RATING_PENALTY: 0.06,
    ZONE_VALUATION_FACTOR: 0.85,
    DEMOLISH_REFUND_RATIO: 0.50
  }),

  IAP_PRODUCTS: Object.freeze([
    {
      id: 'cash_1m',
      icon: '💼',
      image: 'assets/iap/cash_1m.png',
      priceYan: 99,
      consumable: true,
      bonusCash: 1000000,
      badgeRu: '',
      badgeEn: '',
      ru: 'Кейс инвестора (+1 000 000 ₽)',
      en: 'Investor Case (+$1,000,000)',
      descRu: 'Мгновенное пополнение баланса на 1 000 000 ₽. Хватит на новый бизнес-седан, развитие автопарка или открытие нового города.',
      descEn: 'Instant +$1,000,000 balance boost. Great for buying a business-class taxi, expanding your base, or unlocking a new city.'
    },
    {
      id: 'cash_5m',
      icon: '💰',
      image: 'assets/iap/cash_5m.png',
      priceYan: 349,
      consumable: true,
      bonusCash: 5000000,
      badgeRu: '+42% выгоды',
      badgeEn: '+42% value',
      ru: 'Капитал магната (+5 000 000 ₽)',
      en: 'Tycoon Capital (+$5,000,000)',
      descRu: 'Мгновенное пополнение баланса на 5 000 000 ₽ (+42% выгоды). Откройте приморский курорт, купите элитные EV или первый вертолёт.',
      descEn: 'Instant +$5,000,000 cash injection (+42% bonus value). Unlock the coastal resort, buy luxury EVs, or get your first helicopter.'
    },
    {
      id: 'cash_10m',
      icon: '🏦',
      image: 'assets/iap/cash_10m.png',
      priceYan: 599,
      consumable: true,
      bonusCash: 10000000,
      badgeRu: '+65% выгоды',
      badgeEn: '+65% value',
      ru: 'Фонд корпорации (+10 000 000 ₽)',
      en: 'Corporate Fund (+$10,000,000)',
      descRu: 'Мгновенное пополнение баланса на 10 000 000 ₽ (+65% выгоды). Идеально для открытия мегаполисов, сети филиалов и топ-автопарка.',
      descEn: 'Instant +$10,000,000 funding (+65% bonus value). Ideal for unlocking metropolises, corporate branches, and a top-tier fleet.'
    },
    {
      id: 'cash_100m',
      icon: '👑',
      image: 'assets/iap/cash_100m.png',
      priceYan: 1999,
      consumable: true,
      bonusCash: 100000000,
      badgeRu: '×5 выгода',
      badgeEn: '5× value',
      ru: 'Империя такси (+100 000 000 ₽)',
      en: 'Taxi Empire Pack (+$100,000,000)',
      descRu: 'Максимальный пакет: +100 000 000 ₽ на счёт (в 5× выгоднее!). Откройте все 8 городов, филиалы, VIP-вертолёты и полную застройку.',
      descEn: 'Ultimate +$100,000,000 vault (5x value!). Unlock all 8 cities, upgrade every branch, and build a full VIP & helicopter empire.'
    }
  ]),

  QUEST_CHAIN: Object.freeze([
    { id: 'q1_refuel', metric: 'manual_or_auto_refuels', target: 1, reward: 3000, shortRu: 'Заправка', shortEn: 'Fuel', ru: 'Заправить машину на посту ТРК', en: 'Refuel your taxi at the fuel pump' },
    { id: 'q2_wash', metric: 'manual_or_auto_washes', target: 1, reward: 3000, shortRu: 'Мойка', shortEn: 'Wash', ru: 'Помыть машину на автомойке', en: 'Wash your taxi at the wash bay' },
    { id: 'q3_trip1', metric: 'trips_completed', target: 1, reward: 4500, shortRu: 'Поездка', shortEn: 'Ride', ru: 'Выйти «На линию» и подать авто на 1 заказ', en: 'Go online and complete 1 order' },
    { id: 'q4_trips3', metric: 'trips_completed', target: 3, reward: 7000, shortRu: 'Поездки', shortEn: 'Rides', ru: 'Выполнить 3 заказа через «Рацию эфира»', en: 'Complete 3 orders via Dispatch Radio' },
    { id: 'q5_driver1', metric: 'drivers_hired_count', target: 1, reward: 9500, shortRu: 'Водитель', shortEn: 'Driver', ru: 'Нанять первого водителя («Сотрудники → Водители»)', en: 'Hire your first driver in Staff' },
    { id: 'q6_supply1', metric: 'supply_orders_placed', target: 1, reward: 8000, shortRu: 'Склад', shortEn: 'Supply', ru: 'Заказать поставку и принять груз у склада', en: 'Order supplies and accept delivery waybill' },
    { id: 'q7_staff1', metric: 'base_staff_count', target: 1, reward: 12000, shortRu: 'Персонал', shortEn: 'Staff', ru: 'Нанять дневного работника на любой пост', en: 'Hire a day-shift specialist for any post' },
    { id: 'q8_ad1', metric: 'marketing_total_levels', target: 1, reward: 10000, shortRu: 'Реклама', shortEn: 'Ads', ru: 'Усилить рекламу в «Компания → Реклама»', en: 'Upgrade any channel in Company → Ads' },
    { id: 'q9_trips10', metric: 'trips_completed', target: 10, reward: 18000, shortRu: 'Поездки', shortEn: 'Rides', ru: 'Выполнить 10 пассажирских рейсов', en: 'Complete 10 passenger trips' },
    { id: 'q10_cars2', metric: 'cars_count', target: 2, reward: 26000, shortRu: 'Авто', shortEn: 'Fleet', ru: 'Купить 2-й автомобиль («Парк и База → Автосалон»)', en: 'Expand your fleet to 2 cars' },
    { id: 'q11_land1', metric: 'land_sectors_owned', target: 1, reward: 32000, shortRu: 'Участок', shortEn: 'Land', ru: 'Выкупить 1-й участок застройки', en: 'Buy 1st expansion lot' },
    { id: 'q12_buildings5', metric: 'built_buildings_count', target: 5, reward: 35000, shortRu: 'Здание', shortEn: 'Build', ru: 'Построить 1-е новое здание', en: 'Construct 1st new building' },
    { id: 'q13_canopy2', metric: 'zone_parking_canopy', target: 2, reward: 40000, shortRu: 'Терминал', shortEn: 'Terminal', ru: 'Модернизировать Терминал → Ур. 2', en: 'Upgrade Terminal to Lvl 2' },
    { id: 'q14_research1', metric: 'research_count', target: 1, reward: 28000, shortRu: 'Наука', shortEn: 'R&D', ru: 'Внедрить 1 технологию R&D', en: 'Unlock 1 R&D tech' },
    { id: 'q15_staff4', metric: 'base_staff_count', target: 4, reward: 48000, shortRu: 'Персонал', shortEn: 'Staff', ru: 'Нанять 4 смены персонала', en: 'Staff 4 station shifts' },
    { id: 'q16_cars5', metric: 'cars_count', target: 5, reward: 65000, shortRu: 'Авто', shortEn: 'Fleet', ru: 'Собрать 5 машин в парке', en: 'Expand fleet to 5 cars' },
    { id: 'q17_ev1', metric: 'ev_cars_count', target: 1, reward: 85000, shortRu: 'Электро', shortEn: 'EV', ru: 'Купить электромобиль EV', en: 'Buy an Electro EV taxi' },
    { id: 'q18_land3', metric: 'land_sectors_owned', target: 3, reward: 95000, shortRu: 'Участки', shortEn: 'Land', ru: 'Выкупить 3 новых участка', en: 'Own 3 expansion lots' },
    { id: 'q19_branch1', metric: 'branches_total_levels', target: 1, reward: 110000, shortRu: 'Филиал', shortEn: 'Hub', ru: 'Открыть первый филиал в «Компания → Сеть»', en: 'Open your first branch in Company → Branches' }
  ]),

  PROGRESSION: Object.freeze({
    LOGIN_REWARDS_7_DAYS: Object.freeze([3000, 5000, 8000, 12000, 18000, 26000, 42000]),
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
      REVENUE_BOOST_DURATION_MS: 600000,
      EMERGENCY_SUPPLY_RATIO: 1.0,
      CASH_COOLDOWN_MS: 180000,
      CASH_BASE: 3000,
      CASH_PER_CAR: 1200,
      CASH_VALUATION_RATE: 0.005,
      CASH_MIN: 5000,
      CASH_MAX: 45000,
      EMERGENCY_ZERO_MONEY_REWARD: 50000
    }),
    PRESTIGE: Object.freeze({
      MIN_PARK_VALUATION: 5000000,
      REVENUE_BONUS_PER_POINT: 0.15,
      VALUATION_DIVISOR: 5000000
    }),
    ACHIEVEMENTS: Object.freeze([
      { id: 'first_trip', ru: 'Первый рейс', en: 'First Fare', descRu: 'Выполните первый заказ на линии.', descEn: 'Complete your first passenger order.', reward: 2000 },
      { id: 'tactile_pro', ru: 'Мастер пистолета', en: 'Hands-On Boss', descRu: 'Обслужите 3 машины вручную на постах.', descEn: 'Manually service 3 cars at base bays.', reward: 5000 },
      { id: 'first_driver', ru: 'Работодатель', en: 'Employer', descRu: 'Наймите первого водителя.', descEn: 'Hire your first taxi driver.', reward: 4000 },
      { id: 'automated_base', ru: 'Полная смена', en: 'Full Shift', descRu: 'Наймите работников на 4 разные роли постов.', descEn: 'Hire specialists across 4 station roles.', reward: 32000 },
      { id: 'fleet_4', ru: 'Малый парк', en: 'Growing Fleet', descRu: 'Соберите автопарк из 4 машин.', descEn: 'Own 4 cars simultaneously.', reward: 12000 },
      { id: 'fleet_10', ru: 'Крупный перевозчик', en: 'Major Carrier', descRu: 'Расширьте автопарк до 10 машин.', descEn: 'Expand your fleet to 10 cars.', reward: 55000 },
      { id: 'ev_pioneer', ru: 'Зелёный маршрут', en: 'Green Pioneer', descRu: 'Купите электротакси класса EV.', descEn: 'Purchase an Electro EV taxi.', reward: 24000 },
      { id: 'comfort_owner', ru: 'Класс Комфорт', en: 'Comfort Class', descRu: 'Купите авто класса «Комфорт».', descEn: 'Purchase a Comfort class car.', reward: 16000 },
      { id: 'business_owner', ru: 'Бизнес-кортеж', en: 'Executive Fleet', descRu: 'Купите авто класса «Бизнес».', descEn: 'Purchase a Business class car.', reward: 60000 },
      { id: 'all_plots', ru: 'Землевладелец', en: 'Land Tycoon', descRu: 'Выкупите 5 участков застройки.', descEn: 'Unlock 5 expansion lots.', reward: 110000 },
      { id: 'branch_owner', ru: 'Городская сеть', en: 'City Franchise', descRu: 'Откройте первый филиал таксопарка.', descEn: 'Open your first regional branch.', reward: 40000 },
      { id: 'vip_unlocked', ru: 'Безупречный рейтинг', en: '5-Star Reputation', descRu: 'Держите рейтинг ≥ 4.80 после 15+ поездок.', descEn: 'Hold ≥ 4.80★ rating after 15+ trips.', reward: 22000 },
      { id: 'trips_100', ru: 'Сотня маршрутов', en: '100 Rides', descRu: 'Завершите 100 пассажирских поездок.', descEn: 'Complete 100 passenger trips.', reward: 38000 },
      { id: 'millionaire', ru: 'Первый миллион', en: 'First Million', descRu: 'Достигните оценки парка в 1 000 000 ₽.', descEn: 'Reach $1,000,000 park valuation.', reward: 45000 }
    ])
  }),

  NITRO: Object.freeze({
    SPEED_MULT: 2.15,
    DURATION_MS: 4500,
    COMBO_WINDOW_MS: 2200,
    MAX_COMBO: 5,
    BASE_TAP_BONUS: 250
  }),

  FLASH_ORDERS: Object.freeze({
    CHANCE: 0.24,
    FARE_MULT: 2.2,
    TTL_SEC: 15
  }),

  DAILY_REWARDS: Object.freeze([
    { day: 1, type: 'cash', amount: 15000, cash: 15000, icon: '💵', title: 'Welcome Cash', titleRu: 'Стартовый бонус', label: '+$15,000', labelRu: '+15 000 ₽', labelEn: '+$15,000', ru: 'Стартовый бонус', en: 'Welcome Cash' },
    { day: 2, type: 'boost', boostMin: 10, cashBonus: 25000, cash: 25000, icon: '⚡', title: '2× Income Rush', titleRu: 'Доход ×2 на 10 мин', label: '2× 10m + 25K', labelRu: '2× 10м + 25К', labelEn: '2× 10m + 25K', ru: 'Доход ×2 на 10 мин', en: '2× Income Rush' },
    { day: 3, type: 'upgrade', freeUpgrade: 1, cashFallback: 55000, icon: '🛠️', title: 'Free Base Upgrade', titleRu: 'Бесплатный апгрейд', label: 'Free Upgrade', labelRu: 'Беспл. апгрейд', labelEn: 'Free Upgrade', ru: 'Бесплатный апгрейд', en: 'Free Base Upgrade' },
    { day: 4, type: 'cash', amount: 75000, cash: 75000, icon: '💰', title: 'Tycoon Stash', titleRu: 'Заначка магната', label: '+$75,000', labelRu: '+75 000 ₽', labelEn: '+$75,000', ru: 'Заначка магната', en: 'Tycoon Stash' },
    { day: 5, type: 'car', carKey: 'comf_octavia', cashFallback: 180000, fallbackCash: 180000, icon: '🚕', title: 'Free Comfort Cab', titleRu: 'Комфорт-такси', label: 'Skorda Oktava', labelRu: 'Шкорда Октава', labelEn: 'Skorda Oktava', ru: 'Комфорт-такси', en: 'Free Comfort Cab' },
    { day: 6, type: 'boost', boostMin: 20, cashBonus: 180000, cash: 180000, icon: '🔥', title: 'Mega Surge', titleRu: 'Мега-буст 2×', label: '2× 20m + 180K', labelRu: '2× 20м + 180К', labelEn: '2× 20m + 180K', ru: 'Мега-буст 2×', en: 'Mega Surge' },
    { day: 7, type: 'exclusive_random', cashBonus: 250000, cash: 250000, cashFallback: 600000, fallbackCash: 600000, icon: '★', title: 'Random Exclusive ★', titleRu: 'Случайный Эксклюзив ★', label: '1 of 5 ★ + 250K', labelRu: '1 из 5 ★ + 250К', labelEn: '1 of 5 ★ + 250K', ru: 'Случайный Эксклюзив ★', en: 'Random Exclusive ★' }
  ]),

  LUCKY_SPIN: Object.freeze({
    COOLDOWN_MS: 300000,
    EXCLUSIVE_PITY_LIMIT: 25,
    EXCLUSIVE_CHANCE_PCT: 3,
    JACKPOT_CHANCE_PCT: 4,
    SLICES: Object.freeze([
      { id: 'cash_small', icon: '💵', label: 'Cash', labelRu: 'Кэш-дроп', labelEn: 'Cash Drop', color: '#f59e0b', type: 'cash', mult: 1.0, weight: 24 },
      { id: 'boost_5m', icon: '⚡', label: '2× 5m', labelRu: '2× доход', labelEn: '2× Income', color: '#10b981', type: 'boost', boostMin: 5, weight: 18 },
      { id: 'full_tune', icon: '🛠️', label: 'Tune', labelRu: 'Топ-тюнинг', labelEn: 'Full Tune', color: '#38bdf8', type: 'tune', weight: 15 },
      { id: 'cash_med', icon: '💰', label: 'Big Bag', labelRu: 'Крупный куш', labelEn: 'Big Bag', color: '#eab308', type: 'cash', mult: 2.5, weight: 17 },
      { id: 'green_wave', icon: '🟢', label: 'Wave', labelRu: 'Зелёная волна', labelEn: 'Green Wave', color: '#22c55e', type: 'wave', durationMs: 45000, weight: 10 },
      { id: 'free_upg', icon: '🏗️', label: 'Upgrade', labelRu: 'Беспл. апгрейд', labelEn: 'Free Upg', color: '#a855f7', type: 'upgrade', weight: 9 },
      { id: 'jackpot', icon: '👑', label: 'Jackpot!', labelRu: 'Джекпот!', labelEn: 'Jackpot!', color: '#ffb800', type: 'cash', mult: 14.0, weight: 4, isJackpot: true },
      { id: 'exclusive_car', icon: '★', label: 'Exclusive ★', labelRu: 'Эксклюзив ★', labelEn: 'Exclusive ★', color: '#c084fc', type: 'exclusive', weight: 3, isExclusive: true }
    ])
  })
});
