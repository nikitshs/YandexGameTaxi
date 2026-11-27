// js/config.js
// Единый конфигурационный модуль со всеми константами баланса, экономики, времени и UI

export const CONFIG = Object.freeze({
  SAVE_VERSION: 1,
  STORAGE_KEY: 'taxi_park_tycoon_save_v1',
  LEADERBOARD_NAME: 'park_valuation',

  // Фиксированный шаг симуляции (accumulator-паттерн)
  SIMULATION: Object.freeze({
    FIXED_DT_MS: 100,
    FIXED_DT_SEC: 0.1,
    MAX_FRAME_DT_MS: 1000,
    MAX_STEPS_PER_FRAME: 10,
    AUTOSAVE_INTERVAL_SEC: 30,
    INTERSTITIAL_COOLDOWN_MS: 180000, // 3 минуты
    MAX_ACTIVE_OBJECTS: 200
  }),

  // Стартовые параметры новой игры (и после престижа)
  INITIAL: Object.freeze({
    MONEY: 5000,
    PARK_RATING: 5.0,
    NOVICE_TRIPS_COUNT: 10,
    RATING_WINDOW_SIZE: 40,
    BUILDING_SLOTS: 8,
    START_DAY: 1,
    START_SEASON_INDEX: 0, // 0 — весна
    START_MINUTE_OF_DAY: 480, // 08:00
    CAR: Object.freeze({
      modelKey: 'econ_sedan_old',
      name: 'Лада Гранта (б/у)',
      carClass: 'economy',
      engine: 60, // износ 40% => исправность 60%
      suspension: 60,
      fuel: 50,
      cleanliness: 70,
      tireType: 'allseason',
      tireCondition: 60,
      mileage: 84500,
      isUsed: true,
      hasHiddenDefect: false,
      purchasePrice: 320000
    }),
    PLAYER_DRIVER: Object.freeze({
      id: 'player',
      name: 'Вы (Владелец)',
      skill: 3,
      politeness: 4,
      speed: 3
    })
  }),

  // Время и сезоны
  TIME: Object.freeze({
    REAL_SECONDS_PER_GAME_HOUR: 20, // 1 игровой час = 20 сек, сутки = 8 мин (480 сек)
    MINUTES_PER_HOUR: 60,
    HOURS_PER_DAY: 24,
    MINUTES_PER_DAY: 1440,
    GAME_MINUTES_PER_REAL_SEC: 3, // 1440 / 480 = 3 игровые минуты в секунду
    DAYS_PER_SEASON: 4,
    PERIODS: Object.freeze([
      {
        id: 'night',
        label: 'Ночь',
        startHour: 0,
        endHour: 6,
        demandMultiplier: 0.4,
        fareMultiplier: 1.3,
        unpleasantChanceMultiplier: 2.0
      },
      {
        id: 'morning_peak',
        label: 'Утренний пик',
        startHour: 7,
        endHour: 9,
        demandMultiplier: 2.0,
        fareMultiplier: 1.0,
        unpleasantChanceMultiplier: 1.0
      },
      {
        id: 'day',
        label: 'День',
        startHour: 10,
        endHour: 16,
        demandMultiplier: 1.0,
        fareMultiplier: 1.0,
        unpleasantChanceMultiplier: 1.0
      },
      {
        id: 'evening_peak',
        label: 'Вечерний пик',
        startHour: 17,
        endHour: 19,
        demandMultiplier: 2.0,
        fareMultiplier: 1.0,
        unpleasantChanceMultiplier: 1.0
      },
      {
        id: 'evening',
        label: 'Вечер',
        startHour: 20,
        endHour: 23,
        demandMultiplier: 1.2,
        fareMultiplier: 1.0,
        unpleasantChanceMultiplier: 1.2
      }
    ]),
    SEASONS: Object.freeze([
      {
        id: 'spring',
        index: 0,
        name: 'Весна',
        icon: '🌱',
        dirtMultiplier: 1.3,
        fuelMultiplier: 1.0,
        tireWearMultiplier: 1.0,
        demandMultiplier: 1.0,
        distanceMultiplier: 1.0,
        requiresWinterTires: false,
        groundColorDay: '#5d8a4e',
        groundColorNight: '#1f3322',
        accentColor: '#7bc96f'
      },
      {
        id: 'summer',
        index: 1,
        name: 'Лето',
        icon: '☀️',
        dirtMultiplier: 1.3,
        fuelMultiplier: 1.0,
        tireWearMultiplier: 1.0,
        demandMultiplier: 0.9,
        distanceMultiplier: 0.72, // много коротких поездок
        requiresWinterTires: false,
        groundColorDay: '#689f38',
        groundColorNight: '#21361b',
        accentColor: '#ffd54f'
      },
      {
        id: 'autumn',
        index: 2,
        name: 'Осень',
        icon: '🍂',
        dirtMultiplier: 1.5,
        fuelMultiplier: 1.0,
        tireWearMultiplier: 1.0,
        demandMultiplier: 1.1,
        distanceMultiplier: 1.0,
        requiresWinterTires: false,
        groundColorDay: '#8d6e3f',
        groundColorNight: '#2e2418',
        accentColor: '#ff9800'
      },
      {
        id: 'winter',
        index: 3,
        name: 'Зима',
        icon: '❄️',
        dirtMultiplier: 1.15,
        fuelMultiplier: 1.2,
        tireWearMultiplier: 2.0,
        demandMultiplier: 1.4,
        distanceMultiplier: 1.0,
        requiresWinterTires: true,
        groundColorDay: '#dce7ef',
        groundColorNight: '#344459',
        accentColor: '#81d4fa'
      }
    ]),
    // Ключевые точки неба и освещения по часам (для плавной интерполяции Canvas)
    SKY_KEYFRAMES: Object.freeze([
      { hour: 0, skyTop: '#0b1026', skyBottom: '#162244', ambientAlpha: 0.52, streetLights: true },
      { hour: 5, skyTop: '#162044', skyBottom: '#39466e', ambientAlpha: 0.38, streetLights: true },
      { hour: 7, skyTop: '#4a6fa5', skyBottom: '#f4a261', ambientAlpha: 0.12, streetLights: false },
      { hour: 12, skyTop: '#3a86ff', skyBottom: '#8ecae6', ambientAlpha: 0.0, streetLights: false },
      { hour: 18, skyTop: '#3d5a80', skyBottom: '#ee6c4d', ambientAlpha: 0.15, streetLights: false },
      { hour: 21, skyTop: '#141e3c', skyBottom: '#2b3a67', ambientAlpha: 0.42, streetLights: true },
      { hour: 24, skyTop: '#0b1026', skyBottom: '#162244', ambientAlpha: 0.52, streetLights: true }
    ])
  }),

  // Автомобили и износ
  CARS: Object.freeze({
    CLASSES: Object.freeze({
      economy: {
        id: 'economy',
        name: 'Эконом',
        basePrice: 600000,
        dailyUpkeep: 300,
        fuelPerKm: 0.28, // % бака на км (~350 км на полном баке)
        wearEnginePerKm: 0.13,
        wearSuspensionPerKm: 0.16,
        wearTiresPerKm: 0.12,
        dirtPerKm: 0.42,
        color: '#f4b400'
      },
      comfort: {
        id: 'comfort',
        name: 'Комфорт',
        basePrice: 1400000,
        dailyUpkeep: 600,
        fuelPerKm: 0.31,
        wearEnginePerKm: 0.11,
        wearSuspensionPerKm: 0.13,
        wearTiresPerKm: 0.11,
        dirtPerKm: 0.36,
        color: '#eceff1'
      },
      business: {
        id: 'business',
        name: 'Бизнес',
        basePrice: 3000000,
        dailyUpkeep: 1200,
        fuelPerKm: 0.36,
        wearEnginePerKm: 0.09,
        wearSuspensionPerKm: 0.11,
        wearTiresPerKm: 0.10,
        dirtPerKm: 0.30,
        color: '#263238'
      }
    }),
    CATALOG: Object.freeze([
      { key: 'econ_logan', name: 'Рено Логан', carClass: 'economy', price: 480000 },
      { key: 'econ_sedan_old', name: 'Лада Гранта', carClass: 'economy', price: 580000 },
      { key: 'econ_polo', name: 'Фольксваген Поло', carClass: 'economy', price: 620000 },
      { key: 'econ_solaris', name: 'Хёндэ Солярис', carClass: 'economy', price: 650000 },
      { key: 'comf_octavia', name: 'Шкода Октавия', carClass: 'comfort', price: 1350000 },
      { key: 'comf_camry', name: 'Тойота Камри', carClass: 'comfort', price: 1480000 },
      { key: 'comf_k5', name: 'Киа К5', carClass: 'comfort', price: 1420000 },
      { key: 'biz_eclass', name: 'Мерседес E-Класс', carClass: 'business', price: 2950000 },
      { key: 'biz_bmw5', name: 'БМВ 5-серии', carClass: 'business', price: 3100000 },
      { key: 'biz_genesis', name: 'Генезис G80', carClass: 'business', price: 3000000 }
    ]),
    USED_MARKET: Object.freeze({
      OFFERS_COUNT: 4,
      REFRESH_HOURS: 12, // обновление рынка каждые 12 игровых часов
      DISCOUNT_MIN: 0.35, // дешевле на 35–60%
      DISCOUNT_MAX: 0.60,
      INITIAL_WEAR_MIN: 25, // начальный износ 25–70% (исправность 30–75%)
      INITIAL_WEAR_MAX: 70,
      MILEAGE_MIN: 45000,
      MILEAGE_MAX: 195000,
      HIDDEN_DEFECT_CHANCE: 0.25,
      HIDDEN_DEFECT_BREAKDOWN_PER_GAME_HOUR: 0.02
    }),
    THRESHOLDS: Object.freeze({
      DIRTY_PENALTY_MILD: 40, // cleanliness < 40%
      DIRTY_PENALTY_SEVERE: 20, // cleanliness < 20%
      ENGINE_PENALTY_CONDITION: 30, // engine < 30%
      BREAKDOWN_RISK_START_CONDITION: 45, // ниже 45% растёт шанс поломки в поездке
      BASE_LOW_CONDITION_BREAKDOWN_PER_HOUR: 0.06,
      WINTER_NO_WINTER_TIRES_EXTRA_BREAKDOWN: 0.05,
      WRONG_SEASON_TIRE_WEAR_MULTIPLIER: 1.8,
      SUMMER_TIRES_OPTIMAL_WEAR_MULTIPLIER: 0.85,
      COMFORT_PLUS_MIN_CONDITION: 65,
      COMFORT_PLUS_MIN_CLEANLINESS: 60
    }),
    TIRES: Object.freeze({
      allseason: { id: 'allseason', name: 'Всесезонные' },
      winter: { id: 'winter', name: 'Зимние (шипы)' },
      summer: { id: 'summer', name: 'Летние' }
    }),
    DEPRECIATION_FACTOR_FOR_VALUATION: 0.75
  }),

  // Услуги подрядчиков (базовые цены и базовое время в реальных секундах)
  SERVICES: Object.freeze({
    refuel: {
      id: 'refuel',
      name: 'Заправка',
      baseCostFull: 2500, // пропорционально недостающему топливу (до полного = 2500 ₽)
      minCost: 150,
      baseDurationSec: 15,
      buildingType: 'gas_station'
    },
    wash: {
      id: 'wash',
      name: 'Мойка',
      baseCost: 600,
      baseDurationSec: 20,
      buildingType: 'car_wash'
    },
    maintenance: {
      id: 'maintenance',
      name: 'Плановое ТО',
      baseCost: 4000,
      baseDurationSec: 45,
      buildingType: 'workshop'
    },
    repair: {
      id: 'repair',
      name: 'Капремонт (аварийный)',
      baseCost: 12000, // ровно в 3 раза дороже планового ТО
      baseDurationSec: 90,
      buildingType: 'workshop'
    },
    tire_change: {
      id: 'tire_change',
      name: 'Смена шин',
      baseCost: 3000,
      tireSetCost: 18000,
      baseDurationSec: 30,
      buildingType: 'tire_shop'
    },
    CONTRACTOR_TIME_MULTIPLIER: 2.0 // без своего здания услуга длится в 2 раза дольше
  }),

  // Водители
  DRIVERS: Object.freeze({
    CANDIDATES_POOL_SIZE: 4,
    CANDIDATES_REFRESH_HOURS: 8,
    HIRE_COST_PER_SKILL: 2000, // 2000 ₽ × skill
    BASE_HOURLY_SALARY: 18, // сбалансированная почасовая ставка (оставляет ~60% маржи парку)
    SALARY_PER_STAT_POINT: 5, // надбавка за сумму характеристик
    STAMINA_HOURS_MIN: 8,
    STAMINA_HOURS_MAX: 12,
    MANDATORY_REST_HOURS: 4,
    LOW_STAMINA_THRESHOLD_RATIO: 0.2, // stamina < 20%
    SKILL_WEAR_REDUCTION_PER_STAR: 0.09, // skill 1..5 снижает износ до ~36%
    SPEED_DURATION_BONUS_PER_STAR: 0.07, // speed 1..5 ускоряет поездку
    FIRST_NAMES: Object.freeze([
      'Алексей', 'Дмитрий', 'Сергей', 'Руслан', 'Андрей', 'Максим',
      'Тимур', 'Павел', 'Виктор', 'Николай', 'Артём', 'Ильдар',
      'Михаил', 'Евгений', 'Денис', 'Роман', 'Олег', 'Марат'
    ]),
    LAST_NAMES: Object.freeze([
      'Иванов', 'Петров', 'Смирнов', 'Кузнецов', 'Соколов', 'Морозов',
      'Волков', 'Ахметов', 'Новиков', 'Фёдоров', 'Орлов', 'Тарасов',
      'Белов', 'Комаров', 'Киселёв', 'Макаров', 'Захаров', 'Калинин'
    ])
  }),

  // Заказы и оценки
  ORDERS: Object.freeze({
    MAX_QUEUE_SIZE: 6,
    ORDER_TTL_SEC: 90,
    SPAWN_INTERVAL_MIN_SEC: 6,
    SPAWN_INTERVAL_MAX_SEC: 14,
    REAL_SEC_PER_KM: 2.5,
    BASE_UNPLEASANT_CHANCE: 0.06,
    CLASSES: Object.freeze({
      economy: {
        id: 'economy',
        name: 'Эконом',
        baseFarePerKm: 22,
        minKm: 3,
        maxKm: 9,
        allowedCarClasses: ['economy'],
        weight: 0.50
      },
      comfort: {
        id: 'comfort',
        name: 'Комфорт',
        baseFarePerKm: 35,
        minKm: 5,
        maxKm: 14,
        allowedCarClasses: ['comfort'],
        weight: 0.26
      },
      comfort_plus: {
        id: 'comfort_plus',
        name: 'Комфорт+',
        baseFarePerKm: 44,
        minKm: 6,
        maxKm: 16,
        allowedCarClasses: ['comfort', 'business'],
        weight: 0.12
      },
      business: {
        id: 'business',
        name: 'Бизнес',
        baseFarePerKm: 60,
        minKm: 8,
        maxKm: 22,
        allowedCarClasses: ['business'],
        weight: 0.12
      }
    }),
    STREETS_FROM: Object.freeze([
      'ул. Ленина, 14', 'пр. Мира, 42', 'ЖД Вокзал', 'ТЦ «Галерея»',
      'ул. Садовая, 8', 'БЦ «Высота»', 'Аэропорт', 'ул. Гагарина, 55',
      'Парк Горького', 'м. Центральная', 'ул. Пушкина, 19', 'Набережная, 3'
    ]),
    STREETS_TO: Object.freeze([
      'ул. Советская, 71', 'ЖК «Рассвет»', 'Технопарк', 'ул. Кирова, 27',
      'ТРЦ «Мегаполис»', 'Аэропорт', 'Отель «Гранд»', 'ул. Чехова, 11',
      'Вокзал-Южный', 'Стадион «Арена»', 'ул. Лесная, 9', 'просп. Победы, 88'
    ]),
    RATING: Object.freeze({
      BASE_SCORE: 5.0,
      PENALTY_BREAKDOWN: 1.5,
      MAX_SCORE_ON_BREAKDOWN: 2.0,
      PENALTY_DIRTY_MILD: 0.6,
      PENALTY_DIRTY_SEVERE: 1.2,
      PENALTY_LOW_ENGINE: 0.4,
      PENALTY_WRONG_SEASON_TIRES: 0.4,
      PENALTY_WINTER_WITHOUT_WINTER_TIRES: 0.8,
      POLITENESS_FACTOR: 0.3, // +0.3 × (politeness - 3) / 2
      PENALTY_TIRED_DRIVER: 0.5,
      PENALTY_NIGHT_UNPLEASANT: 1.0,
      NOISE_AMPLITUDE: 0.2,
      MIN_SCORE: 1.0,
      MAX_SCORE: 5.0,

      // Множители и пороги рейтинга парка
      FARE_MULT_MIN: 0.8,
      FARE_MULT_MAX: 1.2,
      DEMAND_FACTOR_MIN: 0.15,
      DEMAND_FACTOR_MAX: 1.3,
      VIP_THRESHOLD: 4.8,
      VIP_CHANCE: 0.28,
      VIP_FARE_MULTIPLIER: 1.8,
      LOW_RATING_THRESHOLD: 3.5,
      LOW_RATING_BLOCK_CHANCE: 0.4, // блокирует 40% заказов
      CRITICAL_RATING_THRESHOLD: 3.0,
      AGGREGATOR_BAN_DURATION_SEC: 60,
      AGGREGATOR_POST_BAN_COOLDOWN_SEC: 120
    })
  }),

  // Здания территории (8 фиксированных слотов)
  BUILDINGS: Object.freeze({
    MAX_LEVEL: 3,
    LEVEL_DISCOUNTS: Object.freeze({
      1: 0.50, // вдвое дешевле (скидка 50%)
      2: 0.60, // скидка 60%
      3: 0.70  // скидка 70%
    }),
    LEVEL_SPEED_MULTIPLIERS: Object.freeze({
      1: 1.0,  // штатная скорость своего здания (в 2 раза быстрее подрядчика)
      2: 1.1,
      3: 1.2   // +20% скорости услуги на 3 уровне
    }),
    UPGRADE_COST_FACTORS: Object.freeze({
      2: 0.60, // Уровень 2 стоит 60% базовой цены
      3: 1.00  // Уровень 3 стоит 100% базовой цены
    }),
    TYPES: Object.freeze({
      tire_shop: {
        id: 'tire_shop',
        name: 'Шиномонтаж',
        icon: '🛞',
        baseCost: 120000,
        buildDurationSec: 30,
        color: '#546e7a',
        description: 'Смена и ремонт шин дешевле, зимний комплект покупается 1 раз для всего парка.'
      },
      car_wash: {
        id: 'car_wash',
        name: 'Автомойка',
        icon: '🚿',
        baseCost: 150000,
        buildDurationSec: 35,
        color: '#039be5',
        description: 'Собственный бокс мойки: дешевле и в 2+ раза быстрее подрядчика.'
      },
      driver_cafe: {
        id: 'driver_cafe',
        name: 'Кафе для водителей',
        icon: '☕',
        baseCost: 200000,
        buildDurationSec: 40,
        color: '#fb8c00',
        description: 'Отдых водителей быстрее ×2, зарплатные ожидания −10% (до −16% на 3 ур.).'
      },
      gas_station: {
        id: 'gas_station',
        name: 'Заправка',
        icon: '⛽',
        baseCost: 250000,
        buildDurationSec: 45,
        color: '#e53935',
        description: 'Своя ТРК на территории: топливо дешевле, заправка в 2+ раза быстрее.'
      },
      workshop: {
        id: 'workshop',
        name: 'Автомастерская',
        icon: '🔧',
        baseCost: 350000,
        buildDurationSec: 55,
        color: '#43a047',
        description: 'ТО и капремонт дешевле и быстрее, скрытые дефекты б/у авто видны сразу бесплатно.'
      }
    }),
    CAFE_SALARY_DISCOUNT_BY_LEVEL: Object.freeze({
      1: 0.10,
      2: 0.13,
      3: 0.16
    }),
    CAFE_REST_SPEED_BY_LEVEL: Object.freeze({
      1: 2.0,
      2: 2.25,
      3: 2.5
    })
  }),

  // Экономика и штрафы
  ECONOMY: Object.freeze({
    UNPAID_UPKEEP_RATING_PENALTY: 0.05, // −0.05 за каждый день просрочки upkeep
    BUILDING_RESALE_VALUATION_FACTOR: 0.85,
    DEMOLISH_REFUND_FACTOR: 0.40
  }),

  // Ежедневные задания, серия входов, реклама, престиж, достижения
  PROGRESSION: Object.freeze({
    DAILY_TASKS_PER_DAY: 3,
    DAILY_TASK_TEMPLATES: Object.freeze([
      { type: 'complete_orders', title: 'Выполнить заказы', targets: [4, 7, 12], baseReward: 4500 },
      { type: 'wash_cars', title: 'Помыть автомобили', targets: [2, 3, 5], baseReward: 3200 },
      { type: 'earn_money', title: 'Заработать выручку', targets: [1500, 4500, 12000], baseReward: 5500 },
      { type: 'refuel_cars', title: 'Заправить машины', targets: [2, 4, 6], baseReward: 3800 },
      { type: 'high_rating_trips', title: 'Поездки с оценкой 4.8+', targets: [3, 5, 8], baseReward: 5000 }
    ]),
    LOGIN_REWARDS_7_DAYS: Object.freeze([
      1500, 2500, 4000, 6000, 9000, 14000, 25000
    ]),
    REWARDED_AD: Object.freeze({
      REVENUE_MULTIPLIER: 2.0,
      REVENUE_BOOST_DURATION_MS: 600000, // 10 реальных минут
      BUILD_SPEEDUP_FACTOR: 0.50 // сокращает оставшееся время стройки на 50%
    }),
    PRESTIGE: Object.freeze({
      MIN_PARK_VALUATION: 10000000, // 10 000 000 ₽
      REVENUE_BONUS_PER_POINT: 0.10, // +10% за очко престижа
      VALUATION_DIVISOR: 10000000 // очки за престиж = floor(valuation / 10 млн), минимум 1
    }),
    ACHIEVEMENTS: Object.freeze([
      { id: 'first_trip', title: 'Первый рейс', desc: 'Выполните первый заказ на линии.', reward: 500 },
      { id: 'first_driver', title: 'Работодатель', desc: 'Наймите первого водителя в штат.', reward: 1500 },
      { id: 'fleet_3', title: 'Малый таксопарк', desc: 'Соберите автопарк из 3 машин.', reward: 5000 },
      { id: 'fleet_8', title: 'Серьёзный игрок', desc: 'Расширьте автопарк до 8 машин.', reward: 20000 },
      { id: 'comfort_owner', title: 'Переход в Комфорт', desc: 'Купите автомобиль класса «Комфорт».', reward: 10000 },
      { id: 'business_owner', title: 'Бизнес-кортеж', desc: 'Купите автомобиль класса «Бизнес».', reward: 35000 },
      { id: 'first_building', title: 'Своя база', desc: 'Постройте первое здание на территории.', reward: 8000 },
      { id: 'full_territory', title: 'Индустриальный гигант', desc: 'Застройте все 8 слотов территории.', reward: 50000 },
      { id: 'vip_unlocked', title: 'Безупречный сервис', desc: 'Достигните рейтинга 4.80 после 15+ поездок и откройте VIP.', reward: 12000 },
      { id: 'winter_survivor', title: 'Сезон гололёда', desc: 'Отработайте первый зимний заказ на зимней резине.', reward: 6000 },
      { id: 'trips_100', title: 'Сотня маршрутов', desc: 'Успешно завершите 100 заказов.', reward: 15000 },
      { id: 'millionaire', title: 'Первый миллион', desc: 'Накопите 1 000 000 ₽ на счёте или в оценке парка.', reward: 25000 },
      { id: 'streak_7', title: 'Неделя у руля', desc: 'Получите награду за 7-й день серии входов.', reward: 15000 },
      { id: 'first_prestige', title: 'Франшиза федерального уровня', desc: 'Совершите первый престиж при стоимости парка ≥ 10 млн ₽.', reward: 0 }
    ])
  }),

  // Скриптованное обучение (5 шагов)
  TUTORIAL: Object.freeze({
    STEPS: Object.freeze([
      {
        index: 0,
        id: 'refuel_car',
        title: 'Шаг 1/5: Заправьте машину',
        hint: 'В баке всего 50% топлива. Откройте «Гараж» и отправьте вашу Ладу Гранту на заправку.',
        targetTab: 'garage'
      },
      {
        index: 1,
        id: 'wash_car',
        title: 'Шаг 2/5: Помойте кузов',
        hint: 'Чистая машина — залог оценки 5★. Дождитесь окончания заправки и нажмите «Помыть» в Гараже.',
        targetTab: 'garage'
      },
      {
        index: 2,
        id: 'go_online',
        title: 'Шаг 3/5: Выйдите на линию сами',
        hint: 'Пока в штате нет водителей, нажмите «Выйти на линию» на своей машине, чтобы сесть за руль.',
        targetTab: 'garage'
      },
      {
        index: 3,
        id: 'complete_first_order',
        title: 'Шаг 4/5: Выполните первый заказ',
        hint: 'Откройте вкладку «Заказы», возьмите подходящий заказ класса «Эконом» и дождитесь завершения поездки.',
        targetTab: 'orders'
      },
      {
        index: 4,
        id: 'hire_first_driver',
        title: 'Шаг 5/5: Наймите первого водителя',
        hint: 'Откройте вкладку «Водители» и наймите кандидата, чтобы машины зарабатывали деньги автоматически!',
        targetTab: 'drivers'
      }
    ])
  })
});
