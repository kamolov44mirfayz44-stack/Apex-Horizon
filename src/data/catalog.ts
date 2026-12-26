import {
  CarSpec,
  CarTuning,
  CareerLevel,
  ComputedCarStats,
  PlayerProfile,
  RimStyle,
  SpoilerStyle,
  TournamentSpec,
  TrackId,
  TrackSpec,
} from '../types/game.ts';

export const PAINT_SWATCHES: Array<{ name: string; hex: string; accent: string }> = [
  { name: 'Amber Olov', hex: '#F59E0B', accent: '#111827' },
  { name: 'Corsa Qizil', hex: '#DC2626', accent: '#F8FAFC' },
  { name: 'Kobalt Ko\'k', hex: '#2563EB', accent: '#F59E0B' },
  { name: 'Zumrad Yashil', hex: '#059669', accent: '#FDE047' },
  { name: 'Obsidian Qora', hex: '#181A20', accent: '#EF4444' },
  { name: 'Titan Kumush', hex: '#94A3B8', accent: '#0F172A' },
  { name: 'Marvarid Oq', hex: '#F1F5F9', accent: '#DC2626' },
  { name: 'Mis Bronza', hex: '#B45309', accent: '#FEF3C7' },
  { name: 'Okean Moviy', hex: '#0891B2', accent: '#F8FAFC' },
  { name: 'Grafite Kulrang', hex: '#334155', accent: '#38BDF8' },
  { name: 'Quyosh Sariq', hex: '#EAB308', accent: '#09090B' },
  { name: 'Bordo Metallik', hex: '#881337', accent: '#FBBF24' },
];

export const RIM_OPTIONS: Array<{ id: RimStyle; name: string; cost: number }> = [
  { id: 'five_spoke', name: '5-Spoke Sport', cost: 0 },
  { id: 'split_y', name: 'Split-Y Forged', cost: 3500 },
  { id: 'mesh_gold', name: 'BBS Gold Mesh', cost: 5500 },
  { id: 'turbine', name: 'Aero Turbine', cost: 7200 },
  { id: 'aero_carbon', name: 'Carbon Monoblock', cost: 11000 },
];

export const SPOILER_OPTIONS: Array<{ id: SpoilerStyle; name: string; cost: number; handlingBonus: number }> = [
  { id: 'none', name: 'Standart (Zavod)', cost: 0, handlingBonus: 0 },
  { id: 'lip', name: 'Sport Ducktail', cost: 2500, handlingBonus: 2 },
  { id: 'street', name: 'Street Wing', cost: 5000, handlingBonus: 4 },
  { id: 'gt_carbon', name: 'GT3 Carbon Wing', cost: 9500, handlingBonus: 7 },
];

export const NITRO_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Plazma Moviy', hex: '#38BDF8' },
  { name: 'Olovli Amber', hex: '#F97316' },
  { name: 'Kislotali Yashil', hex: '#4ADE80' },
  { name: 'Rubin Qizil', hex: '#F43F5E' },
  { name: 'Sof Oq Plazma', hex: '#E2E8F0' },
];

