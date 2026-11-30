// js/config.js
// Единый конфигурационный модуль v2: спланированная 3D-база, склад, электротакси, персонал, тарифы, реклама, банк и сеть

export const CONFIG = Object.freeze({
  SAVE_VERSION: 2,
  STORAGE_KEY: 'taxi_park_tycoon_save_v2',
  LEGACY_STORAGE_KEY: 'taxi_park_tycoon_save_v1',
  LEADERBOARD_NAME: 'park_valuation',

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
    MONEY: 9000,
    PARK_RATING: 5.0,
    NOVICE_TRIPS_COUNT: 8,
    RATING_WINDOW_SIZE: 40,
    START_DAY: 1,
    START_SEASON_INDEX: 0,
    START_MINUTE_OF_DAY: 480, // 08:00
    CAR: Object.freeze({
      modelKey: 'econ_sedan_old',
      nameRu: 'Лада Гранта (б/у)',
      nameEn: 'Lada Granta (Used)',
      carClass: 'economy',
      engine: 72,
      suspension: 70,
      fuel: 42,        // просит первую заправку через тактильный пистолет ТРК
      cleanliness: 52, // просит первую мойку струёй высокого давления
      tireType: 'allseason',
      tireCondition: 74,
      mileage: 78400,
      isUsed: true,
      hasHiddenDefect: false,
      purchasePrice: 120000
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
      { id: 'night', ru: 'Ночь', en: 'Night', startHour: 0, endHour: 6, demandMultiplier: 0.45, fareMultiplier: 1.3, unpleasantChanceMultiplier: 1.8 },
      { id: 'morning_peak', ru: 'Утренний пик', en: 'Morning Rush', startHour: 7, endHour: 9, demandMultiplier: 1.9, fareMultiplier: 1.1, unpleasantChanceMultiplier: 1.0 },
      { id: 'day', ru: 'День', en: 'Daytime', startHour: 10, endHour: 16, demandMultiplier: 1.05, fareMultiplier: 1.0, unpleasantChanceMultiplier: 0.9 },
      { id: 'evening_peak', ru: 'Вечерний пик', en: 'Evening Rush', startHour: 17, endHour: 19, demandMultiplier: 2.0, fareMultiplier: 1.15, unpleasantChanceMultiplier: 1.0 },
      { id: 'evening', ru: 'Вечер', en: 'Evening', startHour: 20, endHour: 23, demandMultiplier: 1.25, fareMultiplier: 1.05, unpleasantChanceMultiplier: 1.15 }
    ]),
    SEASONS: Object.freeze([
      { id: 'spring', index: 0, ru: 'Весна', en: 'Spring', weatherRu: 'переменная', weatherEn: 'partly cloudy', icon: '🌱', dirtMultiplier: 1.3, fuelMultiplier: 1.0, tireWearMultiplier: 1.0, demandMultiplier: 1.0, distanceMultiplier: 1.0, requiresWinterTires: false, groundColorDay: '#6d8b58', groundColorNight: '#1d2b1f', fogDay: '#c7d8c9', fogNight: '#111927' },
      { id: 'summer', index: 1, ru: 'Лето', en: 'Summer', weatherRu: 'ясно', weatherEn: 'sunny', icon: '☀️', dirtMultiplier: 0.95, fuelMultiplier: 1.0, tireWearMultiplier: 1.0, demandMultiplier: 1.0, distanceMultiplier: 0.82, requiresWinterTires: false, groundColorDay: '#769c48', groundColorNight: '#1f2e1a', fogDay: '#cfe4f5', fogNight: '#101827' },
      { id: 'autumn', index: 2, ru: 'Осень', en: 'Autumn', weatherRu: 'пасмурно', weatherEn: 'overcast', icon: '🍂', dirtMultiplier: 1.55, fuelMultiplier: 1.05, tireWearMultiplier: 1.0, demandMultiplier: 1.15, distanceMultiplier: 1.0, requiresWinterTires: false, groundColorDay: '#8e7347', groundColorNight: '#292117', fogDay: '#cbd2d9', fogNight: '#131a26' },
      { id: 'winter', index: 3, ru: 'Зима', en: 'Winter', weatherRu: 'снежно', weatherEn: 'snowy', icon: '❄️', dirtMultiplier: 1.2, fuelMultiplier: 1.22, tireWearMultiplier: 1.85, demandMultiplier: 1.4, distanceMultiplier: 1.05, requiresWinterTires: true, groundColorDay: '#dde5ec', groundColorNight: '#2d3b4e', fogDay: '#dfe7ef', fogNight: '#152033' }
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

  // Склад ресурсов базы (левая нижняя карточка как в «Моей заправке»)
  WAREHOUSE: Object.freeze({
    RESOURCES: Object.freeze({
      fuel: { id: 'fuel', icon: '⛽', ru: 'Бензин АИ-95', en: 'Fuel AI-95', unitRu: 'л', unitEn: 'L', baseCap: 600, start: 220, unitCost: 42, contractorCost: 78, color: '#22c55e', tankLitersPerCar: 50 },
      energy: { id: 'energy', icon: '⚡', ru: 'Заряд EV', en: 'EV Power', unitRu: 'кВт·ч', unitEn: 'kWh', baseCap: 320, start: 130, unitCost: 12, contractorCost: 30, color: '#a855f7', kwhPerCar: 65 },
      chem: { id: 'chem', icon: '🧴', ru: 'Автохимия', en: 'Wash Foam', unitRu: 'л', unitEn: 'L', baseCap: 50, start: 16, unitCost: 95, contractorCost: 260, color: '#0ea5e9', perWash: 2 },
      parts: { id: 'parts', icon: '🔩', ru: 'Запчасти', en: 'Spare Parts', unitRu: 'шт', unitEn: 'pcs', baseCap: 30, start: 8, unitCost: 750, contractorCost: 1950, color: '#f59e0b', perMaint: 2, perRepair: 5 },
      tires: { id: 'tires', icon: '🛞', ru: 'Шины', en: 'Tire Sets', unitRu: 'кмп', unitEn: 'sets', baseCap: 12, start: 3, unitCost: 3800, contractorCost: 8900, color: '#64748b', perChange: 1 }
    }),
    BATCHES: Object.freeze([
      { id: 'small', ru: 'Малая партия (25%)', en: 'Small Batch (25%)', fillRatio: 0.25, discount: 0.0, deliverySec: 16 },
      { id: 'medium', ru: 'Опт (55%, −8%)', en: 'Bulk (55%, −8%)', fillRatio: 0.55, discount: 0.08, deliverySec: 22 },
      { id: 'full', ru: 'До полного (−15%)', en: 'Fill Tank (−15%)', fillRatio: 1.0, discount: 0.15, deliverySec: 28 }
    ]),
    STORAGE_UPGRADES: Object.freeze({
      MAX_LEVEL: 5,
      CAPACITY_MULTS: Object.freeze([1.0, 1.0, 1.6, 2.4, 3.5, 5.0]),
      BASE_COSTS: Object.freeze({
        fuel: 16000,
        energy: 15000,
        chem: 13000,
        parts: 18000,
        tires: 17000
      }),
      COST_MULT: 1.75
    })
  }),

  MARKET: Object.freeze({
    DRIFT_INTERVAL_HOURS: 6,
    EVENT_MIN_GAP_HOURS: 24,
    EVENT_MAX_GAP_HOURS: 36,
    FIRST_EVENT_HOURS: 10,
    TARIFF_MIN_OFFSET: -30,
    TARIFF_MAX_OFFSET: 60,
    EVENTS: Object.freeze([
      {
        id: 'import_fuel_surge',
        kind: 'crisis',
        durationHours: 20,
        ru: 'Подорожание импорта ГСМ',
        en: 'Fuel Import Surge',
        descRu: 'Бензин +55%, запчасти +25%. Конкуренты подняли цены (+30%) — поднимите тарифы, чтобы не возить в убыток!',
        descEn: 'Fuel +55%, parts +25%. Rivals raised fares (+30%) — adjust your tariffs to protect margins!',
        resourceMults: { fuel: 1.55, parts: 1.25 },
        competitorMult: 1.30,
        demandMult: 0.96
      },
      {
        id: 'oil_crash',
        kind: 'deal',
        durationHours: 22,
        ru: 'Обвал мировых цен на нефть',
        en: 'Crude Oil Price Crash',
        descRu: 'Бензин подешевел (−42%)! Срочно закупайте полные цистерны, снижайте тарифы и забирайте заказы у конкурентов.',
        descEn: 'Fuel prices crashed (−42%)! Fill up cheap tanks & undercut rivals for extra rides.',
        resourceMults: { fuel: 0.58 },
        competitorMult: 0.86,
        demandMult: 1.15
      },
      {
        id: 'refinery_sale',
        kind: 'deal',
        durationHours: 18,
        ru: 'Региональный переизбыток топлива',
        en: 'Refinery Wholesale Sale',
        descRu: 'Нефтебаза сливает излишки АИ-95 (−35%). Удачный момент расширить склад и заправиться впрок.',
        descEn: 'Refinery clearing AI-95 surplus (−35%). Great time to expand fuel tanks & stock up.',
        resourceMults: { fuel: 0.65, chem: 0.82 },
        competitorMult: 0.90,
        demandMult: 1.08
      },
      {
        id: 'competitor_dumping',
        kind: 'dumping',
        durationHours: 18,
        ru: 'Демпинг крупного агрегатора',
        en: 'Competitor Price War',
        descRu: 'Конкуренты уронили ценник (−22%)! Снизьте свои тарифы, чтобы пассажиры не ушли к соперникам.',
        descEn: 'Rivals slashed fares (−22%)! Lower your tariffs or lose order volume.',
        resourceMults: { fuel: 0.92 },
        competitorMult: 0.78,
        demandMult: 1.05
      },
      {
        id: 'competitor_strike',
        kind: 'boom',
        durationHours: 16,
        ru: 'Забастовка конкурирующих парков',
        en: 'Rival Fleet Strike',
        descRu: 'У конкурентов дефицит машин и наценка +35%, спрос +40%! Можно выгодно поднять тарифы.',
        descEn: 'Rival shortage pushes market rates +35% and demand +40%!',
        resourceMults: {},
        competitorMult: 1.35,
        demandMult: 1.40
      },
      {
        id: 'ev_green_week',
        kind: 'boom',
        durationHours: 24,
        ru: 'Неделя «Зелёный город EV»',
        en: 'Green City EV Week',
        descRu: 'Бум заказов на Эко EV (+65%), энергия со скидкой 30%, бензин чуть дороже (+18%).',
        descEn: 'EV ride demand +65%, EV power −30%, gasoline +18%.',
        resourceMults: { energy: 0.70, fuel: 1.18 },
        competitorMult: 1.10,
        demandMult: 1.12,
        classDemandMult: { electro: 1.65 }
      },
      {
        id: 'parts_shortage',
        kind: 'crisis',
        durationHours: 20,
        ru: 'Перебой поставок запчастей и шин',
        en: 'Parts & Tire Supply Crunch',
        descRu: 'Запчасти +48%, шины +40%. Ставки по рынку выросли на 18%, выгоднее ездить аккуратно.',
        descEn: 'Spare parts +48%, tires +40%. Market fares +18% to cover upkeep.',
        resourceMults: { parts: 1.48, tires: 1.40 },
        competitorMult: 1.18,
        demandMult: 1.0
      },
      {
        id: 'city_festival',
        kind: 'boom',
        durationHours: 16,
        ru: 'Городской форум и концерты',
        en: 'City Forum & Concerts',
        descRu: 'Высокий спрос на Комфорт и Бизнес (+50%), общий рынок вырос на +22%!',
        descEn: 'High Comfort & Business demand (+50%), market fares up +22%!',
        resourceMults: { fuel: 1.12 },
        competitorMult: 1.22,
        demandMult: 1.32,
        classDemandMult: { comfort: 1.45, comfort_plus: 1.5, business: 1.55 }
      },
      {
        id: 'energy_tariff_hike',
        kind: 'crisis',
        durationHours: 18,
        ru: 'Скачок тарифов электросетей',
        en: 'Power Grid Peak Tariff',
        descRu: 'Заряд EV на рынке +55%, бензин +12%, конкуренты подняли цены (+16%). Днём помогает своя СЭС!',
        descEn: 'Grid EV power +55%, fuel +12%, rival fares +16%. Daytime solar depot helps!',
        resourceMults: { energy: 1.55, fuel: 1.12 },
        competitorMult: 1.16,
        demandMult: 0.98
      },
      {
        id: 'wholesale_chem_deal',
        kind: 'deal',
        durationHours: 20,
        ru: 'Распродажа на автобазе снабжения',
        en: 'Depot Supply Clearance',
        descRu: 'Скидки на автохимию (−40%), запчасти (−30%) и шины (−28%)!',
        descEn: 'Wholesale clearance on Wash Foam (−40%), Parts (−30%), and Tires (−28%)!',
        resourceMults: { chem: 0.60, parts: 0.70, tires: 0.72 },
        competitorMult: 0.96,
        demandMult: 1.05
      }
    ])
  }),

  STATION_BREAKDOWN: Object.freeze({
    MIN_TOTAL_SERVICES: 3,
    MIN_USES_BEFORE_BREAK: 10,
    MAX_USES_GUARANTEED: 14,
    BASE_CHANCE_AT_MIN: 0.22,
    STEP_CHANCE: 0.18
  }),

  PLOT_OPS: Object.freeze({
    CAFE_REFILL_COST_PER_PCT: 28,
    CAFE_DRAIN_PER_DRIVER_HOUR: 2.8,
    CAFE_RAISE_REDUCTION: 0.65,
    DEPOT_SELL_FACTOR: 0.88,
    PROMO_MODES: Object.freeze([
      { id: 'balanced', ru: 'Баланс', en: 'Balanced' },
      { id: 'economy', ru: 'Эконом +', en: 'Economy +' },
      { id: 'comfort', ru: 'Комфорт +', en: 'Comfort +' },
      { id: 'electro', ru: 'Эко EV +', en: 'Electro EV +' },
      { id: 'business', ru: 'Бизнес VIP +', en: 'Business +' }
    ]),
    TENDER_TEMPLATES: Object.freeze([
      { id: 't_corp_econ', targetClass: 'any', count: 5, hours: 14, reward: 14000, ru: 'Госконтракт: 5 любых рейсов за 14ч', en: 'City Contract: 5 any trips in 14h' },
      { id: 't_corp_comf', targetClass: 'comfort', count: 4, hours: 16, reward: 22000, ru: 'Форум: 4 рейса Комфорт/Комфорт+ за 16ч', en: 'Forum: 4 Comfort/Comfort+ rides in 16h' },
      { id: 't_corp_ev', targetClass: 'electro', count: 4, hours: 16, reward: 26000, ru: 'Эко-саммит: 4 рейса Эко EV за 16ч', en: 'Eco Summit: 4 Green EV trips in 16h' },
      { id: 't_corp_biz', targetClass: 'business', count: 3, hours: 18, reward: 40000, ru: 'Делегация: 3 Бизнес-трансфера за 18ч', en: 'VIP Delegation: 3 Business rides in 18h' }
    ])
  }),

  RAISE_DEMANDS: Object.freeze({
    MIN_DAY: 2,
    MIN_TRIPS: 5,
    CHECK_INTERVAL_SEC: 42,
    TIMER_SEC: 45,
    RAISE_MIN_PCT: 15,
    RAISE_MAX_PCT: 20,
    MAX_ACTIVE: 1
  }),

  // Спланированные зоны 3D-территории (стартовый двор + 4 участка за деревянным забором)
  ZONES: Object.freeze({
    parking_canopy: {
      id: 'parking_canopy',
      isPlot: false,
      startLevel: 1,
      maxLevel: 4,
      icon: '🅿️',
      ru: 'Навес парковки такси',
      en: 'Taxi Parking Canopy',
      descRu: 'Увеличивает число мест для машин в таксопарке (3 → 6 → 10 → 14 мест).',
      descEn: 'Expands fleet parking capacity under illuminated canopies (3 → 6 → 10 → 14 bays).',
      costs: [0, 48000, 135000, 320000],
      buildSec: [0, 16, 24, 34],
      baysByLevel: [0, 3, 6, 10, 14]
    },
    fuel_station: {
      id: 'fuel_station',
      isPlot: false,
      startLevel: 1,
      maxLevel: 3,
      icon: '⛽',
      ru: 'Своя АЗС и EV-зарядка',
      en: 'Own Gas & EV Station',
      descRu: 'Ур.1: ТРК и зарядка EV (1 пост). Ур.2: 2 поста и цистерна +600 л. Ур.3: 3 суперчарджера (×2 быстрее).',
      descEn: 'Lvl 1: fuel & EV bay. Lvl 2: 2 bays & +600L tank. Lvl 3: 3 supercharger bays (2x speed).',
      costs: [0, 95000, 240000],
      buildSec: [0, 22, 34],
      baysByLevel: [0, 1, 2, 3],
      speedMult: [1, 1.0, 1.45, 2.0]
    },
    car_wash: {
      id: 'car_wash',
      isPlot: false,
      startLevel: 1,
      maxLevel: 3,
      icon: '🚿',
      ru: 'Туннельная автомойка',
      en: 'Tunnel Car Wash',
      descRu: 'Ур.1: открытый пост. Ур.2: крытый пенный туннель (×1.6 быстрее). Ур.3: двойной экспресс-туннель.',
      descEn: 'Lvl 1: open wash pad. Lvl 2: enclosed foam tunnel (1.6x speed). Lvl 3: twin express tunnel.',
      costs: [0, 82000, 210000],
      buildSec: [0, 20, 32],
      baysByLevel: [0, 1, 1, 2],
      speedMult: [1, 1.0, 1.6, 2.25]
    },
    workshop: {
      id: 'workshop',
      isPlot: false,
      startLevel: 1,
      maxLevel: 3,
      icon: '🔧',
      ru: 'Бокс СТО и Шиномонтаж',
      en: 'Service & Tire Workshop',
      descRu: 'Ур.1: пост осмотра. Ур.2: 2 подъёмника и проверка б/у авто. Ур.3: центр капремонта (×2.2 быстрее).',
      descEn: 'Lvl 1: service bay. Lvl 2: 2 lifts & free used-car scan. Lvl 3: heavy repair hub (2.2x speed).',
      costs: [0, 115000, 275000],
      buildSec: [0, 25, 38],
      baysByLevel: [0, 1, 2, 2],
      speedMult: [1, 1.0, 1.55, 2.2]
    },
    driver_cafe: {
      id: 'driver_cafe',
      isPlot: true,
      startLevel: 0,
      maxLevel: 3,
      icon: '☕',
      ru: 'Участок: Кафе и отдых',
      en: 'Plot: Driver Cafe',
      descRu: 'Выкуп участка за забором: отдых водителей в 2–3 раза быстрее, ожидания по зарплате −10..−20%.',
      descEn: 'Unlocks fenced plot: driver rest 2x–3x faster and salary expectations −10..−20%.',
      costs: [52000, 105000, 195000],
      buildSec: [16, 24, 32],
      restSpeed: [1.0, 2.0, 2.5, 3.2],
      salaryDisc: [0.0, 0.10, 0.15, 0.20]
    },
    promo_plaza: {
      id: 'promo_plaza',
      isPlot: true,
      startLevel: 0,
      maxLevel: 3,
      icon: '🎏',
      ru: 'Участок: Стела и зазывалы',
      en: 'Plot: Promo Totem & Tube Men',
      descRu: 'Светящаяся стела тарифов и надувные зазывалы у шоссе: поток заказов +15% / +28% / +45%.',
      descEn: 'Roadside LED totem & waving inflatable tube men: boosts order flow +15% / +28% / +45%.',
      costs: [54000, 105000, 190000],
      buildSec: [16, 22, 30],
      demandBonus: [0.0, 0.15, 0.28, 0.45]
    },
    dispatch_hub: {
      id: 'dispatch_hub',
      isPlot: true,
      startLevel: 0,
      maxLevel: 3,
      icon: '📡',
      ru: 'Участок: IT-Диспетчерская',
      en: 'Plot: IT Dispatch Office',
      descRu: 'Стеклянный офис управления: очередь заказов +3/+6/+10 и шанс дорогих VIP-клиентов +8..+24%.',
      descEn: 'Modern dispatch office: +3/+6/+10 order queue size and +8..+24% VIP order chance.',
      costs: [110000, 195000, 340000],
      buildSec: [24, 30, 40],
      extraQueue: [0, 3, 6, 10],
      vipBonus: [0, 0.08, 0.15, 0.24]
    },
    logistics_depot: {
      id: 'logistics_depot',
      isPlot: true,
      startLevel: 0,
      maxLevel: 3,
      icon: '🔋',
      ru: 'Участок: Склад и Солнечная СЭС',
      en: 'Plot: Depot & Solar Array',
      descRu: 'Увеличивает ёмкость всех складов ×1.6 / ×2.3 / ×3.2 и бесплатно вырабатывает кВт·ч днём.',
      descEn: 'Expands all warehouse capacities 1.6x / 2.3x / 3.2x and generates free daytime EV kWh.',
      costs: [130000, 230000, 390000],
      buildSec: [24, 32, 42],
      capMult: [1.0, 1.6, 2.3, 3.2],
      solarKwhPerHour: [0, 8, 18, 32]
    }
  }),

  // Сотрудники базы (автоматизируют ручные мини-механики на постах)
  STAFF_ROLES: Object.freeze({
    fueler: {
      id: 'fueler',
      icon: '⛽',
      ru: 'Заправщик ТРК',
      en: 'Fuel Attendant',
      descRu: 'Сам заправляет и заряжает такси на посту без ручного удержания пистолета.',
      descEn: 'Automatically refuels and charges taxis at the station without manual mini-game.',
      costs: [9500, 24000, 55000],
      hourlyWage: 12,
      serviceSecByLevel: [0, 5.5, 3.8, 2.4]
    },
    washer: {
      id: 'washer',
      icon: '🚿',
      ru: 'Мойщик кузова',
      en: 'Car Washer',
      descRu: 'Автоматически моет запылившиеся машины парка струёй пены и воды.',
      descEn: 'Automatically pressure-washes dusty fleet cars in the wash bay.',
      costs: [8500, 21000, 48000],
      hourlyWage: 10,
      serviceSecByLevel: [0, 6.0, 4.0, 2.6]
    },
    mechanic: {
      id: 'mechanic',
      icon: '🔧',
      ru: 'Механик СТО',
      en: 'Master Mechanic',
      descRu: 'Автоматически проводит ТО, чинит поломки и переобувает шины по сезону.',
      descEn: 'Automatically runs maintenance, fixes breakdowns, and swaps seasonal tires.',
      costs: [14500, 34000, 76000],
      hourlyWage: 18,
      serviceSecByLevel: [0, 8.5, 5.5, 3.5]
    },
    dispatcher: {
      id: 'dispatcher',
      icon: '🎧',
      ru: 'Оператор эфира',
      en: 'Radio Operator',
      descRu: 'Автоматически раздаёт заказы водителям и держит их в городе между рейсами до ТО/отдыха (+6/+12/+18% к чеку).',
      descEn: 'Auto-assigns orders to drivers & chains city rides until service/rest (+6/+12/+18% fares).',
      costs: [50000, 120000, 240000],
      hourlyWage: 95,
      dispatchIntervalSec: [1.5, 1.0, 0.6, 0.35],
      ttlBonusSec: [0, 20, 40, 60],
      fareBonus: [0, 0.06, 0.12, 0.18]
    }
  }),

  CARS: Object.freeze({
    CLASSES: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', isEv: false, basePrice: 175000, dailyUpkeep: 260, fuelPerKm: 0.28, wearEnginePerKm: 0.12, wearSuspensionPerKm: 0.15, wearTiresPerKm: 0.11, dirtPerKm: 0.40, color: '#f59e0b' },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', isEv: false, basePrice: 390000, dailyUpkeep: 520, fuelPerKm: 0.30, wearEnginePerKm: 0.10, wearSuspensionPerKm: 0.12, wearTiresPerKm: 0.10, dirtPerKm: 0.34, color: '#f8fafc' },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', isEv: false, basePrice: 920000, dailyUpkeep: 980, fuelPerKm: 0.34, wearEnginePerKm: 0.08, wearSuspensionPerKm: 0.10, wearTiresPerKm: 0.09, dirtPerKm: 0.28, color: '#1e293b' },
      electro: { id: 'electro', ru: 'Электро EV', en: 'Electro EV', isEv: true, basePrice: 540000, dailyUpkeep: 380, fuelPerKm: 0.32, wearEnginePerKm: 0.05, wearSuspensionPerKm: 0.10, wearTiresPerKm: 0.11, dirtPerKm: 0.32, color: '#10b981' }
    }),
    CATALOG: Object.freeze([
      { key: 'econ_logan', ru: 'Рено Логан', en: 'Renault Logan', carClass: 'economy', price: 135000 },
      { key: 'econ_sedan_old', ru: 'Лада Гранта', en: 'Lada Granta', carClass: 'economy', price: 160000 },
      { key: 'econ_polo', ru: 'Фольксваген Поло', en: 'VW Polo', carClass: 'economy', price: 195000 },
      { key: 'econ_solaris', ru: 'Хёндэ Солярис', en: 'Hyundai Solaris', carClass: 'economy', price: 220000 },
      { key: 'comf_octavia', ru: 'Шкода Октавия', en: 'Skoda Octavia', carClass: 'comfort', price: 360000 },
      { key: 'comf_camry', ru: 'Тойота Камри', en: 'Toyota Camry', carClass: 'comfort', price: 450000 },
      { key: 'comf_k5', ru: 'Киа К5', en: 'Kia K5', carClass: 'comfort', price: 410000 },
      { key: 'ev_moskvich', ru: 'Москвич 3е (EV)', en: 'Moskvich 3e (EV)', carClass: 'electro', price: 490000 },
      { key: 'ev_evolute', ru: 'Evolute i-PRO (EV)', en: 'Evolute i-PRO (EV)', carClass: 'electro', price: 580000 },
      { key: 'ev_zeekr', ru: 'Zeekr 001 (EV)', en: 'Zeekr 001 (EV)', carClass: 'electro', price: 980000 },
      { key: 'biz_eclass', ru: 'Мерседес E-Класс', en: 'Mercedes E-Class', carClass: 'business', price: 880000 },
      { key: 'biz_bmw5', ru: 'БМВ 5-серии', en: 'BMW 5-Series', carClass: 'business', price: 990000 }
    ]),
    USED_MARKET: Object.freeze({
      OFFERS_COUNT: 4,
      REFRESH_HOURS: 10,
      DISCOUNT_MIN: 0.35,
      DISCOUNT_MAX: 0.58,
      INITIAL_WEAR_MIN: 22,
      INITIAL_WEAR_MAX: 65,
      MILEAGE_MIN: 42000,
      MILEAGE_MAX: 185000,
      HIDDEN_DEFECT_CHANCE: 0.24,
      HIDDEN_DEFECT_BREAKDOWN_PER_GAME_HOUR: 0.02
    }),
    THRESHOLDS: Object.freeze({
      AUTO_REFUEL_BELOW: 42,
      AUTO_WASH_BELOW: 64,
      AUTO_MAINT_BELOW: 66,
      DIRTY_PENALTY_MILD: 42,
      DIRTY_PENALTY_SEVERE: 20,
      ENGINE_PENALTY_CONDITION: 32,
      BREAKDOWN_RISK_START_CONDITION: 42,
      BASE_LOW_CONDITION_BREAKDOWN_PER_HOUR: 0.055,
      WINTER_NO_WINTER_TIRES_EXTRA_BREAKDOWN: 0.045,
      WRONG_SEASON_TIRE_WEAR_MULTIPLIER: 1.75,
      SUMMER_TIRES_OPTIMAL_WEAR_MULTIPLIER: 0.85,
      COMFORT_PLUS_MIN_CONDITION: 65,
      COMFORT_PLUS_MIN_CLEANLINESS: 60
    }),
    TIRES: Object.freeze({
      allseason: { id: 'allseason', ru: 'Всесезонные', en: 'All-Season' },
      winter: { id: 'winter', ru: 'Зимние (шипы)', en: 'Winter Studded' },
      summer: { id: 'summer', ru: 'Летние', en: 'Summer' }
    }),
    DEPRECIATION_FACTOR_FOR_VALUATION: 0.78
  }),

  DRIVERS: Object.freeze({
    CANDIDATES_POOL_SIZE: 4,
    CANDIDATES_REFRESH_HOURS: 8,
    HIRE_COST_PER_SKILL: 1800,
    BASE_HOURLY_SALARY: 16,
    SALARY_PER_STAT_POINT: 4,
    STAMINA_HOURS_MIN: 8,
    STAMINA_HOURS_MAX: 12,
    MANDATORY_REST_HOURS: 4,
    LOW_STAMINA_THRESHOLD_RATIO: 0.2,
    SKILL_WEAR_REDUCTION_PER_STAR: 0.08,
    SPEED_DURATION_BONUS_PER_STAR: 0.07,
    FIRST_NAMES_RU: Object.freeze(['Алексей', 'Дмитрий', 'Сергей', 'Руслан', 'Андрей', 'Максим', 'Тимур', 'Павел', 'Виктор', 'Николай', 'Артём', 'Ильдар', 'Михаил', 'Денис', 'Роман', 'Марат']),
    LAST_NAMES_RU: Object.freeze(['Иванов', 'Петров', 'Смирнов', 'Кузнецов', 'Соколов', 'Морозов', 'Волков', 'Ахметов', 'Новиков', 'Фёдоров', 'Орлов', 'Тарасов', 'Белов', 'Комаров', 'Макаров', 'Калинин']),
    FIRST_NAMES_EN: Object.freeze(['Alex', 'Daniel', 'Marcus', 'Victor', 'Ryan', 'Kevin', 'Lucas', 'Nathan', 'Oscar', 'Sam', 'Leo', 'Max']),
    LAST_NAMES_EN: Object.freeze(['Carter', 'Miller', 'Davis', 'Wilson', 'Taylor', 'novak', 'Brooks', 'Reed', 'Cole', 'Hayes', 'grant', 'parker'])
  }),

  FINES: Object.freeze({
    MIN_CHANCE: 0.05,
    MAX_CHANCE: 0.48,
    TIRED_EXTRA_CHANCE: 0.10,
    MAX_CAPPED_CHANCE: 0.62,
    DRIVER_SUSPEND_UNPAID_COUNT: 3,
    OVERDUE_DAYS: 2,
    OVERDUE_RATING_PENALTY: 0.08,
    MIN_SIGNATURE_LENGTH_PX: 25,
    VIOLATIONS: Object.freeze([
      {
        id: 'speed_20_40',
        severity: 1,
        amount: 750,
        articleRu: 'ч. 2 ст. 12.9 КоАП РФ',
        articleEn: 'Art. 12.9(2) Admin Code',
        descRu: 'Превышение установленной скорости движения на 20–40 км/ч под камерой фиксации.',
        descEn: 'Exceeding the posted speed limit by 20–40 km/h caught on traffic camera.'
      },
      {
        id: 'stop_line',
        severity: 1,
        amount: 800,
        articleRu: 'ч. 2 ст. 12.12 КоАП РФ',
        articleEn: 'Art. 12.12(2) Admin Code',
        descRu: 'Невыполнение требования об остановке перед стоп-линией на запрещающий сигнал.',
        descEn: 'Stopping past the stop line on a red traffic signal.'
      },
      {
        id: 'marking_cross',
        severity: 1,
        amount: 1000,
        articleRu: 'ч. 1 ст. 12.16 КоАП РФ',
        articleEn: 'Art. 12.16(1) Admin Code',
        descRu: 'Пересечение сплошной линии дорожной разметки при перестроении в поток.',
        descEn: 'Crossing a solid lane marking during an abrupt lane change.'
      },
      {
        id: 'bus_lane',
        severity: 1,
        amount: 1500,
        articleRu: 'ч. 1.1 ст. 12.17 КоАП РФ',
        articleEn: 'Art. 12.17(1.1) Admin Code',
        descRu: 'Выезд или остановка на выделенной полосе в зоне действия временного запрета.',
        descEn: 'Driving or stopping in a restricted transit lane.'
      },
      {
        id: 'no_seatbelt',
        severity: 1,
        amount: 1500,
        articleRu: 'ст. 12.6 КоАП РФ',
        articleEn: 'Art. 12.6 Admin Code',
        descRu: 'Движение автомобиля с непристёгнутым ремнём безопасности при перевозке пассажира.',
        descEn: 'Failure to wear a fastened seat belt while carrying a passenger.'
      },
      {
        id: 'wrong_parking',
        severity: 2,
        amount: 2250,
        articleRu: 'ч. 4 ст. 12.16 КоАП РФ',
        articleEn: 'Art. 12.16(4) Admin Code',
        descRu: 'Посадка и высадка пассажира в зоне действия знака 3.27 «Остановка запрещена».',
        descEn: 'Passenger pickup/drop-off inside a no-stopping zone (sign 3.27).'
      },
      {
        id: 'red_light',
        severity: 2,
        amount: 2500,
        articleRu: 'ч. 1 ст. 12.12 КоАП РФ',
        articleEn: 'Art. 12.12(1) Admin Code',
        descRu: 'Проезд регулируемого перекрёстка на запрещающий красный сигнал светофора.',
        descEn: 'Running a red light at a controlled intersection.'
      },
      {
        id: 'pedestrian_yield',
        severity: 2,
        amount: 2500,
        articleRu: 'ст. 12.18 КоАП РФ',
        articleEn: 'Art. 12.18 Admin Code',
        descRu: 'Непредоставление преимущества в движении пешеходу на нерегулируемом переходе.',
        descEn: 'Failing to yield to a pedestrian at a marked crosswalk.'
      },
      {
        id: 'speed_40_60',
        severity: 2,
        amount: 3000,
        articleRu: 'ч. 3 ст. 12.9 КоАП РФ',
        articleEn: 'Art. 12.9(3) Admin Code',
        descRu: 'Грубое превышение скорости на 40–60 км/ч при следовании на адрес заказа.',
        descEn: 'Severe speeding (40–60 km/h over limit) en route to a passenger.'
      },
      {
        id: 'dangerous_overtake',
        severity: 3,
        amount: 5000,
        articleRu: 'ч. 4 ст. 12.15 КоАП РФ',
        articleEn: 'Art. 12.15(4) Admin Code',
        descRu: 'Опасный выезд на полосу встречного движения при обгоне перед перекрёстком.',
        descEn: 'Hazardous oncoming-lane overtaking maneuver before an intersection.'
      }
    ])
  }),

  TIPS: Object.freeze({
    MIN_DRIVER_RATING: 3.8,
    MIN_TRIP_SCORE: 3.8,
    MAX_CHANCE: 0.72,
    MIN_PCT: 0.08,
    MAX_PCT: 0.24,
    MIN_AMOUNT: 50
  }),

  ORDERS: Object.freeze({
    BASE_MAX_QUEUE_SIZE: 6,
    ORDER_TTL_SEC: 90,
    SPAWN_INTERVAL_MIN_SEC: 3.6,
    SPAWN_INTERVAL_MAX_SEC: 8.2,
    BASE_TRIP_SEC: 4.0,
    REAL_SEC_PER_KM: 2.6,
    BASE_UNPLEASANT_CHANCE: 0.05,
    CLASSES: Object.freeze({
      economy: { id: 'economy', ru: 'Эконом', en: 'Economy', boardingFare: 420, baseFarePerKm: 135, minKm: 3, maxKm: 9, weight: 0.44 },
      comfort: { id: 'comfort', ru: 'Комфорт', en: 'Comfort', boardingFare: 650, baseFarePerKm: 205, minKm: 5, maxKm: 14, weight: 0.24 },
      comfort_plus: { id: 'comfort_plus', ru: 'Комфорт+', en: 'Comfort+', boardingFare: 790, baseFarePerKm: 250, minKm: 6, maxKm: 16, weight: 0.11 },
      electro: { id: 'electro', ru: 'Эко EV', en: 'Green EV', boardingFare: 760, baseFarePerKm: 245, minKm: 5, maxKm: 15, weight: 0.10 },
      business: { id: 'business', ru: 'Бизнес', en: 'Business', boardingFare: 1350, baseFarePerKm: 360, minKm: 8, maxKm: 22, weight: 0.11 }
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
      PENALTY_WRONG_SEASON_TIRES: 0.4,
      PENALTY_WINTER_WITHOUT_WINTER_TIRES: 0.75,
      POLITENESS_FACTOR: 0.3,
      PENALTY_TIRED_DRIVER: 0.45,
      PENALTY_NIGHT_UNPLEASANT: 0.85,
      EV_ECO_BONUS: 0.15,
      NOISE_AMPLITUDE: 0.16,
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

  // Дерево исследований (раздел «Сотрудники → Технологии»)
  RESEARCH: Object.freeze([
    { id: 'gps_dispatch', icon: '🛰️', ru: 'Цифровая рация и GPS', en: 'Digital GPS Dispatch', descRu: '+15% к скорости выполнения поездок', descEn: '+15% faster trip completion', cost: 28000 },
    { id: 'bulk_contracts', icon: '🛢️', ru: 'Прямые контракты ГСМ', en: 'Wholesale Supply Deals', descRu: '−18% стоимость закупки всех ресурсов на склад', descEn: '−18% cost on all warehouse purchases', cost: 45000 },
    { id: 'ceramic_wax', icon: '✨', ru: 'Гидрофобный воск', en: 'Hydrophobic Coating', descRu: '−30% загрязнение машин в любую погоду', descEn: '−30% car dirt accumulation in all seasons', cost: 55000 },
    { id: 'synthetic_oil', icon: '⚙️', ru: 'Синтетические масла', en: 'Synthetic Lubricants', descRu: '−25% износ двигателя и подвески', descEn: '−25% engine and suspension wear', cost: 72000 },
    { id: 'fast_nozzles', icon: '⚡', ru: 'Скоростные посты ×1.6', en: 'High-Flow Bays 1.6x', descRu: 'Все посты базы работают на 60% быстрее', descEn: 'All base service bays run 60% faster', cost: 92000 },
    { id: 'driver_academy', icon: '🎓', ru: 'Академия сервиса 5★', en: '5★ Driver Academy', descRu: '+0.20★ к оценке каждой поездки', descEn: '+0.20★ passenger score on every trip', cost: 115000 },
    { id: 'vip_contracts', icon: '💎', ru: 'Корпоративные VIP-договоры', en: 'Corporate VIP Contracts', descRu: '+15% к выручке всех поездок и больше VIP', descEn: '+15% trip payouts and higher VIP rate', cost: 185000 },
    { id: 'auto_logistics', icon: '🚛', ru: 'Авто-логистика склада', en: 'Auto-Restock Logistics', descRu: 'Склад сам заказывает оптовую доставку при остатке <20%', descEn: 'Warehouse auto-orders bulk supply below 20%', cost: 215000 }
  ]),

  // Каналы маркетинга (раздел «Компания → Реклама»)
  MARKETING: Object.freeze([
    { id: 'flyers', icon: '📄', ru: 'Листовки у вокзалов', en: 'Station Flyers', maxLevel: 5, baseCost: 6500, costMult: 1.65, demandPerLvl: 0.07, vipPerLvl: 0.01 },
    { id: 'social', icon: '📱', ru: 'Таргет в соцсетях', en: 'Social Media Ads', maxLevel: 5, baseCost: 16000, costMult: 1.7, demandPerLvl: 0.10, vipPerLvl: 0.02 },
    { id: 'radio', icon: '📻', ru: 'Радио «Такси-FM»', en: 'City Radio Spots', maxLevel: 5, baseCost: 38000, costMult: 1.75, demandPerLvl: 0.14, vipPerLvl: 0.03 },
    { id: 'billboards', icon: '🏙️', ru: 'Щиты на проспектах', en: 'Highway Billboards', maxLevel: 5, baseCost: 85000, costMult: 1.8, demandPerLvl: 0.18, vipPerLvl: 0.04 },
    { id: 'aggregator_top', icon: '🚀', ru: 'Топ-приоритет в агрегаторе', en: 'Aggregator Top Priority', maxLevel: 5, baseCost: 175000, costMult: 1.85, demandPerLvl: 0.25, vipPerLvl: 0.06 }
  ]),

  // Депозиты (раздел «Банк» — без кредитов)
  BANK: Object.freeze({
    DEPOSIT_DAILY_RATE: 0.04 // +4% в игровые сутки
  }),

  // Региональная сеть филиалов (раздел «Сеть»)
  BRANCHES: Object.freeze([
    { id: 'suburb', icon: '🏘️', ru: 'Южный спальный район', en: 'South Suburbs Hub', maxLevel: 5, unlockCost: 120000, upgradeBase: 85000, hourlyIncomePerLvl: 450, globalMultPerLvl: 0.03 },
    { id: 'downtown', icon: '🏢', ru: 'Деловой Сити-центр', en: 'Downtown Business Hub', maxLevel: 5, unlockCost: 380000, upgradeBase: 240000, hourlyIncomePerLvl: 1150, globalMultPerLvl: 0.05 },
    { id: 'airport', icon: '✈️', ru: 'Терминал Аэропорта', en: 'Airport Express Hub', maxLevel: 5, unlockCost: 890000, upgradeBase: 520000, hourlyIncomePerLvl: 2700, globalMultPerLvl: 0.07 },
    { id: 'neighbor_city', icon: '🌉', ru: 'Соседний миллионник', en: 'Neighboring Metropolis', maxLevel: 5, unlockCost: 2100000, upgradeBase: 1200000, hourlyIncomePerLvl: 6400, globalMultPerLvl: 0.10 },
    { id: 'capital', icon: '🏛️', ru: 'Столичный мегахаб', en: 'Capital Mega-Hub', maxLevel: 5, unlockCost: 5200000, upgradeBase: 2900000, hourlyIncomePerLvl: 15500, globalMultPerLvl: 0.14 }
  ]),

  ECONOMY: Object.freeze({
    UNPAID_UPKEEP_RATING_PENALTY: 0.05,
    ZONE_VALUATION_FACTOR: 0.85
  }),

  // Внутриигровые покупки за Яны (Yandex Games Payments)
  IAP_PRODUCTS: Object.freeze([
    { id: 'no_ads', icon: '🚫', priceYan: 99, consumable: false, ru: 'Отключить межстраничную рекламу', en: 'Remove Interstitial Ads', descRu: 'Навсегда убирает автоматическую рекламу + бонус 25 000 ₽', descEn: 'Removes forced fullscreen ads forever + 25,000 ₽ bonus', bonusCash: 25000 },
    { id: 'starter_pack', icon: '🧰', priceYan: 149, consumable: false, ru: 'Стартовый пакет владельца', en: 'Founder Starter Pack', descRu: '+180 000 ₽, полный склад ресурсов и ×2 выручка на 30 мин', descEn: '+180,000 ₽, full warehouse restock & 2x revenue for 30m', bonusCash: 180000, fillWarehouse: true, boostMin: 30 },
    { id: 'vip_magnate', icon: '👑', priceYan: 299, consumable: false, ru: 'Статус «VIP-Магнат» (+25% доход)', en: 'VIP Magnate (+25% Revenue)', descRu: 'Постоянный множитель выручки +25% + 500 000 ₽ на счёт', descEn: 'Permanent +25% revenue multiplier + 500,000 ₽ cash', bonusCash: 500000 },
    { id: 'cash_bundle', icon: '💼', priceYan: 79, consumable: true, ru: 'Кейс инвестора (+250 000 ₽)', en: 'Investor Case (+250,000 ₽)', descRu: 'Мгновенное пополнение баланса парка (можно брать повторно)', descEn: 'Instant capital injection (repeatable purchase)', bonusCash: 250000 }
  ]),

  // Сквозная цепочка контрактов развития (выстроена строго по вместимости и этапам прогрессии)
  QUEST_CHAIN: Object.freeze([
    { id: 'q1_refuel', metric: 'manual_or_auto_refuels', target: 1, reward: 2000, ru: 'Заправить машину на ручном посту ТРК', en: 'Refuel your taxi at the fuel pump' },
    { id: 'q2_wash', metric: 'manual_or_auto_washes', target: 1, reward: 2000, ru: 'Помыть машину на посту автомойки', en: 'Wash your taxi at the wash bay' },
    { id: 'q3_trip1', metric: 'trips_completed', target: 1, reward: 3500, ru: 'Выйти «На линию» и подать авто на 1 заказ', en: 'Go online and dispatch 1 order' },
    { id: 'q4_trips3', metric: 'trips_completed', target: 3, reward: 5000, ru: 'Выполнить 3 заказа через «Рацию эфира»', en: 'Complete 3 orders via Dispatch Radio' },
    { id: 'q5_driver1', metric: 'drivers_hired_count', target: 1, reward: 6500, ru: 'Нанять первого водителя («Сотрудники → Водители»)', en: 'Hire your first driver in Staff' },
    { id: 'q6_supply1', metric: 'supply_orders_placed', target: 1, reward: 5500, ru: 'Заказать поставку в разделе «Снабжение»', en: 'Order warehouse supplies in Supply' },
    { id: 'q7_ad1', metric: 'marketing_total_levels', target: 1, reward: 7500, ru: 'Усилить рекламу в «Компания → Реклама»', en: 'Upgrade any channel in Company → Ads' },
    { id: 'q8_staff1', metric: 'base_staff_count', target: 1, reward: 10000, ru: 'Нанять специалиста поста («Сотрудники → Авто-посты»)', en: 'Hire 1 station specialist in Staff' },
    { id: 'q9_trips10', metric: 'trips_completed', target: 10, reward: 14000, ru: 'Довести число выполненных рейсов до 10', en: 'Complete 10 passenger trips' },
    { id: 'q10_cars2', metric: 'cars_count', target: 2, reward: 22000, ru: 'Купить 2-й автомобиль («Парк и База → Автосалон»)', en: 'Expand your fleet to 2 cars' },
    { id: 'q11_research1', metric: 'research_count', target: 1, reward: 18000, ru: 'Внедрить 1 технологию в «Сотрудники → Технологии»', en: 'Unlock 1 upgrade in Staff → R&D Tech' },
    { id: 'q12_cars3', metric: 'cars_count', target: 3, reward: 28000, ru: 'Довести автопарк до 3 машин (заполнить навес)', en: 'Grow fleet to 3 cars (fill starter canopy)' },
    { id: 'q13_canopy2', metric: 'zone_parking_canopy', target: 2, reward: 30000, ru: 'Расширить «Навес парковки» до Ур. 2 (6 мест)', en: 'Expand Parking Canopy to Lvl 2 (6 bays)' },
    { id: 'q14_cafe1', metric: 'zone_driver_cafe', target: 1, reward: 35000, ru: 'Выкупить участок «Кафе и отдых» для водителей', en: 'Unlock the Driver Cafe plot' },
    { id: 'q15_staff3', metric: 'base_staff_count', target: 3, reward: 38000, ru: 'Автоматизировать 3 поста сотрудниками базы', en: 'Hire 3 base station specialists' },
    { id: 'q16_operator', metric: 'has_operator', target: 1, reward: 45000, ru: 'Нанять «Оператора эфира» («Сотрудники → Авто-посты»)', en: 'Hire Radio Operator in Staff' },
    { id: 'q17_cars5', metric: 'cars_count', target: 5, reward: 55000, ru: 'Расширить автопарк до 5 автомобилей', en: 'Expand your fleet to 5 cars' },
    { id: 'q18_promo1', metric: 'zone_promo_plaza', target: 1, reward: 48000, ru: 'Построить участок «Стела и зазывалы» у трассы', en: 'Build the Roadside Promo Totem' },
    { id: 'q19_ev1', metric: 'ev_cars_count', target: 1, reward: 75000, ru: 'Купить первый электромобиль «Электро EV»', en: 'Buy your first Electro EV taxi' },
    { id: 'q20_branch1', metric: 'branches_total_levels', target: 1, reward: 95000, ru: 'Открыть первый филиал в «Компания → Сеть»', en: 'Open your first branch in Company → Branches' }
  ]),

  PROGRESSION: Object.freeze({
    LOGIN_REWARDS_7_DAYS: Object.freeze([2000, 3500, 5500, 8000, 12000, 18000, 30000]),
    REWARDED_AD: Object.freeze({
      REVENUE_MULTIPLIER: 2.0,
      REVENUE_BOOST_DURATION_MS: 600000,
      EMERGENCY_SUPPLY_RATIO: 0.5,
      CASH_COOLDOWN_MS: 180000,
      CASH_BASE: 2000,
      CASH_PER_CAR: 750,
      CASH_VALUATION_RATE: 0.004,
      CASH_MIN: 3500,
      CASH_MAX: 35000
    }),
    PRESTIGE: Object.freeze({
      MIN_PARK_VALUATION: 3500000,
      REVENUE_BONUS_PER_POINT: 0.15,
      VALUATION_DIVISOR: 3500000
    }),
    ACHIEVEMENTS: Object.freeze([
      { id: 'first_trip', ru: 'Первый рейс', en: 'First Fare', descRu: 'Выполните первый заказ на линии.', descEn: 'Complete your first passenger order.', reward: 1000 },
      { id: 'tactile_pro', ru: 'Мастер пистолета', en: 'Hands-On Boss', descRu: 'Обслужите 3 машины вручную на постах.', descEn: 'Manually service 3 cars at base bays.', reward: 3000 },
      { id: 'first_driver', ru: 'Работодатель', en: 'Employer', descRu: 'Наймите первого водителя.', descEn: 'Hire your first taxi driver.', reward: 2500 },
      { id: 'automated_base', ru: 'Полный автомат', en: 'Full Automation', descRu: 'Наймите всех 4 специалистов постов базы.', descEn: 'Hire all 4 base station specialists.', reward: 25000 },
      { id: 'fleet_4', ru: 'Малый парк', en: 'Growing Fleet', descRu: 'Соберите автопарк из 4 машин.', descEn: 'Own 4 cars simultaneously.', reward: 8000 },
      { id: 'fleet_10', ru: 'Крупный перевозчик', en: 'Major Carrier', descRu: 'Расширьте автопарк до 10 машин.', descEn: 'Expand your fleet to 10 cars.', reward: 40000 },
      { id: 'ev_pioneer', ru: 'Зелёный маршрут', en: 'Green Pioneer', descRu: 'Купите электротакси класса EV.', descEn: 'Purchase an Electro EV taxi.', reward: 18000 },
      { id: 'comfort_owner', ru: 'Класс Комфорт', en: 'Comfort Class', descRu: 'Купите авто класса «Комфорт».', descEn: 'Purchase a Comfort class car.', reward: 12000 },
      { id: 'business_owner', ru: 'Бизнес-кортеж', en: 'Executive Fleet', descRu: 'Купите авто класса «Бизнес».', descEn: 'Purchase a Business class car.', reward: 45000 },
      { id: 'all_plots', ru: 'Землевладелец', en: 'Land Tycoon', descRu: 'Выкупите все 4 соседних участка за забором.', descEn: 'Unlock all 4 fenced expansion plots.', reward: 65000 },
      { id: 'branch_owner', ru: 'Городская сеть', en: 'City Franchise', descRu: 'Откройте первый филиал таксопарка.', descEn: 'Open your first regional branch.', reward: 30000 },
      { id: 'vip_unlocked', ru: 'Безупречный рейтинг', en: '5-Star Reputation', descRu: 'Держите рейтинг ≥ 4.80 после 15+ поездок.', descEn: 'Hold ≥ 4.80★ rating after 15+ trips.', reward: 15000 },
      { id: 'trips_100', ru: 'Сотня маршрутов', en: '100 Rides', descRu: 'Завершите 100 пассажирских поездок.', descEn: 'Complete 100 passenger trips.', reward: 25000 },
      { id: 'millionaire', ru: 'Первый миллион', en: 'First Million', descRu: 'Достигните оценки парка в 1 000 000 ₽.', descEn: 'Reach 1,000,000 ₽ park valuation.', reward: 30000 }
    ])
  })
});
