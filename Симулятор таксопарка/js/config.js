// js/config.js
// Единый конфигурационный модуль v3: расширенная территория, 5 участков земли, 12 слотов, 16 зданий,
// 2 смены по 5 уровней (30->15с / 40->20с / 60->30с), 7 расходников, жёсткая экономика и анти-AFK

export const CONFIG = Object.freeze({
  SAVE_VERSION: 4,
  STORAGE_KEY: 'taxi_park_tycoon_save_v3',
  LEGACY_STORAGE_KEY: 'taxi_park_tycoon_save_v2',
  LEADERBOARD_NAME: 'park_valuation',

  DEV_CHEATS: Object.freeze({
    ENABLED: true,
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
    AUTOSAVE_INTERVAL_SEC: 25,
    INTERSTITIAL_COOLDOWN_MS: 180000
  }),

  INITIAL: Object.freeze({
    MONEY: 18000,
    PARK_RATING: 5.0,
    NOVICE_TRIPS_COUNT: 6,
    RATING_WINDOW_SIZE: 40,
    START_DAY: 1,
    START_SEASON_INDEX: 0, // Весна -> летние шины
    START_MINUTE_OF_DAY: 480, // 08:00
    CAR: Object.freeze({
      modelKey: 'econ_sedan_old',
      nameRu: 'Лада Гранта (б/у)',
      nameEn: 'Lada Granta (Used)',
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
      purchasePrice: 135000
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
    REAL_SECONDS_PER_GAME_HOUR: 20,
    MINUTES_PER_HOUR: 60,
    HOURS_PER_DAY: 24,
    MINUTES_PER_DAY: 1440,
    GAME_MINUTES_PER_REAL_SEC: 3,
    DAYS_PER_SEASON: 2,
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
      { hour: 0, skyTop: '#0b1124', skyBottom: '#172342', sunIntensity: 0.14, ambientIntensity: 0.36, streetLights: true },
      { hour: 5, skyTop: '#1c2951', skyBottom: '#43537d', sunIntensity: 0.28, ambientIntensity: 0.45, streetLights: true },
      { hour: 7, skyTop: '#5b82b8', skyBottom: '#f2b880', sunIntensity: 0.78, ambientIntensity: 0.68, streetLights: false },
      { hour: 12, skyTop: '#6096d8', skyBottom: '#cde0f5', sunIntensity: 1.12, ambientIntensity: 0.82, streetLights: false },
      { hour: 18, skyTop: '#4c6996', skyBottom: '#eb8c6a', sunIntensity: 0.72, ambientIntensity: 0.64, streetLights: false },
      { hour: 21, skyTop: '#16213e', skyBottom: '#2b3a63', sunIntensity: 0.2, ambientIntensity: 0.4, streetLights: true },
      { hour: 24, skyTop: '#0b1124', skyBottom: '#172342', sunIntensity: 0.14, ambientIntensity: 0.36, streetLights: true }
    ])
  }),

  // 7 расходников базы с плавным расходом и 3 уровнями качества поставщика
  WAREHOUSE: Object.freeze({
    RESOURCES: Object.freeze({
      fuel: { id: 'fuel', ru: 'Бензин АИ-95', en: 'Fuel AI-95', unitRu: 'л', unitEn: 'L', baseCap: 600, start: 180, unitCost: 48, color: '#22c55e', tankLitersPerCar: 65 },
      energy: { id: 'energy', ru: 'Заряд EV / Сеть', en: 'EV & Grid Power', unitRu: 'кВт·ч', unitEn: 'kWh', baseCap: 350, start: 115, unitCost: 14, color: '#a855f7', kwhPerCar: 85 },
      chem: { id: 'chem', ru: 'Автохимия', en: 'Wash Foam', unitRu: 'л', unitEn: 'L', baseCap: 60, start: 14, unitCost: 110, color: '#0ea5e9', perWash: 4.2 },
      parts: { id: 'parts', ru: 'Запчасти', en: 'Spare Parts', unitRu: 'шт', unitEn: 'pcs', baseCap: 36, start: 10, unitCost: 850, color: '#f59e0b', perMaint: 3, perRepair: 7 },
      oil: { id: 'oil', ru: 'Масло и фильтры', en: 'Oil & Filters', unitRu: 'л', unitEn: 'L', baseCap: 45, start: 12, unitCost: 340, color: '#eab308', perMaint: 4.0, perRepair: 6.0 },
      tires: { id: 'tires', ru: 'Сезонные шины', en: 'Season Tires', unitRu: 'кмп', unitEn: 'sets', baseCap: 16, start: 4, unitCost: 4600, color: '#64748b', perChange: 1 },
      provisions: { id: 'provisions', ru: 'Кофе и продукты', en: 'Coffee & Food', unitRu: 'порц', unitEn: 'pcs', baseCap: 120, start: 26, unitCost: 95, color: '#fb7185', perSale: 1.8 }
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
      energyPerActiveBuilding: 1.85,
      provisionsPerCafeHour: 3.6,
      oilPerWorkshopHour: 0.45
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
    MIN_TOTAL_SERVICES: 4,
    MIN_USES_BEFORE_BREAK: 10,
    MAX_USES_GUARANTEED: 15,
    BASE_CHANCE_AT_MIN: 0.18,
    STEP_CHANCE: 0.16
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
      bounds: { cx: -39.0, cz: -5.5, w: 13.4, d: 33.4 },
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
      bounds: { cx: 39.0, cz: -5.5, w: 13.4, d: 33.4 },
      slotIds: ['slot_ei_1', 'slot_ei_2']
    }
  }),

  // 12 просторных слотов внутри 5 секторов + выделенный большой участок под АЗС ЧЕРЕЗ ДОРОГУ
  BUILD_SLOTS: Object.freeze({
    slot_rw_1: { id: 'slot_rw_1', sectorId: 'west_roadside', slotType: 'roadside', x: -29.6, z: 16.8, yaw: 0, ru: 'Шоссе-Запад #1', en: 'Highway West #1' },
    slot_rw_2: { id: 'slot_rw_2', sectorId: 'west_roadside', slotType: 'roadside', x: -19.4, z: 16.8, yaw: 0, ru: 'Шоссе-Запад #2', en: 'Highway West #2' },
    slot_re_1: { id: 'slot_re_1', sectorId: 'east_roadside', slotType: 'roadside', x: 19.4, z: 16.8, yaw: 0, ru: 'Шоссе-Восток #1', en: 'Highway East #1' },
    slot_re_2: { id: 'slot_re_2', sectorId: 'east_roadside', slotType: 'roadside', x: 29.6, z: 16.8, yaw: 0, ru: 'Шоссе-Восток #2', en: 'Highway East #2' },
    slot_nc_1: { id: 'slot_nc_1', sectorId: 'north_courtyard', slotType: 'courtyard', x: -13.0, z: -28.2, yaw: 0, ru: 'Северный двор #1', en: 'North Yard #1' },
    slot_nc_2: { id: 'slot_nc_2', sectorId: 'north_courtyard', slotType: 'courtyard', x: 0.0, z: -28.2, yaw: 0, ru: 'Северный двор #2', en: 'North Yard #2' },
    slot_nc_3: { id: 'slot_nc_3', sectorId: 'north_courtyard', slotType: 'courtyard', x: 13.0, z: -28.2, yaw: 0, ru: 'Северный двор #3', en: 'North Yard #3' },
    slot_wi_1: { id: 'slot_wi_1', sectorId: 'west_industrial', slotType: 'courtyard', x: -39.2, z: -16.5, yaw: Math.PI / 2, ru: 'Западный двор #1', en: 'West Yard #1' },
    slot_wi_2: { id: 'slot_wi_2', sectorId: 'west_industrial', slotType: 'courtyard', x: -39.2, z: -5.5, yaw: Math.PI / 2, ru: 'Западный двор #2', en: 'West Yard #2' },
    slot_wi_3: { id: 'slot_wi_3', sectorId: 'west_industrial', slotType: 'courtyard', x: -39.2, z: 5.5, yaw: Math.PI / 2, ru: 'Западный двор #3', en: 'West Yard #3' },
    slot_ei_1: { id: 'slot_ei_1', sectorId: 'east_industrial', slotType: 'courtyard', x: 39.2, z: -13.2, yaw: -Math.PI / 2, ru: 'Восточный двор #1', en: 'East Yard #1' },
    slot_ei_2: { id: 'slot_ei_2', sectorId: 'east_industrial', slotType: 'courtyard', x: 39.2, z: 1.8, yaw: -Math.PI / 2, ru: 'Восточный двор #2', en: 'East Yard #2' },
    slot_across_fuel: { id: 'slot_across_fuel', sectorId: null, slotType: 'across_road', x: 18.0, z: 41.5, yaw: Math.PI, ru: 'Участок АЗС через дорогу', en: 'Across-Highway Fuel Forecourt' },
    slot_infl_west: { id: 'slot_infl_west', sectorId: null, slotType: 'inflatable', x: -15.2, z: 22.6, yaw: 0, ru: 'Обочина Запад (надувная фигура)', en: 'West Shoulder (Inflatable)' },
    slot_infl_east: { id: 'slot_infl_east', sectorId: null, slotType: 'inflatable', x: 15.2, z: 22.6, yaw: 0, ru: 'Обочина Восток (надувная фигура)', en: 'East Shoulder (Inflatable)' },
    slot_infl_across: { id: 'slot_infl_across', sectorId: null, slotType: 'inflatable', x: 7.4, z: 34.2, yaw: Math.PI, ru: 'Обочина у АЗС (надувная фигура)', en: 'Across-Road Fuel Shoulder (Inflatable)' }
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
      buildSec: [0, 18, 26, 36],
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
      buildSec: [0, 22, 34],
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
      buildSec: [0, 20, 32],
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
      buildSec: [0, 25, 38],
      baysByLevel: [0, 1, 2, 2],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },

    // --- 4 ПРИДОРОЖНЫХ ЗДАНИЯ ---
    promo_plaza: {
      id: 'promo_plaza',
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Медиа-башня и Реклама',
      en: 'Media Tower & Ads',
      descRu: 'Привлекает клиентов с трассы (+15% / +28% / +45% к потоку заказов) и позволяет задать фокус на тариф.',
      descEn: 'Draws highway traffic (+15% / +28% / +45% order flow) with selectable tariff focus.',
      levelVisualRu: [
        'Площадка у шоссе',
        'Высокая стела тарифов со светодиодным экраном и флажками',
        'Двусторонняя арка медиафасада с вращающимся 3D-плафоном такси',
        'Огромный 3-гранный LED-небоскрёб рекламы с лазерными прожекторами'
      ],
      levelVisualEn: [
        'Highway plot',
        'Tall LED tariff pylon with promo flags',
        'Twin-sided media arch with rotating 3D taxi beacon',
        'Tri-sided landmark LED tower with sky spotlights'
      ],
      costs: [58000, 115000, 210000],
      buildSec: [16, 24, 32],
      demandBonus: [0.0, 0.15, 0.28, 0.45]
    },
    roadside_fuel: {
      id: 'roadside_fuel',
      placement: 'across_road',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Большой комплекс АЗС через дорогу',
      en: 'Grand Highway Fuel & EV Plaza',
      descRu: 'Крупная придорожная АЗС с магазином на противоположной стороне трассы! Машины с шоссе заезжают на заправку и приносят высокую прибыль из вашего склада.',
      descEn: 'Large across-highway fuel & EV plaza with convenience store! Passing highway cars pull in to refuel.',
      levelVisualRu: [
        'Большой участок через дорогу от таксопарка',
        'Просторный комплекс с высоким навесом, 2 островками ТРК, ценовой стелой и павильоном АЗС',
        'Расширенная АЗС на 3 полосы с маркетом «Кафе 24», неоновым фризом и 4 ТРК',
        'Флагманский трассовый энерго-хаб с крылом навеса, EV-суперчарджерами и двухэтажным маркетом'
      ],
      levelVisualEn: [
        'Large forecourt plot across the highway',
        'Spacious forecourt with high canopy, 2 pump islands, price totem & shop pavilion',
        'Expanded 3-lane station with 24/7 market, LED fascia & 4 dispensers',
        'Flagship highway energy plaza with winged canopy, EV superchargers & 2-story store'
      ],
      costs: [78000, 148000, 265000],
      buildSec: [18, 26, 34],
      clientsPerHour: [0, 4.2, 7.0, 10.5],
      markupMult: [1.0, 1.48, 1.60, 1.75]
    },
    roadside_market: {
      id: 'roadside_market',
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Придорожный Drive-Thru маркет',
      en: 'Highway Drive-Thru Market',
      descRu: 'Продает кофе и продукты водителям с шоссе из твоего склада «Кофе и продукты» с высокой наценкой.',
      descEn: 'Sells Coffee & Food from your warehouse to passing traffic at high retail margin.',
      levelVisualRu: [
        'Придорожный участок',
        'Стеклянный экспресс-павильон с окном выдачи автокафе',
        'Расширенный минимаркет с подъездной полосой Drive-Thru и террасой',
        'Двухэтажный придорожный фуд-хаб с панорамной вывеской «24/7»'
      ],
      levelVisualEn: [
        'Roadside plot',
        'Glazed express kiosk with drive-thru pickup window',
        'Expanded mini-market with dedicated drive-thru lane & patio',
        'Two-story highway food hub with 24/7 illuminated fascia'
      ],
      costs: [66000, 128000, 230000],
      buildSec: [18, 24, 32],
      clientsPerHour: [0, 4.5, 7.5, 11.0],
      markupMult: [1.0, 1.9, 2.1, 2.35]
    },
    car_showroom: {
      id: 'car_showroom',
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Автошоурум таксопарка',
      en: 'Fleet Auto Showroom',
      descRu: 'Прямые дилерские поставки авто со скидкой −6% / −11% / −16% на покупку новых и б/у такси.',
      descEn: 'Direct dealer showroom giving −6% / −11% / −16% discount on all fleet vehicle purchases.',
      levelVisualRu: [
        'Придорожный участок',
        'Стеклянный подиум с демонстрационным жёлтым такси под прожекторами',
        'Двухзальный дилерский салон с пристройкой выдачи ключей',
        'Двухэтажный стеклянный автоцентр премиум-класса со вторым залом и вращающимся подиумом'
      ],
      levelVisualEn: [
        'Roadside plot',
        'Glazed display podium featuring a spotlighted taxi',
        'Twin-hall dealership with vehicle handover wing',
        'Two-story glass showroom with upper gallery & turntable'
      ],
      costs: [95000, 185000, 320000],
      buildSec: [20, 28, 36],
      discountByLevel: [0, 0.06, 0.11, 0.16]
    },

    // --- 8 ДВОРОВЫХ ЗДАНИЙ ---
    driver_cafe: {
      id: 'driver_cafe',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Кафе и комната отдыха',
      en: 'Driver Cafe & Lounge',
      descRu: 'Потребляет «Кофе и продукты» со склада. Ускоряет отдых водителей (×1.8..×2.8), сокращает обед персонала и снижает требования прибавки.',
      descEn: 'Uses warehouse Coffee & Food. Speeds driver rest, shortens staff lunch breaks & lowers raise demands.',
      levelVisualRu: [
        'Дворовый слот',
        'Уютное панорамное бистро с деревянной террасой и столиками',
        'Расширенный зал с зимним садом и крытой верандой отдыха',
        'Двухэтажный лаунж-клуб с открытой кровельной террасой и перголой'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Cozy panoramic bistro with timber deck & outdoor tables',
        'Expanded hall with winter garden & covered lounge terrace',
        'Two-story lounge club with rooftop terrace & pergola'
      ],
      costs: [62000, 125000, 225000],
      buildSec: [18, 26, 34],
      restSpeed: [1.0, 1.85, 2.35, 2.9],
      salaryDisc: [0.0, 0.08, 0.13, 0.18],
      lunchReduction: [1.0, 0.78, 0.62, 0.48]
    },
    dispatch_hub: {
      id: 'dispatch_hub',
      placement: 'courtyard',
      staffRole: 'dispatcher',
      startLevel: 0,
      maxLevel: 3,
      ru: 'IT-Диспетчерская',
      en: 'IT Dispatch Center',
      descRu: 'Центр управления эфиром и корпоративных тендеров: очередь заказов +3/+6/+10 и шанс VIP +8..+24%.',
      descEn: 'Order control & corporate tenders: +3/+6/+10 order queue & +8..+24% VIP chance.',
      levelVisualRu: [
        'Дворовый слот',
        'Одноэтажный стеклянный офис мониторинга с антенной связи',
        'Полноценный 2-й этаж аналитики с панорамным остеклением и серверами',
        'Трёхэтажная штаб-башня с купольной РЛС на крыше и медиа-стеной'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Single-story glass dispatch office with comms mast',
        'Added 2nd floor analytics wing with full glass facade',
        'Three-story headquarters tower with rotating radar dome'
      ],
      costs: [115000, 210000, 360000],
      buildSec: [24, 32, 42],
      extraQueue: [0, 3, 6, 10],
      vipBonus: [0, 0.08, 0.15, 0.24]
    },
    logistics_depot: {
      id: 'logistics_depot',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Логистический склад и СЭС',
      en: 'Logistics Depot & Solar',
      descRu: 'Увеличивает ёмкость всех 7 складов (×1.5 / ×2.1 / ×2.9), вырабатывает бесплатные кВт·ч днём и открывает биржу топлива.',
      descEn: 'Expands all 7 storages (1.5x / 2.1x / 2.9x), generates free solar kWh & unlocks surplus trade.',
      levelVisualRu: [
        'Дворовый слот',
        'Металлокаркасный складской ангар с пандусом и 2 солнечными панелями',
        'Удвоенный логистический терминал с погрузочным шлюзом и 4 батареями СЭС',
        'Автоматизированный распредцентр с солнечной электростанцией на всей кровле'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Steel warehouse hangar with dock & 2 solar arrays',
        'Doubled logistics terminal with dock gates & 4 solar rows',
        'Automated distribution hub with full rooftop solar farm'
      ],
      costs: [135000, 240000, 405000],
      buildSec: [24, 32, 42],
      capMult: [1.0, 1.5, 2.1, 2.9],
      solarKwhPerHour: [0, 9, 20, 36]
    },
    tire_center: {
      id: 'tire_center',
      placement: 'courtyard',
      staffRole: 'tire_master',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Отдельный Шиномонтаж',
      en: 'Dedicated Tire Center',
      descRu: 'Специализированный бокс быстрой сезонной переобувки (не занимает подъёмники СТО!), скидка расхода резины и балансировка.',
      descEn: 'Dedicated seasonal tire-swap bays (frees Workshop lifts!) with precision balancing.',
      levelVisualRu: [
        'Дворовый слот',
        'Бокс шиномонтажа со стеллажами летних и зимних шин и 1 постом',
        'Расширенный цех на 2 поста с витриной дисков и компрессорной',
        'Экспресс-питстоп центр с 3 постами переобувки и пневмолинией'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Tire shop bay with outdoor tire racks & 1 bay',
        'Expanded 2-bay shop with wheel showroom & compressor room',
        'Express 3-bay pit-stop tire hub with pneumatic gantries'
      ],
      costs: [74000, 142000, 248000],
      buildSec: [18, 26, 34],
      baysByLevel: [0, 1, 2, 3],
      consumableMult: [1, 1.0, 0.90, 0.80]
    },
    training_academy: {
      id: 'training_academy',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Учебный центр и Автошкола',
      en: 'Driver Training Academy',
      descRu: 'Снижает риск штрафов ГИБДД на −15%/−28%/−40% и позволяет отправлять водителей на курсы повышения навыков.',
      descEn: 'Cuts traffic fine risk by −15%/−28%/−40% and lets you train drivers for higher skill & rating.',
      levelVisualRu: [
        'Дворовый слот',
        'Учебный класс с небольшой учебной площадкой и конусами',
        'Двухэтажный корпус с автодромом и тренажёром контраварийного вождения',
        'Академия высшего мастерства с крытым полигоном и трибуной инструкторов'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Classroom building with compact cone training pad',
        'Two-story school with skidpad track & simulator wing',
        'Mastery academy with covered test track & instructor tower'
      ],
      costs: [88000, 165000, 285000],
      buildSec: [20, 28, 36],
      fineReduction: [0, 0.15, 0.28, 0.40],
      trainCost: [0, 6500, 5500, 4500]
    },
    park_hq: {
      id: 'park_hq',
      placement: 'courtyard',
      staffRole: 'lawyer',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Офис УК и Юротдел',
      en: 'HQ & Legal Dept',
      descRu: 'Открывает найм Юриста (−60% штрафов и автооплата части протоколов), снижает пени (−30%/−50%/−70%) и содержание авто (−8..−20%).',
      descEn: 'Unlocks Lawyer (−60% fines & partial auto-settlement), cuts fine penalties & fleet upkeep.',
      levelVisualRu: [
        'Дворовый слот',
        'Строгий деловой павильон юристов и бухгалтерии с колоннадой',
        'Представительный 2-этажный особняк управления с переговорной',
        'Трёхэтажная стеклянная штаб-квартира холдинга с флагштоками'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Legal & accounting office pavilion with entrance columns',
        'Prestigious 2-story corporate building with boardroom wing',
        'Three-story glass holding headquarters with flagpoles'
      ],
      costs: [92000, 178000, 315000],
      buildSec: [20, 28, 38],
      penaltyReduction: [0, 0.30, 0.50, 0.70],
      extraGraceDays: [0, 0, 1, 1],
      upkeepDiscount: [0, 0.08, 0.14, 0.20]
    },
    med_station: {
      id: 'med_station',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Медпункт предрейсового контроля',
      en: 'Pre-Trip Medical Station',
      descRu: 'Продлевает смены водителей (+15%/+28%/+40% к выносливости) и повышает безопасность и оценки пассажиров (+0.08..+0.20★).',
      descEn: 'Extends driver shift stamina (+15%/+28%/+40%) and boosts passenger safety ratings (+0.08..+0.20★).',
      levelVisualRu: [
        'Дворовый слот',
        'Модульный медицинский кабинет с красным крестом и парковкой осмотра',
        'Клиника контроля с лабораторией, навесом скорой помощи и залом ожидания',
        'Двухэтажный центр здоровья и реабилитации экипажей'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Modular medical clinic with red cross & inspection bay',
        'Diagnostic clinic with lab wing, ambulance porch & lounge',
        'Two-story crew health & recovery center'
      ],
      costs: [76000, 146000, 255000],
      buildSec: [18, 26, 34],
      staminaBonus: [0, 0.15, 0.28, 0.40],
      ratingBonus: [0, 0.08, 0.14, 0.20]
    },
    towing_depot: {
      id: 'towing_depot',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Депо эвакуаторов и снабжения',
      en: 'Towing & Supply Depot',
      descRu: 'Ускоряет доставку всех грузов на склад (−15%/−28%/−40%) и сокращает потерю рейтинга при поломках в пути.',
      descEn: 'Speeds up all warehouse deliveries (−15%/−28%/−40%) and reduces breakdown rating penalties.',
      levelVisualRu: [
        'Дворовый слот',
        'Навес дежурного эвакуатора с платформой и маячками',
        'Два закрытых бокса спецтехники и диспетчерская будка выезда',
        'Автопарк экстренного реагирования с 2 эвакуаторами и погрузочной рампой'
      ],
      levelVisualEn: [
        'Courtyard slot',
        'Standby tow truck shelter with flatbed bay & beacons',
        'Two enclosed recovery bays with dispatch kiosk',
        'Full recovery fleet depot with twin tow trucks & loading ramp'
      ],
      costs: [82000, 158000, 275000],
      buildSec: [18, 26, 34],
      deliverySpeedMult: [1.0, 0.85, 0.72, 0.60],
      breakdownPenaltyMult: [1.0, 0.78, 0.60, 0.45]
    },

    // --- 5 УНИКАЛЬНЫХ ЗДАНИЙ ГОРОДОВ (по одному эксклюзивному для каждой локации) ---
    tractor_garage: {
      id: 'tractor_garage',
      cityOnly: 'rural_plain',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Сельская мехмастерская и Агро-база',
      en: 'Rural Agro-Mech Barn',
      descRu: 'Уникальная постройка Сельской равнины! Усиливает подвеску для грунтовок (−20%/−32%/−45% износ ходовой) и приносит доход от подвоза фермеров.',
      descEn: 'Unique to Rural Plains! Reinforces suspension (−20%/−32%/−45% wear) and earns steady farm-shuttle income.',
      levelVisualRu: [
        'Дворовый слот (Эксклюзив равнины)',
        'Деревянно-шиферный ангар с лебёдкой, бочкой солярки и запчастями',
        'Укреплённая кирпичная мехбаза с кран-балкой и крытым навесом',
        'Крупный агро-техкомплекс с двумя боксами и собственной мини-дизельной'
      ],
      levelVisualEn: [
        'Courtyard slot (Rural Exclusive)',
        'Timber & slate barn with winch, fuel drum & spare axles',
        'Reinforced brick mech-barn with hoist & covered bay',
        'Expanded agro-service complex with twin bays & generator'
      ],
      costs: [54000, 105000, 185000],
      buildSec: [16, 22, 30],
      suspWearMult: [1.0, 0.80, 0.68, 0.55],
      hourlyPassiveIncome: [0, 420, 780, 1250]
    },
    farmers_bazaar: {
      id: 'farmers_bazaar',
      cityOnly: 'village_town',
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Фермерская пекарня и Ярмарка',
      en: 'Village Bakery & Farm Market',
      descRu: 'Уникальный магазин Большой деревни с парковкой! Водители с трассы заходят за выпечкой, принося высокую выручку и +15..35% бодрости экипажам.',
      descEn: 'Unique to Big Village! Roadside bakery with parking where shoppers buy food, boosting revenue & crew stamina.',
      levelVisualRu: [
        'Придорожный слот (Эксклюзив ПГТ)',
        'Кирпичная лавка-пекарня с полосатым навесом, лотками и парковкой',
        'Деревенский торговый ряд с печью, верандой и 2 парковочными местами',
        'Большой ярмарочный терем-гастроном с мансардой и оживлённой стоянкой'
      ],
      levelVisualEn: [
        'Roadside slot (Village Exclusive)',
        'Brick bakery shop with striped awning, crates & parking',
        'Village bazaar hall with bakery chimney, porch & parking bays',
        'Two-story timber-brick market pavilion with bustling parking'
      ],
      costs: [68000, 132000, 235000],
      buildSec: [18, 24, 32],
      clientsPerHour: [0, 5.2, 8.6, 12.8],
      markupMult: [1.0, 2.05, 2.30, 2.60],
      staminaBonus: [0, 0.12, 0.22, 0.34]
    },
    station_kiosk: {
      id: 'station_kiosk',
      cityOnly: 'provincial_city',
      placement: 'roadside',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Привокзальный павильон с часами',
      en: 'Station Clock Taxi Pavilion',
      descRu: 'Уникальная постройка Провинциального города! Перехватывает пассажиров поездов и автобусов (+22%/+38%/+55% поток заказов и +20с к жизни заказа).',
      descEn: 'Unique to Provincial Town! Captures rail & bus commuters (+22%/+38%/+55% order demand & +20s order TTL).',
      levelVisualRu: [
        'Придорожный слот (Эксклюзив города)',
        'Каменный диспетчерский павильон с башенными часами и перроном посадки',
        'Двухсекционный вокзальный терминал такси с электронным табло рейсов',
        'Монументальный городской трансфер-холл с часовой башней и крытой галереей'
      ],
      levelVisualEn: [
        'Roadside slot (Town Exclusive)',
        'Stone dispatch pavilion with clock tower & pickup curb',
        'Twin-wing station taxi terminal with arrival board',
        'Grand municipal transfer hall with clock spire & covered colonnade'
      ],
      costs: [86000, 168000, 295000],
      buildSec: [20, 28, 36],
      demandBonus: [0, 0.22, 0.38, 0.55],
      ttlBonusSec: [0, 15, 25, 40]
    },
    business_lounge: {
      id: 'business_lounge',
      cityOnly: 'regional_center',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Деловой Конгресс-холл и Детейлинг',
      en: 'Executive Congress & Valet Lounge',
      descRu: 'Уникальное здание Областного центра! Повышает выплату заказов Комфорт/Бизнес (+12%/+22%/+34%) и защищает кузова воском (−25% грязи).',
      descEn: 'Unique to Regional Center! Boosts Comfort/Business payouts (+12%/+22%/+34%) and cuts dirt buildup (−25%).',
      levelVisualRu: [
        'Дворовый слот (Эксклюзив облцентра)',
        'Стеклянный атриум бизнес-класса с бронзовыми ламелями и зоной подачи',
        'Двухэтажный конгресс-лаунж с панорамной галереей и сухим детейлингом',
        'Представительский бизнес-центр с подсветкой фасада и VIP-галереей'
      ],
      levelVisualEn: [
        'Courtyard slot (Regional Exclusive)',
        'Glazed executive atrium with bronze fins & valet canopy',
        'Two-story congress lounge with sky-gallery & detailing bay',
        'Prestigious executive tower wing with architectural lighting'
      ],
      costs: [118000, 225000, 390000],
      buildSec: [22, 30, 40],
      fareBonusHighClass: [0, 0.12, 0.22, 0.34],
      dirtMult: [1.0, 0.82, 0.74, 0.65]
    },
    heli_vip_pad: {
      id: 'heli_vip_pad',
      cityOnly: 'capital_metro',
      placement: 'courtyard',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Вертолётный VIP-терминал и Аэро-такси',
      en: 'VIP Helipad & Sky-Transfer Hub',
      descRu: 'Эксклюзив Столичного мегаполиса! Принимает бизнес-рейсы с вертолётной площадки (+20%/+36%/+55% шанс VIP и высокий пассивный доход от трансферов).',
      descEn: 'Unique to Capital Metropolis! Sky-transfer helipad (+20%/+36%/+55% VIP chance & high hourly transfer income).',
      levelVisualRu: [
        'Дворовый слот (Эксклюзив столицы)',
        'Поднятая платформа с разметкой «H», сигнальными огнями и VIP-лифтом',
        'Двухэтажный аэро-терминал с дежурным бизнес-вертолётом на крыше',
        'Флагманский скай-порт столицы с вертолётом, неоновым кольцом и лаунджем'
      ],
      levelVisualEn: [
        'Courtyard slot (Metropolis Exclusive)',
        'Elevated H-pad deck with perimeter lights & VIP elevator',
        'Two-story sky terminal with executive helicopter on roof pad',
        'Flagship metropolitan skyport with helicopter, LED halo & VIP lounge'
      ],
      costs: [195000, 360000, 620000],
      buildSec: [26, 36, 46],
      vipBonus: [0, 0.20, 0.36, 0.55],
      hourlyPassiveIncome: [0, 2600, 5200, 9400]
    },

    // --- 3 ПРИДОРОЖНЫЕ НАДУВНЫЕ ФИГУРЫ-ЗАЗЫВАЛЫ ---
    inflatable_fuel: {
      id: 'inflatable_fuel',
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Надувной зазывала АЗС',
      en: 'Fuel Wacky Tube-Man',
      descRu: 'Анимированный надувной аэромен у трассы: зазывает проезжающих водителей на вашу большую АЗС (+25%/+45%/+70% трафик и выручка АЗС).',
      descEn: 'Animated wacky tube-man by the highway: lures passing drivers into your Fuel Plaza (+25%/+45%/+70% traffic & revenue).',
      levelVisualRu: [
        'Площадка у обочины',
        'Яркий зелёный аэромен с указателем «АЗС И EV»',
        'Двойная подсветка прожекторами и увеличенная фигура с логотипом 24/7',
        'Пара синхронно машущих фигур-гигантов с неоновым кольцом'
      ],
      levelVisualEn: [
        'Roadside pad',
        'Tall emerald air-dancer pointing to Fuel Plaza',
        'Spotlit air-dancer with 24/7 sign beacon',
        'Twin synced giant tube-men with neon blower ring'
      ],
      costs: [12000, 26000, 48000],
      buildSec: [6, 8, 10],
      trafficBonus: [0, 0.25, 0.45, 0.70],
      themeColor: '#10b981',
      accentColor: '#ffb800'
    },
    inflatable_shop: {
      id: 'inflatable_shop',
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Надувной зазывала Магазина',
      en: 'Shop Wacky Tube-Man',
      descRu: 'Яркий надувной зазывала вдоль дороги: привлекает покупателей в ваш Drive-Thru маркет и пекарню (+25%/+45%/+70% клиентов).',
      descEn: 'Bright roadside air-dancer: attracts shoppers into your Drive-Thru market & bakery (+25%/+45%/+70% clients).',
      levelVisualRu: [
        'Площадка у обочины',
        'Коралловый надувной человечек у дороги с табличкой «МАРКЕТ»',
        'Машущая фигура с подсветкой и яркой стрелкой заезда на парковку',
        'Два весёлых зазывалы с праздничной иллюминацией витрин'
      ],
      levelVisualEn: [
        'Roadside pad',
        'Coral inflatable tube-man with "MARKET" sign',
        'Spotlit dancer pointing straight into the shop bay',
        'Twin cheerful shop air-dancers with festive lights'
      ],
      costs: [12000, 26000, 48000],
      buildSec: [6, 8, 10],
      trafficBonus: [0, 0.25, 0.45, 0.70],
      themeColor: '#fb7185',
      accentColor: '#fde047'
    },
    inflatable_cafe: {
      id: 'inflatable_cafe',
      placement: 'inflatable',
      startLevel: 0,
      maxLevel: 3,
      ru: 'Надувной зазывала Кафе и Такси',
      en: 'Cafe & Taxi Tube-Man',
      descRu: 'Машущая фигура с кофе и шашечками у обочины: зазывает гостей в Кафе (+15%/+28%/+42% к отдыху и продажам кофе) и даёт +8%/+15%/+24% к спросу на такси.',
      descEn: 'Waving figure by the road: draws guests to the Cafe (+15%/+28%/+42% rest & coffee sales) and boosts taxi demand (+8%/+15%/+24%).',
      levelVisualRu: [
        'Площадка у обочины',
        'Голубая надувная фигура с вывеской «КАФЕ • ТАКСИ»',
        'Высокий зазывала с прожекторами и горящей стрелкой входа',
        'Дуэт машущих аэро-фигур у главных ворот таксопарка'
      ],
      levelVisualEn: [
        'Roadside pad',
        'Sky-blue air-dancer with "CAFE • TAXI" banner',
        'Spotlit tall dancer guiding traffic to base cafe',
        'Twin air-dancer duo welcoming cars at the main gate'
      ],
      costs: [12000, 26000, 48000],
      buildSec: [6, 8, 10],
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
      costs: [14000, 24000, 42000, 72000, 120000],
      hourlyWage: 190,
      serviceSecByLevel: [0, 30, 26, 22, 18, 15]
    },
    washer: {
      id: 'washer',
      zoneId: 'car_wash',
      ru: 'Автомойщик',
      en: 'Car Washer',
      descRu: 'Моет машины в свою смену. На 1★ — 40 сек, на 5★ — 20 сек.',
      descEn: 'Washes dirty cars on shift. Lvl 1: 40s, Lvl 5: 20s.',
      costs: [12500, 22000, 38000, 64000, 105000],
      hourlyWage: 175,
      serviceSecByLevel: [0, 40, 35, 30, 25, 20]
    },
    mechanic: {
      id: 'mechanic',
      zoneId: 'workshop',
      ru: 'Автомеханик СТО',
      en: 'Workshop Mechanic',
      descRu: 'Проводит ТО и чинит поломки в свою смену. На 1★ — 60 сек (1 мин), на 5★ — 30 сек.',
      descEn: 'Repairs & services cars on shift. Lvl 1: 60s (1 min), Lvl 5: 30s.',
      costs: [20000, 35000, 60000, 98000, 160000],
      hourlyWage: 260,
      serviceSecByLevel: [0, 60, 52, 45, 37, 30]
    },
    tire_master: {
      id: 'tire_master',
      zoneId: 'tire_center',
      ru: 'Мастер шиномонтажа',
      en: 'Tire Technician',
      descRu: 'Переобувает резину в отдельном боксе Шиномонтажа. На 1★ — 35 сек, на 5★ — 15 сек.',
      descEn: 'Swaps seasonal tires in the Tire Center. Lvl 1: 35s, Lvl 5: 15s.',
      costs: [15000, 26000, 45000, 75000, 125000],
      hourlyWage: 220,
      serviceSecByLevel: [0, 35, 30, 25, 20, 15]
    },
    dispatcher: {
      id: 'dispatcher',
      zoneId: 'dispatch_hub',
      ru: 'Оператор эфира',
      en: 'Radio Operator',
      descRu: 'В свою смену автоматически раздаёт заказы водителям и повышает средний чек (+4..+20%).',
      descEn: 'Auto-dispatches orders on shift and boosts trip fares (+4..+20%).',
      costs: [45000, 82000, 140000, 230000, 360000],
      hourlyWage: 320,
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
      costs: [32000, 58000, 98000, 165000, 260000],
      hourlyWage: 280,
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
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', isEv: false, basePrice: 175000, dailyUpkeep: 550, fuelPerKm: 0.58, wearEnginePerKm: 0.22, wearSuspensionPerKm: 0.26, wearTiresPerKm: 0.22, dirtPerKm: 0.72, color: '#f59e0b' },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', isEv: false, basePrice: 390000, dailyUpkeep: 1050, fuelPerKm: 0.62, wearEnginePerKm: 0.19, wearSuspensionPerKm: 0.22, wearTiresPerKm: 0.19, dirtPerKm: 0.62, color: '#f8fafc' },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', isEv: false, basePrice: 920000, dailyUpkeep: 1950, fuelPerKm: 0.68, wearEnginePerKm: 0.16, wearSuspensionPerKm: 0.19, wearTiresPerKm: 0.18, dirtPerKm: 0.52, color: '#1e293b' },
      electro: { id: 'electro', ru: 'Электро EV', en: 'Electro EV', isEv: true, basePrice: 540000, dailyUpkeep: 820, fuelPerKm: 0.62, wearEnginePerKm: 0.10, wearSuspensionPerKm: 0.19, wearTiresPerKm: 0.21, dirtPerKm: 0.58, color: '#10b981' }
    }),
    CATALOG: Object.freeze([
      { key: 'econ_logan', ru: 'Рено Логан', en: 'Renault Logan', carClass: 'economy', price: 155000, bodyStyle: 'sedan_boxy', bodyRu: 'Седан', bodyEn: 'Sedan' },
      { key: 'econ_sedan_old', ru: 'Лада Гранта', en: 'Lada Granta', carClass: 'economy', price: 185000, bodyStyle: 'sedan_compact', bodyRu: 'Седан', bodyEn: 'Sedan' },
      { key: 'econ_largus', ru: 'Лада Ларгус', en: 'Lada Largus', carClass: 'economy', price: 210000, bodyStyle: 'wagon', bodyRu: 'Универсал', bodyEn: 'Wagon' },
      { key: 'econ_polo', ru: 'Фольксваген Поло', en: 'VW Polo', carClass: 'economy', price: 225000, bodyStyle: 'liftback', bodyRu: 'Лифтбэк', bodyEn: 'Liftback' },
      { key: 'econ_solaris', ru: 'Хёндэ Солярис', en: 'Hyundai Solaris', carClass: 'economy', price: 255000, bodyStyle: 'sedan_sleek', bodyRu: 'Седан', bodyEn: 'Sedan' },
      { key: 'comf_octavia', ru: 'Шкода Октавия', en: 'Skoda Octavia', carClass: 'comfort', price: 410000, bodyStyle: 'liftback', bodyRu: 'Лифтбэк', bodyEn: 'Liftback' },
      { key: 'comf_k5', ru: 'Киа К5', en: 'Kia K5', carClass: 'comfort', price: 465000, bodyStyle: 'fastback', bodyRu: 'Фастбэк', bodyEn: 'Fastback' },
      { key: 'comf_jolion', ru: 'Haval Jolion', en: 'Haval Jolion', carClass: 'comfort', price: 485000, bodyStyle: 'crossover', bodyRu: 'Кроссовер', bodyEn: 'Crossover' },
      { key: 'comf_camry', ru: 'Тойота Камри', en: 'Toyota Camry', carClass: 'comfort', price: 510000, bodyStyle: 'sedan_wide', bodyRu: 'Бизнес-седан', bodyEn: 'Large Sedan' },
      { key: 'ev_moskvich', ru: 'Москвич 3е (EV)', en: 'Moskvich 3e (EV)', carClass: 'electro', price: 540000, bodyStyle: 'crossover_ev', bodyRu: 'Электро-кросс', bodyEn: 'EV Crossover' },
      { key: 'ev_evolute', ru: 'Evolute i-PRO (EV)', en: 'Evolute i-PRO (EV)', carClass: 'electro', price: 630000, bodyStyle: 'sedan_ev', bodyRu: 'Электро-седан', bodyEn: 'EV Sedan' },
      { key: 'ev_byd_song', ru: 'BYD Song Plus (EV)', en: 'BYD Song Plus (EV)', carClass: 'electro', price: 760000, bodyStyle: 'crossover_ev_lux', bodyRu: 'Кроссовер EV', bodyEn: 'EV SUV' },
      { key: 'ev_zeekr', ru: 'Zeekr 001 (EV)', en: 'Zeekr 001 (EV)', carClass: 'electro', price: 1050000, bodyStyle: 'shooting_brake', bodyRu: 'Шутинг-брейк EV', bodyEn: 'Shooting Brake EV' },
      { key: 'biz_eclass', ru: 'Мерседес E-Класс', en: 'Mercedes E-Class', carClass: 'business', price: 960000, bodyStyle: 'exec_sedan', bodyRu: 'Представительский седан', bodyEn: 'Executive Sedan' },
      { key: 'biz_bmw5', ru: 'БМВ 5-серии', en: 'BMW 5-Series', carClass: 'business', price: 1100000, bodyStyle: 'exec_sedan_sport', bodyRu: 'Спорт-седан Бизнес', bodyEn: 'Sport Executive Sedan' },
      { key: 'biz_vclass', ru: 'Мерседес V-Класс', en: 'Mercedes V-Class', carClass: 'business', price: 1240000, bodyStyle: 'minivan_vip', bodyRu: 'VIP-минивэн', bodyEn: 'VIP Minivan' },
      { key: 'biz_bmw_x5', ru: 'БМВ X5', en: 'BMW X5', carClass: 'business', price: 1380000, bodyStyle: 'luxury_suv', bodyRu: 'Люкс-внедорожник', bodyEn: 'Luxury SUV' }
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
      WRONG_SEASON_TIRE_WEAR_MULTIPLIER: 2.2,
      TIRE_PENALTY_REAL_SEC: 300, // жёсткие 5 минут реального времени на СТО
      TIRE_SEASON_GRACE_HOURS: 6,
      COMFORT_PLUS_MIN_CONDITION: 65,
      COMFORT_PLUS_MIN_CLEANLINESS: 60
    }),
    TIRES: Object.freeze({
      summer: { id: 'summer', ru: 'Летние (Весна–Лето)', en: 'Summer (Spring–Summer)' },
      winter: { id: 'winter', ru: 'Зимние шипы (Осень–Зима)', en: 'Winter Studded (Autumn–Winter)' }
    }),
    DEPRECIATION_FACTOR_FOR_VALUATION: 0.78
  }),

  // Высокие зарплаты водителям: минимум ~3 000+ ₽/день
  DRIVERS: Object.freeze({
    CANDIDATES_POOL_SIZE: 4,
    CANDIDATES_REFRESH_HOURS: 8,
    HIRE_COST_PER_SKILL: 2600,
    BASE_HOURLY_SALARY: 145,
    SALARY_PER_STAT_POINT: 18,
    MIN_EFFECTIVE_HOURLY: 175,
    STAMINA_HOURS_MIN: 9,
    STAMINA_HOURS_MAX: 13,
    MANDATORY_REST_HOURS: 4,
    LOW_STAMINA_THRESHOLD_RATIO: 0.2,
    SKILL_WEAR_REDUCTION_PER_STAR: 0.08,
    SPEED_DURATION_BONUS_PER_STAR: 0.07,
    BREAK_MIN_GAP_SEC: 65,
    BREAK_MAX_GAP_SEC: 120,
    BREAKS: Object.freeze({
      lunch: { id: 'lunch', ru: 'Обед', en: 'Lunch break', minSec: 26, maxSec: 36 },
      smoke: { id: 'smoke', ru: 'Перекур', en: 'Smoke break', minSec: 24, maxSec: 34 },
      restroom: { id: 'restroom', ru: 'В туалет', en: 'Restroom break', minSec: 12, maxSec: 18 }
    }),
    FIRST_NAMES_RU: Object.freeze(['Алексей', 'Дмитрий', 'Сергей', 'Руслан', 'Андрей', 'Максим', 'Тимур', 'Павел', 'Виктор', 'Николай', 'Артём', 'Ильдар', 'Михаил', 'Денис', 'Роман', 'Марат']),
    LAST_NAMES_RU: Object.freeze(['Иванов', 'Петров', 'Смирнов', 'Кузнецов', 'Соколов', 'Морозов', 'Волков', 'Ахметов', 'Новиков', 'Фёдоров', 'Орлов', 'Тарасов', 'Белов', 'Комаров', 'Макаров', 'Калинин']),
    FIRST_NAMES_EN: Object.freeze(['Alex', 'Daniel', 'Marcus', 'Victor', 'Ryan', 'Kevin', 'Lucas', 'Nathan', 'Oscar', 'Sam', 'Leo', 'Max']),
    LAST_NAMES_EN: Object.freeze(['Carter', 'Miller', 'Davis', 'Wilson', 'Taylor', 'Novak', 'Brooks', 'Reed', 'Cole', 'Hayes', 'Grant', 'Parker'])
  }),

  // Штрафы с пенями +20%/сутки и приставами на 4-й день
  FINES: Object.freeze({
    MIN_CHANCE: 0.06,
    MAX_CHANCE: 0.50,
    TIRED_EXTRA_CHANCE: 0.12,
    MAX_CAPPED_CHANCE: 0.65,
    DRIVER_SUSPEND_UNPAID_COUNT: 3,
    GRACE_DAYS: 1,
    DAILY_PENALTY_RATE: 0.20,
    BAILIFF_OVERDUE_DAYS: 4,
    BAILIFF_RATING_PENALTY: 0.18,
    OVERDUE_DAYS: 2,
    OVERDUE_RATING_PENALTY: 0.08,
    MIN_SIGNATURE_LENGTH_PX: 25,
    VIOLATIONS: Object.freeze([
      { id: 'speed_20_40', severity: 1, amount: 900, articleRu: 'ч. 2 ст. 12.9 КоАП РФ', articleEn: 'Art. 12.9(2) Admin Code', descRu: 'Превышение установленной скорости на 20–40 км/ч под камерой.', descEn: 'Exceeding speed limit by 20–40 km/h on traffic camera.' },
      { id: 'stop_line', severity: 1, amount: 1000, articleRu: 'ч. 2 ст. 12.12 КоАП РФ', articleEn: 'Art. 12.12(2) Admin Code', descRu: 'Выезд за стоп-линию на запрещающий сигнал светофора.', descEn: 'Stopping past stop line on a red traffic light.' },
      { id: 'marking_cross', severity: 1, amount: 1200, articleRu: 'ч. 1 ст. 12.16 КоАП РФ', articleEn: 'Art. 12.16(1) Admin Code', descRu: 'Пересечение сплошной линии разметки при перестроении.', descEn: 'Crossing a solid lane line during an abrupt lane change.' },
      { id: 'bus_lane', severity: 1, amount: 1800, articleRu: 'ч. 1.1 ст. 12.17 КоАП РФ', articleEn: 'Art. 12.17(1.1) Admin Code', descRu: 'Остановка на выделенной полосе в зоне временного запрета.', descEn: 'Stopping in a restricted bus lane.' },
      { id: 'no_seatbelt', severity: 1, amount: 1800, articleRu: 'ст. 12.6 КоАП РФ', articleEn: 'Art. 12.6 Admin Code', descRu: 'Перевозка пассажира с непристёгнутым ремнём безопасности.', descEn: 'Driving with an unfastened seat belt.' },
      { id: 'wrong_parking', severity: 2, amount: 2600, articleRu: 'ч. 4 ст. 12.16 КоАП РФ', articleEn: 'Art. 12.16(4) Admin Code', descRu: 'Посадка/высадка в зоне знака 3.27 «Остановка запрещена».', descEn: 'Pickup/drop-off inside a no-stopping zone.' },
      { id: 'red_light', severity: 2, amount: 3000, articleRu: 'ч. 1 ст. 12.12 КоАП РФ', articleEn: 'Art. 12.12(1) Admin Code', descRu: 'Проезд перекрёстка на запрещающий красный свет.', descEn: 'Running a red light at a controlled intersection.' },
      { id: 'pedestrian_yield', severity: 2, amount: 3000, articleRu: 'ст. 12.18 КоАП РФ', articleEn: 'Art. 12.18 Admin Code', descRu: 'Непредоставление преимущества пешеходу на переходе.', descEn: 'Failing to yield to a pedestrian at a crosswalk.' },
      { id: 'speed_40_60', severity: 2, amount: 3800, articleRu: 'ч. 3 ст. 12.9 КоАП РФ', articleEn: 'Art. 12.9(3) Admin Code', descRu: 'Грубое превышение скорости на 40–60 км/ч по пути на заказ.', descEn: 'Severe speeding (40–60 km/h over) en route to pickup.' },
      { id: 'dangerous_overtake', severity: 3, amount: 5800, articleRu: 'ч. 4 ст. 12.15 КоАП РФ', articleEn: 'Art. 12.15(4) Admin Code', descRu: 'Опасный выезд на встречную полосу перед перекрёстком.', descEn: 'Hazardous oncoming-lane overtake before intersection.' }
    ])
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
          { ru: 'Компенсировать 900 ₽ (+0.05★)', en: 'Refund 900 ₽ (+0.05★)', money: -900, rating: 0.05 },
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
          { ru: 'Подписать акт и оплатить пошлину 1 200 ₽', en: 'Sign report & pay 1,200 ₽ fee', money: -1200, rating: 0.02 },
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
          { ru: 'Подтвердить бронь (+2 400 ₽)', en: 'Confirm VIP (+2,400 ₽)', money: 2400, rating: 0.04 },
          { ru: 'Передать стандартной очереди (+600 ₽)', en: 'Pass to queue (+600 ₽)', money: 600, rating: 0 }
        ]
      },
      {
        id: 'fuel_audit',
        ru: 'Ревизия счётчиков топливной колонки',
        en: 'Fuel Pump Meter Check',
        descRu: 'Датчик ТРК выдал расхождение — требуется ручная сверка директором.',
        descEn: 'Pump sensor flagged a variance — requires director sign-off.',
        choices: [
          { ru: 'Калибровать за 700 ₽ (без потерь)', en: 'Calibrate 700 ₽ (clean)', money: -700, rating: 0.03 },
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
          { ru: 'Перезагрузить и подтвердить (+1 100 ₽)', en: 'Reboot & settle (+1,100 ₽)', money: 1100, rating: 0.02 },
          { ru: 'Отложить (−500 ₽ комиссия)', en: 'Defer (−500 ₽ fee)', money: -500, rating: -0.03 }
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
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', boardingFare: 520, baseFarePerKm: 165, minKm: 3, maxKm: 9, weight: 0.44 },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', boardingFare: 820, baseFarePerKm: 255, minKm: 5, maxKm: 14, weight: 0.24 },
      comfort_plus: { id: 'comfort_plus', ru: 'Комфорт+', en: 'Comfort+', boardingFare: 990, baseFarePerKm: 305, minKm: 6, maxKm: 16, weight: 0.11 },
      electro: { id: 'electro', ru: 'Эко EV', en: 'Green EV', boardingFare: 940, baseFarePerKm: 295, minKm: 5, maxKm: 15, weight: 0.10 },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', boardingFare: 1650, baseFarePerKm: 440, minKm: 8, maxKm: 22, weight: 0.11 }
    }),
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
    DEPOSIT_DAILY_RATE: 0.035
  }),

  CITIES: Object.freeze([
    {
      id: 'rural_plain',
      tier: 1,
      biome: 'rural',
      archStyle: 'rural_shed',
      uniqueZoneId: 'tractor_garage',
      ru: 'Сельская равнина',
      en: 'Rural Plains',
      terrainRu: 'Поля, пойма р. Светлой · 118 м',
      terrainEn: 'Lowland fields & river · 118 m',
      highwayCode: 'Р-132',
      descRu: 'Тихая окраина среди полей: скромные чеки (×1.0), низкие цены, потрёпанный шиферный двор и своя Сельская мехмастерская.',
      descEn: 'Countryside plains: starter fares (×1.0), low prices, weathered slate motor-yard & unique Agro-Mech Barn.',
      defaultNameRu: 'Равнина-Такси',
      defaultNameEn: 'Plains Taxi',
      fareScale: 1.0,
      priceScale: 1.0,
      unlockCost: 0,
      minCars: 0,
      minRating: 0,
      mapPos: { x: 14, y: 78 },
      labelSide: 'right',
      starterCarKey: 'econ_sedan_old',
      layout: Object.freeze({
        laneZ: 7.2,
        entryX: -8.5,
        exitX: 9.5,
        kpp: { x: -3.5, z: 13.6 },
        barrierX: -5.8,
        acrossFuelX: 18.0,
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
      id: 'village_town',
      tier: 2,
      biome: 'village',
      archStyle: 'village_brick',
      uniqueZoneId: 'farmers_bazaar',
      ru: 'Большая деревня / ПГТ',
      en: 'Big Village Settlement',
      terrainRu: 'Заречные холмы и сосновый бор · 154 м',
      terrainEn: 'Pine hills & riverside · 154 m',
      highwayCode: 'А-108',
      descRu: 'Коттеджи и трасса: чеки и цены ×1.45, кирпично-черепичная архитектура, восточный въезд и уникальная Фермерская пекарня.',
      descEn: 'Brick & timber township: ×1.45 fares & costs, eastern gate layout & unique Roadside Farm Bakery.',
      defaultNameRu: 'Заречье-Такси',
      defaultNameEn: 'Village Taxi',
      fareScale: 1.45,
      priceScale: 1.45,
      unlockCost: 220000,
      minCars: 2,
      minRating: 4.0,
      mapPos: { x: 32, y: 50 },
      labelSide: 'right',
      starterCarKey: 'econ_polo',
      layout: Object.freeze({
        laneZ: 6.8,
        entryX: 9.0,
        exitX: -8.5,
        kpp: { x: 4.0, z: 13.6 },
        barrierX: 6.2,
        acrossFuelX: -19.5,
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
      id: 'provincial_city',
      tier: 3,
      biome: 'town',
      archStyle: 'soviet_panel',
      uniqueZoneId: 'station_kiosk',
      ru: 'Провинциальный город',
      en: 'Provincial Town',
      terrainRu: 'Железнодорожный узел и плато · 178 м',
      terrainEn: 'Rail junction & plateau · 178 m',
      highwayCode: 'М-5',
      descRu: 'Панельные кварталы и ЖД-вокзал: чеки и цены ×2.10, осевой бульвар автокомбината и Привокзальный павильон с часами.',
      descEn: 'Concrete avenues & rail hub: ×2.10 fares & costs, central axial depot & unique Station Clock Pavilion.',
      defaultNameRu: 'Город-Экспресс',
      defaultNameEn: 'Town Express',
      fareScale: 2.1,
      priceScale: 2.1,
      unlockCost: 680000,
      minCars: 4,
      minRating: 4.2,
      mapPos: { x: 52, y: 72 },
      labelSide: 'right',
      starterCarKey: 'comf_octavia',
      layout: Object.freeze({
        laneZ: 8.0,
        entryX: -6.5,
        exitX: 6.5,
        kpp: { x: 0.0, z: 13.6 },
        barrierX: -4.2,
        acrossFuelX: 18.5,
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
      id: 'regional_center',
      tier: 4,
      biome: 'city',
      archStyle: 'business_steel',
      uniqueZoneId: 'business_lounge',
      ru: 'Областной центр',
      en: 'Regional Center',
      terrainRu: 'Водохранилище и деловой берег · 196 м',
      terrainEn: 'Reservoir & business district · 196 m',
      highwayCode: 'М-7',
      descRu: 'Высотные проспекты у водохранилища: чеки и цены ×3.10, сталь и бронзовое остекление, Деловой Конгресс-холл.',
      descEn: 'High-rise waterfront avenues: ×3.10 fares & costs, bronze-steel cluster & unique Executive Congress Lounge.',
      defaultNameRu: 'Центр-Драйв',
      defaultNameEn: 'Regional Drive',
      fareScale: 3.1,
      priceScale: 3.1,
      unlockCost: 1900000,
      minCars: 7,
      minRating: 4.4,
      mapPos: { x: 70, y: 42 },
      labelSide: 'left',
      starterCarKey: 'comf_jolion',
      layout: Object.freeze({
        laneZ: 7.4,
        entryX: 10.5,
        exitX: -10.5,
        kpp: { x: 5.2, z: 13.6 },
        barrierX: 7.6,
        acrossFuelX: -18.5,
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
      tier: 5,
      biome: 'metro',
      archStyle: 'metro_hitech',
      uniqueZoneId: 'heli_vip_pad',
      ru: 'Столичный мегаполис',
      en: 'Capital Metropolis',
      terrainRu: 'Кольцевая магистраль и Сити · 224 м',
      terrainEn: 'Ring motorway & Metro Core · 224 m',
      highwayCode: 'М-11 / ЦКАД',
      descRu: 'Небоскрёбы и неоновые эстакады: чеки и цены ×4.60, белоснежный хай-тек кампус и эксклюзивный Вертолётный VIP-терминал.',
      descEn: 'Skyscrapers & ringways: ×4.60 fares & costs, white-chrome hi-tech campus & unique VIP Helipad Hub.',
      defaultNameRu: 'Мегаполис-VIP',
      defaultNameEn: 'Capital VIP',
      fareScale: 4.6,
      priceScale: 4.6,
      unlockCost: 5200000,
      minCars: 11,
      minRating: 4.6,
      mapPos: { x: 86, y: 19 },
      labelSide: 'left',
      starterCarKey: 'ev_byd_song',
      layout: Object.freeze({
        laneZ: 8.2,
        entryX: -9.5,
        exitX: 9.5,
        kpp: { x: 0.0, z: 13.6 },
        barrierX: -6.8,
        acrossFuelX: 18.5,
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
    { id: 'no_ads', icon: '🚫', priceYan: 99, consumable: false, ru: 'Отключить межстраничную рекламу', en: 'Remove Interstitial Ads', descRu: 'Навсегда убирает автоматическую рекламу + бонус 35 000 ₽', descEn: 'Removes forced fullscreen ads forever + 35,000 ₽ bonus', bonusCash: 35000 },
    { id: 'starter_pack', icon: '🧰', priceYan: 149, consumable: false, ru: 'Стартовый пакет владельца', en: 'Founder Starter Pack', descRu: '+220 000 ₽, полный склад всех 7 ресурсов и ×2 выручка на 30 мин', descEn: '+220,000 ₽, full 7-resource restock & 2x revenue for 30m', bonusCash: 220000, fillWarehouse: true, boostMin: 30 },
    { id: 'vip_magnate', icon: '👑', priceYan: 299, consumable: false, ru: 'Статус «VIP-Магнат» (+25% доход)', en: 'VIP Magnate (+25% Revenue)', descRu: 'Постоянный множитель выручки +25% + 600 000 ₽ на счёт', descEn: 'Permanent +25% revenue multiplier + 600,000 ₽ cash', bonusCash: 600000 },
    { id: 'cash_bundle', icon: '💼', priceYan: 79, consumable: true, ru: 'Кейс инвестора (+300 000 ₽)', en: 'Investor Case (+300,000 ₽)', descRu: 'Мгновенное пополнение баланса парка (можно брать повторно)', descEn: 'Instant capital injection (repeatable purchase)', bonusCash: 300000 }
  ]),

  QUEST_CHAIN: Object.freeze([
    { id: 'q1_refuel', metric: 'manual_or_auto_refuels', target: 1, reward: 3000, ru: 'Заправить машину на посту ТРК', en: 'Refuel your taxi at the fuel pump' },
    { id: 'q2_wash', metric: 'manual_or_auto_washes', target: 1, reward: 3000, ru: 'Помыть машину на автомойке', en: 'Wash your taxi at the wash bay' },
    { id: 'q3_trip1', metric: 'trips_completed', target: 1, reward: 4500, ru: 'Выйти «На линию» и подать авто на 1 заказ', en: 'Go online and complete 1 order' },
    { id: 'q4_trips3', metric: 'trips_completed', target: 3, reward: 7000, ru: 'Выполнить 3 заказа через «Рацию эфира»', en: 'Complete 3 orders via Dispatch Radio' },
    { id: 'q5_driver1', metric: 'drivers_hired_count', target: 1, reward: 9500, ru: 'Нанять первого водителя («Сотрудники → Водители»)', en: 'Hire your first driver in Staff' },
    { id: 'q6_supply1', metric: 'supply_orders_placed', target: 1, reward: 8000, ru: 'Заказать поставку и принять груз у склада', en: 'Order supplies and accept delivery waybill' },
    { id: 'q7_staff1', metric: 'base_staff_count', target: 1, reward: 12000, ru: 'Нанять дневного работника на любой пост', en: 'Hire a day-shift specialist for any post' },
    { id: 'q8_ad1', metric: 'marketing_total_levels', target: 1, reward: 10000, ru: 'Усилить рекламу в «Компания → Реклама»', en: 'Upgrade any channel in Company → Ads' },
    { id: 'q9_trips10', metric: 'trips_completed', target: 10, reward: 18000, ru: 'Выполнить 10 пассажирских рейсов', en: 'Complete 10 passenger trips' },
    { id: 'q10_cars2', metric: 'cars_count', target: 2, reward: 26000, ru: 'Купить 2-й автомобиль («Парк и База → Автосалон»)', en: 'Expand your fleet to 2 cars' },
    { id: 'q11_land1', metric: 'land_sectors_owned', target: 1, reward: 32000, ru: 'Выкупить первый новый участок земли на 3D-карте', en: 'Buy your first land expansion sector on the 3D map' },
    { id: 'q12_buildings5', metric: 'built_buildings_count', target: 5, reward: 35000, ru: 'Построить первое новое здание на купленном слоте', en: 'Construct your first new building on a bought slot' },
    { id: 'q13_canopy2', metric: 'zone_parking_canopy', target: 2, reward: 40000, ru: 'Модернизировать «Парковочный терминал» до Ур. 2', en: 'Upgrade Parking Terminal to Lvl 2' },
    { id: 'q14_research1', metric: 'research_count', target: 1, reward: 28000, ru: 'Внедрить 1 технологию в «Сотрудники → Технологии»', en: 'Unlock 1 upgrade in Staff → R&D Tech' },
    { id: 'q15_staff4', metric: 'base_staff_count', target: 4, reward: 48000, ru: 'Укомплектовать 4 смены специалистов постов', en: 'Staff 4 station shifts across your base' },
    { id: 'q16_cars5', metric: 'cars_count', target: 5, reward: 65000, ru: 'Расширить автопарк до 5 автомобилей', en: 'Expand your fleet to 5 cars' },
    { id: 'q17_ev1', metric: 'ev_cars_count', target: 1, reward: 85000, ru: 'Купить первый электромобиль «Электро EV»', en: 'Buy your first Electro EV taxi' },
    { id: 'q18_land3', metric: 'land_sectors_owned', target: 3, reward: 95000, ru: 'Выкупить 3 участка земли на территории', en: 'Own 3 expansion land sectors' },
    { id: 'q19_branch1', metric: 'branches_total_levels', target: 1, reward: 110000, ru: 'Открыть первый филиал в «Компания → Сеть»', en: 'Open your first branch in Company → Branches' }
  ]),

  PROGRESSION: Object.freeze({
    LOGIN_REWARDS_7_DAYS: Object.freeze([3000, 5000, 8000, 12000, 18000, 26000, 42000]),
    REWARDED_AD: Object.freeze({
      REVENUE_MULTIPLIER: 2.0,
      REVENUE_BOOST_DURATION_MS: 600000,
      EMERGENCY_SUPPLY_RATIO: 0.5,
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
      { id: 'all_plots', ru: 'Землевладелец', en: 'Land Tycoon', descRu: 'Выкупите все 5 секторов территории.', descEn: 'Unlock all 5 land expansion sectors.', reward: 110000 },
      { id: 'branch_owner', ru: 'Городская сеть', en: 'City Franchise', descRu: 'Откройте первый филиал таксопарка.', descEn: 'Open your first regional branch.', reward: 40000 },
      { id: 'vip_unlocked', ru: 'Безупречный рейтинг', en: '5-Star Reputation', descRu: 'Держите рейтинг ≥ 4.80 после 15+ поездок.', descEn: 'Hold ≥ 4.80★ rating after 15+ trips.', reward: 22000 },
      { id: 'trips_100', ru: 'Сотня маршрутов', en: '100 Rides', descRu: 'Завершите 100 пассажирских поездок.', descEn: 'Complete 100 passenger trips.', reward: 38000 },
      { id: 'millionaire', ru: 'Первый миллион', en: 'First Million', descRu: 'Достигните оценки парка в 1 000 000 ₽.', descEn: 'Reach 1,000,000 ₽ park valuation.', reward: 45000 }
    ])
  })
});