export const CARS: CarSpec[] = [
  {
    id: 'apex_s200',
    name: 'Apex S200 Street',
    subtitle: 'Yengil orqa uzatmali sport kupe',
    carClass: 'Sport',
    price: 0,
    unlockLevel: 1,
    baseTopSpeedKmh: 245,
    baseAcceleration: 56,
    baseHandling: 62,
    baseNitro: 55,
    bodyStyle: 'coupe',
    defaultColor: '#2563EB',
    dimensions: { width: 1.92, height: 1.24, length: 4.38, cabinScale: 0.56 },
  },
  {
    id: 'turon_v8',
    name: 'Turon V8 Muscle',
    subtitle: 'Katta hajmli V8 dvigatelli drift kupe',
    carClass: 'Muscle',
    price: 24000,
    unlockLevel: 6,
    baseTopSpeedKmh: 274,
    baseAcceleration: 66,
    baseHandling: 58,
    baseNitro: 65,
    bodyStyle: 'muscle',
    defaultColor: '#DC2626',
    dimensions: { width: 2.02, height: 1.28, length: 4.65, cabinScale: 0.55 },
  },
  {
    id: 'korsar_rs',
    name: 'Korsar RS Turbo',
    subtitle: '4x4 to\'liq uzatmali ralli va ko\'cha yirtqichi',
    carClass: 'Rally',
    price: 52000,
    unlockLevel: 16,
    baseTopSpeedKmh: 296,
    baseAcceleration: 74,
    baseHandling: 76,
    baseNitro: 70,
    bodyStyle: 'rally',
    defaultColor: '#EAB308',
    dimensions: { width: 1.98, height: 1.30, length: 4.42, cabinScale: 0.60 },
  },
  {
    id: 'samarkand_gt3',
    name: 'Samarkand GT3',
    subtitle: 'Keng kuzovli aerodinamik poyga bolidi',
    carClass: 'GT3',
    price: 96000,
    unlockLevel: 28,
    baseTopSpeedKmh: 325,
    baseAcceleration: 80,
    baseHandling: 84,
    baseNitro: 76,
    bodyStyle: 'gt3',
    defaultColor: '#F59E0B',
    dimensions: { width: 2.08, height: 1.16, length: 4.68, cabinScale: 0.52 },
  },
  {
    id: 'mirage_v10',
    name: 'Mirage V10 Spyder',
    subtitle: 'O\'rta dvigatelli italyan uslubidagi superkar',
    carClass: 'Hyper',
    price: 158000,
    unlockLevel: 42,
    baseTopSpeedKmh: 352,
    baseAcceleration: 86,
    baseHandling: 85,
    baseNitro: 82,
    bodyStyle: 'hyper',
    defaultColor: '#F1F5F9',
    dimensions: { width: 2.06, height: 1.12, length: 4.58, cabinScale: 0.50 },
  },
  {
    id: 'buran_hyperx',
    name: 'Buran Hyper-X',
    subtitle: '1400 ot kuchili gibrid giperkar',
    carClass: 'Hyper',
    price: 245000,
    unlockLevel: 58,
    baseTopSpeedKmh: 378,
    baseAcceleration: 91,
    baseHandling: 89,
    baseNitro: 90,
    bodyStyle: 'hyper',
    defaultColor: '#059669',
    dimensions: { width: 2.10, height: 1.09, length: 4.72, cabinScale: 0.48 },
  },
  {
    id: 'titan_fzero',
    name: 'Titan F-Zero GP',
    subtitle: 'Ochiq g\'ildirakli va karbon diffuzorli trek prototipi',
    carClass: 'Prototype',
    price: 365000,
    unlockLevel: 72,
    baseTopSpeedKmh: 402,
    baseAcceleration: 95,
    baseHandling: 96,
    baseNitro: 92,
    bodyStyle: 'formula',
    defaultColor: '#181A20',
    dimensions: { width: 2.14, height: 1.02, length: 4.92, cabinScale: 0.44 },
  },
  {
    id: 'sovereign_omega',
    name: 'Sovereign Omega 100',
    subtitle: 'Level 85+ elitalar uchun eng tezkor afsonaviy prototip',
    carClass: 'Prototype',
    price: 540000,
    unlockLevel: 85,
    baseTopSpeedKmh: 428,
    baseAcceleration: 99,
    baseHandling: 98,
    baseNitro: 99,
    bodyStyle: 'formula',
    defaultColor: '#881337',
    dimensions: { width: 2.16, height: 1.00, length: 4.98, cabinScale: 0.43 },
  },
];

export const TRACKS: TrackSpec[] = [
  {
    id: 'grand_circuit',
    name: 'Silk Road Grand Prix',
    subtitle: 'Quyoshli xalqaro avtodrom · Keng burilishlar va tezkor sektorlar',
    environment: 'day_circuit',
    lengthKm: 2.8,
    roadWidth: 22,
    difficulty: 'Oson',
    skyColor: '#87CEEB',
    fogColor: '#B8DCF0',
    fogDensity: 0.0011,
    ambientSky: '#BAE6FD',
    ambientGround: '#3F6212',
    sunColor: '#FFF7ED',
    sunIntensity: 2.2,
    isNight: false,
    controlPoints: [
      [0, 0, 0],
      [0, 0, -140],
      [55, 2, -260],
      [180, 4, -295],
      [300, 1, -230],
      [330, 0, -100],
      [255, 0, -25],
      [245, 3, 95],
      [310, 2, 215],
      [215, 0, 305],
      [95, 0, 265],
      [35, 1, 165],
      [-45, 0, 145],
      [-55, 0, 55],
    ],
  },
  {
    id: 'night_city',
    name: 'Toshkent Neon Highway',
    subtitle: 'Tungi megapolis magistrali · Yoritilgan ko\'priklar va 350+ km/h to\'g\'ri yo\'llar',
    environment: 'night_city',
    lengthKm: 3.3,
    roadWidth: 23,
    difficulty: 'O\'rtacha',
    skyColor: '#070B16',
    fogColor: '#0A1022',
    fogDensity: 0.0014,
    ambientSky: '#38BDF8',
    ambientGround: '#1E293B',
    sunColor: '#93C5FD',
    sunIntensity: 1.15,
    isNight: true,
    controlPoints: [
      [0, 0, 0],
      [0, 0, -180],
      [20, 4, -330],
      [150, 6, -380],
      [290, 2, -320],
      [360, 0, -170],
      [350, 0, 15],
      [270, 5, 140],
      [295, 3, 275],
      [180, 0, 350],
      [40, 0, 315],
      [-60, 2, 220],
      [-70, 0, 95],
    ],
  },
  {
    id: 'canyon_drift',
    name: 'Chimgan Canyon Drift',
    subtitle: 'Tog\' kanyoni serpantinasi · O\'tkir drift burchaklari va balandlik',
    environment: 'canyon',
    lengthKm: 2.7,
    roadWidth: 20,
    difficulty: 'Qiyin',
    skyColor: '#FDBA74',
    fogColor: '#FED7AA',
    fogDensity: 0.0013,
    ambientSky: '#FED7AA',
    ambientGround: '#7C2D12',
    sunColor: '#FFEDD5',
    sunIntensity: 2.35,
    isNight: false,
    controlPoints: [
      [0, 0, 0],
      [-20, 3, -135],
      [60, 9, -235],
      [185, 13, -245],
      [260, 8, -145],
      [175, 4, -65],
      [240, 2, 45],
      [310, 7, 155],
      [220, 10, 265],
      [95, 5, 240],
      [30, 1, 145],
      [-65, 2, 175],
      [-95, 0, 75],
    ],
  },
  {
    id: 'desert_mega',
    name: 'Qizilqum Mega Endurance',
    subtitle: '18 mashinali katta poyga trassasi · Ultra keng 26m asfalt',
    environment: 'desert',
    lengthKm: 3.8,
    roadWidth: 26,
    difficulty: 'O\'rtacha',
    skyColor: '#FDE68A',
    fogColor: '#FEF3C7',
    fogDensity: 0.0009,
    ambientSky: '#FEF3C7',
    ambientGround: '#B45309',
    sunColor: '#FFFBEB',
    sunIntensity: 2.4,
    isNight: false,
    controlPoints: [
      [0, 0, 0],
      [0, 0, -210],
      [95, 3, -380],
      [265, 5, -420],
      [420, 2, -310],
      [450, 0, -110],
      [380, 0, 70],
      [410, 4, 240],
      [285, 2, 375],
      [115, 0, 390],
      [-35, 1, 290],
      [-95, 0, 140],
    ],
  },
  {
    id: 'alpine_apex',
    name: 'Pamir Apex Summit',
    subtitle: 'Ekspert dovon trassasi · Tez shikanalar va sovuq tog\' muhiti',
    environment: 'alpine',
    lengthKm: 3.1,
    roadWidth: 21,
    difficulty: 'Ekspert',
    skyColor: '#93C5FD',
    fogColor: '#DBEAFE',
    fogDensity: 0.0014,
    ambientSky: '#E0F2FE',
    ambientGround: '#475569',
    sunColor: '#F8FAFC',
    sunIntensity: 2.1,
    isNight: false,
    controlPoints: [
      [0, 0, 0],
      [15, 5, -155],
      [-65, 11, -270],
      [45, 16, -355],
      [205, 12, -325],
      [300, 6, -210],
      [215, 3, -115],
      [285, 5, 15],
      [345, 9, 145],
      [245, 6, 275],
      [115, 2, 235],
      [40, 0, 150],
      [-55, 1, 110],
    ],
  },
  {
    id: 'mountain_climb',
    name: 'Chimgan Cho\'qqisi (Tog\' Yo\'li)',
    subtitle: 'Yakka tog\' ko\'tarilishi · Yuk tashish, GAI radarlari (100 km/h) va 115m balandlik',
    environment: 'alpine',
    isPointToPoint: true,
    lengthKm: 2.9,
    roadWidth: 16,
    difficulty: 'Qiyin',
    skyColor: '#7DD3FC',
    fogColor: '#BAE6FD',
    fogDensity: 0.00085,
    ambientSky: '#E0F2FE',
    ambientGround: '#334155',
    sunColor: '#FFFBEB',
    sunIntensity: 2.35,
    isNight: false,
    controlPoints: [
      [0, 0, 0],
      [0, 4, -140],
      [75, 14, -260],
      [220, 26, -300],
      [360, 38, -220],
      [450, 52, -320],
      [420, 66, -470],
      [270, 80, -540],
      [140, 94, -470],
      [60, 105, -580],
      [140, 112, -710],
      [280, 115, -750],
    ],
  },
];

export const TRACK_MAP: Record<TrackId, TrackSpec> = TRACKS.reduce((acc, t) => {
  acc[t.id] = t;
  return acc;
}, {} as Record<TrackId, TrackSpec>);

export function createDefaultTuning(car: CarSpec): CarTuning {
  return {
    engineLevel: 1,
    turboLevel: 1,
    tiresLevel: 1,
    gearboxLevel: 1,
    brakesLevel: 1,
    paintColor: car.defaultColor,
    accentColor: '#F59E0B',
    rimStyle: 'five_spoke',
    spoilerStyle: car.bodyStyle === 'gt3' || car.bodyStyle === 'formula' ? 'gt_carbon' : 'none',
    liveryStripe: car.bodyStyle === 'gt3' || car.bodyStyle === 'muscle',
    nitroColor: '#38BDF8',
  };
}

export function computeCarStats(car: CarSpec, tuning: CarTuning): ComputedCarStats {
  const spoilerBonus = SPOILER_OPTIONS.find((s) => s.id === tuning.spoilerStyle)?.handlingBonus ?? 0;
  const topSpeedKmh = Math.round(
    car.baseTopSpeedKmh + (tuning.engineLevel - 1) * 14 + (tuning.gearboxLevel - 1) * 7
  );
  const acceleration = Math.min(
    100,
    Math.round(car.baseAcceleration + (tuning.engineLevel - 1) * 4.5 + (tuning.gearboxLevel - 1) * 3.5)
  );
  const handling = Math.min(
    100,
    Math.round(car.baseHandling + (tuning.tiresLevel - 1) * 5 + spoilerBonus * 0.7)
  );
  const nitroPower = Math.min(100, Math.round(car.baseNitro + (tuning.turboLevel - 1) * 6));
  const braking = Math.min(100, Math.round(58 + (tuning.brakesLevel - 1) * 8 + (tuning.tiresLevel - 1) * 2));
  const rating = Math.round(
    (topSpeedKmh / 4.6) * 0.32 + acceleration * 0.28 + handling * 0.24 + nitroPower * 0.16
  );
  return { topSpeedKmh, acceleration, handling, nitroPower, braking, rating };
}

export function getUpgradeCost(currentLevel: number, carPrice: number): number {
  const base = Math.max(1800, Math.round(carPrice * 0.055));
  return Math.round(base * Math.pow(1.45, currentLevel - 1));
}

export function getXpForNextLevel(level: number): number {
  return Math.round(450 + level * 140 + Math.pow(level, 1.35) * 18);
}

const TIER_NAMES = [
  'Havaskor Liga',
  'Ko\'cha Chempionati',
  'GT Ustalar Seriyasi',
  'Superkar Elitasi',
  'Apex Afsonasi',
];

const TRACK_ROTATION: TrackId[] = [
  'grand_circuit',
  'night_city',
  'canyon_drift',
  'desert_mega',
  'alpine_apex',
];

export const CAREER_LEVELS: CareerLevel[] = Array.from({ length: 100 }, (_, idx) => {
  const level = idx + 1;
  const tierIndex = Math.min(4, Math.floor((level - 1) / 20));
  const isBoss = level % 10 === 0;
  const trackId = isBoss
    ? level % 20 === 0
      ? 'desert_mega'
      : 'night_city'
    : TRACK_ROTATION[(idx + tierIndex) % TRACK_ROTATION.length];

  const baseRivals = Math.min(17, 4 + Math.floor(level / 7) + (isBoss ? 3 : 0));
  const laps = level <= 15 ? 1 : level <= 55 ? 2 : isBoss ? 4 : 3;
  const aiSkill = Number((0.62 + (level / 100) * 0.54 + (isBoss ? 0.04 : 0)).toFixed(2));
  const rewardCredits = Math.round((2500 + level * 1150) * (isBoss ? 1.8 : 1));
  const rewardXp = Math.round((320 + level * 95) * (isBoss ? 1.65 : 1));
  const recommendedRating = Math.min(99, Math.round(35 + level * 0.62));

  const title = isBoss
    ? `Level ${level} · Mega-Final (${baseRivals + 1} Mashina)`
    : `Bosqich ${level} · ${TRACK_MAP[trackId].name}`;

  return {
    level,
    tierIndex,
    tierName: TIER_NAMES[tierIndex],
    title,
    trackId,
    laps,
    rivalsCount: baseRivals,
    aiSkill,
    rewardCredits,
    rewardXp,
    isBoss,
    recommendedRating,
  };
});

export const TOURNAMENTS: TournamentSpec[] = [
  {
    id: 'toshkent_cup',
    name: 'Toshkent Street Kubogi',
    subtitle: '3 bosqichli shahar va avtodrom seriyasi · 10 nafar raqib',
    minLevel: 1,
    rivalsCount: 9,
    aiSkill: 0.74,
    prizePool: 35000,
    xpBonus: 2400,
    rounds: [
      { roundNumber: 1, trackId: 'grand_circuit', laps: 2 },
      { roundNumber: 2, trackId: 'night_city', laps: 2 },
      { roundNumber: 3, trackId: 'canyon_drift', laps: 2 },
    ],
  },
  {
    id: 'silk_road_gt',
    name: 'Ipak Yo\'li GT Chempionati',
    subtitle: '14 mashinali professional GT turniri · 3 ta poyga',
    minLevel: 15,
    rivalsCount: 13,
    aiSkill: 0.88,
    prizePool: 85000,
    xpBonus: 5500,
    rounds: [
      { roundNumber: 1, trackId: 'canyon_drift', laps: 2 },
      { roundNumber: 2, trackId: 'desert_mega', laps: 2 },
      { roundNumber: 3, trackId: 'alpine_apex', laps: 3 },
    ],
  },
  {
    id: 'mega_endurance_series',
    name: 'Mega Endurance 16 Cup',
    subtitle: 'Katta trassalarda 16 ta kuchli raqibga qarshi chidamlilik turniri',
    minLevel: 35,
    rivalsCount: 15,
    aiSkill: 0.98,
    prizePool: 175000,
    xpBonus: 11000,
    rounds: [
      { roundNumber: 1, trackId: 'desert_mega', laps: 3 },
      { roundNumber: 2, trackId: 'night_city', laps: 3 },
      { roundNumber: 3, trackId: 'grand_circuit', laps: 3 },
    ],
  },
  {
    id: 'apex_world_grand_prix',
    name: 'Apex 100 Jahon Gran-Prisi',
    subtitle: 'Eng yuqori 18 mashinali elita chempionati · Afsonaviy kubok',
    minLevel: 60,
    rivalsCount: 17,
    aiSkill: 1.1,
    prizePool: 420000,
    xpBonus: 25000,
    rounds: [
      { roundNumber: 1, trackId: 'alpine_apex', laps: 3 },
      { roundNumber: 2, trackId: 'night_city', laps: 3 },
      { roundNumber: 3, trackId: 'desert_mega', laps: 4 },
    ],
  },
];

export const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export const FAN_REWARD_PER_PERSON = 1000;

export interface FanPackageSpec {
  id: string;
  title: string;
  subtitle: string;
  fansAdded: number;
  price: number;
  badge: string;
}

export const FAN_PACKAGES: FanPackageSpec[] = [
  {
    id: 'fans_50',
    title: '50 ta Muxlis Guruhi',
    subtitle: 'Tribuna oldi qatorlariga yangi tomoshabinlar',
    fansAdded: 50,
    price: 20000,
    badge: 'Boshlang\'ich',
  },
  {
    id: 'fans_150',
    title: '150 ta Avto-Klub A\'zosi',
    subtitle: 'Har bir zona tribunasida bayroqli qo\'llab-quvvatlash',
    fansAdded: 150,
    price: 55000,
    badge: 'Ommabop',
  },
  {
    id: 'fans_400',
    title: '400 ta Tribuna Sektori',
    subtitle: 'Butun sektor bo\'ylab shovqinli olqish va bannerlar',
    fansAdded: 400,
    price: 135000,
    badge: 'Kuchli',
  },
  {
    id: 'fans_1000',
    title: '1,000 ta Gran-Pri Muxlisi',
    subtitle: 'Barcha burilishlarda to\'la tribunalar va homiy daromadi',
    fansAdded: 1000,
    price: 310000,
    badge: 'Pro Paket',
  },
  {
    id: 'fans_2500',
    title: '2,500 ta Chempionat Olomoni',
    subtitle: 'Har bir zonada gigant stadion muhiti',
    fansAdded: 2500,
    price: 720000,
    badge: 'VIP Arena',
  },
  {
    id: 'fans_5000',
    title: '5,000 ta Afsonaviy Stadion',
    subtitle: 'Maksimal poyga daromadi va to\'lib-toshgan barcha zonalar',
    fansAdded: 5000,
    price: 1350000,
    badge: 'Mega-Stadion',
  },
];

export function createInitialProfile(): PlayerProfile {
  const starter = CARS[0];
  return {
    nickname: 'Poygachi',
    level: 1,
    xp: 0,
    credits: 15000,
    fanCount: 100,
    ownedCarIds: [starter.id],
    selectedCarId: starter.id,
    tunings: {
      [starter.id]: createDefaultTuning(starter),
    },
    completedLevels: {},
    tournamentWins: [],
    totalRaces: 0,
    totalWins: 0,
  };
}

export const AI_RACER_NAMES = [
  'Sardor GT',
  'Azizbek Pro',
  'Bekzod Drift',
  'Timur Apex',
  'Jasur Turbo',
  'Otabek RS',
  'Dilshod V10',
  'Farrux Nitro',
  'Bobur Speed',
  'Murod Racing',
  'Doston X',
  'Shoxrux GT3',
  'Ulug\'bek Pro',
  'Kamron Storm',
  'Anvar Vector',
  'Alisher GP',
  'Zafar Legend',
];
